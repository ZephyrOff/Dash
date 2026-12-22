"""Actions dash.notification, dash.open_popup et dash.close_popup."""
from __future__ import annotations

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr

from .const import DOMAIN

SERVICE = "notification"
OPEN_POPUP = "open_popup"
CLOSE_POPUP = "close_popup"
SERVICES = (SERVICE, OPEN_POPUP, CLOSE_POPUP)

POPUP_SCHEMA = vol.Schema(
    {
        vol.Optional("device_id"): vol.All(cv.ensure_list, [str]),
        vol.Required("popup"): vol.All(cv.string, vol.Match(r"^[A-Za-z0-9_-]{1,40}$")),
    }
)
CLOSE_SCHEMA = vol.Schema({vol.Optional("device_id"): vol.All(cv.ensure_list, [str])})

SCHEMA = vol.Schema(
    {
        vol.Optional("device_id"): vol.All(cv.ensure_list, [str]),
        vol.Required("primary"): vol.All(cv.string, vol.Length(max=200)),
        vol.Optional("secondary", default=""): vol.All(cv.string, vol.Length(max=500)),
        vol.Optional("icon", default="bell"): cv.string,
        # "#rrggbb" ou [r, g, b] (sélecteur de couleur de Home Assistant)
        vol.Optional("color", default="#29b6f6"): vol.Any(
            vol.Match(r"^#[0-9a-fA-F]{6}$"),
            vol.All([vol.All(vol.Coerce(int), vol.Range(min=0, max=255))], vol.Length(min=3, max=3)),
        ),
        vol.Optional("duration", default=10): vol.All(vol.Coerce(int), vol.Range(min=0, max=3600)),
        vol.Optional("wake", default=True): cv.boolean,
    }
)


def _targets(hass: HomeAssistant, hub, wanted) -> list[str]:
    if wanted is None:
        return list(hub.devices)
    registry = dr.async_get(hass)
    targets = []
    for ident in wanted:
        entry = registry.async_get(ident)
        found = [i for domain, i in entry.identifiers if domain == DOMAIN] if entry else []
        if not found:
            raise ServiceValidationError(f"Ce n'est pas une tablette Dash : {ident}")
        targets += found
    return targets


def async_register(hass: HomeAssistant) -> None:
    async def handle(call: ServiceCall) -> None:
        hub = hass.data[DOMAIN]
        data = dict(call.data)
        targets = _targets(hass, hub, data.pop("device_id", None))
        if isinstance(data["color"], list):
            data["color"] = "#%02x%02x%02x" % tuple(data["color"])
        data["icon"] = data["icon"].removeprefix("mdi:")
        if shape := hub.icon_shape(data["icon"]):
            data["shape"] = shape
        for device_id in targets:
            await hub.async_command(device_id, SERVICE, data)

    async def open_popup(call: ServiceCall) -> None:
        hub = hass.data[DOMAIN]
        popup = call.data["popup"]
        for device_id in _targets(hass, hub, call.data.get("device_id")):
            # seules les tablettes dont le profil contient ce popup l'ouvrent
            if any(p.get("id") == popup for p in hub.profile_of(device_id).get("popups", [])):
                await hub.async_command(device_id, "popup", popup)

    async def close_popup(call: ServiceCall) -> None:
        hub = hass.data[DOMAIN]
        for device_id in _targets(hass, hub, call.data.get("device_id")):
            await hub.async_command(device_id, "popup", "")

    hass.services.async_register(DOMAIN, SERVICE, handle, schema=SCHEMA)
    hass.services.async_register(DOMAIN, OPEN_POPUP, open_popup, schema=POPUP_SCHEMA)
    hass.services.async_register(DOMAIN, CLOSE_POPUP, close_popup, schema=CLOSE_SCHEMA)
