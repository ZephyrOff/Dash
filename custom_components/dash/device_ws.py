"""Point de connexion des tablettes. Aucune authentification HA : la tablette prouve sa clé."""
from __future__ import annotations

import asyncio
import json
import logging
import secrets
from datetime import timedelta

from aiohttp import WSMsgType, web

from homeassistant.components.http import HomeAssistantView
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import TemplateError
from homeassistant.helpers.event import (
    TrackTemplate,
    async_track_state_change_event,
    async_track_template_result,
    async_track_time_interval,
)
from homeassistant.helpers.template import Template

from .assets import async_local_stamps
from .const import DOMAIN, PROTOCOL, WS_URL
from .hub import TEMPLATE_ERROR, ActionError, Hub, icon_paths, iter_templates

_LOGGER = logging.getLogger(__name__)

TELEMETRY_KEYS = {
    "battery",
    "battery_temperature",
    "charging",
    "screen",
    "brightness",
    "volume_media",
    "volume_notification",
    "page",
    "popup",
    "last_interaction",
    "app_version",
    "admin",
    "screen_size",
}


FILE_CHECK = timedelta(seconds=30)


class Session:
    def __init__(self, hass: HomeAssistant, hub: Hub, socket: web.WebSocketResponse, device_id: str) -> None:
        self.hass = hass
        self.hub = hub
        self.socket = socket
        self.device_id = device_id
        self._files = None
        self._unsubscribe = None
        self._templates = None
        self._lock = asyncio.Lock()

    async def async_send(self, message: dict) -> None:
        if self.socket.closed:
            return
        try:
            async with self._lock:
                await self.socket.send_str(json.dumps(message, default=str))
        except (ConnectionError, RuntimeError):
            _LOGGER.debug("Tablette %s injoignable", self.device_id)

    async def async_send_config(self) -> None:
        self.stop_tracking()
        entities = self.hub.entities_of(self.device_id)
        if entities:
            self._unsubscribe = async_track_state_change_event(self.hass, list(entities), self._on_state)
        self._track_templates()
        message = self.hub.config_message(self.device_id)
        # la tablette garde les images /local tant que leur empreinte ne change pas
        paths = icon_paths(self.hub.profile_of(self.device_id))
        message["files"] = await async_local_stamps(self.hass, paths)
        await self.async_send(message)
        if paths:
            self._watch_files(paths, message["files"])

    def _watch_files(self, paths: set[str], known: dict[str, str]) -> None:
        async def check(_now) -> None:
            found = await async_local_stamps(self.hass, paths)
            if found != known:
                known.clear()
                known.update(found)
                await self.async_send({"type": "files", "files": found})

        if self._files:
            self._files()
        self._files = async_track_time_interval(self.hass, check, FILE_CHECK)

    def _track_templates(self) -> None:
        """Suit les modèles du profil et n'envoie que les textes qui changent."""
        targets: dict[str, list] = {}
        templates = {}
        for widget, field, source in iter_templates(self.hub.profile_of(self.device_id)):
            template = Template(source, self.hass)
            templates[template.template] = template
            targets.setdefault(template.template, []).append((widget["id"], field))
        if not templates:
            return

        @callback
        def changed(event, updates) -> None:
            for update in updates:
                value = TEMPLATE_ERROR if isinstance(update.result, TemplateError) else str(update.result).strip()
                for widget_id, field in targets.get(update.template.template, []):
                    self.hass.async_create_task(
                        self.async_send({"type": "template", "widget": widget_id, "field": field, "value": value})
                    )

        self._templates = async_track_template_result(self.hass, [TrackTemplate(t, None) for t in templates.values()], changed)

    @callback
    def _on_state(self, event: Event) -> None:
        entity_id = event.data["entity_id"]
        self.hass.async_create_task(
            self.async_send({"type": "state", "entity_id": entity_id, "state": self.hub.entity_state(entity_id)})
        )

    def stop_tracking(self) -> None:
        if self._files:
            self._files()
            self._files = None
        if self._unsubscribe:
            self._unsubscribe()
            self._unsubscribe = None
        if self._templates:
            self._templates.async_remove()
            self._templates = None

    async def async_close(self) -> None:
        self.stop_tracking()
        await self.socket.close()


class DashDeviceView(HomeAssistantView):
    url = WS_URL
    name = "api:dash:ws"
    requires_auth = False

    async def get(self, request: web.Request) -> web.StreamResponse:
        hass: HomeAssistant = request.app["hass"]
        hub: Hub | None = hass.data.get(DOMAIN)
        if hub is None:
            return web.Response(status=503)
        socket = web.WebSocketResponse(heartbeat=30, max_msg_size=65536)
        await socket.prepare(request)
        nonce = secrets.token_hex(32)
        await socket.send_json({"type": "challenge", "protocol": PROTOCOL, "nonce": nonce})
        try:
            device_id = await self._async_login(hub, socket, nonce)
        except ActionError as err:
            await socket.send_json({"type": "error", "error": str(err)})
            await socket.close()
            return socket
        except (asyncio.TimeoutError, ValueError, TypeError):
            await socket.close()
            return socket

        if previous := hub.sessions.pop(device_id, None):
            await previous.async_close()
        session = hub.sessions[device_id] = Session(hass, hub, socket, device_id)
        try:
            await session.async_send_config()
            hub.set_telemetry(device_id, {})
            await self._async_listen(hub, session)
        finally:
            session.stop_tracking()
            if hub.sessions.get(device_id) is session:
                del hub.sessions[device_id]
                hub.set_telemetry(device_id, {})
        return socket

    async def _async_login(self, hub: Hub, socket: web.WebSocketResponse, nonce: str) -> str:
        message = await socket.receive_json(timeout=15)
        if not isinstance(message, dict):
            raise ValueError
        if message.get("type") == "pair":
            device_id = await hub.async_pair(message, nonce)
            await socket.send_json({"type": "paired", "device_id": device_id, "ca": hub.data.get("ca", "")})
        elif message.get("type") == "auth":
            device_id = hub.authenticate(message, nonce)
            await socket.send_json({"type": "ready"})
        else:
            raise ActionError("unauthorized")
        return device_id

    async def _async_listen(self, hub: Hub, session: Session) -> None:
        async for frame in session.socket:
            if frame.type != WSMsgType.TEXT:
                continue
            try:
                message = json.loads(frame.data)
                kind = message["type"]
            except (ValueError, TypeError, KeyError):
                continue
            if session.device_id not in hub.devices:
                break
            if kind == "telemetry" and isinstance(message.get("data"), dict):
                hub.set_telemetry(
                    session.device_id,
                    {k: v for k, v in message["data"].items() if k in TELEMETRY_KEYS},
                )
            elif kind == "action":
                result = {"type": "result", "rid": message.get("rid"), "ok": True}
                try:
                    await hub.async_action(session.device_id, message)
                except ActionError as err:
                    result.update(ok=False, error=str(err))
                await session.async_send(result)
            elif kind in ("image", "picture", "history", "feed"):
                # en tâche de fond : une caméra lente ne doit pas retarder les commandes
                session.hass.async_create_task(self._async_answer(hub, session, message))

    async def _async_answer(self, hub: Hub, session: Session, message: dict) -> None:
        try:
            answer = await hub.async_request(session.device_id, message)
        except (ActionError, KeyError, ValueError, TypeError):
            return
        if answer:
            await session.async_send(answer)
