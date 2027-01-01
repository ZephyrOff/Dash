// Aperçu fidèle de la tablette : mêmes dimensions (1 px = 1 dp) et mêmes règles que l'application.
import { COLS, ROW, popupRect, resolve } from "./grid.js?v=0.14.0";
import { BACKGROUNDS, HALO, TEMPLATE_TYPES, TYPES, activeRule, ruled, REMOTE_KEYS, REMOTE_DEFAULT, COMPOSABLE } from "./schema.js?v=0.14.0";

export const DEVICES = {
  t805: ["Galaxy Tab S 10.5 (SM-T805)", 1280, 800],
  a9: ["Galaxy Tab A9+", 1280, 800],
  s9: ["Galaxy Tab S9+", 1317, 823],
};

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// « nom » : Material Design Icons ; « pack:nom » : pack ajouté à Home Assistant
/** Image servie par Home Assistant (dossier www) utilisée comme icône. */
export const isImageIcon = (n) => /^\/local\/[^?#\\]+\.(png|jpe?g|webp|gif|svg)$/i.test(String(n)) && !String(n).includes("..");

export const icon = (n) => isImageIcon(n) ? `<img class="iicon" src="${esc(n)}" alt="">` : `<ha-icon icon="${String(n).includes(":") ? "" : "mdi:"}${esc(n)}"></ha-icon>`;

const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
const num = (v) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Number(v));
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
const percentOf = (b) => Math.round((b ?? 255) / 2.55);

export const MODES = { off: "Arrêt", heat: "Chauffe", cool: "Froid", auto: "Auto", heat_cool: "Chaud/froid", dry: "Sec", fan_only: "Ventilation" };
const WEATHER = {
  sunny: "weather-sunny", "clear-night": "weather-night", cloudy: "weather-cloudy", partlycloudy: "weather-partly-cloudy", rainy: "weather-rainy",
  pouring: "weather-pouring", snowy: "weather-snowy", fog: "weather-fog", lightning: "weather-lightning", windy: "weather-windy",
};
const VACUUM = { docked: "Sur sa base", cleaning: "Nettoyage", returning: "Retour à la base", paused: "En pause", idle: "Inactif", error: "Erreur" };
const CLASS_ICONS = { temperature: "thermometer", humidity: "water-percent", power: "flash", battery: "battery", energy: "lightning-bolt", door: "door", window: "window-closed", motion: "motion-sensor" };

const bubble = (name, active, color, cls = "") =>
  `<span class="bubble ${cls}" style="${active ? `color:var(--ico,${color});background:var(--icobg,${rgba(color, 0.26)})` : ""}">${icon(name)}</span>`;
const labels = (name, sub, color) => `<div class="labels"><b>${esc(name)}</b>${sub === null || sub === "" ? "" : `<small style="${color ? `color:${color};opacity:1` : ""}">${esc(sub)}</small>`}</div>`;
const slider = (value, color) =>
  `<div class="slider"><i style="width:${value}%;background:var(--slider,${color})"></i></div>`;
const chip = (html, on = false, color = "#2196f3") => `<span class="chip" style="${on ? `background:var(--active,${rgba(color, 0.45)})` : ""}">${html}</span>`;
const square = (name, on = false) => `<span class="square" style="${on ? "background:var(--active,#ffffff55)" : ""}">${icon(name)}</span>`;

// courbe lissée : moyennes sur quelques tranches (l'application fait de même)
function averaged(values, count = 14) {
  if (values.length <= count) return values;
  return Array.from({ length: count }, (_, i) => {
    const part = values.slice(Math.floor((i * values.length) / count), Math.floor(((i + 1) * values.length) / count));
    return part.reduce((a, b) => a + b, 0) / part.length;
  });
}

