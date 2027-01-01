// Import d'une carte Lovelace : son YAML (déjà lu) devient des widgets Dash natifs.
// Ce qui n'a pas d'équivalent est signalé dans `notes`, jamais perdu en silence.
import { COMPOSABLE, TYPES, SPANS } from "./schema.js?v=0.14.0";

const domain = (id) => String(id || "").split(".")[0];
const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const templated = (v) => typeof v === "string" && (v.includes("{{") || v.includes("{%"));
const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;

// noms de couleurs de HA et de CSS
const NAMED = {
  red: "#f44336", pink: "#e91e63", purple: "#926bc7", "deep-purple": "#6e41ab", indigo: "#3f51b5", blue: "#2196f3",
  "light-blue": "#03a9f4", cyan: "#00bcd4", teal: "#009688", green: "#4caf50", "light-green": "#8bc34a", lime: "#cddc39",
  yellow: "#ffeb3b", amber: "#ffc107", orange: "#ff9800", "deep-orange": "#ff6f22", brown: "#795548", grey: "#9e9e9e",
  gray: "#9e9e9e", "blue-grey": "#607d8b", black: "#000000", white: "#ffffff", disabled: "#6f6f6f",
};

/** « #rrggbb » et opacité en % d'une couleur CSS, ou rien. */
function color(value) {
  const v = String(value ?? "").trim().toLowerCase().replace(/\s*!important$/, "");
  if (NAMED[v]) return { hex: NAMED[v], opacity: 100 };
  if (/^#[0-9a-f]{6}$/.test(v)) return { hex: v, opacity: 100 };
  if (/^#[0-9a-f]{3}$/.test(v)) return { hex: `#${[...v.slice(1)].map((c) => c + c).join("")}`, opacity: 100 };
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?\s*\)$/.exec(v);
  if (!m) return null;
  const hex = `#${m.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
  return { hex, opacity: m[4] === undefined ? 100 : Math.round(Math.min(1, Number(m[4])) * 100) };
}

function iconName(value, notes) {
  if (!value) return undefined;
  if (templated(value)) return void notes.push("icône calculée par un modèle : choisis-en une, ou ajoute une règle d'apparence");
  const name = String(value).replace(/^mdi:/, "");
  if (/^(([a-z0-9_-]{1,30}:)?[A-Za-z0-9_-]{1,80}|\/local\/(?!.*\.\.)[^?#\\]{1,200}\.(png|jpe?g|webp|gif|svg))$/i.test(name)) return name;
  notes.push(`icône « ${value} » non reprise`);
}

/** Action Lovelace → action Dash. `undefined` : laisser l'action par défaut du widget. */
function action(source, entity, notes) {
  if (!source || typeof source !== "object") return undefined;
  const kind = source.action;
  if (kind === "none") return { action: "none" };
  if (kind === "toggle" || kind === "more-info") {
    const target = source.entity || source.entity_id;
    return ENTITY.test(target || "") && target !== entity ? { action: kind, entity: target } : { action: kind };
  }
  if (kind === "perform-action" || kind === "call-service") {
    const service = source.perform_action || source.service;
    if (!/^[a-z0-9_]+\.[a-z0-9_]+$/.test(service || "")) return void notes.push("action sans service reconnu");
    const data = { ...(source.data || source.service_data || {}) };
    const target = source.target?.entity_id ?? data.entity_id;
    delete data.entity_id;
    if (["device_id", "area_id", "label_id", "floor_id"].some((k) => source.target?.[k])) notes.push(`${service} : cible par appareil, pièce ou étiquette non reprise (indique des entités)`);
    if (templated(JSON.stringify(data)) || templated(JSON.stringify(target ?? ""))) notes.push(`${service} : un modèle dans les données ne sera pas calculé`);
    const out = { action: "perform-action", service };
    const targets = list(target).filter((t) => ENTITY.test(t));
    if (targets.length) out.target = targets.length === 1 ? targets[0] : targets;
    if (Object.keys(data).length) out.data = data;
    return out;
  }
  notes.push(kind === "navigate" ? `navigation vers « ${source.navigation_path} » : choisis la page Dash dans l'onglet Actions` : `action « ${kind} » non reprise`);
}

function actions(w, card, notes) {
  for (const [from, to] of [["tap_action", "tap_action"], ["hold_action", "hold_action"], ["double_tap_action", "double_tap_action"], ["icon_tap_action", "icon_tap_action"]]) {
    const found = action(card[from], w.entity, notes);
    if (found) w[to] = found;
  }
}

/* ---------- card_mod ---------- */
/** Déclarations CSS avec leur sélecteur ; les accolades mal fermées sont tolérées. */
function declarations(css) {
  const out = [], stack = [];
  for (const [, text, end] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^;{}]*)([;{}]|$)/g)) {
    if (end === "{") { stack.push(text.trim()); continue; }
    const m = /^\s*([-\w]+)\s*:\s*([\s\S]+?)\s*$/.exec(text);
    if (m) out.push([stack.join(" "), m[1].toLowerCase(), m[2].replace(/\s*!important$/, "")]);
    if (end === "}") stack.pop();
  }
  return out;
}

