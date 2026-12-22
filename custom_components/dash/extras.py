"""Flux de données propres à certains widgets : Atom, étiquettes, zones, scènes de dégradé."""
from __future__ import annotations

import logging
import re

from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .const import ATOM_STATES

_LOGGER = logging.getLogger(__name__)
DOMAIN_NAME = re.compile(r"^[A-Za-z0-9._-]{1,253}$")


def _atom(hass: HomeAssistant):
    """Coordinateur de l'intégration Atom, s'il est chargé."""
    for entry in hass.config_entries.async_entries("atom"):
        if getattr(entry.state, "value", entry.state) == "loaded" and getattr(entry, "runtime_data", None):
            return entry.runtime_data
    return None


def atom_entities(hass: HomeAssistant, kind: str) -> set[str]:
    """Entités Atom dont un widget dépend : fixes, plus celles qui dépendent des données."""
    found = {e for e in ATOM_STATES if hass.states.get(e)}
    for state in hass.states.async_all():
        object_id = state.entity_id
        if object_id.startswith("switch.atom_internet_") or object_id.startswith("button.atom_"):
            found.add(object_id)
        elif state.attributes.get("atom_role") == "upstream":
            found.add(object_id)
    return found


def area_names(hass: HomeAssistant, entities: list[str]) -> dict[str, str]:
    """Zone de chaque entité : la sienne, sinon celle de son appareil."""
    entity_reg, device_reg, area_reg = er.async_get(hass), dr.async_get(hass), ar.async_get(hass)
    found = {}
    for entity_id in entities:
        entry = entity_reg.async_get(entity_id)
        device = device_reg.async_get(entry.device_id) if entry and entry.device_id else None
        area_id = (entry.area_id or (device.area_id if device else None)) if entry else None
        if area_id and (area := area_reg.async_get_area(area_id)):
            found[entity_id] = area.name
    return found


def entity_labels(hass: HomeAssistant, entities: list[str]) -> dict[str, list[str]]:
    registry = er.async_get(hass)
    return {e: sorted(entry.labels) for e in entities if (entry := registry.async_get(e))}


def toggle_label(hass: HomeAssistant, entity_id: str, label_id: str) -> None:
    registry = er.async_get(hass)
    entry = registry.async_get(entity_id)
    if entry is None:
        return
    labels = set(entry.labels)
    labels.symmetric_difference_update({label_id})
    registry.async_update_entity(entity_id, labels=labels)


async def atom_feed(hass: HomeAssistant, widget: dict, args: dict) -> dict | None:
    """Clients, journal ou test de domaine : réponses du serveur Atom, jamais ses jetons."""
    coordinator = _atom(hass)
    if coordinator is None:
        return {"error": "Atom n'est pas joignable"}
    kind = widget["type"]
    try:
        if kind == "atom_log":
            limit = max(1, min(30, int(widget.get("limit", 10))))
            status = "blocked" if widget.get("only_blocked") else ""
            rows = await coordinator.api.log(limit, status)
            names = {}
            for client in coordinator.data["clients"].get("clients", []):
                if client.get("id"):
                    for ip in client.get("ips", []) + client.get("ids", []):
                        names.setdefault(ip, client["name"])
            return {
                "rows": [
                    {"ts": r["ts"], "name": r["name"], "client": names.get(r["client"], r["client"]), "result": r["result"], "cached": r.get("cached", False)}
                    for r in rows
                ]
            }
        if kind == "atom_check":
            domain = str(args.get("domain", "")).strip()
            if not DOMAIN_NAME.match(domain):
                return {"error": "Domaine invalide"}
            res = await coordinator.api.check(domain)
            return {"result": res.get("result"), "rule": res.get("rule"), "list": res.get("list"), "domain": domain}
        if kind == "atom_clients":
            registry = er.async_get(hass)
            data = coordinator.data["clients"]
            groups = {g["id"]: g["name"] for g in data.get("groups", [])}

            def row(group: str, r: dict) -> dict:
                entity = registry.async_get_entity_id("switch", "atom", f"{coordinator.uid}_internet_{group}_{r['id']}")
                return {
                    "name": r["name"], "entity": entity, "queries": r.get("queries", 0), "block_internet": r.get("block_internet", False),
                    "members": r.get("members"), "group": groups.get(r.get("group")),
                }

            return {
                "clients": [row("clients", r) for r in data.get("clients", []) if r.get("id")],
                "groups": [row("groups", g) for g in data.get("groups", [])],
            }
    except Exception as err:  # noqa: BLE001 - Atom hors ligne ne doit rien casser
        _LOGGER.debug("Atom : %s", err)
        return {"error": "Atom ne répond pas"}
    return None