export function sparkline(raw, color, opacity = 55, smooth = false) {
  const values = smooth && raw ? averaged(raw) : raw;
  if (!values || values.length < 2) return "";
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const at = values.map((v, i) => [(i * 100) / (values.length - 1), 36 - (range ? (v - low) / range : 0.5) * 30]);
  // lissée : des arcs qui passent par les milieux, sans dépasser les valeurs
  const line = smooth
    ? `M${at[0]}${at.slice(1, -1).map(([x, y], i) => ` Q${x},${y} ${(x + at[i + 2][0]) / 2},${(y + at[i + 2][1]) / 2}`).join("")} L${at.at(-1)}`
    : `M${at.join(" L")}`;
  return `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="${line} L100,40 L0,40 Z" fill="${color}" opacity="${(opacity * 0.26) / 100}"/><path d="${line}" fill="none" stroke="${color}" stroke-opacity="${opacity / 100}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Contenu d'un widget. `ctx` : hass, accent, image(id), history(entité, heures). */
function content(w, ctx) {
  const { hass, accent } = ctx;
  const st = (id) => (id ? hass.states[id] : null);
  const state = st(w.entity);
  const s = state?.state ?? "unavailable";
  const a = state?.attributes ?? {};
  const available = s !== "unavailable" && s !== "unknown";
  const on = s === "on";
  const name = w.name || a.friendly_name || w.entity || "Entité à choisir";
  const lock = w.perm === "pin" ? `<span class="lock">${icon("lock")}</span>` : "";
  const dim = available ? "" : "opacity:.45";
  const card = (inner, extra = "", cls = "") => `<div class="card ${cls}" style="${extra}">${inner}${lock}</div>`;
  const graph = (entity, color) => (w.graph ? sparkline(ctx.history(entity, w.hours || 24), w.graph_color || color, w.graph_opacity ?? 55, w.graph_style === "smooth") : "");
  const sized = `--k:${(w.button_size || 100) / 100}`;
  const picture = (entity) => st(entity)?.attributes?.entity_picture;

  switch (w.type) {
    case "title":
      return `<div class="title">${icon(w.icon || "label")}<b>${esc(w.name)}</b><hr></div>`;
    case "banner": {
      const url = ctx.image(w.image);
      const across = { left: "flex-start", right: "flex-end" }[w.text_align] || "center";
      const down = { top: "flex-start", bottom: "flex-end" }[w.text_valign] || "center";
      const text = `font-size:${w.text_size || 32}px;color:${w.text_color || "#fff"};${w.text_shadow === false ? "text-shadow:none;" : ""}${w.text_bg ? `background:${rgba(w.text_bg, (w.text_bg_opacity ?? 60) / 100)}` : ""}`;
      return card(`${url ? `<img src="${url}" alt="">` : ""}<i class="shade" style="background:rgba(0,0,0,${(w.shade || 0) / 100})"></i>${w.name ? `<h2 style="${text}">${esc(w.name)}</h2>` : ""}`,
        `height:${w.height || 148}px;justify-content:${across};align-items:${down}`, "banner");
    }
    case "room": {
      const temp = num(st(w.temp_entity)?.state);
      const lit = st(w.light_entity)?.state === "on";
      const url = ctx.image(w.image);
      const img = url ? `<img src="${url}" alt="">` : "";
      const sub = temp === null ? "" : `${fmt(temp)} °C`;
      if (w.style === "card")
        return card(`${img}${bubble("lightbulb", lit, "#ffc107")}<b>${esc(w.name || "Pièce")}</b><small>${esc(sub)}</small>`, "", `room tall ${lit ? "lit" : ""}`);
      return card(`${img}<div class="head">${bubble(w.icon || "sofa", false, accent)}${labels(w.name || "Pièce", sub || null)}</div>`, "", "room");
    }
    case "shortcut":
      return card(`<span style="color:var(--icoidle,${w.color || "#fff"})">${icon(w.icon || "home")}</span><b>${esc(w.name || "")}</b>`, "", "tile");
    case "pill": {
      const kind = w.kind || "state";
      const list = (w.entities || []).map(st).filter(Boolean);
      let glyph = "information", color = "#fff", text = w.name || "";
      if (kind === "state") {
        const value = num(s);
        glyph = CLASS_ICONS[a.device_class] || "information";
        text ||= w.entity ? `${value === null ? s : fmt(value)} ${a.unit_of_measurement || ""}`.trim() : "Entité à choisir";
      } else if (kind === "presence") {
        const home = list.filter((x) => x.state === "home" || x.state === "on");
        [glyph, color] = ["home-account", "#ffc107"];
        text ||= home.length ? home.map((x) => x.attributes.friendly_name).join(", ") : "Personne";
      } else if (kind === "power") {
        [glyph, color] = ["flash", "#ffa000"];
        text ||= `${Math.round(list.reduce((t, x) => t + (num(x.state) || 0), 0))} W`;
      } else if (kind === "open") {
        const open = list.filter((x) => x.state === "on").length;
        [glyph, color] = [open ? "door-open" : "door", open ? "#ff9800" : "#fff"];
        text ||= open ? `${open} ouvert${open > 1 ? "s" : ""}` : "Fermé";
      } else {
        const levels = list.map((x) => num(x.state)).filter((v) => v !== null);
        const low = levels.length ? Math.min(...levels) : null;
        [glyph, color] = ["battery-70", low !== null && low <= 20 ? "#ef4444" : "#4caf50"];
        text ||= low === null ? "—" : `${Math.round(low)} %`;
      }
      return `<span class="pill"><span style="color:${w.color || color}">${icon(w.icon || glyph)}</span>${esc(text)}</span>${lock}`;
    }
    case "notif": {
      const badge = st(w.badge_entity);
      const value = badge ? `${badge.state} ${badge.attributes.unit_of_measurement || ""}`.trim() : w.text || "";
      return `<div class="card notif">${bubble(w.icon || "bell", false, accent, "big")}${labels(w.name || "Notification", null)}${value ? `<span class="badge">${esc(value)}</span>` : ""}${lock}</div>`;
    }
    case "sensor": {
      const n = num(s);
      const shown = !available ? "—" : n !== null ? fmt(n) : on ? "Actif" : s === "off" ? "Inactif" : s;
      const color = w.color || accent;
      return card(`${graph(w.entity, color)}<div class="head">${bubble(w.icon || CLASS_ICONS[a.device_class] || "gauge", true, color)}${labels(`${shown} ${a.unit_of_measurement || ""}`, name)}</div>`, "", "graph");
    }
    case "roomheader": {
      const t = num(st(w.temp_entity)?.state), h = num(st(w.hum_entity)?.state), win = st(w.window_entity);
      const open = win && ["on", "open"].includes(win.state);
      const chips = [t !== null ? `${fmt(t)} °C` : "", h !== null ? `${fmt(h)} %` : "", win ? (open ? "Ouvert" : "Fermé") : ""].filter(Boolean);
      return card(`<div class="head">${bubble(w.icon || "sofa", false, accent)}${labels(w.name || "Pièce", w.secondary || null)}</div>${chips.length ? `<div class="btns">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : ""}`);
    }
    case "servers":
    case "toggles": {
      const rows = (w[w.type] || []).map((r) => {
        const e = st(r.entity), on = e?.state === "on";
        return w.type === "servers"
          ? `<div class="srv"><span class="dot" style="background:${on ? (w.on_color || "#4caf50") : (w.off_color || "#9e9e9e")}"></span>${bubble(r.icon || "server", on, accent)}<div class="labels"><b>${esc(r.name || r.entity || "Serveur")}</b><small>${esc(r.secondary || "")}</small></div>${icon("power")}</div>`
          : `<div class="srv">${bubble(r.icon || "toggle-switch-outline", on, r.color || accent)}<div class="labels"><b>${esc(r.name || e?.attributes.friendly_name || r.entity || "")}</b></div><i class="sw ${on ? "on" : ""}"></i></div>`;
      });
      const online = (w[w.type] || []).filter((r) => st(r.entity)?.state === "on").length;
      return card(`<div class="gtitle">${esc(w.name || "")}<small>${online}/${rows.length}</small></div>${rows.join("") || '<div class="empty">Ajoute des lignes</div>'}`);
    }
    case "lines": {
      const kinds = { opening: ["Fermé", "Ouvert"], lock: ["Verrouillé", "Déverrouillé"], detector: ["Rien", "Détecté"], boolean: ["Inactif", "Actif"] };
      const rows = (w.lines || []).map((r) => {
        const e = st(r.entity);
        const bad = ["on", "open", "unlocked"].includes(e?.state);
        const label = w.entity_type === "alarm" ? (e?.state || "—") : (kinds[w.entity_type || "opening"] || kinds.opening)[bad ? 1 : 0];
        return `<div class="srv">${bubble(r.icon || "door", bad, r.color || accent)}<div class="labels"><b>${esc(r.name || e?.attributes.friendly_name || r.entity || "")}</b></div><span class="tagp ${bad ? "bad" : "good"}">${esc(label)}</span></div>`;
      });
      return card(`<div class="gtitle">${esc(w.name || "")}<small>${rows.length} au total</small></div>${rows.join("") || '<div class="empty">Ajoute des entités</div>'}`);
    }
    case "sensors": {
      const rows = (w.categories || []).map((c) => {
        const list = (c.entities || []).map((id) => st(id)).filter(Boolean);
        const active = list.filter((e) => ["on", "open", "unlocked"].includes(e.state)).length;
        const words = { opening: ["Tout fermé", `${active} ouvert(s)`], lock: ["Tout verrouillé", `${active} déverrouillé(s)`], detector: ["Aucune détection", `${active} détecté(s)`], boolean: ["Tout inactif", `${active} actif(s)`] }[c.type || "opening"];
        const text = c.type === "alarm" ? (list[0]?.state || "—") : words ? words[active ? 1 : 0] : "";
        return `<div class="srv"><span class="dot" style="background:${active ? (w.off_color || "#e53935") : (w.on_color || "#4caf50")}"></span>${bubble(c.icon || "shield-outline", false, accent)}<div class="labels"><b>${esc(c.name || "Catégorie")}</b><small>${esc(text)}</small></div></div>`;
      });
      return card(`<div class="gtitle">${esc(w.name || "")}</div>${rows.join("") || '<div class="empty">Ajoute des catégories</div>'}`);
    }
    case "multigraph": {
      const rows = (w.entities || []).map((id) => {
        const e = st(id);
        return `<div class="mg"><div class="gtitle">${esc(e?.attributes.friendly_name || id)}<small>${esc(e?.state ?? "")} ${esc(e?.attributes.unit_of_measurement || "")}</small></div>${sparkline(ctx.history(id, w.hours || 24), w.color || accent, 70, true) || ""}</div>`;
      });
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${rows.join("") || '<div class="empty">Choisis des capteurs</div>'}`);
    }
    case "inputs": {
      const rows = (w.inputs || []).map((r) => {
        const e = st(r.entity), d = (r.entity || "").split(".")[0];
        let control = `<small>${esc(e?.state ?? "")}</small>`;
        if (["input_select", "select"].includes(d)) control = `<div class="btns">${(e?.attributes.options || []).filter((o) => !(r.exclude || []).includes(o)).map((o) => `<span class="${o === e.state ? "on" : ""}">${esc(o)}</span>`).join("")}</div>`;
        else if (["input_number", "number", "input_datetime"].includes(d)) control = `<div class="btns"><span>−</span><span>${esc(e?.state ?? "")}</span><span>+</span></div>`;
        else if (["script", "input_button", "button"].includes(d)) control = `<div class="btns"><span>${esc(r.button_text || "▶")}</span></div>`;
        else if (["switch", "automation", "input_boolean"].includes(d)) control = `<i class="sw ${e?.state === "on" ? "on" : ""}"></i>`;
        return `<div class="srv">${bubble(r.icon || "tune-variant", false, accent)}<div class="labels"><b>${esc(r.name || e?.attributes.friendly_name || r.entity || "")}</b></div>${control}</div>`;
      });
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${rows.join("") || '<div class="empty">Ajoute des contrôles</div>'}`);
    }
    case "labelsel": {
      const rows = (w.lines || []).map((r) => `<div class="srv">${bubble(r.icon || "label-outline", false, accent)}<div class="labels"><b>${esc(r.name || st(r.entity)?.attributes.friendly_name || r.entity || "")}</b></div>
        <div class="btns">${(w.labels || []).map((l, i) => `<span class="${i === 0 ? "on" : ""}" ${i === 0 && l.color ? `style="background:${l.color}"` : ""}>${esc(l.name || l.label_id || "")}</span>`).join("")}</div></div>`);
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${rows.join("") || '<div class="empty">Ajoute des entités et des étiquettes</div>'}`);
    }
    case "scenes": {
      const scenes = Object.entries(st("sensor.alex_light_studio_gradient_scenes")?.attributes.scenes || {});
      const grad = (s) => `linear-gradient(90deg,${(s.stops || []).map((p) => p.color).join(",") || "#555,#999"})`;
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${scenes.length ? `<div class="chips">${scenes.map(([n, s]) => `<span class="scn" style="background:${grad(s)}">${esc(n)}</span>`).join("")}</div>` : '<div class="empty">Aucune scène : installe Alex Light Studio et enregistre-en</div>'}`);
    }
    case "tabs": {
      const tabs = w.tabs || [];
      const at = Math.min(ctx.tab?.[w.id] ?? 0, Math.max(0, tabs.length - 1));
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}<div class="btns">${tabs.map((t, i) => `<span data-tabsel="${esc(w.id)}:${i}" class="${i === at ? "on" : ""}">${t.icon ? icon(t.icon) : ""}${esc(t.name || `Onglet ${i + 1}`)}</span>`).join("")}</div>
        <div class="flow" data-zone="${esc(w.id)}:${at}" style="margin-top:8px">${(tabs[at]?.items || []).map((c) => widget(c, ctx)).join("") || '<div class="empty">Glisse des widgets ici</div>'}</div>`);
    }
    case "atom_stats": {
      const v = (id, d = 0) => (num(st(id)?.state) === null ? "–" : fmt(num(st(id).state)));
      const tile = (n, l) => `<div class="tilep"><b>${n}</b><small>${l}</small></div>`;
      return card(`<div class="gtitle">${esc(w.name || "Atom")}<small>24 h</small></div><div class="tiles">${tile(v("sensor.atom_queries"), "requêtes")}${tile(v("sensor.atom_blocked_percent") + " %", "bloquées")}${w.compact ? "" : tile(v("sensor.atom_latency") + " ms", "latence")}${w.compact ? "" : tile(v("sensor.atom_cache_hit") + " %", "cache")}</div>${
        w.show_chart !== false && !w.compact ? '<div class="bars">' + Array.from({ length: 24 }, (_, i) => `<i style="height:${20 + ((i * 37) % 70)}%"></i>`).join("") + "</div>" : ""}`);
    }
    case "atom_cluster": {
      const nodes = st("sensor.atom_nodes_online")?.attributes.nodes || [];
      return card(`<div class="gtitle">${esc(w.name || "Cluster Atom")}</div>${nodes.map((n) => `<div class="srv"><span class="dot" style="background:${n.ok ? "#4caf50" : "#e53935"}"></span><div class="labels"><b>${esc(n.name)}</b><small>${n.self ? "ce nœud" : n.ok ? `${n.latency_ms} ms` : "injoignable"}</small></div><span class="tagp">${esc(n.version || "")}</span></div>`).join("") || '<div class="empty">Aucune donnée (intégration Atom)</div>'}`);
    }
    case "atom_health": {
      const probs = st("sensor.atom_problems")?.attributes.problems || [];
      return card(`<div class="gtitle">${esc(w.name || "Santé")}</div>${probs.map((p) => `<div class="srv"><span class="dot" style="background:${p.level === "bad" ? "#e53935" : "#ffc107"}"></span><div class="labels"><b>${esc(p.scope)}</b><small>${esc(p.text)}</small></div></div>`).join("") || '<div class="empty"><span class="tagp good">Tout va bien</span></div>'}`);
    }
    case "atom_pause": {
      const on = st("switch.atom_filtering")?.state === "on";
      return card(`<div class="head">${bubble(on ? "shield-check" : "shield-off", on, on ? "#4caf50" : "#e53935")}${labels(on ? "Filtrage actif" : "Filtrage désactivé", `${fmt(num(st("sensor.atom_blocked_percent")?.state) ?? 0)} % des requêtes bloquées`)}<i class="sw ${on ? "on" : ""}"></i></div><div class="btns">${[5, 30, 60].map((m) => `<span>Pause ${m} min</span>`).join("")}</div>`);
    }
    case "atom_clients":
      return card(`<div class="gtitle">${esc(w.name || "Clients")}<small>accès Internet</small></div><div class="empty">La tablette liste les clients et groupes d'Atom (coupures de 1, 4 ou 24 h).</div>`);
    case "atom_top": {
      const attr = { blocked: "top_blocked", domains: "top_domains", clients: "top_clients" }[w.ranking || "blocked"];
      const rows = (st("sensor.atom_hourly")?.attributes[attr] || []).slice(0, w.limit || 5);
      const max = Math.max(1, ...rows.map((r) => r.count));
      return card(`<div class="gtitle">${esc(w.name || { blocked: "Plus bloqués", domains: "Plus demandés", clients: "Clients les plus actifs" }[w.ranking || "blocked"])}<small>24 h</small></div>${rows.map((r) => `<div class="batt"><span>${esc(r.name)}</span><i><u style="width:${(r.count / max) * 100}%;background:${w.ranking === "blocked" || !w.ranking ? "#e53935" : accent}"></u></i><b>${fmt(r.count)}</b></div>`).join("") || '<div class="empty">Aucune donnée</div>'}`);
    }
    case "atom_log":
      return card(`<div class="gtitle">${esc(w.name || "Journal")}<small>${w.only_blocked ? "bloquées" : "dernières requêtes"}</small></div><div class="empty">La tablette affiche les ${w.limit || 8} dernières requêtes DNS.</div>`);
    case "atom_upstreams": {
      const ups = Object.values(hass.states).filter((e) => e.attributes?.atom_role === "upstream");
      return card(`<div class="gtitle">${esc(w.name || "Upstreams")}</div>${ups.map((e) => `<div class="srv"><span class="dot" style="background:${e.state === "on" ? "#4caf50" : "#e53935"}"></span><div class="labels"><b>${esc(e.attributes.name)}</b><small>${esc(e.attributes.address || "")}</small></div><span class="tagp">${e.attributes.latency_ms != null ? e.attributes.latency_ms + " ms" : "–"}</span></div>`).join("") || '<div class="empty">Aucun upstream</div>'}`);
    }
    case "atom_check":
      return card(`<div class="gtitle">${esc(w.name || "Tester un domaine")}</div><div class="btns"><span style="flex:3;text-align:left;opacity:.6">www.exemple.com</span><span class="on">Tester</span></div>`);
    case "atom_chips": {
      const all = { toggle: ["Filtrage actif", "g"], pct: [`${fmt(num(st("sensor.atom_blocked_percent")?.state) ?? 0)} % bloquées`, ""], cluster: ["2/2 nœuds", "g"], alert: ["1 alerte", "y"], paused: ["Pause 4 min", "y"], dns: ["DNS arrêté", "r"], latency: ["12 ms", ""], cut: ["Internet coupé", "y"] };
      return `<div class="chipsrow">${(w.chips || Object.keys(all)).map((k) => `<span class="chp ${all[k]?.[1] || ""}">${esc(all[k]?.[0] || k)}</span>`).join("")}</div>`;
    }
    case "time": {
      const now = new Date();
      const text = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", ...(w.seconds ? { second: "2-digit" } : {}), hour12: Boolean(w.hour12) });
      return card(`<div class="big" style="font-size:${w.text_size || 56}px;text-align:${w.text_align || "center"}">${esc(text)}</div>`);
    }
    case "date": {
      const now = new Date();
      const L = (o) => now.toLocaleDateString("fr-FR", o);
      const up = (t) => t.charAt(0).toUpperCase() + t.slice(1);
      const size = w.text_size || (w.format === "day" ? 56 : 22);
      const text = { short: L({ weekday: "short", day: "numeric", month: "short" }), numeric: L({ day: "2-digit", month: "2-digit", year: "numeric" }),
        weekday: up(L({ weekday: "long" })), day: String(now.getDate()) }[w.format] || up(L({ weekday: "long", day: "numeric", month: "long" }));
      return card(`<div class="big" style="font-size:${size}px;text-align:${w.text_align || "center"};${w.format === "day" ? "" : "font-weight:700"}">${esc(text)}</div>${
        w.format === "day" ? `<div class="soft" style="text-align:${w.text_align || "center"}">${esc(L({ weekday: "long", month: "long", year: "numeric" }))}</div>` : ""}`);
    }
    case "calendar": {
      const now = new Date();
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const monday = (w.week_start || "mon") === "mon";
      const offset = (first.getDay() - (monday ? 1 : 0) + 7) % 7;
      const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const names = monday ? "LMMJVSD" : "DLMMJVS";
      const cells = [...Array(offset).fill(""), ...Array.from({ length: days }, (_, i) => i + 1)];
      const month = now.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
      return card(`<div class="gtitle" style="text-align:center">${esc(month.charAt(0).toUpperCase() + month.slice(1))}</div><div class="cal">${[...names].map((n) => `<i class="dow">${n}</i>`).join("")}${
        cells.map((d) => `<i class="${d === now.getDate() ? "today" : ""}" ${d === now.getDate() ? `style="background:${accent}"` : ""}>${d}</i>`).join("")}</div>`);
    }
    case "agenda": {
      const rows = (w.entities || []).map((id) => st(id)).filter((e) => e?.attributes?.message).map((e) => {
        const start = new Date(String(e.attributes.start_time).replace(" ", "T"));
        const time = isNaN(start) ? "" : start.toLocaleString("fr-FR", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
        return `<div class="ev"><b style="color:${accent}">${esc(time)}</b><span>${esc(e.attributes.message)}${e.attributes.location ? `<small>${esc(e.attributes.location)}</small>` : ""}</span></div>`;
      });
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${rows.join("") || '<div class="empty">Choisis des agendas : la tablette affiche leurs prochains événements</div>'}${
        rows.length ? '<div class="empty">La tablette affiche tous les événements à venir.</div>' : ""}`);
    }
    case "weather": {
      const days = ["lun", "mar", "mer", "jeu", "ven"];
      const layout = w.forecast_layout || "icons";
      const temps = Array.from({ length: w.forecast_count || 5 }, (_, i) => [(num(a.temperature) ?? 15) - 4 + (i % 3), (num(a.temperature) ?? 15) + 2 + (i % 4)]);
      const strip = w.forecast && w.forecast !== "none" && layout === "bars"
        ? temps.map(([lo, hi], i) => `<div class="srv">${days[i % 5]} ${icon("weather-partly-cloudy")}<small>${fmt(lo)}°</small><i class="gauge"><u style="left:${(lo - 8) * 4}%;width:${(hi - lo) * 4}%"></u></i><b>${fmt(hi)}°</b></div>`).join("")
        : w.forecast && w.forecast !== "none" && layout === "chart"
        ? `<svg class="hg" viewBox="0 0 100 40" preserveAspectRatio="none" style="height:90px;margin-top:8px"><polyline fill="none" stroke="#2196f3" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${temps.map(([, hi], i) => `${(i * 100) / Math.max(1, temps.length - 1)},${36 - hi}`).join(" ")}"/><polyline fill="none" stroke="#ff9800" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${temps.map(([lo], i) => `${(i * 100) / Math.max(1, temps.length - 1)},${36 - lo}`).join(" ")}"/></svg>`
        : w.forecast && w.forecast !== "none"
        ? `<div class="fc">${Array.from({ length: w.forecast_count || 5 }, (_, i) => `<div>${w.forecast === "hourly" ? `${(new Date().getHours() + i + 1) % 24} h` : days[i % 5]}${icon("weather-partly-cloudy")}<b>${esc(fmt((num(a.temperature) ?? 15) + (i % 3) - 1))}°</b></div>`).join("")}</div>` : "";
      return card(`<div class="wx">${icon(WEATHER[s] || "weather-partly-cloudy")}<div><b>${a.temperature ?? "—"} ${esc(a.temperature_unit || "°C")}</b><small>${esc(w.name || s)}</small></div>${
        w.details === false ? "" : `<div class="r"><small>${a.humidity !== undefined ? `${a.humidity} % d'humidité` : ""}</small><small>${a.wind_speed !== undefined ? `${a.wind_speed} ${esc(a.wind_speed_unit || "km/h")}` : ""}</small></div>`}</div>${strip}`);
    }
    case "alarm": {
      const names = { disarmed: "Désarmée", armed_home: "Armée · présent", armed_away: "Armée · absent", armed_night: "Armée · nuit", armed_vacation: "Armée · vacances", pending: "En attente", arming: "Activation…", triggered: "Déclenchée" };
      const color = s === "triggered" ? "#e53935" : s === "disarmed" ? "#9e9e9e" : ["pending", "arming"].includes(s) ? "#ffc107" : "#4caf50";
      const modes = { all: ["Présent", "Absent", "Nuit", "Vacances"], home_away: ["Présent", "Absent"], away: ["Absent"], none: [] }[w.arming || "all"];
      const modeState = st(w.mode_entity);
      return card(`<div class="head">${bubble(s === "disarmed" ? "shield-off" : "shield-lock", true, color)}${labels(w.name || "Alarme", names[s] || s, color)}</div>
        <div class="btns">${[...modes, "Désarmer"].map((l) => `<span>${l}</span>`).join("")}</div>${
        modeState ? `<div class="btns">${(modeState.attributes.options || []).map((o) => `<span class="${o === modeState.state ? "on" : ""}">${esc(o)}</span>`).join("")}</div>` : ""}`);
    }
    case "energy": {
      const unit = (e) => e?.attributes?.unit_of_measurement || "";
      const val = (e) => (num(e?.state) === null ? "—" : `${fmt(num(e.state))} ${unit(e)}`.trim());
      const peak = Math.max(0.0001, ...(w.entities || []).map((id) => num(st(id)?.state) ?? 0));
      const palette = ["#2196f3", "#ffc107", "#4caf50", "#e91e63", "#9c27b0", "#00bcd4"];
      return card(`${state || st(w.energy_entity) ? `<div class="head">${bubble("flash", true, "#ffc107")}${labels(val(state?.state ? state : st(w.energy_entity)), w.name || "Consommation")}${state && st(w.energy_entity) ? `<small>${esc(val(st(w.energy_entity)))}</small>` : ""}</div>` : `<div class="gtitle">${esc(w.name || "Consommation")}</div>`}${
        (w.entities || []).map((id, i) => `<div class="batt"><span>${esc(st(id)?.attributes.friendly_name || id)}</span><i><u style="width:${Math.max(0, (num(st(id)?.state) ?? 0) / peak * 100)}%;background:${palette[i % 6]}"></u></i><b>${esc(val(st(id)))}</b></div>`).join("")}`);
    }
    case "historygraph": {
      const ids = w.entities || [];
      const palette = [w.color, w.color2, "#4caf50", "#e91e63", "#9c27b0", "#00bcd4"].map((c, i) => c || ["#2196f3", "#ffc107", "#4caf50", "#e91e63", "#9c27b0", "#00bcd4"][i]);
      const series = ids.map((id) => ctx.history(id, w.hours || 24));
      const all = series.flat().filter((v) => v !== undefined);
      const low = Math.min(...all), span = (Math.max(...all) - low) || 1;
      const lines = series.map((v, i) => (v && v.length > 1
        ? `<polyline fill="none" stroke="${palette[i]}" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${v.map((x, j) => `${(j * 100) / (v.length - 1)},${38 - ((x - low) / span) * 36}`).join(" ")}"/>` : "")).join("");
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}<svg class="hg" viewBox="0 0 100 40" preserveAspectRatio="none" style="height:${w.height || 130}px">${lines || ""}</svg>${
        ids.length ? "" : '<div class="empty">Choisis des entités</div>'}<div class="legend">${ids.map((id, i) => `<span><i style="background:${palette[i]}"></i>${esc(st(id)?.attributes.friendly_name || id)} ${esc(st(id)?.state ?? "")} ${esc(st(id)?.attributes.unit_of_measurement || "")}</span>`).join("")}</div>`);
    }
    case "clock": {
      const now = new Date();
      const weather = st(w.weather_entity);
      return card(`<div><div class="time">${now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</div>${esc(now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</div>${
        weather ? `<div class="weather">${icon(WEATHER[weather.state] || "weather-partly-cloudy")}<div>${esc(weather.attributes.temperature ?? "—")} °C</div></div>` : ""}`, "", "clock");
    }
    case "battery": {
      const rows = (w.entities || []).map((id) => {
        const entity = st(id);
        const level = num(entity?.state);
        const color = level === null ? "#888" : level <= 20 ? "#ef4444" : level <= 50 ? "#f59e0b" : "#22c55e";
        return `<div class="batt"><span>${esc((entity?.attributes.friendly_name || id).replace(/ ?(batterie|battery)( level)?$/i, ""))}</span><i><u style="width:${level ?? 0}%;background:${color}"></u></i><b>${level === null ? "—" : `${Math.round(level)} %`}</b></div>`;
      });
      return card(`${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${rows.join("") || '<div class="empty">Choisis des capteurs de batterie</div>'}`);
    }
    case "camera": {
      const url = picture(w.entity);
      return `<div class="camera">${url ? `<img src="${esc(url)}" alt="">` : icon("cctv")}<span class="tag">${esc(name)}</span>${lock}</div>`;
    }
    case "lightall": {
      const any = (w.entities || []).some((id) => st(id)?.state === "on");
      return card(`<div class="head">${bubble(w.icon || (any ? "lightbulb-group" : "lightbulb-group-off"), any, "#ffc107")}${labels(w.name || "Tout", any ? "Allumé" : "Éteint")}</div>`);
    }
    case "light":
    case "strip": {
      const row = (id, label, kid) => {
        const entity = st(id);
        const lit = entity?.state === "on";
        const attrs = entity?.attributes ?? {};
        const color = attrs.rgb_color ? `#${attrs.rgb_color.map((v) => v.toString(16).padStart(2, "0")).join("")}` : "#ffc107";
        const bri = lit ? percentOf(attrs.brightness) : 0;
        const dimmable = (attrs.supported_color_modes || []).some((m) => m !== "onoff");
        const sub = !entity || entity.state === "unavailable" ? "Indisponible" : !lit ? "Éteint" : dimmable ? `${bri} %` : "Allumé";
        const chevron = !kid && w.expand !== false && (w.members?.length || (w.type === "light" && attrs.entity_id?.length)) ? square("chevron-down") : "";
        const member = kid ? (w.members || []).find((m) => m.entity === id) : null;
        const glyph = (kid ? member?.icon : w.icon) || (w.type === "strip" ? "led-strip-variant" : "lightbulb");
        return `<div class="head ${kid ? "kid" : ""}">${bubble(glyph, lit, member?.color || color)}${labels(label, sub)}${chevron}${dimmable && w.slider !== false ? slider(bri, color) : ""}</div>`;
      };
      // le volet des membres est montré ouvert quand le widget est sélectionné
      const drawer = w.members?.length && w.id === ctx.selected
        ? `<div class="drawer" style="background:${rgba(w.members_bg || "#ffffff", 0.12)}">${w.members.map((m) => row(m.entity, m.name || st(m.entity)?.attributes.friendly_name || m.entity, true)).join("")}</div>`
        : "";
      return card(row(w.entity, name) + drawer, dim);
    }
    case "scene":
    case "allscenes": {
      const all = w.type === "allscenes";
      return `<div class="scene" style="background:linear-gradient(100deg,${all ? "#ffffff14,#ffffff14" : `${w.color || "#4f7a6a"} 25%,${w.color2 || "#d9d3b0"}`})">${bubble(w.icon || (all ? "dots-horizontal" : "palette"), false, accent)}<b>${esc(all ? w.name || "Toutes les scènes" : name)}</b>${lock}</div>`;
    }
    case "toggle": {
      const domain = (w.entity || "").split(".")[0];
      const momentary = ["scene", "script", "button", "input_button"].includes(domain);
      const color = w.color || accent;
      const glyph = w.icon || (domain === "scene" ? "palette" : domain === "script" ? "play" : "power");
      // sans entité : un bouton libre, avec ses deux textes
      const free = !w.entity;
      const primary = free ? w.name || "" : name;
      const second = w.secondary || (free ? "" : s === "unavailable" ? "Indisponible" : momentary ? "Lancer" : on ? "Activé" : "Désactivé");
      const faded = free ? "" : dim;
      if (w.style === "tile")
        return card(`<span style="color:var(${on ? "--ico" : "--icoidle"},${w.color || "inherit"})">${icon(glyph)}</span><b>${esc(primary)}</b>${w.secondary ? `<small style="color:${w.secondary_color || "inherit"}">${esc(w.secondary)}</small>` : ""}`,
          `${faded};${on ? `background:${rgba(color, 0.45)}` : ""}`, "tile");
      return card(`<div class="head">${bubble(glyph, on || (free && Boolean(w.color || w.icon_color || ctx.theme.icon_color)), color)}${labels(primary, second, w.secondary_color)}</div>`, faded);
    }
    case "cover": {
      const position = num(a.current_position);
      const color = w.color || "#2196f3";
      const sub = (!available ? "Indisponible" : s === "closed" ? "Fermé" : "Ouvert") + (position === null ? "" : ` · ${Math.round(position)} %`);
      const projection = w.projection ?? 0;
      const shown = [w.button_open !== false && chip("Ouvrir"), w.button_stop !== false && chip("Stop"), projection && position !== null && chip("Projection", Math.round(position) === projection, color), w.button_close !== false && chip("Fermer")].filter(Boolean).join("");
      const buttons = w.buttons === false || !shown ? "" : `<div class="buttons">${shown}</div>`;
      return card(`<div class="head">${bubble(w.icon || "window-shutter", s !== "closed", color)}${labels(name, sub)}${position === null ? "" : slider(position, color)}</div>${buttons}`, `${dim};${sized}`, "ctl");
    }
    case "climate": {
      const current = num(a.current_temperature);
      const target = num(a.temperature);
      const sub = (MODES[s] || (available ? s : "Indisponible")) + (current === null ? "" : ` · ${current} °C`);
      const mode = { off: "power", auto: "autorenew", cool: "snowflake" }[s] || "fire";
      return card(`<div class="head">${bubble(w.icon || "thermostat", s !== "off" && available, w.color || "#4caf50")}${labels(name, sub)}<span class="step">−</span><span class="target">${target === null ? "—" : target.toFixed(1).replace(".", ",")}</span><span class="step">+</span>${square(mode)}</div>`, `${dim};${sized}`, "ctl");
    }
    case "fan": {
      const percent = on ? Math.round(num(a.percentage) ?? 100) : 0;
      const sub = !available ? "Indisponible" : on ? `${percent} %` : "Éteint";
      const angle = st(w.angle_entity)?.state;
      const extra = w.extra ? `<div class="fanrow">${chip(`${icon("leaf")} ${esc(a.preset_mode || "Mode")}`)}${square("arrow-left")}${square("arrow-right")}<span class="grow"></span>${angle ? chip(esc(angle)) : ""}</div>` : "";
      return card(`<div class="head">${bubble(w.icon || "fan", on, "#29b6f6")}${labels(name, sub)}</div><div class="fanrow">${slider(percent, "#29b6f6")}${square("arrow-oscillating", a.oscillating)}</div>${extra}`, `${dim};${sized}`, "ctl");
    }
    case "plug": {
      const power = num(st(w.power_entity)?.state);
      const color = w.color || "#4caf50";
      const sub = !available ? "Indisponible" : !on ? "Éteinte" : power === null ? "Allumée" : `${Math.round(power)} W`;
      return card(`${on ? graph(w.power_entity, color) : ""}<div class="head">${bubble(w.icon || (on ? "power-plug" : "power-plug-off"), on, color)}${labels(name, sub)}</div>`, dim, "graph");
    }
    case "vacuum": {
      const floor = st(w.floor_entity);
      const map = picture(w.map_entity);
      return card(`<div class="chips">${chip(esc(VACUUM[s] || (available ? s : "Indisponible")))}${(floor?.attributes.options || []).map((o) => chip(esc(o), o === floor.state, accent)).join("")}</div>${
        w.map_entity ? `<div class="map">${map ? `<img src="${esc(map)}" alt="">` : icon("floor-plan")}</div>` : ""}${
        w.rooms?.length ? `<div class="chips">${w.rooms.map((id) => chip(esc(st(id)?.attributes.friendly_name || id), st(id)?.state === "on", accent)).join("")}</div>` : ""}
        <div class="buttons">${chip(`${icon("play")} Nettoyer`)}${chip(`${icon("pause")} Pause`)}${chip(`${icon("home-lightning-bolt")} Base`)}</div>`, `${dim};${sized}`, "ctl");
    }
    case "media": {
      const url = a.entity_picture;
      const volume = Math.round((a.volume_level ?? 0) * 100);
      const muteKey = w.mute_button === false ? "" : square(a.is_volume_muted ? "volume-off" : "volume-high", a.is_volume_muted);
      if (w.media_mode === "volume") return card(`<div class="fanrow">${muteKey}${slider(volume, accent)}</div>`, `${dim};${sized}`, "media ctl");
      return card(`${w.art === false ? "" : `<div class="art">${url ? `<img src="${esc(url)}" alt="">` : icon("music-note")}</div>`}<div class="center"><b>${esc(a.media_title || name)}</b><small>${esc([a.media_artist, a.source].filter(Boolean).join(" · ") || (available ? s : "Indisponible"))}</small></div>
        <div class="transport">${square("skip-previous")}<span class="square big">${icon(s === "playing" ? "pause" : "play")}</span>${square("skip-next")}</div>
        <div class="fanrow">${muteKey}${slider(volume, accent)}${a.source_list?.length ? square("import") : ""}</div>`, `${dim};${sized}`, "media ctl");
    }
    case "volume": {
      const level = Math.round((a.volume_level ?? 0) * 100);
      const asleep = w.collapsible && ["off", "standby", "unavailable", "unknown"].includes(s);
      return card(`<div class="fanrow">${w.mute_button === false ? "" : square(a.is_volume_muted ? "volume-off" : "volume-high", a.is_volume_muted)}${w.volume_buttons === false ? "" : square("volume-minus")}${slider(level, accent)}${w.volume_buttons === false ? "" : square("volume-plus")}${w.show_level === false ? "" : `<b class="level">${level} %</b>`}</div>`, `${asleep ? "opacity:.25" : dim};${sized}`, "ctl");
    }
    case "src_keyboard":
      return card(`<div class="transport"><span class="chip srckb">${icon("keyboard")} ${esc(w.name || "Clavier de la Shield")}</span></div>`, `${dim};${sized}`, "ctl");
    case "src_player": {
      const playing = s === "playing" || s === "paused";
      const url = playing && a.entity_picture;
      const title = playing ? a.media_title || a.app_name || name : name;
      const under = playing ? [a.media_artist, a.media_title ? a.app_name : null].filter(Boolean).join(" · ") : available ? "Aucune lecture en cours" : "Indisponible";
      let position = a.media_position;
      if (s === "playing" && a.media_position_updated_at) position += (Date.now() - Date.parse(a.media_position_updated_at)) / 1000;
      const done = playing && a.media_duration && position !== undefined ? Math.min(100, Math.max(0, (position / a.media_duration) * 100)) : null;
      const can = a.supported_features || 0;
      const keys = `${can & 16 ? square("skip-previous") : ""}${can & (16384 | 1) ? `<span class="square big">${icon(s === "playing" ? "pause" : "play")}</span>` : ""}${can & 32 ? square("skip-next") : ""}`;
      return card(`${w.art === false || !url ? "" : `<div class="art"><img src="${esc(url)}" alt=""></div>`}<div class="center"><b>${esc(title)}</b><small>${esc(under)}</small></div>${
        done === null ? "" : `<div class="progress"><i style="width:${done}%;background:${accent}"></i></div>`}${playing ? `<div class="transport">${keys}</div>` : ""}`, `${dim};${sized}`, "media ctl");
    }
    case "src_nav":
    case "remote": {
      const key = (cls, name_) => `<span class="${cls}">${icon(name_)}</span>`;
      const nav = w.remote_nav || "arrows";
      const top = nav === "arrows" ? `<div class="dpad">${key("up", "chevron-up")}${key("left", "chevron-left")}${key("ok", "circle-medium")}${key("right", "chevron-right")}${key("down", "chevron-down")}</div>`
        : nav === "pad" ? `<div class="touchpad">${icon("gesture-swipe")}</div>` : "";
      const keys = REMOTE_KEYS.filter(([command]) => (w.remote_keys || REMOTE_DEFAULT).includes(command));
      return card(`${top}${keys.length ? `<div class="transport keys">${keys.map(([, i]) => square(i)).join("")}</div>` : ""}`, `${dim};${sized}`, "ctl");
    }
    case "app":
      return card(`<span style="color:var(--icoidle,inherit)">${icon(w.icon || "apps")}</span><b>${esc(w.name || "Application")}</b>`, dim, "tile");
    case "source": {
      const current = a.source ?? s;
      const active = Boolean(w.source) && current === w.source;
      const glyph_ = w.icon ? `<span style="color:${active ? "var(--ico,#fff)" : "var(--icoidle,inherit)"}">${icon(w.icon)}</span>` : "";
      return card(`${glyph_}<b>${esc(w.name || w.source || "Source")}</b>`, `${dim};${active ? `background:${rgba(w.color || "#4caf50", 0.45)}` : ""}`, "tile");
    }
    default:
      return "";
  }
}

/** Conditions d'affichage : le ET passe avant le OU. Dashboard.kt fait le même calcul. */
export function visible(w, hass) {
  const first = w.visible;
  if (!first?.entity) return true;
  let some = false, all = true;
  for (const [i, rule] of [first, ...(first.more || [])].entries()) {
    if (i && rule.or) { some ||= all; all = true; }
    all &&= (hass.states[rule.entity]?.state === (rule.state || "on")) !== Boolean(rule.invert);
  }
  return some || all;
}

// couleurs par élément, transmises à la feuille de style
const VARS = { slider_color: "--slider", track_color: "--track", button_color: "--btn", button_text_color: "--btntext", active_color: "--active", icon_color: "--ico", icon_idle_color: "--icoidle", icon_bg: "--icobg" };
const elementVars = (source) => Object.entries(VARS).filter(([key]) => source[key]).map(([key, name]) => `${name}:${source[key]}`);

const ANCHOR_X = ["left:14px", "left:50%", "right:14px"];
const ANCHOR_Y = ["top:12px", "top:50%", "bottom:12px"];
const anchored = (spec, x, y) => {
  const ax = spec.x ?? x, ay = spec.y ?? y;
  return `position:absolute;${ANCHOR_X[ax]};${ANCHOR_Y[ay]};transform:translate(${ax === 1 ? "-50%" : "0px"},${ay === 1 ? "-50%" : "0px"}) translate(${spec.dx || 0}px,${spec.dy || 0}px)`;
};
const textCss = (spec = {}, size) => `font-size:${spec.size || size}px;font-weight:${spec.weight || 400};${spec.color ? `color:${spec.color};` : ""}`;

/** Carte composée : icône et textes posés où on veut. */
function composed(w, ctx) {
  const look = w.look || {};
  const state = ctx.hass.states[w.entity];
  const a = state?.attributes || {};
  const on = w.type === "source" ? Boolean(w.source) && (a.source ?? state?.state) === w.source : ["on", "open", "playing"].includes(state?.state);
  const name = w.name || (w.type === "source" ? w.source || "Source" : a.friendly_name || w.entity || (w.type === "app" ? "Application" : ""));
  const second = w.type === "sensor" ? `${state?.state ?? "—"} ${a.unit_of_measurement || ""}`.trim()
    : w.type === "source" ? w.secondary || "" : w.secondary || (state ? (on ? "Activé" : "Désactivé") : "");
  const fallback = { toggle: "power", source: "video-input-hdmi", app: "apps", shortcut: "home", scene: "palette", sensor: "gauge", plug: "power-plug" };
  const i = look.icon || {};
  const size = i.size || 40;
  // une règle d'état vraie passe devant les réglages de la carte
  const color = (w.icon_always && w.icon_color) || (on ? i.on_color || "#fff" : i.color || "inherit");
  const halo = (w.icon_always && w.icon_bg) || { soft: "#ffffff1f", solid: "#00000055" }[i.halo] || "transparent";
  const box = i.halo && i.halo !== "none" ? Math.round(size * 1.5) : size;
  const active = look.active || {};
  const bg = on && (active.bg || w.type === "source") ? `background:${rgba(active.bg || w.color || "#4caf50", (active.bg_opacity ?? 45) / 100)};` : "";
  const ink = on && active.text ? `color:${active.text};` : "";
  const bold = on && active.bold ? "font-weight:700;" : "";
  const line = (part, spec, text, fallbackSize, y) => `<span class="c-${part}" style="${anchored(spec || {}, 1, y)};white-space:nowrap;${textCss(spec, fallbackSize)}${ink}${bold}">${esc(text)}</span>`;
  return `<div class="card composed" style="${bg}">${i.hide ? "" : `<span class="c-icon" style="${anchored(i, 1, 1)};display:flex;align-items:center;justify-content:center;width:${box}px;height:${box}px;border-radius:50%;background:${halo};color:${color};--mdc-icon-size:${size}px">${icon(w.icon || fallback[w.type])}</span>`}${
    w.hide_primary ? "" : line("primary", look.primary, name, 15, 2)}${w.hide_secondary || !second ? "" : line("secondary", look.secondary, second, 12, 2)}</div>`;
}

/** Réglages par élément d'une carte ordinaire, limités à ce widget. */
function lookCSS(w) {
  const look = w.look;
  if (!look) return "";
  const it = `.screen .it[data-id="${w.id}"]`;
  const out = [];
  const i = look.icon || {};
  const icons = (tail) => [".bubble", ".tile>span"].map((s) => `${it} ${s}${tail}`).join(",");
  if (i.size) out.push(`${icons("")}{--mdc-icon-size:${i.size}px}`, `${it} .bubble{width:${Math.round(i.size * 1.8)}px;height:${Math.round(i.size * 1.8)}px}`);
  if (i.color && !(w.icon_always && w.icon_color)) out.push(`${icons("")}{color:${i.color}!important}`);
  if (i.halo && !(w.icon_always && w.icon_bg)) out.push(`${it} .bubble{background:${{ none: "transparent", soft: "#ffffff1f", solid: "#00000055" }[i.halo]}!important}`);
  if (i.hide) out.push(`${icons("")}{display:none}`);
  for (const [part, tag] of [["primary", "b"], ["secondary", "small"]]) {
    const t = look[part] || {};
    const css = [t.size && `font-size:${t.size}px`, t.weight && `font-weight:${t.weight}`, t.color && `color:${t.color}`].filter(Boolean).join(";");
    if (css) out.push(`${it} .labels ${tag},${it} .tile>${tag}{${css}}`);
  }
  const b = look.button || {};
  if (b.style || b.shape || b.color) {
    const keys = [".square", ".buttons>span", ".btns>span", ".step", ".dpad>span"].map((s) => `${it} ${s}`).join(",");
    const tint = b.color || "#ffffff";
    const paint = {
      filled: b.color && `background:${tint};color:#10131a`, tonal: `background:${rgba(tint, 0.18)};color:${tint}`,
      outline: `background:transparent;box-shadow:inset 0 0 0 2px ${tint};color:${tint}`, ghost: `background:transparent;color:${tint}`,
    }[b.style || "filled"];
    const shape = b.shape && `border-radius:${{ square: "4px", round: "14px", circle: "99px" }[b.shape]}`;
    out.push(`${keys}{${[paint, shape].filter(Boolean).join(";")}}`);
  }
  return out.length ? `<style>${out.join("")}</style>` : "";
}

function widget(source, ctx) {
  // les modèles sont remplacés par leur résultat avant le dessin
  const written = TEMPLATE_TYPES.includes(source.type) && ctx.text
    ? { ...source, name: ctx.text(source.name), secondary: ctx.text(source.secondary), text: ctx.text(source.text) }
    : source;
  // apparence selon l'état ; l'éditeur peut forcer une règle pour la montrer
  const w = ruled(written, ctx.force?.id === source.id ? ctx.force.index : activeRule(source, ctx.hass.states));
  let inner =
    w.type === "group"
      ? `<div class="gcard ${w.background === false ? "" : "card inbg"}" data-group="${esc(w.id)}">${w.name ? `<div class="gtitle">${esc(w.name)}</div>` : ""}${groupBody(w, ctx)}</div>`
      : w.look?.composed && COMPOSABLE.includes(w.type) ? composed(w, ctx) : content(w, ctx) + lookCSS(w);
  if (w.swap) inner = inner.replace(/(<div class="labels"><b>)([^<]*)(<\/b><small[^>]*>)([^<]*)(<\/small>)/g, "$1$4$3$2$5");
  if (w.state_text) inner = inner.replace(/(<div class="labels"><b>[^<]*<\/b>)(<small[^>]*>[^<]*<\/small>)?/, (_, head) => `${head}<small>${esc(w.state_text)}</small>`);
  const span = w.span ?? 12;
  const width = span ? `width:calc((100% + var(--gap, 9px)) * ${span / 12} - var(--gap, 9px))` : "";
  const cls = `it ${w.id === ctx.selected ? "cur" : ""} ${visible(w, ctx.hass) ? "" : "faded"} ${w.icon_always ? "ico-on" : ""} ${w.anim && w.anim !== "none" ? `anim-${w.anim}` : ""}`;
  // apparence propre au widget
  const look = [];
  const theme = ctx.theme;
  if (w.card_color || w.card_opacity !== undefined) look.push(`--card:${rgba(w.card_color || theme.card_color || "#0e0816", (w.card_opacity ?? theme.card ?? 45) / 100)}`);
  if (w.text_color && w.type !== "banner") look.push(`color:${w.text_color}`);
  if (w.radius !== undefined) look.push(`--rad:${w.radius}px`);
  if (w.border_color) look.push(`--line:1px solid ${w.border_color}`);
  look.push(...elementVars(w));
  const pic = w.card_image || (ctx.nested ? "" : theme.card_image);
  const pict = w.card_image ? w : theme;
  const pictUrl = pic && w.type !== "banner" ? ctx.image(pic) : "";
  if (pictUrl) {
    const sizes = { cover: "cover", contain: "contain", fill: "100% 100%", none: "auto" };
    look.push(`--cimg:url('${pictUrl}')`, `--csize:${sizes[pict.card_image_fit] || "cover"}`, `--cpos:${pict.card_image_x ?? 50}% ${pict.card_image_y ?? 50}%`,
      `--czoom:${(pict.card_image_zoom ?? 100) / 100}`, `--cop:${(pict.card_image_opacity ?? 100) / 100}`, `--cshade:${(pict.card_image_shade ?? 0) / 100}`);
  }
  if (w.margin_top) look.push(`margin-top:${w.margin_top}px`);
  if (w.margin_bottom) look.push(`margin-bottom:${w.margin_bottom}px`);
  const own = w.card_color || w.card_opacity !== undefined ? "own" : "";
  const side = w.card_side || theme.card_side;
  const textAlign = w.text_align && w.text_align !== "auto" && w.type !== "banner" && !["time", "date", "calendar", "agenda"].includes(w.type) ? `ta-${w.text_align}` : "";
  // « principal » désigne le texte du nom, même quand l'inversion l'affiche en petit
  const hide = [w.swap ? (w.hide_secondary ? "hbig" : "") : (w.hide_primary ? "hbig" : ""), w.swap ? (w.hide_primary ? "hsmall" : "") : (w.hide_secondary ? "hsmall" : "")].join(" ");
  return `<div class="${cls} ${pictUrl ? "cimg" : ""} ${textAlign} ${hide} ${w.text_valign === "top" || w.text_valign === "bottom" ? `tv-${w.text_valign}` : ""} ${own} ${side === "left" || side === "right" ? `side-${side}` : ""}" data-id="${esc(w.id)}" style="${[width, ...look].join(";")}">${inner}</div>`;
}

export function background(style, image) {
  if (style.bg === "custom") return `linear-gradient(160deg,${style.bg_color || "#1b1030"},${style.bg_color2 || style.bg_color || "#1b1030"})`;
  if (style.bg === "halo") {
    const v = { ...HALO, ...style };
    const spot = (side, x) => `radial-gradient(circle ${v[`halo_${side}_size`]}cqw at ${x}% ${v[`halo_${side}_y`]}%,${rgba(v[`halo_${side}`], v[`halo_${side}_power`] / 100)},transparent 70%)`;
    return [spot("right", 100), spot("left", 0), v.halo_base].join(",");
  }
  if (style.bg === "image") {
    const url = image(style.image);
    if (url) return `linear-gradient(#0007,#0007),url(${url}) center/cover`;
  }
  const [, base, spots] = BACKGROUNDS[style.bg] || BACKGROUNDS.aubergine;
  return [...spots.map(([x, y, r, c]) => `radial-gradient(circle ${r * 100}cqw at ${x * 100}% ${y * 100}%,${c},transparent 70%)`).reverse(), base].join(",");
}

/** Cartes d'une page ou d'un popup en placement libre ; le widget remplit sa case. */
/* Téléphone sans disposition propre : l'écran entier de la tablette verticale, réduit d'un bloc. */
const shrunk = (page, ctx) => ctx.format === "phone" && page.free && !page.layout?.phone;

/** Cartes d'un groupe : à la suite, ou posées librement sur leur propre grille. */
function groupBody(w, ctx) {
  const items = w.items || [];
  const inside = { ...ctx, nested: true };
  const empty = '<div class="empty">Glisse des widgets ici</div>';
  if (!w.free) return `<div class="flow" data-zone="${esc(w.id)}" style="--gap:${w.gap ?? (w.background === false ? 9 : 4)}px">${items.map((x) => widget(x, inside)).join("") || empty}</div>`;
  return `<div class="gfree" data-zone="${esc(w.id)}">${boardHTML({ cols: [items], layout: w.layout }, inside, items.length ? 0 : 10, "board gboard")}${items.length ? "" : empty}</div>`;
}

function boardHTML(page, ctx, least, cls = "board") {
  const places = resolve(page, ctx.format || "landscape");
  const rows = [...places.values()].reduce((m, p) => Math.max(m, p[1] + p[3]), least);
  // l'ordre du document fait la profondeur
  return `<div class="${cls}" style="height:${rows * ROW}px">${page.cols.flat().sort((a, b) => (a.layer || 0) - (b.layer || 0)).map((w) => {
    const [x, y, cw, ch] = places.get(w.id);
    const handle = w.id === ctx.selected ? `<span class="grip" data-grip="${esc(w.id)}" title="Redimensionner"></span>` : "";
    return `<div class="cell" data-cell="${esc(w.id)}" style="left:${(x / COLS) * 100}%;top:${y * ROW}px;width:${(cw / COLS) * 100}%;height:${ch * ROW}px">${widget({ ...w, span: 12, margin_top: 0, margin_bottom: 0 }, ctx)}${handle}</div>`;
  }).join("")}</div>`;
}

/** Popup dessiné par-dessus la page : mêmes règles de taille que l'application. */
function popupHTML(popup, width, ctx) {
  const count = popup.cols.length;
  const position = popup.position || "bottom";
  const size = position === "full" ? width : Math.min(width - 32, count * 380 + (count - 1) * 14 + 32);
  const style = ctx.theme;
  const fill = popup.bg || (style.bg === "custom" && style.bg_color) || (style.bg === "halo" && style.halo_base) || "#181224";
  const [refW, refH] = ctx.ref || [800, 1280];
  const squash = Math.min(1, (refH / refW) / (ctx.tall / width));
  const rect = popupRect(popup, ctx.format || "landscape", squash);
  const veil = popup.veil ?? (popup.dim === false ? 0 : 60);
  const look = [`background:${rgba(fill, (popup.bg_opacity ?? 95) / 100)}`, `padding:${popup.padding ?? 16}px`];
  if (rect) look.push(`position:absolute;left:${rect[0]}%;top:${rect[1]}%;width:${rect[2]}%;height:${rect[3]}%;max-height:none`);
  else look.push(`width:${size}px`);
  if (popup.radius !== undefined) look.push(`border-radius:${popup.radius}px`);
  if (popup.border) look.push(`border:1px solid ${popup.border}`);
  const pic = popup.card_image ? ctx.image(popup.card_image) : "";
  if (pic) {
    const sizes = { cover: "cover", contain: "contain", fill: "100% 100%", none: "auto" };
    look.push(`--cimg:url('${pic}')`, `--csize:${sizes[popup.card_image_fit] || "cover"}`, `--cpos:${popup.card_image_x ?? 50}% ${popup.card_image_y ?? 50}%`,
      `--czoom:${(popup.card_image_zoom ?? 100) / 100}`, `--cop:${(popup.card_image_opacity ?? 100) / 100}`, `--cshade:${(popup.card_image_shade ?? 0) / 100}`);
  }
  const title = popup.hide_title ? "" : `${icon(popup.icon || "dock-window")}<b style="${popup.title_size ? `font-size:${popup.title_size}px;` : ""}${popup.title_color ? `color:${popup.title_color}` : ""}">${esc(popup.name)}</b>`;
  const cross = popup.hide_close ? "" : `<span class="x">${icon("close")}</span>`;
  const inside = popup.free ? boardHTML(popup, ctx, popup.cols.flat().length ? 0 : 20) : "";
  const body = popup.free
    ? `<div class="pfree">${inside}</div>`
    : `<div class="pcols">${popup.cols.map((col, c) => `<div class="col"><div class="flow" data-zone="c${c}">${col.map((w) => widget(w, ctx)).join("") || '<div class="empty">Glisse des widgets ici</div>'}</div></div>`).join("")}</div>`;
  // poignées de l'éditeur : déplacer par la barre du haut, redimensionner par le coin
  return `<div class="veil ${rect ? "custom" : position}" style="background:rgba(0,0,0,${veil / 100})">
    <div class="popup ${pic ? "pimg" : ""}" style="${look.join(";")}">
      <span class="pmove" data-pwin="move" title="Déplacer le popup">${icon("cursor-move")}</span>
      ${title || cross ? `<div class="phead" data-pwin="move">${title || "<b></b>"}${cross}</div>` : ""}
      ${body}
      <span class="pgrip" data-pwin="size" title="Redimensionner le popup"></span>
    </div></div>`;
}

export function screenHTML(profile, pageIndex, hass, selected, [, width, height], assets, popup) {
  const page = profile.pages[pageIndex];
  const style = profile.style || {};
  const accent = style.accent || "#2196f3";
  // téléphone en verticale réduite : tout l'écran est dessiné à la largeur de la tablette, dock compris
  const device = { format: assets?.format, ref: assets?.ref };
  const scale = shrunk(popup || page, device) ? Math.min(1, width / (device.ref?.[0] || 800)) : 1;
  const zoom = (style.size || 100) / 100 * scale;
  const mode = style.nav || "bottom";
  const inner = width / zoom;
  const tall = height / zoom;
  const count = page.cols.length;
  const max = page.maxWidth ?? 600;
  const edge = page.margin ?? 22;
  const left = mode === "left" ? 88 : edge;
  const free = inner - left - edge - 22 * (count - 1);
  // largeur propre à chaque colonne, en proportion d'une colonne normale (la largeur max vaut pour celle-ci)
  const weights = page.cols.map((_, i) => page.widths?.[i] || 1);
  const total = weights.reduce((a, b) => a + b, 0);
  const unit = max > 0 ? Math.min(free / total, max) : free / total;
  const align = page.align || "center";
  const spread = align === "spread" ? (free - unit * total) / (count + 1) : 0;
  const ctx = { hass, accent, selected, theme: style, zoom, tall, ...assets };

  const shown = profile.pages.filter((p) => p.nav !== false);
  const docked = (profile.popups || []).filter((p) => p.dock);
  let nav = "";
  if (mode === "none") {
    if (pageIndex) nav = `<span class="home" data-goto="0">${icon("home")}</span>`;
  } else {
    nav = `<nav class="${mode}">${(shown.length ? shown : [profile.pages[0]]).map((p) => `<span class="${p === page ? "on" : ""}" data-goto="${profile.pages.indexOf(p)}" title="${esc(p.name)}" style="${p === page ? `background:${rgba(accent, 0.4)}` : ""}">${icon(p.icon || "home")}</span>`).join("")}${docked.map((p) => `<span data-gopopup="${esc(p.id)}" title="${esc(p.name)}">${icon(p.icon || "dock-window")}</span>`).join("")}</nav>`;
  }

  const top = mode === "top" ? 92 : 20;
  const bottom = mode === "bottom" ? 100 : 40;
  let body = `<div class="cols" style="padding:0 ${edge}px 0 ${left}px;justify-content:${align === "start" ? "flex-start" : "center"}">${page.cols
    .map((col, c) => `<div class="col" style="width:${unit * weights[c]}px;margin-left:${(c ? 22 : 0) + spread}px"><div class="flow" data-zone="c${c}" style="padding-top:${top}px;padding-bottom:${bottom}px">${col.map((w) => widget(w, ctx)).join("")}</div></div>`)
    .join("")}</div>`;
  if (page.free) {
    // placement libre : chaque carte à sa position ; le widget remplit sa case, sans largeur ni marges propres
    body = `<div class="cols" style="padding:0 ${edge}px 0 ${left}px"><div class="freeform" style="padding:${top}px 0 ${bottom}px">${boardHTML(page, ctx, 0)}</div></div>`;
  }

  return `<div class="screen" style="width:${width}px;height:${height}px">
    <div class="zoom" style="zoom:${zoom};width:${inner}px;height:${tall}px;--card:${rgba(style.card_color || "#0e0816", (style.card ?? 45) / 100)};--rad:${style.radius ?? 20}px;color:${style.text_color || "#fff"};--line:${style.border_color ? `1px solid ${style.border_color}` : "0 none"};${elementVars(style).join(";")}">
    <div class="back" style="background:${background(style, assets.image)}"></div>
    ${body}${nav}${popup ? popupHTML(popup, inner, ctx) : ""}</div></div>`;
}

export const PREVIEW_CSS = `
.screen{position:relative;overflow:hidden;color:#fff;font:15px/1.3 Roboto,system-ui,sans-serif;user-select:none;--mdc-icon-size:22px}
.screen .zoom{position:relative;container-type:size}
.screen .back{position:absolute;inset:0}
.screen ha-icon{display:flex}
.screen .iicon{width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);object-fit:contain}
.screen .cols{position:absolute;inset:0;display:flex;box-sizing:border-box}
.screen .it.cimg>.card{position:relative;overflow:hidden;isolation:isolate}
.screen .it.cimg>.card::before,.screen .it.cimg>.card::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none}
.screen .it.cimg>.card::before{background:var(--cimg) var(--cpos)/var(--csize) no-repeat;opacity:var(--cop);transform:scale(var(--czoom));transform-origin:var(--cpos)}
.screen .it.cimg>.card::after{background:rgba(0,0,0,var(--cshade))}
.screen .col{flex:none;overflow-y:auto;scrollbar-width:none;outline:1px dashed #ffffff30;outline-offset:-6px;border-radius:14px}
.screen .col>.flow{min-height:100%;box-sizing:border-box;padding-top:20px}
.screen .freeform{width:100%;height:100%;overflow-y:auto;scrollbar-width:none;box-sizing:border-box}
.screen .board{position:relative;min-height:100%;isolation:isolate}
.screen .cell{position:absolute;box-sizing:border-box;padding:4.5px}
.screen .cell>.it{width:100%!important;height:100%;margin:0!important;display:flex;flex-direction:column}
.screen .cell>.it>*{flex:1 1 auto;min-height:0}
.screen .cell>.it>.card{display:flex;flex-direction:column;justify-content:center;overflow:hidden}
.screen .cell>.it>.card>*{flex-shrink:0}
.screen .cell>.it>.pill{box-sizing:border-box;justify-content:center}
.screen .cell .camera{aspect-ratio:auto;height:100%}
.screen .cell.moving{z-index:5;opacity:.9}
.screen .cell.bad>.it{outline:3px solid #ff5b5b}
.screen .gfree{position:relative;margin:-4.5px}
.screen .board.gboard{min-height:0}
.screen .gfree>.empty{position:absolute;inset:4.5px;display:flex;align-items:center;justify-content:center;pointer-events:none}
.screen .cell>.it>.card.gcard{justify-content:flex-start}
.screen .grip{position:absolute;right:0;bottom:0;width:22px;height:22px;border-radius:50%;background:#fff;border:5px solid #4aa8ff;box-sizing:border-box;cursor:nwse-resize;touch-action:none;z-index:6}
.screen .flow{display:flex;flex-wrap:wrap;gap:var(--gap,9px);align-content:flex-start;align-items:flex-start}
.screen .it{position:relative;min-width:0;cursor:grab;touch-action:none;border-radius:var(--rad)}
.screen .it.cur{outline:3px solid #fff;outline-offset:1px}
.screen .it.faded{opacity:.4}
.screen .insb{box-shadow:-5px 0 0 #fff,0 -5px 0 #fff}
.screen .insa{box-shadow:5px 0 0 #fff,0 5px 0 #fff}
.screen .pill>span{color:var(--icoidle,inherit)}
.screen .zone-on{background:#ffffff14;border-radius:14px}
.screen .card{position:relative;overflow:hidden;border:var(--line);background:var(--card);border-radius:var(--rad);padding:8px 10px;box-sizing:border-box;width:100%;box-shadow:none}
.screen .it.ico-on .bubble,.screen .it.ico-on .pill>span,.screen .it.ico-on .title>ha-icon,.screen .it.ico-on .tile>span{color:var(--ico)!important}
.screen .it.ico-on .bubble{background:var(--icobg,#ffffff14)!important}
.screen .it.anim-pulse .bubble,.screen .it.anim-pulse .pill>span,.screen .it.anim-pulse .title>ha-icon,.screen .it.anim-pulse .tile>span{animation:tpulse .9s ease-in-out infinite alternate}
.screen .it.anim-spin .bubble>ha-icon,.screen .it.anim-spin .pill>span,.screen .it.anim-spin .title>ha-icon,.screen .it.anim-spin .tile>span{animation:tspin 2s linear infinite}
@keyframes tpulse{to{opacity:.3}}@keyframes tspin{to{transform:rotate(360deg)}}
.screen .inbg{padding:6px}.screen .inbg .card{background:none}
.screen .gtitle{font-size:14px;font-weight:700;padding:4px 4px 8px}
.screen .empty{width:100%;padding:14px;text-align:center;opacity:.6;font-size:13px}
.screen .head{position:relative;display:flex;align-items:center;min-height:46px}
.screen .kid{margin-left:14px;margin-top:4px}
.screen .bubble{color:var(--icoidle,inherit);flex:none;width:40px;height:40px;border-radius:50%;background:var(--icobg,#ffffff14);display:flex;align-items:center;justify-content:center}
.screen .bubble.big{width:58px;height:58px;--mdc-icon-size:32px}
.screen .labels{flex:1 1 0;min-width:0;margin-left:12px}
.screen .labels b,.screen .labels small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.screen .it.ta-center .labels{text-align:center}.screen .it.ta-right .labels{text-align:right}.screen .it.ta-left .labels{text-align:left}
.screen .it.ta-left .tile{align-items:flex-start;text-align:left}.screen .it.ta-right .tile{align-items:flex-end;text-align:right}.screen .it.ta-center .tile{align-items:center;text-align:center}
.screen .it.tv-top .tile{justify-content:flex-start}.screen .it.tv-bottom .tile{justify-content:flex-end}
.screen .it.hbig .labels b,.screen .it.hbig .tile>b{display:none}.screen .it.hsmall .labels small,.screen .it.hsmall .tile>small{display:none}
.screen small{font-size:13px;opacity:.8}
.screen .it.own>.card,.screen .it.own>.pill{background:var(--card)}
.screen .it.side-left>.card,.screen .it.side-left>.pill{background:linear-gradient(90deg,var(--card) 35%,transparent)}
.screen .it.side-right>.card,.screen .it.side-right>.pill{background:linear-gradient(270deg,var(--card) 35%,transparent)}
.screen .drawer{margin-top:6px;border-radius:14px;padding:2px 6px}
.screen .lock{position:absolute;right:4px;top:4px;opacity:.55;--mdc-icon-size:14px}
.screen .slider{flex:1.1 1 0;position:relative;height:38px;margin-left:10px;border-radius:12px;overflow:hidden;background:var(--track,#ffffff22)}
.screen .slider i{position:absolute;left:0;top:0;bottom:0}
.screen .slider span{position:absolute;top:28%;bottom:28%;width:4px;margin-left:-2px;border-radius:2px;background:#fff}
.screen .buttons{display:flex;gap:6px;padding:8px 3px 0}
.screen .chips{display:flex;flex-wrap:wrap;gap:6px;padding:4px 0}
.screen .chip{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--btn,#ffffff22);color:var(--btntext,inherit);border-radius:99px;padding:10px 16px;font-size:14px;font-weight:700;--mdc-icon-size:18px}
.screen .buttons .chip{flex:1;padding:10px 4px}
.screen .target{width:64px;text-align:center;font-size:18px;font-weight:700}
.screen .square{flex:none;width:40px;height:40px;margin-left:8px;border-radius:12px;background:var(--btn,#ffffff22);color:var(--btntext,inherit);display:flex;align-items:center;justify-content:center}
.screen .square.big{width:62px;height:62px;border-radius:50%;--mdc-icon-size:32px}
.screen .title{display:flex;align-items:center;gap:12px;padding:10px 8px 4px}
.screen .title b{font-size:16px;white-space:nowrap}
.screen .title hr{flex:1;height:5px;border:0;margin:0;border-radius:4px;background:#00000066}
.screen .banner{display:flex;background:linear-gradient(120deg,#2b2140,#6b3a52)}
.screen .banner img,.screen .room img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.screen .banner .shade{position:absolute;inset:0}
.screen .banner h2{position:relative;margin:4px;padding:4px 12px;border-radius:12px;line-height:1.2;text-shadow:0 2px 12px #000}
.screen .big{font-weight:300;line-height:1.1}.screen .soft{opacity:.75;font-size:13px}
.screen .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-top:6px;text-align:center;font-size:13px}.screen .cal i{font-style:normal;padding:5px 0;border-radius:99px;opacity:.9}.screen .cal .dow{opacity:.55;font-weight:700;font-size:11px}.screen .cal .today{font-weight:700;opacity:1}
.screen .ev{display:flex;gap:10px;padding:4px 0;font-size:13px}.screen .ev b{min-width:84px;font-size:12px}.screen .ev small{display:block;opacity:.65}
.screen .wx{display:flex;align-items:center;gap:10px}.screen .wx ha-icon{--mdc-icon-size:44px;color:#ffc107}.screen .wx b{font-size:26px}.screen .wx small{display:block;opacity:.75}.screen .wx .r{margin-left:auto;text-align:right}
.screen .fc{display:flex;justify-content:space-between;margin-top:10px;text-align:center;font-size:12px}.screen .fc div{display:flex;flex-direction:column;align-items:center;gap:2px}.screen .fc ha-icon{color:#ffc107;--mdc-icon-size:22px}
.screen .btns{display:flex;gap:4px;margin-top:8px}.screen .btns span{flex:1;text-align:center;padding:6px 2px;border-radius:99px;background:rgba(255,255,255,.13);font-size:12px;font-weight:700}.screen .btns span.on{background:rgba(33,150,243,.55)}
.screen .hg{display:block;width:100%}.screen .legend{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font-size:12px;opacity:.85}.screen .legend i{display:inline-block;width:9px;height:9px;border-radius:5px;margin-right:5px}
.screen .srv{display:flex;align-items:center;gap:8px;padding:5px 0;font-size:13px}.screen .srv .labels{flex:1;min-width:0}.screen .srv .labels small{display:block;opacity:.65}
.screen .dot{width:9px;height:9px;border-radius:50%;flex:none;background:#9e9e9e}.screen .sw{display:inline-block;width:36px;height:20px;border-radius:99px;background:#777;position:relative;flex:none}.screen .sw::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff}.screen .sw.on{background:#2196f3}.screen .sw.on::after{left:18px}
.screen .tagp{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,.14);white-space:nowrap}.screen .tagp.good{background:rgba(76,175,80,.25);color:#81c784}.screen .tagp.bad{background:rgba(229,57,53,.25);color:#ef9a9a}
.screen .mg{padding:4px 0}.screen .scn{padding:6px 12px;border-radius:99px;font-size:12px;font-weight:700;text-shadow:0 1px 3px #000}.screen .chips{display:flex;flex-wrap:wrap;gap:6px}
.screen .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(70px,1fr));gap:6px}.screen .tilep{background:rgba(255,255,255,.1);border-radius:8px;padding:6px 8px}.screen .tilep b{display:block;font-size:17px}.screen .tilep small{opacity:.7}
.screen .bars{display:flex;align-items:flex-end;gap:2px;height:46px;margin-top:8px}.screen .bars i{flex:1;background:#2196f3;border-radius:2px 2px 0 0}
.screen .chipsrow{display:flex;flex-wrap:wrap;gap:6px}.screen .chp{padding:5px 12px;border-radius:99px;background:rgba(0,0,0,.35);font-size:12.5px;font-weight:600}.screen .chp.g{color:#81c784}.screen .chp.y{color:#ffd54f}.screen .chp.r{color:#ef9a9a}
.screen .gauge{flex:1;height:6px;border-radius:4px;background:rgba(255,255,255,.14);position:relative}.screen .gauge u{position:absolute;top:0;bottom:0;border-radius:4px;background:#ffb74d}
.screen .gtitle small{float:right;opacity:.65;font-weight:400}
.screen .room{min-height:66px;display:flex;align-items:center}
.screen .room .head{width:100%}
.screen .room img{left:35%;width:65%;opacity:.5;-webkit-mask-image:linear-gradient(90deg,transparent,#000 55%)}
.screen .room.tall{height:150px;flex-direction:column;justify-content:space-between;text-align:center}
.screen .room.tall img{left:0;width:100%;opacity:.3;-webkit-mask-image:none}
.screen .room.tall.lit img{opacity:.9}
.screen .room.tall b,.screen .room.tall small,.screen .room.tall .bubble{position:relative;text-shadow:0 2px 8px #000}
.screen .room.tall b{font-size:19px}
.screen .tile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-height:74px;padding:12px 4px;text-align:center;--mdc-icon-size:26px}
.screen .tile b{font-size:14px}
.screen .pill{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;box-sizing:border-box;background:var(--card);border:var(--line);border-radius:99px;padding:9px 15px;font-weight:700;font-size:13px;white-space:nowrap;--mdc-icon-size:19px}
.screen .notif{display:flex;align-items:center;border-radius:99px;padding-right:16px;background:linear-gradient(90deg,#0b2a22d9,#14523ad9 50%,#0e2a30d9)}
.screen .notif .bubble{color:var(--ico,inherit)}
.screen .badge{border:1px solid #ffffff33;background:#0006;border-radius:12px;padding:5px 9px;font-weight:700}
.screen .spark{position:absolute;left:0;right:0;bottom:0;width:100%;height:75%}
.screen .clock{display:flex;justify-content:space-between;align-items:center;padding:14px 20px}
.screen .time{font-size:46px;font-weight:300;line-height:1.15}
.screen .weather{text-align:center;--mdc-icon-size:44px;color:#ffc107}
.screen .weather div{color:#fff}
.screen .batt{display:flex;align-items:center;gap:10px;padding:5px 4px;font-size:13px}
.screen .batt span{width:130px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.screen .batt i{flex:1;height:8px;border-radius:9px;background:var(--track,#ffffff1a);overflow:hidden}
.screen .batt u{display:block;height:100%}
.screen .batt b{width:44px;text-align:right}
.screen .camera,.screen .map{position:relative;aspect-ratio:16/9;border-radius:var(--rad);overflow:hidden;background:#20262c;display:flex;align-items:center;justify-content:center;--mdc-icon-size:48px}
.screen .map{aspect-ratio:1;margin:4px 0}
.screen .camera img,.screen .map img{width:100%;height:100%;object-fit:cover}
.screen .map img{object-fit:contain}
.screen .tag{position:absolute;left:12px;bottom:10px;background:#000a;border-radius:99px;padding:3px 10px;font-size:12px}
.screen .scene{position:relative;display:flex;align-items:center;gap:10px;min-height:56px;padding:0 8px;border-radius:99px}
.screen .scene .bubble{background:var(--icobg,#0004);color:var(--ico,#64b5f6)}
.screen .scene b{font-size:13px}
.screen .fanrow{display:flex;align-items:center;gap:8px;padding-top:8px}
.screen .fanrow .square{margin-left:0}
.screen .touchpad{height:calc(190px * var(--k,1));margin:6px auto;max-width:calc(280px * var(--k,1));border-radius:22px;background:var(--btn,#ffffff12);color:var(--btntext,inherit);display:flex;align-items:center;justify-content:center;opacity:.9}
.screen .keys{flex-wrap:wrap}
.screen .level{min-width:44px;text-align:right;font-size:13px}
.screen .touchpad{max-width:none!important;width:100%}
.screen .cell>.it>.card>.touchpad{flex:1 1 auto;max-height:none;height:auto;min-height:60px}
.screen .srckb{display:flex;align-items:center;justify-content:center;gap:10px;flex:1;min-height:48px;font-size:15px;font-weight:600}
.screen .progress{height:6px;border-radius:3px;background:var(--track,#ffffff22);margin-top:10px;overflow:hidden}
.screen .progress i{display:block;height:100%}
.screen .card.composed{position:relative;min-height:96px;height:100%;padding:0;--mdc-icon-size:40px}
.screen .touchpad,.screen .dpad{width:100%}
.screen .fanrow .slider{margin-left:0}
.screen .grow{flex:1}
.screen .media{padding:16px}
.screen .art{aspect-ratio:1;max-width:230px;margin:0 auto 12px;border-radius:18px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#5b3a8a,#c2486a);--mdc-icon-size:80px}
.screen .art img{width:100%;height:100%;object-fit:cover}
.screen .center{text-align:center}.screen .center b,.screen .center small{display:block}
.screen .transport{display:flex;justify-content:center;align-items:center;gap:6px;padding:10px 0 0}
.screen .dpad{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,76px);gap:6px;max-width:250px;margin:6px auto;--mdc-icon-size:34px}
.screen .dpad span{background:var(--btn,#ffffff12);color:var(--btntext,inherit);border-radius:20px;display:flex;align-items:center;justify-content:center}
.screen .up{grid-area:1/2}.screen .left{grid-area:2/1}.screen .ok{grid-area:2/2}.screen .right{grid-area:2/3}.screen .down{grid-area:3/2}
.screen .veil{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2}
.screen .veil.bottom{align-items:flex-end}.screen .veil.right{justify-content:flex-end;align-items:stretch}
.screen .popup{display:flex;flex-direction:column;gap:12px;box-sizing:border-box;max-height:90%;padding:16px;border-radius:28px;border:var(--line)}
.screen .veil.bottom .popup{border-radius:28px 28px 0 0}
.screen .veil.right .popup{max-height:none;border-radius:28px 0 0 28px}
.screen .veil.full .popup{height:100%;max-height:none;border-radius:0}
.screen .popup{position:relative}
.screen .popup.pimg{isolation:isolate}
.screen .popup.pimg::before,.screen .popup.pimg::after{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none}
.screen .popup.pimg::before{background:var(--cimg) var(--cpos)/var(--csize) no-repeat;opacity:var(--cop);clip-path:inset(0 round 28px)}
.screen .popup.pimg::after{background:rgba(0,0,0,var(--cshade))}
.screen .veil.custom{display:block}
.screen .pfree{flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-width:none;margin:0 -4.5px}
.screen .pmove,.screen .pgrip{position:absolute;z-index:6;touch-action:none;background:#fff;border:4px solid #4aa8ff;box-sizing:border-box;border-radius:50%}
.screen .pmove{left:-4px;top:-4px;width:28px;height:28px;cursor:move;color:#1b6fc0;display:flex;align-items:center;justify-content:center;--mdc-icon-size:16px}
.screen .pgrip{right:-4px;bottom:-4px;width:24px;height:24px;cursor:nwse-resize}
.screen .phead{display:flex;align-items:center;gap:12px;font-size:17px;cursor:move;touch-action:none}
.screen .phead b{flex:1}
.screen .phead .x{width:40px;height:40px;border-radius:50%;background:#ffffff14;display:flex;align-items:center;justify-content:center}
.screen .pcols{display:flex;gap:14px;align-items:flex-start;min-height:0;overflow-y:auto;scrollbar-width:none}
.screen .pcols .col{flex:1 1 0;min-width:0;overflow:visible}
.screen .pcols .col>.flow{min-height:120px;padding:0}
.screen nav{position:absolute;display:flex;padding:7px;border-radius:99px;background:#140c1eee;border:1px solid #ffffff22;--mdc-icon-size:26px}
.screen nav.bottom{left:50%;transform:translateX(-50%);bottom:14px}
.screen nav.top{left:50%;transform:translateX(-50%);top:14px}
.screen nav.left{left:14px;top:50%;transform:translateY(-50%);flex-direction:column}
.screen nav span,.screen .home{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#ffffffb0;cursor:pointer}
.screen nav span.on{color:#fff}
.screen .home{position:absolute;left:14px;bottom:14px;background:#1a1224ee;color:#fff;--mdc-icon-size:26px}
.screen .ctl .chip{padding:calc(7px * var(--k)) calc(12px * var(--k));font-size:calc(13px * var(--k));--mdc-icon-size:calc(16px * var(--k))}
.screen .ctl .buttons .chip{padding:calc(7px * var(--k)) 4px}
.screen .ctl .square,.screen .ctl .step{flex:none;width:calc(32px * var(--k));height:calc(32px * var(--k));--mdc-icon-size:calc(18px * var(--k))}
.screen .ctl .square.big{width:calc(52px * var(--k));height:calc(52px * var(--k));--mdc-icon-size:calc(28px * var(--k))}
.screen .ctl .step{margin-left:8px;border-radius:50%;background:var(--btn,#ffffff22);color:var(--btntext,inherit);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:calc(16px * var(--k))}
.screen .ctl .step + .target{width:52px;font-size:16px;margin-left:0}
.screen .ctl .dpad{grid-template-rows:repeat(3,calc(60px * var(--k)));max-width:calc(210px * var(--k));--mdc-icon-size:calc(28px * var(--k))}
`;