/** La condition d'un {% if %} correspond-elle à « ce widget est actif » ? */
function meansActive(condition, w) {
  let m = /^state_attr\(\s*['"]([\w.]+)['"]\s*,\s*['"]source['"]\s*\)\s*==\s*['"](.*)['"]$/.exec(condition);
  if (m) return w.type === "source" && m[1] === w.entity && m[2] === w.source;
  m = /^(?:is_state\(\s*['"]([\w.]+)['"]\s*,\s*['"](on|open|playing)['"]\s*\)|states\(\s*['"]([\w.]+)['"]\s*\)\s*==\s*['"](on|open|playing)['"])$/.exec(condition);
  return Boolean(m) && w.type !== "source" && (m[1] || m[3]) === w.entity;
}

function cardMod(w, card, look, notes) {
  let css = card.card_mod?.style;
  if (css === undefined) return;
  if (typeof css !== "string") return void notes.push("card_mod : les styles internes (shadow DOM) ne sont pas repris");
  const active = {}, lost = new Set();
  const read = (decls, inActive) => {
    for (const [selector, prop, value] of decls) {
      const onIcon = /icon/i.test(selector);
      const scale = prop === "transform" && /scale\(\s*([\d.]+)/.exec(value);
      const paint = color(value);
      if (scale && onIcon) (look.icon ||= {}).size = Math.max(12, Math.min(200, Math.round(40 * Number(scale[1]))));
      else if (prop === "transform-origin") continue;
      else if (/^--(card-mod-)?icon-color$/.test(prop) || (onIcon && prop === "color")) {
        if (paint) (look.icon ||= {}).color = paint.hex; else lost.add(prop);
      } else if (inActive) {
        if (/^background(-color)?$/.test(prop) && paint) Object.assign(active, { bg: paint.hex, bg_opacity: paint.opacity });
        else if (prop === "color" && paint) active.text = paint.hex;
        else if (prop === "font-weight") active.bold = value === "bold" || Number(value) >= 600;
        else lost.add(prop);
      } else if (prop === "border-radius" && /^\d+px$/.test(value)) w.radius = Math.min(40, parseInt(value, 10));
      else if (/^background(-color)?$/.test(prop) && paint) Object.assign(w, { card_color: paint.hex, card_opacity: paint.opacity });
      else if (prop === "color" && paint) w.text_color = paint.hex;
      else if (prop === "border") {
        const last = color(value.split(/\s+/).pop());
        if (last) w.border_color = last.hex; else if (value !== "none") lost.add(prop);
      } else lost.add(prop);
    }
  };
  css = css.replace(/\{%-?\s*if\s+([\s\S]*?)-?%\}([\s\S]*?)\{%-?\s*endif\s*-?%\}/g, (all, condition, body) => {
    if (/\{%-?\s*(else|elif)/.test(body) || !meansActive(condition.trim(), w)) notes.push(`card_mod : condition « ${condition.trim()} » non reprise (voir les règles d'apparence)`);
    else read(declarations(body), true);
    return "";
  });
  if (/\{[%{]/.test(css)) {
    notes.push("card_mod : des modèles n'ont pas été repris");
    css = css.replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g, "");
  }
  read(declarations(css), false);
  if (Object.keys(active).length) look.active = active;
  if (lost.size) notes.push(`card_mod : ${[...lost].join(", ")} sans équivalent`);
}

/** Applique apparence et options d'affichage communes à une carte convertie. */
function dress(w, card, notes, look = {}) {
  cardMod(w, card, look, notes);
  if (card.show_name === false || card.primary_info === "none") w.hide_primary = true;
  if (card.secondary_info === "none" || card.hide_state) w.hide_secondary = true;
  if (!Object.keys(look).length) return;
  if (COMPOSABLE.includes(w.type)) {
    // carte composée : l'icône garde la couleur choisie, active ou non
    if (look.icon?.color) look.icon.on_color = look.icon.color;
    w.look = { composed: true, ...look };
  } else {
    if (look.icon?.color) w.icon_color = w.icon_idle_color = look.icon.color;
    if (look.icon?.size) w.look = { icon: { size: look.icon.size } };
    if (look.active) notes.push("apparence « si actif » non disponible sur ce type de widget : utilise une règle d'apparence");
  }
}

/* ---------- cartes ---------- */
const BY_DOMAIN = {
  light: "light", cover: "cover", climate: "climate", fan: "fan", media_player: "media", sensor: "sensor", binary_sensor: "sensor",
  number: "sensor", input_number: "sensor", scene: "scene", vacuum: "vacuum", camera: "camera", image: "camera", weather: "weather",
  alarm_control_panel: "alarm", remote: "remote", switch: "toggle", input_boolean: "toggle", script: "toggle", button: "toggle",
  input_button: "toggle", automation: "toggle",
};

/** Widget le plus proche pour une entité seule. */
function forEntity(entity, notes) {
  const type = BY_DOMAIN[domain(entity)];
  if (!type) return void notes.push(`${entity} : pas de widget pour le domaine « ${domain(entity)} »`);
  const w = { type, entity };
  if (type === "weather") Object.assign(w, { forecast: "daily", forecast_count: 5 });
  return w;
}

function named(w, card, notes) {
  const name = card.name ?? card.title;
  if (typeof name === "string" && name) {
    if (templated(name) && !["toggle", "pill", "notif", "title"].includes(w.type)) notes.push("nom calculé par un modèle non repris sur ce widget");
    else w.name = name;
  }
  const picture = iconName(card.icon, notes);
  if (picture && !TYPES[w.type].noIcon) w.icon = picture;
}

/** Bouton (button, mushroom-template-card, mushroom-entity-card) : Source s'il choisit une entrée, sinon Bouton ou widget du domaine. */
function button(card, notes, template) {
  const tap = card.tap_action || {};
  const service = tap.perform_action || tap.service;
  const data = tap.data || tap.service_data || {};
  const target = list(tap.target?.entity_id ?? data.entity_id)[0];
  if (service === "media_player.select_source" && ENTITY.test(target || "") && data.source) {
    const w = { type: "source", entity: target, source: String(data.source), span: 4 };
    named(w, card, notes);
    w.name ||= w.source;
    for (const key of ["hold_action", "double_tap_action"]) {
      const found = action(card[key], w.entity, notes);
      if (found) w[key] = found;
    }
    dress(w, card, notes);
    return [w];
  }
  const entity = ENTITY.test(card.entity || "") ? card.entity : undefined;
  const kind = entity && BY_DOMAIN[domain(entity)];
  // une carte « modèle » ou un bouton libre reste un Bouton, quel que soit le domaine
  const w = !template && kind && !["toggle", "scene"].includes(kind) && !card.tap_action ? forEntity(entity, notes) : { type: "toggle", span: 6 };
  if (entity) w.entity = entity;
  named(w, card, notes);
  if (w.type === "toggle") {
    if (template) {
      if (card.primary) w.name = String(card.primary);
      if (card.secondary) w.secondary = String(card.secondary);
      else w.hide_secondary = true;
    } else if (card.type === "button" && !card.show_state) w.hide_secondary = true;
    if (card.layout === "vertical" || card.vertical || card.type === "button") w.style = "tile";
  }
  actions(w, card, notes);
  if (!entity && !w.tap_action) w.tap_action = { action: "none" };
  const tint = card.icon_color ?? card.color;
  if (tint) {
    const paint = !templated(tint) && color(tint);
    if (paint) w.icon_color = w.icon_idle_color = paint.hex;
    else notes.push("couleur d'icône calculée ou inconnue non reprise");
  }
  dress(w, card, notes);
  return [w];
}

function mediaCard(card, notes) {
  const shown = list(card.media_controls), sound = list(card.volume_controls);
  const volumeOnly = !shown.length && sound.length;
  const w = volumeOnly
    ? { type: "volume", entity: card.entity, mute_button: sound.includes("volume_mute"), volume_buttons: sound.includes("volume_buttons"), show_level: Boolean(card.show_volume_level), collapsible: Boolean(card.collapsible_controls) }
    : { type: "media", entity: card.entity, art: card.use_media_artwork !== false && card.icon_type !== "none" };
  named(w, card, notes);
  actions(w, card, notes);
  cardMod(w, card, {}, notes);
  return [w];
}

const listRows = (entries) => list(entries).map((e) => (typeof e === "string" ? { entity: e } : e || {}));

const CARDS = {
  button: (c, n) => button(c, n, false),
  "mushroom-entity-card": (c, n) => button(c, n, false),
  "mushroom-template-card": (c, n) => button(c, n, true),
  "template-card": (c, n) => button(c, n, true),
  "mushroom-media-player-card": mediaCard,
  "media-control": (c, n) => mediaCard({ ...c, media_controls: ["play_pause_stop"] }, n),
  entities(card, notes) {
    const rows = listRows(card.entities).filter((r) => r.entity || (notes.push("une ligne sans entité (séparateur, bouton…) non reprise"), false));
    if (rows.every((r) => ["switch", "input_boolean", "automation", "light", "fan", "script"].includes(domain(r.entity)))) {
      const toggles = rows.map((r) => ({ entity: r.entity, ...(r.name ? { name: r.name } : {}), ...(iconName(r.icon, notes) ? { icon: iconName(r.icon, notes) } : {}) }));
      return [{ type: "toggles", name: card.title || "", toggles }];
    }
    const out = card.title ? [{ type: "title", name: card.title }] : [];
    for (const row of rows) {
      const w = forEntity(row.entity, notes);
      if (w) { named(w, row, notes); actions(w, row, notes); out.push(w); }
    }
    return out;
  },
  glance(card, notes) {
    const rows = listRows(card.entities);
    const columns = card.columns || Math.min(rows.length, 4) || 1;
    const cards = rows.map((r) => ({ type: "tile", ...r }));
    return [...(card.title ? [{ type: "title", name: card.title }] : []), ...row(cards, columns, notes)];
  },
  "weather-forecast": (c, n) => {
    const w = { type: "weather", entity: c.entity, forecast: c.show_forecast === false ? "none" : c.forecast_type === "hourly" ? "hourly" : "daily", forecast_count: 5 };
    named(w, c, n);
    return [w];
  },
  "history-graph": (c) => [{ type: "historygraph", name: c.title || "", entities: listRows(c.entities).map((r) => r.entity).filter(Boolean), hours: Math.min(168, c.hours_to_show || 24) }],
  calendar: (c) => [{ type: "agenda", name: c.title || "", entities: list(c.entities).map((e) => e.entity || e) }],
  clock: () => [{ type: "time" }],
  heading: (c, n) => { const w = { type: "title", name: c.heading || "" }; const i = iconName(c.icon, n); if (i) w.icon = i; return [w]; },
  "mushroom-title-card": (c) => [{ type: "title", name: c.title || c.subtitle || "" }],
  "mushroom-chips-card": (card, notes) => list(card.chips).flatMap((chip) => {
    if (!ENTITY.test(chip?.entity || "")) return void notes.push(`pastille « ${chip?.type || "?"} » sans entité non reprise`) || [];
    const w = { type: "pill", kind: "state", entity: chip.entity, span: 0 };
    named(w, chip, notes);
    actions(w, chip, notes);
    return [w];
  }),
  conditional(card, notes) {
    const found = convertCard(card.card, notes);
    let conditions = list(card.conditions);
    const either = conditions.length === 1 && conditions[0]?.condition === "or";
    if (either) conditions = list(conditions[0].conditions);
    const rules = conditions.map((c) => {
      const state = c?.state ?? c?.state_not;
      const simple = ENTITY.test(c?.entity || "") && typeof state === "string" && (!c.condition || c.condition === "state");
      return simple ? { entity: c.entity, state, invert: c.state === undefined } : null;
    });
    if (!rules.length || rules.length > 11 || rules.includes(null)) notes.push("condition d'affichage trop complexe : non reprise");
    else {
      const [first, ...more] = rules;
      const visible = more.length ? { ...first, more: more.map((r) => (either ? { ...r, or: true } : r)) } : first;
      for (const w of found) w.visible = visible;
    }
    return found;
  },
  "vertical-stack": (c, n) => list(c.cards).flatMap((x) => convertCard(x, n)),
  "horizontal-stack": (c, n) => row(list(c.cards), list(c.cards).length, n),
  grid: (c, n) => row(list(c.cards), c.columns || 3, n),
};

/** Cartes côte à côte : chacune reçoit la largeur admise la plus proche. */
function row(cards, columns, notes) {
  const wanted = 12 / Math.max(1, columns);
  const span = SPANS.map(([n]) => n).reduce((best, n) => (Math.abs(n - wanted) < Math.abs(best - wanted) ? n : best), 12);
  return cards.flatMap((card) => convertCard(card, notes).map((w) => ({ ...w, span })));
}

// cartes qui ne montrent qu'une entité : le widget du domaine
const SINGLE = ["tile", "entity", "light", "thermostat", "sensor", "gauge", "alarm-panel", "picture-entity", "picture-glance",
  "mushroom-light-card", "mushroom-cover-card", "mushroom-fan-card", "mushroom-climate-card", "mushroom-vacuum-card",
  "mushroom-alarm-control-panel-card", "mushroom-lock-card", "mushroom-number-card", "mushroom-select-card", "mushroom-person-card"];

function single(card, notes) {
  const entity = card.entity || card.camera_image;
  if (!ENTITY.test(entity || "")) return void notes.push(`carte « ${card.type} » sans entité`) || [];
  const w = forEntity(entity, notes);
  if (!w) return [];
  if (card.type === "sensor" && card.graph === "line") w.graph = true;
  named(w, card, notes);
  actions(w, card, notes);
  dress(w, card, notes);
  return [w];
}

export function convertCard(card, notes) {
  if (!card || typeof card !== "object" || typeof card.type !== "string") return void notes.push("élément sans « type » ignoré") || [];
  const type = card.type.replace(/^custom:/, "");
  const make = CARDS[type] || (SINGLE.includes(type) ? single : null);
  if (make) return make({ ...card, type }, notes);
  notes.push(`carte « ${card.type} » non prise en charge`);
  return [];
}

/** Une carte, une liste de cartes, ou une vue avec « cards » / « sections ». */
export function convert(documents) {
  const notes = [];
  const cards = list(documents).flatMap((d) => (Array.isArray(d) ? d : d?.type === undefined && (d?.cards || d?.sections)
    ? [...list(d.cards), ...list(d.sections).flatMap((s) => list(s.cards))] : [d]));
  const widgets = cards.flatMap((card) => convertCard(card, notes));
  return { widgets, notes: [...new Set(notes)] };
}
