// Panneau Dash : tablettes, profils et dashboards.
import { DEVICES, PREVIEW_CSS, esc, icon, isImageIcon, screenHTML } from "./preview.js?v=0.14.0";
import { COLS, ROW, FORMATS, clash, defaultSize, fit, fitRect, obstacles, popupRect, resolve, spot } from "./grid.js?v=0.14.0";
import { convert } from "./yaml-import.js?v=0.14.0";
import { BUTTONED, COMPOSABLE, DRESSABLE, hasComposer } from "./schema.js?v=0.14.0";
import { SRC_ACTIONS, REMOTE_DEFAULT, ACTIONS, ALL_GESTURES, APPEARANCE, BACKGROUNDS, CATEGORIES, ELEMENTS, GESTURES, ICON_GESTURES, CARD_IMAGE, HALO, SPANS, STYLE_KEYS, TEMPLATE_TYPES, TYPES, PARTS, partOf, RULE_OPS, RULE_CHANGES, activeRule, defaultAction, haloFrom } from "./schema.js?v=0.14.0";

const uid = (p) => p + Math.random().toString(36).slice(2, 9);
const clone = (o) => JSON.parse(JSON.stringify(o));
const ICONS = ["home", "lightbulb", "ceiling-light", "floor-lamp", "led-strip-variant", "window-shutter", "radiator", "thermostat", "fan", "power-plug", "television", "speaker", "sofa", "bed", "silverware-fork-knife", "stove", "shower", "desk", "tree", "car", "shield-home", "cctv", "door", "garage", "washing-machine", "robot-vacuum", "palette", "movie-open", "weather-night", "star"];
const WIDTHS = [[0.5, "½"], [0.75, "¾"], [1, "1×"], [1.25, "1¼"], [1.5, "1½"], [2, "2×"], [3, "3×"]];
const ACCENTS = ["#2196f3", "#00bcd4", "#4caf50", "#ffc107", "#f44336", "#9575cd", "#ec6fa9"];
const stored = (k, fallback) => { try { return localStorage.getItem(`dash-${k}`) || fallback; } catch { return fallback; } };
const option = (value, label, current) => `<option value="${esc(value)}" ${String(value) === String(current) ? "selected" : ""}>${esc(label)}</option>`;
const field = (label, html) => `<label><span>${esc(label)}</span>${html}</label>`;
const select = (label, key, current, list) => field(label, `<select data-k="${key}">${list.map(([v, l]) => option(v, l, current)).join("")}</select>`);
const input = (label, key, value, extra = "") => field(label, `<input data-k="${key}" value="${esc(value)}" ${extra}>`);
const range = (label, key, value, min, max, step = 1) =>
  field(label, `<input type="range" data-live="${key}" min="${min}" max="${max}" step="${step}" value="${value}">`);

// mots français courants vers les noms d'icônes
const FRENCH = { lumiere: "lightbulb ceiling-light lamp", lampe: "lamp lightbulb", ampoule: "lightbulb", plafonnier: "ceiling-light", spot: "spotlight", ruban: "led-strip",
  volet: "window-shutter blinds", fenetre: "window", porte: "door", garage: "garage", portail: "gate", cuisine: "fridge stove countertop silverware", salon: "sofa television",
  chambre: "bed", bain: "shower bathtub", douche: "shower", toilettes: "toilet", bureau: "desk monitor", jardin: "flower tree grass", entree: "door coat-rack",
  chauffage: "radiator fire thermostat", temperature: "thermometer", humidite: "water-percent", meteo: "weather", soleil: "weather-sunny", nuit: "weather-night sleep",
  ventilateur: "fan", climatisation: "air-conditioner snowflake", prise: "power-plug power-socket", energie: "flash lightning-bolt", batterie: "battery",
  aspirateur: "robot-vacuum vacuum", musique: "music speaker", enceinte: "speaker", tele: "television", film: "movie", camera: "camera cctv", securite: "shield security",
  alarme: "alarm bell", serrure: "lock", cle: "key", poubelle: "trash-can delete", lessive: "washing-machine tumble-dryer", lave: "washing-machine dishwasher",
  maison: "home", voiture: "car", personne: "account", enfant: "baby human-child", chien: "dog", chat: "cat", piscine: "pool", eau: "water", imprimante: "printer",
  serveur: "server", reseau: "router-wireless lan", telephone: "cellphone phone", etage: "stairs floor-plan", escalier: "stairs", cafe: "coffee", canape: "sofa", lit: "bed" };

const newPage = (name, iconName) => ({ id: uid("pg"), name, icon: iconName, nav: true, maxWidth: 600, align: "center", free: true, cols: [[]] });
const newPopup = (name) => ({ id: uid("pop"), name, icon: "dock-window", position: "bottom", timeout: 30, wake: true, free: true, cols: [[]] });
const kids = (w) => [...(w.items || []), ...(w.tabs || []).flatMap((t) => t.items || [])];
const widgetsOf = (profile) => [...profile.pages, ...(profile.popups || [])].flatMap((g) => g.cols.flat()).flatMap((w) => [w, ...kids(w).flatMap((x) => [x, ...kids(x)])]);
const domainOf = (id) => String(id).split(".")[0];
const plain = (text) => String(text).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Noms des icônes « pack:nom » utilisées par un profil. */
const packIcons = (profile) => [...new Set([...profile.pages, ...(profile.popups || []), ...widgetsOf(profile).flatMap((w) => [w, ...(w.members || []), ...(w.rules || [])])]
  .map((x) => x.icon).filter((n) => n?.includes(":")))];
const isTemplate = (value) => /\{\{|\{%/.test(value || "");
const freshIds = (w) => {
  const before = (w.items || []).map((x) => x.id);
  w.id = uid("w");
  kids(w).forEach(freshIds);
  // groupe libre : les positions suivent les nouveaux identifiants
  for (const [format, places] of Object.entries(w.layout || {})) w.layout[format] = Object.fromEntries(before.map((id, i) => [w.items[i].id, places[id]]).filter(([, place]) => place));
  return w;
};

class DashPanel extends HTMLElement {
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this.start();
    else this.livePreview();
  }

  set narrow(value) {
    this._narrow = value;
    const button = this.shadowRoot?.querySelector("ha-menu-button");
    if (button) button.narrow = value;
  }

  connectedCallback() {
    this._timer = setInterval(() => this.refreshDevices(), 5000);
  }

  disconnectedCallback() {
    this.dropTemplates();
    clearInterval(this._timer);
    this._observer?.disconnect();
  }

  async start() {
    this.attachShadow({ mode: "open" });
    this.tab = "devices";
    this.side = "page";
    this.itab = "config";
    this.popupId = null;
    this.templates = {};
    this.sel = null;
    this.history = [];
    this.images = {};
    this.curves = {};
    this.shadowRoot.addEventListener("click", (e) => this.onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this.onChange(e));
    this.shadowRoot.addEventListener("input", (e) => this.onInput(e));
    this.shadowRoot.addEventListener("pointerdown", (e) => this.onDown(e));
    this.shadowRoot.addEventListener("pointermove", (e) => this.onMove(e));
    this.shadowRoot.addEventListener("pointerup", () => this.onUp());
    this.shadowRoot.addEventListener("pointercancel", () => this.onUp());
    this.stylePart = "card";
    this.ruleOpen = -1;
    this.shadowRoot.addEventListener("focusin", (e) => this.openList(e.composedPath()[0]));
    this.shadowRoot.addEventListener("focusout", (e) => { if (this.list?.input === e.composedPath()[0]) this.closeList(); });
    this.shadowRoot.addEventListener("keydown", (e) => this.listKey(e));
    this.shadowRoot.addEventListener("keydown", (e) => this.nudge(e));
    this.shadowRoot.addEventListener("scroll", (e) => { if (this.list && !this.list.box.contains(e.target)) this.placeList(); }, true);
    this.device = stored("device", "a9");
    this.asTablet = stored("astablet", "") === "1";
    this._observer = new ResizeObserver(() => this.fit());
    await this.load();
  }

  call(type, data = {}) {
    return this._hass.callWS({ type: `dash/${type}`, ...data });
  }

  async attempt(promise) {
    try {
      this.error = "";
      return await promise;
    } catch (err) {
      this.error = err.message || String(err);
      this.render();
      throw err;
    }
  }

  async load() {
    this.info = await this.attempt(this.call("get"));
    if (!this.dirty) {
      const current = this.profile?.id;
      this.profile = clone(this.info.profiles.find((p) => p.id === current) || this.info.profiles[0]);
      this.format ||= this.profile.style?.orientation === "portrait" ? "portrait" : "landscape";
      this.pageIndex = Math.min(this.pageIndex || 0, this.profile.pages.length - 1);
      this.history = [];
      this.saved = JSON.stringify(this.profile);
    }
    this.render();
  }

  async refreshDevices() {
    if (!this.info || this.tab !== "devices") return;
    if (this.shadowRoot.activeElement?.matches("input,select,textarea")) return;
    const info = await this.call("get").catch(() => null);
    if (!info) return;
    // une tablette de plus : l'appairage est terminé
    if (info.devices.length > this.info.devices.length) this.code = null;
    this.info = info;
    this.render();
  }

  /** Le popup en cours d'édition, sinon rien. */
  get popup() {
    return (this.profile.popups || []).find((p) => p.id === this.popupId);
  }

  /** Ce qu'on édite : une page ou un popup, tous deux faits de colonnes. */
  get page() {
    return this.popup || this.profile.pages[this.pageIndex];
  }

  find(id) {
    // les widgets d'un groupe ou d'un onglet se trouvent sur deux niveaux au plus
    const inside = (parent, c) => {
      for (const list of [parent.items, ...(parent.tabs || []).map((t) => t.items)]) {
        const j = (list || []).findIndex((x) => x.id === id);
        if (j >= 0) return { w: list[j], list, i: j, c, group: parent };
        for (const child of list || []) {
          const deeper = child.items?.findIndex((x) => x.id === id) ?? -1;
          if (deeper >= 0) return { w: child.items[deeper], list: child.items, i: deeper, c, group: child };
        }
      }
      return null;
    };
    for (const [c, list] of this.page.cols.entries()) {
      for (const [i, w] of list.entries()) {
        if (w.id === id) return { w, list, i, c };
        const found = inside(w, c);
        if (found) return found;
      }
    }
    return null;
  }

  /* ---------- surfaces de placement libre ---------- */
  /** Un groupe libre se traite comme une petite page : ses cartes et leurs positions. */
  inner(group) {
    return { id: group.id, get cols() { return [(group.items ||= [])]; }, get layout() { return group.layout; }, set layout(v) { group.layout = v; } };
  }

  /** La surface libre qui porte cette carte : la page (ou le popup), un groupe, ou aucune. */
  surface(id) {
    const found = this.find(id);
    if (!found) return null;
    if (found.group) return found.group.free && found.list === found.group.items ? this.inner(found.group) : null;
    return this.free ? this.page : null;
  }

  /** Groupes libres de la page affichée. */
  get freeGroups() {
    return this.page.cols.flat().flatMap((w) => [w, ...kids(w)]).filter((w) => w.type === "group" && w.free);
  }

  /* ---------- modifications, annulation ---------- */
  /** À appeler avant toute modification : mémorise l'état pour « Annuler ». */
  snap(tag) {
    if (tag && tag === this._tag) return;
    this._tag = tag;
    this.history.push(JSON.stringify(this.profile));
    if (this.history.length > 60) this.history.shift();
  }

  get dirty() {
    return Boolean(this.profile) && JSON.stringify(this.profile) !== this.saved;
  }

  changed() {
    this.error = this.refusal || "";
    this.refusal = "";
    this.render();
  }

  undo() {
    if (!this.history.length) return;
    this.profile = JSON.parse(this.history.pop());
    this._tag = null;
    this.pageIndex = Math.min(this.pageIndex, this.profile.pages.length - 1);
    if (!this.popup) this.popupId = null;
    if (this.sel && !this.find(this.sel)) this.sel = null;
    this.render();
  }

  openProfile(profile) {
    this.profile = clone(profile);
    this.saved = JSON.stringify(profile);
    this.history = [];
    this._tag = null;
    this.format = profile.style?.orientation === "portrait" ? "portrait" : "landscape";
    this.pageIndex = 0;
    this.popupId = null;
    this.sel = null;
  }

  /** La tablette ne peut pas exécuter les packs d'icônes : on joint le dessin de chaque icône au profil. */
  async resolveIcons(profile) {
    const known = profile.icons || {};
    const icons = {};
    for (const name of packIcons(profile)) {
      const [prefix, short] = name.split(":");
      const get = window.customIcons?.[prefix]?.getIcon || window.customIconsets?.[prefix];
      let shape = null;
      try { shape = get && (await get(short)); } catch { /* pack indisponible */ }
      if (shape?.path) icons[name] = { path: shape.path, viewBox: shape.viewBox || "0 0 24 24", ...(shape.secondaryPath ? { secondary: shape.secondaryPath } : {}) };
      else if (known[name]) icons[name] = known[name];
    }
    if (Object.keys(icons).length) profile.icons = icons;
    else delete profile.icons;
  }

  async saveProfile(profile) {
    if (this.profile) [(profile.style ||= {}).ref_width, profile.style.ref_height] = this.refSize();
    for (const page of [...profile.pages, ...(profile.popups || [])]) {
      const ids = new Set(page.cols.flat().map((w) => w.id));
      for (const places of Object.values(page.layout || {})) for (const id of Object.keys(places)) if (!ids.has(id)) delete places[id];
    }
    for (const group of widgetsOf(profile).filter((w) => w.layout)) {
      const ids = new Set((group.items || []).map((w) => w.id));
      for (const places of Object.values(group.layout)) for (const id of Object.keys(places)) if (!ids.has(id)) delete places[id];
    }
    await this.resolveIcons(profile);
    await this.attempt(this.call("profile_save", { profile }));
    const place = profile.id === this.profile?.id ? [this.pageIndex, this.popupId, this.sel] : null;
    this.openProfile(profile);
    if (place) {
      [this.pageIndex, this.popupId, this.sel] = place;
      this.pageIndex = Math.min(this.pageIndex, this.profile.pages.length - 1);
      if (this.popupId && !this.popup) this.popupId = null;
      if (this.sel && !this.find(this.sel)) this.sel = null;
    }
    await this.load();
  }

  /* ---------- images et courbes pour l'aperçu ---------- */
  image(id) {
    if (!id) return "";
    if (this.images[id] === undefined) {
      this.images[id] = "";
      this.fetchImage(id).then((url) => {
        this.images[id] = url;
        this.renderPreview();
      }, () => {});
    }
    return this.images[id];
  }

  /** Une image est désignée par l'empreinte de son contenu : une fois gardée dans le navigateur, elle n'est plus jamais redemandée. */
  async fetchImage(id) {
    const key = `/dash-image/${id}`;
    let cache = null;
    try {
      cache = typeof caches === "undefined" ? null : await caches.open("dash-images");
      const hit = await cache?.match(key);
      if (hit) return await hit.text();
    } catch { cache = null; }
    const { data } = await this.call("image_get", { image_id: id });
    const url = data ? `data:image/jpeg;base64,${data}` : "";
    if (url && cache) { try { await cache.put(key, new Response(url)); } catch { /* quota */ } }
    return url;
  }

  curve(entity, hours) {
    if (!entity) return null;
    const key = `${entity}|${hours}`;
    const known = this.curves[key];
    if (!known || Date.now() - known.at > 120000) {
      this.curves[key] = { at: Date.now(), values: known?.values };
      const start = new Date(Date.now() - hours * 3600000).toISOString();
      this._hass
        .callWS({ type: "history/history_during_period", start_time: start, entity_ids: [entity], minimal_response: true, no_attributes: true })
        .then((result) => {
          const known = (result[entity] || []).map((x) => ({ at: x.lu, v: Number(x.s) })).filter((x) => !isNaN(x.v));
          // comme la tablette : 60 valeurs à intervalles réguliers
          const from = Date.now() / 1000 - hours * 3600;
          let next = 0;
          const values = known.length && known[0].at
            ? Array.from({ length: 60 }, (_, i) => {
              while (next < known.length - 1 && known[next + 1].at <= from + (i * hours * 3600) / 59) next++;
              return known[next].v;
            })
            : known.map((x) => x.v);
          this.curves[key].values = values;
          this.renderPreview();
        }, () => {});
    }
    return this.curves[key].values;
  }

  /** Texte d'un champ à modèle : Home Assistant le calcule et prévient des changements. */
  renderText(source) {
    if (!isTemplate(source)) return source;
    let known = this.templates[source];
    if (!known) {
      known = this.templates[source] = { value: "" };
      known.unsubscribe = this._hass.connection
        ?.subscribeMessage((message) => {
          known.value = message.error ? "Erreur de modèle" : String(message.result).trim();
          this.renderPreview();
        }, { type: "render_template", template: source, report_errors: true })
        .catch(() => { known.value = "Erreur de modèle"; this.renderPreview(); });
    }
    return known.value;
  }

  dropTemplates() {
    for (const { unsubscribe } of Object.values(this.templates || {})) unsubscribe?.then((stop) => stop?.(), () => {});
    this.templates = {};
  }

  upload(file, done) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.onload = async () => {
      const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = picture.width * scale;
      canvas.height = picture.height * scale;
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const data = canvas.toDataURL("image/jpeg", 0.85);
      const { id } = await this.attempt(this.call("image_save", { data: data.split(",")[1] }));
      this.images[id] = data;
      done(id);
    };
    picture.onerror = () => { this.error = "Image illisible."; this.render(); };
    picture.src = url;
  }

  /* ---------- rendu ---------- */
  render() {
    if (!this.info) {
      this.shadowRoot.innerHTML = `<p style="padding:20px">${esc(this.error || "Chargement…")}</p>`;
      return;
    }
    const scrolls = [...this.shadowRoot.querySelectorAll("[data-scroll]")].map((e) => [e.dataset.scroll, e.scrollTop]);
    const outer = [];
    for (let node = this; node; node = node.parentNode || node.host) if (node.scrollTop > 0) outer.push([node, node.scrollTop]);
    // l'aperçu est vide un instant : sans hauteur réservée, la page raccourcit et remonte
    const stageHeight = this.shadowRoot.getElementById("stage")?.style.height;
    const open = new Set([...this.shadowRoot.querySelectorAll("details[open]")].map((d) => d.dataset.key));
    const tabs = [["devices", "Tablettes"], ["dash", "Dashboards"], ["settings", "Réglages"]];
    const body = { devices: () => this.devicesView(), dash: () => this.dashView(), settings: () => this.settingsView() }[this.tab]();
    this.shadowRoot.innerHTML = `<style>${STYLE}${PREVIEW_CSS}</style>
      <header><ha-menu-button></ha-menu-button><h1>Dash</h1>
        <nav>${tabs.map(([k, l]) => `<button data-tab="${k}" class="${this.tab === k ? "on" : ""}">${l}</button>`).join("")}</nav>
      </header>
      ${this.error ? `<div class="error">${esc(this.error)}</div>` : ""}
      <main class="${this.tab}">${body}</main>${this.widgetPicker ? this.pickerView() : ""}${this.yaml ? this.yamlView() : ""}${this.composer ? this.composerView() : ""}`;
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    menu.hass = this._hass;
    menu.narrow = this._narrow;
    for (const details of this.shadowRoot.querySelectorAll("details")) details.open = open.has(details.dataset.key);
    const stage = this.shadowRoot.getElementById("stage");
    if (stage && stageHeight) stage.style.height = stageHeight;
    for (const [key, top] of scrolls) {
      const el = this.shadowRoot.querySelector(`[data-scroll="${key}"]`);
      if (el) el.scrollTop = top;
    }
    if (this.picker) this.shadowRoot.append(this.picker.box);
    this.closeList();
    for (const input of this.shadowRoot.querySelectorAll("input[list]")) {
      // la liste de recherche remplace les suggestions du navigateur
      input.dataset.list = input.getAttribute("list");
      input.removeAttribute("list");
      input.autocomplete = "off";
    }
    this._observer.disconnect();
    this.enhance();
    this.renderComposer();
    if (this.tab === "dash") {
      this._observer.observe(this.shadowRoot.getElementById("stage"));
      this.renderPreview();
    }
    for (const [node, top] of outer) node.scrollTop = top;
  }

  devicesView() {
    const profiles = this.info.profiles.map((p) => [p.id, p.name]);
    const print = this.info.fingerprint;
    return `<section class="card">
      <h2>Ajouter une tablette</h2>
      <p>Dans l'application Dash, saisis l'adresse de Home Assistant (<b>${esc(location.origin)}</b>) puis le code.</p>
      ${this.code ? `<div class="code">${this.code.slice(0, 4)} ${this.code.slice(4)}</div><p class="muted">Valable 5 minutes, une seule fois.</p>` : ""}
      <button class="primary" data-act="pair">${this.code ? "Nouveau code" : "Générer un code"}</button>
      <p class="muted">Empreinte du certificat à comparer avec celle affichée par la tablette :<br>
      <code>${print ? print.slice(0, 32).match(/.{4}/g).join(" ") : "indisponible (HA ne sert pas lui-même le HTTPS)"}</code></p>
    </section>
    <section class="card">
      <h2>Tablettes appairées</h2>
      ${this.info.devices.length ? "" : '<p class="muted">Aucune pour le moment.</p>'}
      ${this.info.devices.map((d) => `<div class="device" data-device="${d.id}">
        <span class="dot ${d.connected ? "ok" : ""}" title="${d.connected ? "Connectée" : "Hors ligne"}"></span>
        <input data-dev="name" value="${esc(d.name)}" aria-label="Nom">
        <span class="muted">${esc(d.model)}${d.battery != null ? ` · ${d.battery} %` : ""}</span>
        <select data-dev="profile" aria-label="Profil">${profiles.map(([v, l]) => option(v, l, d.profile)).join("")}</select>
        <button data-act="revoke">${this.armed === d.id ? "Confirmer ?" : "Révoquer"}</button>
      </div>`).join("")}
      <p class="muted">Les profils se créent dans l'onglet Dashboards.</p>
    </section>`;
  }

  settingsView() {
    return `<section class="card">
      <h2>Code PIN des actions sensibles</h2>
      <p class="muted">${this.info.pin_set ? "Un code est défini." : "Aucun code défini : les widgets « avec PIN » sont bloqués."}</p>
      <input id="pin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="4 à 8 chiffres">
      <button class="primary" data-act="pin">Enregistrer</button>
      <button data-act="pin-clear">Supprimer le code</button>
    </section>
    <section class="card">
      <h2>Certificat de ton autorité (facultatif)</h2>
      <p class="muted">Colle ici le certificat <b>public</b> de ta CA, au format PEM. Les tablettes appairées ensuite l'épingleront : tu pourras renouveler le certificat de HA sans les réappairer. Ne colle jamais de clé privée.</p>
      <textarea id="ca" rows="10" spellcheck="false" placeholder="-----BEGIN CERTIFICATE-----">${esc(this.info.ca)}</textarea>
      <button class="primary" data-act="ca">Enregistrer</button>
    </section>`;
  }

  devices() {
    const sizes = this.info.devices
      .filter((d) => /^\d+x\d+$/.test(d.screen_size || ""))
      .map((d) => [d.id, [d.name, ...d.screen_size.split("x").map(Number)]]);
    // l'aperçu suit le sens choisi pour le profil, quelle que soit la façon dont la tablette est tenue aujourd'hui
    const portrait = this.profile?.style?.orientation === "portrait";
    return Object.fromEntries(Object.entries({ ...DEVICES, ...Object.fromEntries(sizes) }).map(([key, [name, a, b]]) =>
      [key, [name, portrait ? Math.min(a, b) : Math.max(a, b), portrait ? Math.max(a, b) : Math.min(a, b)]]));
  }

  dashView() {
    const p = this.profile, g = this.page;
    const devices = this.devices();
    if (!devices[this.device]) this.device = "a9";
    const found = this.sel && this.find(this.sel);
    const users = this.info.devices.filter((d) => d.profile === p.id).map((d) => d.name);
    const profiles = this.info.profiles.some((x) => x.id === p.id) ? this.info.profiles : [...this.info.profiles, p];
    return `<section class="topbar">
        <label><span>Profil${users.length ? ` · ${esc(users.join(", "))}` : " · aucune tablette"}</span><select data-nav="profile">${profiles.map((x) => option(x.id, x.id === p.id ? p.name : x.name, p.id)).join("")}</select></label>
        <details class="pop" data-key="profile"><summary title="Renommer, créer, dupliquer, supprimer">⋯ Profil</summary><div class="popbody column">
        <label><span>Nom</span><input data-k="profile.name" value="${esc(p.name)}" aria-label="Renommer le profil"></label>
        <button data-act="new-profile">${icon("plus")} Nouveau profil</button>
        <button data-act="dup-profile">Dupliquer</button>
        <button data-act="del-profile" ${this.info.profiles.length > 1 ? "" : "disabled"}>${this.armed === "profile" ? "Confirmer ?" : "Supprimer"}</button>
        </div></details>
        <span class="grow"></span>
        <label><span>Aperçu</span><select data-nav="device">${Object.entries(devices).map(([k, d]) => option(k, d[0], this.device)).join("")}</select></label>
        <label><span>Tablette</span><select data-orientation>${[["landscape", "Horizontale"], ["portrait", "Verticale"]].map(([v, l]) => option(v, l, p.style?.orientation || "landscape")).join("")}</select></label>
        ${this.dirty ? '<span class="unsent">Modifications non envoyées</span>' : ""}
        <button data-act="undo" ${this.history.length ? "" : "disabled"} title="Annuler la dernière modification">${icon("undo")}</button>
        <button data-act="cancel" ${this.dirty ? "" : "disabled"}>Tout annuler</button>
        <button class="primary" data-act="save" ${this.dirty ? "" : "disabled"}>Enregistrer et envoyer</button>
      </section>
      <div class="editor">
        <nav class="rail">
      <div class="pages"><h3>Pages</h3>${p.pages.map((x, i) => `<button data-page="${i}" class="${!this.popupId && i === this.pageIndex ? "on" : ""}">${icon(x.icon || "file")} ${esc(x.name)}</button>`).join("")}
        <button data-act="add-page">+ Page</button>
        <h3>Popups</h3>
        ${(p.popups || []).map((x) => `<button data-popup="${esc(x.id)}" class="${x.id === this.popupId ? "on" : ""}">${icon(x.icon || "dock-window")} ${esc(x.name)}</button>`).join("")}
        <button data-act="add-popup">+ Popup</button></div>
        </nav>
        <div class="center">
          <div class="bar tools">
            <button class="primary" data-act="picker">+ Ajouter un widget</button>
            <button data-act="yaml-open" title="Convertir une carte Lovelace en widgets Dash">Importer du YAML</button>
            <button data-act="as-tablet" class="${this.asTablet ? "on" : ""}" aria-pressed="${Boolean(this.asTablet)}" title="Les cartes masquées par leur condition disparaissent, comme sur la tablette">${icon("eye")} Comme sur la tablette</button>
            ${this.formats ? `<span class="set">${FORMATS.map(([v, l]) => `<button data-format="${v}" class="${this.format === v ? "on" : ""}">${l}${[g, ...this.freeGroups].some((x) => x.layout?.[v]) || g.window?.[v] ? "" : v === "phone" ? " (= verticale)" : " (auto)"}</button>`).join("")}</span>
            ${this.format === "phone" && this.free && !g.layout?.phone ? '<button data-act="own-phone">Disposer le téléphone à part</button>' : ""}
            ${this.format !== "landscape" && ([g, ...this.freeGroups].some((x) => x.layout?.[this.format]) || g.window?.[this.format]) ? '<button data-act="auto-format">Revenir au placement automatique</button>' : ""}` : ""}
            ${this.free ? `${this.popup ? "" : `<label class="inline">Marge <input type="range" data-live="page.margin" min="0" max="60" step="2" value="${g.margin ?? 22}"><output>${g.margin ?? 22} px</output></label>`}
            <button data-act="to-cols">Revenir aux colonnes</button>` : `<button data-act="to-free">Passer en placement libre</button>
            <details class="pop" data-key="layout"><summary>Mise en page</summary><div class="popbody">
            <span class="set">Colonnes ${(this.popup ? [1, 2, 3] : [1, 2, 3, 4, 5, 6]).map((n) => `<button data-cols="${n}" class="${g.cols.length === n ? "on" : ""}">${n}</button>`).join("")}</span>
            ${this.popup ? "" : `<label class="inline">Largeur max <input type="range" data-live="page.maxWidth" min="280" max="1000" step="20" value="${g.maxWidth || 1000}"><output>${g.maxWidth ? `${g.maxWidth} px` : "sans limite"}</output></label>
            <label class="inline">Marge <input type="range" data-live="page.margin" min="0" max="60" step="2" value="${g.margin ?? 22}"><output>${g.margin ?? 22} px</output></label>
            <span class="set">${[["start", "format-horizontal-align-left", "À gauche"], ["center", "format-horizontal-align-center", "Centré"], ["spread", "arrow-expand-horizontal", "Réparti"]].map(([v, i, l]) => `<button data-align="${v}" title="${l}" class="${(g.align || "center") === v ? "on" : ""}">${icon(i)}</button>`).join("")}</span>
            ${g.cols.length > 1 ? `<span class="set">Largeurs ${g.cols.map((_, i) => `<select data-width="${i}" aria-label="Largeur de la colonne ${i + 1}">${WIDTHS.map(([v, l]) => option(v, l, g.widths?.[i] || 1)).join("")}</select>`).join("")}</span>` : ""}
            ${p.pages.length > 1 ? '<button data-act="cols-all">Appliquer à toutes les pages</button>' : ""}`}
            </div></details>`}
          </div>
          ${p.style?.orientation === "portrait" && !this.popup && g.cols.length > 2 ? '<p class="muted">En vertical, plus de 2 colonnes deviennent étroites sur une tablette.</p>' : ""}
          <div id="stage"><div id="device"></div></div>
          ${this.free && this.format === "phone" && !g.layout?.phone ? '<p class="muted">Le téléphone montre la version verticale réduite : ce que tu déplaces ici la modifie aussi.</p>' : ""}
          <p class="muted">${this.free ? "Molette pour faire défiler l'écran ; tirer une carte vers le bas le fait défiler aussi. Tire une carte pour la poser où tu veux, tire la pastille pour la redimensionner (au clavier : flèches, Maj + flèches). En rouge, la place est prise." : "Glisse un widget sur l'écran, y compris dans une carte groupe."} Les états affichés sont ceux de ta maison ; toucher l'aperçu ne commande rien. Un widget pâle est masqué en ce moment par sa condition.</p>
        </div>
        <aside class="card inspector" data-scroll="inspector">${found ? this.inspector(found) : this.sidePanel()}</aside>
      </div>`;
  }

  sidePanel() {
    const tabs = `<div class="set">${[["page", this.popup ? "Popup" : "Page"], ["style", "Profil et style"]].map(([k, l]) => `<button data-side="${k}" class="${this.side === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
    const p = this.profile, g = this.page, style = p.style || {};
    if (this.side === "page" && this.popup) return tabs + this.popupFields(this.popup);
    if (this.side === "page") {
      return `${tabs}
        ${input("Nom", "page.name", g.name)}
        ${this.iconPicker("page", g.icon)}
        ${this.pageList()}
        ${p.pages.length > 1 ? `<button data-act="del-page">${this.armed === "page" ? "Confirmer ?" : "Supprimer la page"}</button>` : ""}`;
    }
    return `${tabs}
      ${input("Nom du profil", "profile.name", p.name)}
      ${select("Fond", "style.bg", style.bg || "aubergine", [...Object.entries(BACKGROUNDS).map(([k, b]) => [k, b[0]]), ["halo", "Dégradé deux côtés"], ["custom", "Dégradé haut → bas"], ["image", "Mon image"]])}
      ${style.bg === "halo" ? this.haloFields(style) : ""}
      ${style.bg === "image" ? this.imageField("style", "Image de fond", style.image) : ""}
      ${style.bg === "custom" ? this.colorField("style", "bg_color", "Couleur du fond (haut)", style.bg_color) + this.colorField("style", "bg_color2", "Couleur du fond (bas)", style.bg_color2) : ""}
      ${select("Dock (barre des pages)", "style.nav", style.nav || "bottom", [["bottom", "En bas"], ["top", "En haut"], ["left", "À gauche"], ["none", "Masqué (bouton accueil)"]])}
      ${this.colorField("style", "accent", "Couleur d'accent", style.accent || "#2196f3")}
      <h3>Thème des widgets</h3>
      ${this.colorField("style", "card_color", "Couleur des cartes", style.card_color)}
      ${this.colorField("style", "text_color", "Couleur du texte", style.text_color)}
      ${this.colorField("style", "border_color", "Bordure des cartes", style.border_color)}
      ${range("Opacité des cartes", "style.card", style.card ?? 45, 0, 100)}
      ${select("Fond des cartes appliqué", "style.card_side", style.card_side || "all", [["all", "Partout"], ["left", "Côté gauche seulement"], ["right", "Côté droit seulement"]])}
      ${range("Arrondi", "style.radius", style.radius ?? 20, 0, 40)}
      ${this.imageField("style", "Image de fond des cartes", style.card_image, "card_image")}
      ${style.card_image ? this.cardImageFields(style) : ""}
      ${range("Taille du contenu", "style.size", style.size || 100, 80, 140, 5)}
      <h3>Couleurs des éléments</h3>
      ${ELEMENTS.map(([key, label]) => this.colorField("style", key, label, style[key])).join("")}`;
  }

  /** Réglages de l'image de fond des cartes, pour le thème. */
  cardImageFields(style, scope = "style") {
    return CARD_IMAGE.slice(1).map(([key, label, kind, extra]) => kind === "select"
      ? select(label, `${scope}.${key}`, style[key] ?? extra[0][0], extra)
      : range(label, `${scope === "popup" ? "page" : scope}.${key}`, style[key] ?? extra[2], extra[0], extra[1])).join("");
  }

  haloFields(style) {
    const v = { ...HALO, ...style };
    return this.colorField("style", "halo_base", "Couleur de base", v.halo_base)
      + [["left", "Côté gauche"], ["right", "Côté droit"]].map(([side, label]) => `<div class="sub">
        ${this.colorField("style", `halo_${side}`, `${label} : couleur`, v[`halo_${side}`])}
        ${range("Puissance (étendue)", `style.halo_${side}_size`, v[`halo_${side}_size`], 20, 150, 5)}
        ${range("Opacité", `style.halo_${side}_power`, v[`halo_${side}_power`], 0, 100, 5)}
        ${range("Hauteur (haut → bas)", `style.halo_${side}_y`, v[`halo_${side}_y`], 0, 100, 5)}</div>`).join("")
      + `<label><span>Repartir d'un fond existant</span><select data-halofrom><option value="">Choisir…</option>${Object.entries(BACKGROUNDS).map(([k, b]) => option(k, b[0], "")).join("")}</select></label>`;
  }

  /** Emplacement de la fenêtre pour le format affiché. */
  windowFields(popup) {
    const rect = popupRect(popup, this.format);
    const box = (label, i) => `<label><span>${label}</span><input type="number" data-k="win.${i}" value="${rect ? rect[i] : ""}" min="0" max="100" step="1" placeholder="auto"></label>`;
    return `${popup.window ? '<button data-act="window-reset">Revenir à une position prédéfinie</button>'
        : select("Position", "popup.position", popup.position || "bottom", [["bottom", "En bas"], ["center", "Au centre"], ["right", "À droite"], ["full", "Plein écran"]])}
      <div class="placebox">${box("Gauche %", 0)}${box("Haut %", 1)}${box("Largeur %", 2)}${box("Hauteur %", 3)}</div>
      <p class="muted">Ou tire la fenêtre par sa barre du haut, et redimensionne-la par la pastille en bas à droite. Le réglage vaut pour le format affiché.</p>`;
  }

  /** Habillage de la fenêtre. */
  windowStyle(popup) {
    const tone = (label, key, fallback) => `<div class="colorrow"><span>${label}</span><input type="color" data-k="popup.${key}" value="${popup[key] || fallback}" aria-label="${label}" class="${popup[key] ? "" : "unset"}">${popup[key] ? `<button data-act="popup-nocolor" data-imgkey="${key}" title="Automatique">✕</button>` : ""}</div>`;
    const slide = (label, key, min, max, fallback) => field(`${label} : ${popup[key] ?? fallback}`, `<input type="range" data-k="popup.${key}" min="${min}" max="${max}" value="${popup[key] ?? fallback}">`);
    return `${tone("Couleur de la fenêtre", "bg", "#181224")}${slide("Opacité du fond (%)", "bg_opacity", 0, 100, 95)}${slide("Arrondi", "radius", 0, 60, 28)}
      ${tone("Bordure", "border", "#ffffff")}${slide("Marge intérieure", "padding", 0, 60, 16)}${slide("Assombrir la page derrière (%)", "veil", 0, 95, popup.dim === false ? 0 : 60)}
      ${select("Titre", "popup.hide_title", popup.hide_title ? 0 : 1, [[1, "Affiché"], [0, "Masqué"]])}
      ${popup.hide_title ? "" : slide("Taille du titre", "title_size", 10, 48, 17) + tone("Couleur du titre", "title_color", "#ffffff")}
      ${select("Bouton fermer", "popup.hide_close", popup.hide_close ? 0 : 1, [[1, "Affiché"], [0, "Masqué"]])}
      ${popup.hide_close ? '<p class="muted">Le popup se ferme en touchant à côté, avec « retour » ou à la fin de son délai. S\'il couvre tout l\'écran, garde le bouton.</p>' : ""}
      ${this.imageField("popup", "Image de fond de la fenêtre", popup.card_image, "card_image")}
      ${popup.card_image ? this.cardImageFields(popup, "popup") : ""}`;
  }

  popupFields(popup) {
    const trigger = popup.trigger || {};
    const yesNo = [[1, "Oui"], [0, "Non"]];
    return `${input("Nom", "popup.name", popup.name)}
      ${input("Identifiant (pour l'action dash.open_popup)", "popup.id", popup.id)}
      ${this.iconPicker("page", popup.icon)}
      ${this.windowFields(popup)}
      ${select("Fermeture automatique", "popup.timeout", popup.timeout ?? 30, [[0, "Jamais"], [15, "Après 15 s"], [30, "Après 30 s"], [60, "Après 1 min"], [300, "Après 5 min"]])}
      ${this.windowStyle(popup)}
      <h3>Ouverture</h3>
      ${select("Icône dans le dock", "popup.dock", popup.dock ? 1 : 0, yesNo)}
      ${this.entityInput("Quand cette entité change (facultatif)", "popup.trigger.entity", trigger.entity, [])}
      ${trigger.entity ? input("…et passe à l'état", "popup.trigger.state", trigger.state || "on") + '<p class="muted">Se referme quand l\'entité quitte cet état.</p>' : ""}
      ${select("Allumer l'écran s'il est éteint", "popup.wake", popup.wake === false ? 0 : 1, yesNo)}
      <p class="muted">Autres déclencheurs : l'action « Ouvrir un popup » d'un widget (onglet Actions), la liste « Popup » de chaque tablette, et dans une automatisation l'action dash.open_popup avec cet identifiant.</p>
      <button data-act="del-popup">${this.armed === "popup" ? "Confirmer ?" : "Supprimer le popup"}</button>`;
  }

  iconPicker(target, current) {
    return `<div class="field"><span>Icône</span><div class="iconfield"><button data-openicons="${target}">${icon(current || "help")} <span>${esc(current || "Par défaut")}</span></button>
      ${current ? `<button data-noicon="${target}" title="Icône par défaut">${icon("close")}</button>` : ""}</div></div>`;
  }

  /** Objet qui porte une icône : le widget choisi, la page, ou un membre du widget. */
  iconTarget(target) {
    const [scope, index] = target.split(":");
    if (scope === "page") return this.page;
    const w = this.find(this.sel).w;
    if (scope === "rule") return w.rules[Number(index)];
    return scope === "member" ? w.members[Number(index)] : w;
  }

  async openIcons(target) {
    const { MDI_NAMES } = await import("./mdi-names.js?v=0.14.0");
    this.closeIcons();
    const box = document.createElement("div");
    box.className = "picker";
    box.innerHTML = `<div class="card sheet"><div class="row"><input data-search placeholder="Chercher : lampe, volet, sofa…" aria-label="Chercher une icône"><button data-closeicons>Fermer</button></div>
      <div class="row"><input data-iconpath placeholder="Ou une image de Home Assistant : /local/custom_icon/horizons.png" aria-label="Chemin d'une image"><button data-usepath>Utiliser</button></div><p class="muted" data-iconnote></p><p class="muted"></p><div class="icons"></div></div>`;
    // packs ajoutés à Home Assistant (hue, etc.)
    const packs = {};
    for (const [prefix, pack] of Object.entries(window.customIcons || {})) {
      try {
        const list = await pack.getIconList?.();
        if (list?.length) packs[prefix] = list.map((x) => `${prefix}:${x.name}`);
      } catch { /* pack illisible */ }
    }
    this.picker = { box, target, names: [...MDI_NAMES.split(" "), ...Object.values(packs).flat()] };
    if (Object.keys(packs).length) box.querySelector("input").insertAdjacentHTML("afterend",
      `<select data-pack aria-label="Pack d'icônes"><option value="">Tous les packs</option><option value="mdi">mdi</option>${Object.keys(packs).map((p) => `<option>${esc(p)}</option>`).join("")}</select>`);
    this.shadowRoot.append(box);
    this.searchIcons("");
    box.querySelector("input").focus();
  }

  searchIcons(text) {
    const { box, names } = this.picker;
    const query = plain(text.trim());
    const pack = box.querySelector("[data-pack]")?.value || "";
    const short = (n) => n.slice(n.indexOf(":") + 1).toLowerCase();
    const pool = !pack ? names : names.filter((n) => (pack === "mdi" ? !n.includes(":") : n.startsWith(`${pack}:`)));
    let found = pack && pack !== "mdi" ? pool : ICONS;
    if (query) {
      const words = [query.replace(/^mdi:/, ""), ...Object.entries(FRENCH).filter(([fr]) => fr.startsWith(query)).flatMap(([, en]) => en.split(" "))];
      // les noms qui commencent par le mot cherché d'abord
      found = [...new Set(words.flatMap((w) => pool.filter((n) => short(n).startsWith(w))).concat(words.flatMap((w) => pool.filter((n) => n.toLowerCase().includes(w)))))];
    }
    box.querySelector("p").textContent = !query && found === ICONS ? "Icônes courantes. Tape un mot pour chercher dans toute la bibliothèque." : found.length > 240 ? `${found.length} résultats, 240 affichés : précise la recherche.` : `${found.length} résultat(s)`;
    box.querySelector(".icons").innerHTML = found.slice(0, 240).map((n) => `<button data-pick="${n}" title="${n}">${icon(n)}<small>${n}</small></button>`).join("");
  }

  closeIcons() {
    this.picker?.box.remove();
    this.picker = null;
  }

  /** Liste de lignes à champs (serveurs, interrupteurs, catégories…). */
  rowsField(w, key, label, columns) {
    const list = w[key] || [];
    const rows = list.map((r, i) => `<details data-key="row-${w.id}-${key}-${i}"><summary>${esc(r.name || r.entity || `Ligne ${i + 1}`)}</summary>
      ${columns.map((c) => this.rowCell(`w.row.${key}.${i}.${c[0]}`, c, r[c[0]])).join("")}
      <div class="moves"><button data-lrmove="${key}:${i}:-1" title="Monter">${icon("arrow-up")}</button><button data-lrmove="${key}:${i}:1" title="Descendre">${icon("arrow-down")}</button><button data-lrdel="${key}:${i}">Retirer</button></div></details>`).join("");
    return `<div class="field"><span>${esc(label)}</span>${rows}<button data-lradd="${key}">+ Ajouter une ligne</button></div>`;
  }

  rowCell(path, [, label, kind, extra], value) {
    switch (kind) {
      case "entity": return this.entityInput(label, path, value, extra || []);
      case "select": return select(label, path, value ?? extra[0][0], extra);
      case "color": return field(label, `<input type="color" data-k="${path}" value="${value || "#2196f3"}">`);
      case "list": return field(label, `<textarea data-k="${path}" rows="3" spellcheck="false">${esc((value || []).join("\n"))}</textarea>`);
      case "int": return input(label, path, value ?? "", `type="number" min="${extra[0]}" max="${extra[1]}"`);
      case "labels": {
        this.loadLabels();
        return select(label, path, value || "", [["", "—"], ...(this._labels || [])]);
      }
      default: return input(label, path, value || "");
    }
  }

  async loadLabels() {
    if (this._labels || this._labelsBusy) return;
    this._labelsBusy = true;
    try {
      this._labels = (await this._hass.callWS({ type: "config/label_registry/list" })).map((l) => [l.label_id, l.name]);
    } catch (e) { this._labels = []; }
    this.render();
  }

  multiField(w, key, label, options) {
    const on = w[key] || (key === "remote_keys" ? REMOTE_DEFAULT : []);
    return `<div class="field"><span>${esc(label)}</span>${options.map(([v, l]) => `<label class="inline"><input type="checkbox" data-multi="${key}:${v}" ${on.includes(v) ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div>`;
  }

  memberFields(w, label) {
    const name = (id) => this._hass.states[id]?.attributes.friendly_name || id;
    const list = w.members || [];
    const rest = this.entityList(["light"]).filter((e) => e !== w.entity && !list.some((m) => m.entity === e));
    return `<div class="field"><span>${esc(label)}</span>
      ${list.map((m, i) => `<details data-key="member-${m.entity}"><summary>${esc(m.name || name(m.entity))}</summary>
        ${input("Nom", `w.member.${i}.name`, m.name || "")}
        ${this.iconPicker(`member:${i}`, m.icon)}
        <div class="field"><span>Couleur de l'icône</span><div class="swatches"><input type="color" data-k="w.member.${i}.color" value="${m.color || "#ffc107"}" aria-label="Couleur">${m.color ? `<button data-mclear="${i}">Celle de la lumière</button>` : ""}</div></div>
        <div class="moves"><button data-mmove="${i}:-1" title="Monter">${icon("arrow-up")}</button><button data-mmove="${i}:1" title="Descendre">${icon("arrow-down")}</button><button data-mdel="${i}">Retirer</button></div></details>`).join("")}
      <input data-addmember list="list-members" placeholder="Ajouter une lumière…"><datalist id="list-members">${rest.map((e) => `<option value="${esc(e)}">${esc(name(e))}</option>`).join("")}</datalist></div>`;
  }

  pageList() {
    const pages = this.profile.pages;
    return `<div class="field"><span>Pages : ordre, et présence dans le dock (la première s'affiche au démarrage)</span>
      ${pages.map((x, i) => `<div class="row pagerow"><input type="checkbox" data-dock="${i}" ${x.nav === false ? "" : "checked"} title="Dans le dock" aria-label="${esc(x.name)} dans le dock">
        <span class="${i === this.pageIndex ? "cur" : ""}">${icon(x.icon || "file")} ${esc(x.name)}</span>
        <button data-pmove="${i}:-1" ${i ? "" : "disabled"} title="Monter">${icon("arrow-up")}</button><button data-pmove="${i}:1" ${i < pages.length - 1 ? "" : "disabled"} title="Descendre">${icon("arrow-down")}</button></div>`).join("")}</div>`;
  }

  movePage(from, to) {
    const pages = this.profile.pages;
    if (from === to || !pages[from] || !pages[to]) return;
    this.snap();
    const current = pages[this.pageIndex];
    pages.splice(to, 0, ...pages.splice(from, 1));
    this.pageIndex = pages.indexOf(current);
    this.changed();
  }

  /** Une pastille par couleur ; elle ouvre la palette. */
  colorField(scope, key, label, current) {
    const path = `${scope}.${key}`;
    const open = this.palette === path;
    return `<div class="field"><div class="colorrow"><span>${esc(label)}</span><button class="swatch ${current ? "" : "unset"}" ${current ? `style="background:${current}"` : ""} data-palette="${path}" title="${current || "Par défaut"}" aria-label="${esc(label)}" aria-expanded="${open}"></button></div>
      ${open ? `<div class="swatches">${ACCENTS.map((c) => `<button class="swatch ${c === current ? "on" : ""}" style="background:${c}" data-color="${path}:${c}" title="${c}"></button>`).join("")}
      <input type="color" data-k="${path}" value="${current || "#ffffff"}" aria-label="Autre couleur">
      ${current ? `<button data-color="${path}:">Par défaut</button>` : ""}</div>` : ""}</div>`;
  }

  /* ---------- liste avec recherche (entités, actions, sources) ---------- */
  openList(input) {
    if (!input?.dataset?.list) return;
    const source = this.shadowRoot.getElementById(input.dataset.list);
    if (!source) return;
    this.closeList();
    const items = [...source.options].map((o) => {
      const value = o.value;
      const name = o.textContent && o.textContent !== value ? o.textContent : "";
      return { value, name, search: plain(`${value} ${name}`) };
    });
    const box = document.createElement("div");
    box.className = "drop";
    box.addEventListener("pointerdown", (e) => {
      const row = e.composedPath().find((n) => n.dataset?.i !== undefined);
      e.preventDefault(); // le champ garde le focus
      if (row) this.choose(Number(row.dataset.i));
    });
    this.shadowRoot.append(box);
    this.list = { input, box, items, found: [], at: -1 };
    this.filterList("");
  }

  filterList(text) {
    const list = this.list;
    if (!list) return;
    const words = plain(text).split(/\s+/).filter(Boolean);
    const found = list.items.filter((x) => words.every((w) => x.search.includes(w)));
    if (list.items.some((x) => x.name)) found.sort((a, b) => (a.name || a.value).localeCompare(b.name || b.value, "fr"));
    list.found = found.slice(0, 100);
    list.at = words.length && found.length ? 0 : -1;
    list.box.innerHTML = list.found.map((x, i) => `<div class="opt ${i === list.at ? "at" : ""}" data-i="${i}"><b>${esc(x.name || x.value)}</b>${x.name ? `<small>${esc(x.value)}</small>` : ""}</div>`).join("")
      + (found.length > 100 ? `<p>${found.length - 100} autres : précise la recherche.</p>` : found.length ? "" : "<p>Aucun résultat.</p>");
    this.placeList();
  }

  placeList() {
    const { input, box } = this.list;
    const r = input.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 8;
    const up = below < 220 && r.top > below;
    const width = Math.max(r.width, 280);
    Object.assign(box.style, { left: `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`, width: `${width}px`,
      maxHeight: `${Math.min(340, up ? r.top - 8 : below)}px`, top: up ? "auto" : `${r.bottom + 2}px`, bottom: up ? `${window.innerHeight - r.top + 2}px` : "auto" });
  }

  listKey(event) {
    const input = event.composedPath()[0];
    if (!this.list || this.list.input !== input) {
      if (event.key === "ArrowDown") this.openList(input);
      return;
    }
    const { found, box, at } = this.list;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!found.length) return;
      this.list.at = event.key === "ArrowDown" ? (at + 1) % found.length : (at <= 0 ? found.length : at) - 1;
      box.querySelectorAll(".opt").forEach((o, i) => o.classList.toggle("at", i === this.list.at));
      box.querySelector(".at")?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && at >= 0) { event.preventDefault(); this.choose(at); }
    else if (event.key === "Escape") this.closeList();
  }

  choose(index) {
    const { input, found } = this.list;
    input.value = found[index].value;
    this.closeList();
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  closeList() {
    this.list?.box.remove();
    this.list = null;
  }

  imageField(scope, label, current, key = "image") {
    const url = this.image(current);
    return `<div class="field"><span>${esc(label)}</span>${url ? `<img class="thumb" src="${url}" alt="">` : ""}
      <input type="file" accept="image/*" data-image="${scope}" data-imgkey="${key}">${current ? `<button data-noimage="${scope}" data-imgkey="${key}">Retirer l'image</button>` : ""}</div>`;
  }

  entityList(domains) {
    return Object.keys(this._hass.states)
      .filter((e) => !domains.length || domains.includes(e.split(".")[0]))
      .sort();
  }

  entityInput(label, key, current, domains, placeholder = "Rechercher…") {
    const list = `list-${key.replace(/\W/g, "-")}`;
    return field(label, `<input data-k="${key}" data-entity list="${list}" value="${esc(current || "")}" placeholder="${esc(placeholder)}">
      <datalist id="${list}">${this.entityList(domains).map((e) => `<option value="${esc(e)}">${esc(this._hass.states[e].attributes.friendly_name || e)}</option>`).join("")}</datalist>`);
  }

  entityMany(label, key, current, domains) {
    const name = (e) => this._hass.states[e]?.attributes.friendly_name || e;
    const rest = this.entityList(domains).filter((e) => !current.includes(e));
    return `<div class="field"><span>${esc(label)}</span>
      ${current.map((e, i) => `<div class="row"><span title="${esc(e)}">${esc(name(e))}</span><button data-drop="${key}:${i}" title="Retirer">${icon("close")}</button></div>`).join("")}
      <input data-push="${key}" list="list-${key}" placeholder="Ajouter…"><datalist id="list-${key}">${rest.map((e) => `<option value="${esc(e)}">${esc(name(e))}</option>`).join("")}</datalist></div>`;
  }

  widgetField(w, [key, label, kind, extra, when]) {
    if (when && !when(w)) return "";
    switch (kind) {
      case "bool": return select(label, `w.${key}`, (w[key] ?? extra) ? 1 : 0, [[1, "Oui"], [0, "Non"]]);
      case "select": return select(label, `w.${key}`, w[key] ?? extra[0][0], extra);
      case "number": return select(label, `w.${key}`, w[key] ?? 24, extra);
      case "int": return input(label, `w.${key}`, w[key] ?? "", `type="number" min="${extra[0]}" max="${extra[1]}"`);
      case "text": return input(label, `w.${key}`, w[key] || "");
      case "template": return this.templateField(label, key, w[key]);
      case "entity": return this.entityInput(label, `w.${key}`, w[key], extra);
      case "entities": return this.entityMany(label, key, w[key] || [], extra);
      case "color": return this.colorField("w", key, label, w[key]);
      case "range": return field(`${label} : ${w[key] ?? extra[2]}`, `<input type="range" data-k="w.${key}" min="${extra[0]}" max="${extra[1]}" value="${w[key] ?? extra[2]}">`);
      case "image": return this.imageField("w", label, w[key], key);
      case "members": return this.memberFields(w, label);
      case "rows": return this.rowsField(w, key, label, extra);
      case "multi": return this.multiField(w, key, label, extra);
      case "page": return select(label, "w._page", w.tap_action?.action === "navigate" ? w.tap_action.page : "", [["", "Aucune"], ...this.profile.pages.map((x) => [x.id, x.name])]);
      case "source": {
        const attrs = this._hass.states[w.entity]?.attributes;
        const list = attrs?.source_list || attrs?.options || [];
        const warn = w[key] ? "" : '<p class="muted">Sans source choisie, le bouton ne fait rien.</p>';
        if (!list.length) return input(label, `w.${key}`, w[key] || "") + warn;
        const options = [["", "Choisir…"], ...list.map((s) => [s, s])];
        if (w[key] && !list.includes(w[key])) options.push([w[key], `${w[key]} (absente de l'appareil)`]);
        return select(label, `w.${key}`, w[key] || "", options) + warn;
      }
      default: return "";
    }
  }

  /** Texte libre, ou modèle Jinja comme dans les cartes de Home Assistant. */
  templateField(label, key, current) {
    const rows = Math.min(8, Math.max(1, (current || "").split("\n").length));
    const shown = isTemplate(current) ? `<small class="muted">Résultat : ${esc(this.renderText(current) || "…")}</small>` : "";
    return `<label><span>${esc(label)}</span><textarea data-k="w.${key}" rows="${rows}" spellcheck="false" placeholder="Texte, ou modèle {{ … }}">${esc(current || "")}</textarea>${shown}</label>`;
  }

  actionFields(w, [gesture, label]) {
    const config = w[`${gesture}_action`];
    const key = `w.${gesture}_action`;
    const shield = config?.action === "perform-action" && config.service?.startsWith("shield_remote_center.");
    // une commande IR est une action ordinaire (remote.send_command) avec son propre formulaire
    const ir = config?.action === "perform-action" && config.service === "remote.send_command";
    let html = select(label, `${key}.action`, shield ? "src" : ir ? "ir" : config?.action || "", [["", `Par défaut : ${defaultAction(w.type, gesture)}`], ...ACTIONS]);
    if (!config) return html;
    let detail = "";
    if (config.action === "navigate")
      detail = select("Page", `${key}.page`, config.page || "", this.profile.pages.map((x) => [x.id, x.name]));
    if (config.action === "popup") {
      const popups = this.profile.popups || [];
      detail = popups.length ? select("Popup", `${key}.popup`, config.popup || "", popups.map((x) => [x.id, x.name]))
        : '<p class="muted">Crée d\'abord un popup avec « + Popup » au-dessus de l\'écran.</p>';
    }
    if (config.action === "toggle" || config.action === "more-info")
      detail = this.entityInput(config.action === "toggle" ? "Entité (vide : celle du widget)" : "Entité montrée (vide : celle du widget)", `${key}.entity`, config.entity, []);
    if (config.action === "keyboard")
      detail = this.entityInput("Shield visée (vide : celle du widget)", `${key}.entity`, config.entity, ["media_player"])
        + (config.entity || String(w.entity || "").startsWith("media_player.") ? "" : '<p class="muted">Choisis la Shield : sans elle, le clavier ne s\'ouvre pas.</p>');
    if (ir) detail = this.irFields(key, config);
    else if (shield) detail = this.shieldFields(key, config);
    else if (config.action === "perform-action") {
      const services = Object.entries(this._hass.services || {}).flatMap(([d, list]) => Object.keys(list).map((s) => `${d}.${s}`)).sort();
      detail = field("Action", `<input data-k="${key}.service" list="services" value="${esc(config.service || "")}" placeholder="ex. script.turn_on">
          <datalist id="services">${services.map((s) => `<option value="${s}"></option>`).join("")}</datalist>`)
        + this.entityInput("Cible (facultatif)", `${key}.target`, config.target, [])
        + field("Données (JSON, facultatif)", `<textarea data-k="${key}.data" rows="3" spellcheck="false">${config.data ? esc(JSON.stringify(config.data, null, 1)) : ""}</textarea>`);
    }
    return `${html}${detail ? `<div class="sub">${detail}</div>` : ""}`;
  }

  irFields(key, config) {
    const data = config.data || {};
    const command = Array.isArray(data.command) ? data.command.join(", ") : data.command ?? "";
    return this.entityInput("Télécommande (émetteur)", `${key}.target`, config.target, ["remote"])
      + input("Nom de l'appareil (ex. televiseur)", `${key}.d.device`, data.device ?? "")
      + input("Nom de la commande (ex. power ; plusieurs : séparées par des virgules)", `${key}.d.command`, command)
      + input("Répétitions (facultatif)", `${key}.d.num_repeats`, data.num_repeats ?? "", 'type="number" min="1"')
      + input("Maintien en secondes (facultatif)", `${key}.d.hold_secs`, data.hold_secs ?? "", 'type="number" min="0" step="0.1"')
      + (config.target && data.command ? "" : '<p class="muted">Il faut au moins la télécommande et la commande.</p>');
  }

  /** Formulaire d'une action SRC : elle reste une action Home Assistant ordinaire. */
  shieldFields(key, config) {
    const name = config.service.split(".")[1];
    const data = config.data || {};
    const fields = SRC_ACTIONS.find(([service]) => service === name)?.[2] || [];
    const control = ([id, label, kind, choices]) => {
      const path = `${key}.d.${id}`;
      if (kind === "bool") return select(label, path, data[id] ? 1 : 0, [[1, "Oui"], [0, "Non"]]);
      if (kind === "select") return select(label, path, data[id] ?? "", choices);
      if (kind === "entity") return this.entityInput(label, path, data[id], choices);
      return input(label, path, data[id] ?? "", kind === "number" ? 'type="number" min="0"' : "");
    };
    const shields = Object.keys(this._hass.states).filter((id) => id.startsWith("media_player.shield"));
    return select("Que faire", `${key}.service`, config.service, SRC_ACTIONS.map(([service, label]) => [`shield_remote_center.${service}`, label]))
      + this.entityInput("Shield visée", `${key}.target`, config.target, ["media_player"])
      + (config.target || !shields.length ? "" : '<p class="muted">Choisis la Shield : sans elle, l\'action échoue.</p>')
      + fields.map(control).join("")
      + field("Données (JSON, pour les boutons et les autres réglages)", `<textarea data-k="${key}.data" rows="3" spellcheck="false">${config.data ? esc(JSON.stringify(config.data, null, 1)) : ""}</textarea>`);
  }

  visibilityFields(first) {
    const test = (rule, key) => select("Condition", `${key}.invert`, rule.invert ? 1 : 0, [[0, "est égal à"], [1, "est différent de"]]) + input("État", `${key}.state`, rule.state || "on");
    const head = this.entityInput("Afficher seulement si…", "w.visible.entity", first.entity, []);
    if (!first.entity) return head;
    const more = first.more || [];
    const rows = more.map((rule, i) => `<section class="group cond">${select("Lien", `w.visible.more.${i}.or`, rule.or ? 1 : 0, [[0, "ET (les deux)"], [1, "OU (l'un ou l'autre)"]])}
      ${this.entityInput("Entité", `w.visible.more.${i}.entity`, rule.entity, [])}${test(rule, `w.visible.more.${i}`)}
      <button data-cdel="${i}">Retirer la condition</button></section>`).join("");
    const mixed = more.some((r) => r.or) && more.some((r) => !r.or);
    return head + test(first, "w.visible") + rows
      + (mixed ? '<p class="muted">Le ET passe avant le OU : « A ET B OU C » affiche la carte si A et B sont vraies, ou bien si C l\'est.</p>' : "")
      + (more.length < 10 ? this.entityInput("Ajouter une condition", "w.visible.add", "", []) : "");
  }

  inspector({ w, group }) {
    const type = TYPES[w.type];
    const filled = (key) => w[key] !== undefined && w[key] !== "";
    const tabs = [["config", "Configuration"], ...(w.type === "group" ? [] : [["actions", "Actions"]]), ["style", "Style"], ...(w.type === "group" ? [] : [["states", "États"]]), ["visible", "Visibilité"]];
    const tab = tabs.some(([k]) => k === this.itab) ? this.itab : "config";
    const fields = type.f || [];
    const styled = fields.filter(([key]) => STYLE_KEYS.includes(key));
    const look = APPEARANCE.filter(([key]) => !(w.type === "banner" && key === "text_color"));
    const elements = ELEMENTS.filter(([, , types]) => types.includes(w.type));
    // un point signale un onglet personnalisé
    const marked = {
      actions: ALL_GESTURES.some(([g]) => w[`${g}_action`]),
      style: [...look, ...elements].some(([key]) => filled(key)),
      states: Boolean(w.rules?.length),
      visible: Boolean(w.visible?.entity),
    };
    let body = "";
    if (tab === "config") {
      if (type.d) body += this.entityInput(w.type === "toggle" ? "Entité (facultative)" : "Entité", "w.entity", w.entity, type.d);
      if (!type.noName) body += TEMPLATE_TYPES.includes(w.type) ? this.templateField(type.name || "Nom affiché", "name", w.name) : input(type.name || "Nom affiché", "w.name", w.name || "");
      if (!type.noIcon) body += this.iconPicker("w", w.icon);
      if (!this.surface(w.id)) body += select("Largeur", "w.span", w.span ?? 12, type.spans || SPANS);
      let options = fields.filter(([key]) => !STYLE_KEYS.includes(key) && !(key === "gap" && w.free)).map((f) => this.widgetField(w, f)).join("");
      if (w.type === "group") options += w.free
        ? '<button data-act="group-list">Revenir à la liste</button><p class="muted">Les cartes de ce groupe se déplacent et se redimensionnent dans l\'aperçu. Tire-les hors du groupe pour les en sortir.</p>'
        : '<button class="primary" data-act="group-free">Disposer librement les cartes</button>';
      body = `<section class="group"><h3>Essentiel</h3>${body}</section>${options ? `<section class="group"><h3>Options</h3>${options}</section>` : ""}`;
    } else if (tab === "actions") {
      body = [...GESTURES, ...(type.noIcon ? [] : ICON_GESTURES)].map((g) => this.actionFields(w, g)).join("")
        + select("Droit sur la tablette", "w.perm", w.perm || "cmd", [["read", "Lecture seule"], ["cmd", "Commande"], ["pin", "Commande avec code PIN"]]);
    } else if (tab === "style") {
      const style = this.profile.style || {};
      const fallback = { card_opacity: style.card ?? 45, radius: style.radius ?? 20 };
      const all = [...styled, ...look, ...elements.map(([key, label]) => [key, label, "color"])];
      const parts = PARTS.filter(([part]) => all.some(([key]) => partOf(key) === part));
      const part = parts.some(([p]) => p === this.stylePart) ? this.stylePart : parts[0]?.[0];
      body = `${hasComposer(w.type) ? '<button class="primary wide" data-act="composer">Composer la carte…</button>' : ""}<div class="parts">${parts.map(([p, l]) => `<button data-part="${p}" class="${p === part ? "on" : ""}">${l}${all.some(([key]) => partOf(key) === p && filled(key)) ? " •" : ""}</button>`).join("")}</div>`
        + all.filter(([key]) => partOf(key) === part && (!key.startsWith("card_image_") || w.card_image) && !(this.surface(w.id) && key.startsWith("margin_")) && !(key === "gap" && w.free)).map(([key, label, kind, extra, when]) =>
          this.widgetField(w, [key, label, kind, kind === "range" && key in fallback ? [extra[0], extra[1], fallback[key]] : extra, when])).join("")
        + (marked.style ? '<button data-act="theme-reset">Reprendre le thème du dashboard</button>' : '<p class="muted">Sans réglage ici, le widget suit le thème du dashboard.</p>');
    } else if (tab === "states") {
      body = this.rulesView(w);
    } else {
      body = this.visibilityFields(w.visible || {})
        + (this.free ? '<p class="muted">Deux cartes qui ont chacune une condition peuvent être posées au même endroit. Dans l\'aperçu, retouche la pile pour choisir l\'autre.</p>' : "");
    }
    const free = Boolean(this.surface(w.id));
    return `<div class="ihead"><span class="ibadge">${icon(w.icon || type.i)}</span><h2>${type.n}</h2>
        <button data-act="dup" title="Dupliquer">${icon("content-copy")}</button><button data-act="del" title="Retirer">${icon("delete-outline")}</button><button data-act="close" title="Fermer">${icon("close")}</button></div>
      ${group ? '<p class="muted">Dans une carte groupe.</p>' : ""}${free ? this.placeFields(w) : ""}
      <div class="itabs">${tabs.map(([k, l]) => `<button data-itab="${k}" class="${k === tab ? "on" : ""}">${l}${marked[k] ? "<i></i>" : ""}</button>`).join("")}</div>
      ${body}
      <div class="moves">
      ${free ? "" : `<button data-act="up" title="Monter">${icon("arrow-up")}</button><button data-act="down" title="Descendre">${icon("arrow-down")}</button>`}
      ${group || free ? "" : `<button data-act="left" title="Colonne de gauche">${icon("arrow-left")}</button><button data-act="right" title="Colonne de droite">${icon("arrow-right")}</button>`}
      </div>`;
  }

  /* ---------- apparence selon un état ---------- */
  rulesView(w) {
    const rules = w.rules || [];
    const name = (id) => this._hass.states[id]?.attributes.friendly_name || id;
    const live = activeRule(w, this._hass.states);
    const card = (rule, i) => {
      const open = this.ruleOpen === i;
      const entity = rule.entity || w.entity;
      const state = this._hass.states[entity];
      const domain = entity ? domainOf(entity) : "";
      const usual = { cover: ["open", "closed", "opening", "closing"], climate: ["off", "heat", "cool", "auto"], media_player: ["playing", "paused", "idle", "off"], vacuum: ["docked", "cleaning", "returning", "paused", "error"], person: ["home", "not_home"], device_tracker: ["home", "not_home"], lock: ["locked", "unlocked"], sensor: [] }[domain] || ["on", "off"];
      const values = [...new Set([...usual, ...(state?.attributes.options || []), ...(state ? [state.state] : []), "unavailable"])];
      const changes = RULE_CHANGES.filter(([, , , , types]) => !types || types.includes(w.type));
      const set = changes.filter(([key]) => rule[key] !== undefined);
      const rest = changes.filter(([key]) => rule[key] === undefined);
      const change = ([key, label, kind]) => `<div class="change">${
        kind === "color" ? this.colorField(`r${i}`, key, label, rule[key])
        : kind === "icon" ? this.iconPicker(`rule:${i}`, rule.icon)
        : kind === "anim" ? select(label, `r${i}.anim`, rule.anim, [["pulse", "Clignote"], ["spin", "Tourne"], ["none", "Aucune"]])
        : kind === "hide" ? `<div class="colorrow"><span>${esc(label)}</span></div>`
        : input(label, `r${i}.secondary`, rule.secondary)
      }<button data-rdrop="${i}:${key}" title="Retirer ce changement">${icon("close")}</button></div>`;
      const summary = `${rule.entity ? name(rule.entity) : "l'état"} ${RULE_OPS.find(([op]) => op === (rule.op || "eq"))[1]} « ${rule.value ?? ""} »`;
      return `<div class="rule ${open ? "open" : ""}">
        <button class="rulehead" data-rule="${i}" aria-expanded="${open}"><span>Si ${esc(summary)}</span>${i === live ? "<em>active</em>" : ""}</button>
        ${open ? `${this.entityInput("Entité observée", `r${i}.entity`, rule.entity, [], w.entity ? `Celle du widget (${name(w.entity)})` : "Choisir une entité…")}
          <div class="when">${select("Condition", `r${i}.op`, rule.op || "eq", RULE_OPS)}
          ${field("Valeur", `<input data-k="r${i}.value" list="list-values-${i}" value="${esc(rule.value ?? "")}">`)}<datalist id="list-values-${i}">${values.map((v) => `<option value="${esc(v)}"></option>`).join("")}</datalist></div>
          <p class="muted">${state ? `État actuel : ${esc(state.state)}` : "Pas d'entité : la règle ne s'applique pas."}</p>
          <h3>Alors…</h3>
          ${set.map(change).join("") || '<p class="muted">Aucun changement pour l\'instant.</p>'}
          ${rest.length ? `<select data-radd="${i}" aria-label="Ajouter un changement"><option value="">+ Ajouter un changement</option>${rest.map(([key, label]) => `<option value="${key}">${esc(label)}</option>`).join("")}</select>` : ""}
          <div class="moves"><button data-rmove="${i}:-1" ${i ? "" : "disabled"} title="Monter">${icon("arrow-up")}</button><button data-rmove="${i}:1" ${i < rules.length - 1 ? "" : "disabled"} title="Descendre">${icon("arrow-down")}</button><button data-rdel="${i}">Supprimer la règle</button></div>` : ""}
      </div>`;
    };
    return `<p class="muted">La première règle vraie s'applique. L'aperçu montre la règle ouverte.</p>
      ${rules.map(card).join("")}
      <button data-act="add-rule">${icon("plus")} Nouvelle règle</button>`;
  }

  /* ---------- aperçu ---------- */
  /* ---------- placement libre ---------- */
  get free() {
    return Boolean(this.page.free);
  }

  /** Un réglage par format d'écran : les pages libres, et la fenêtre de tout popup. */
  get formats() {
    return Boolean(this.popup) || this.free || this.freeGroups.length > 0;
  }

  /** Écran de l'aperçu : en placement libre, c'est le format édité qui décide. */
  frame() {
    const devices = this.devices();
    const [name, a, b] = devices[this.device] || devices.a9;
    if (!this.formats) return [name, a, b];
    if (this.format === "phone") return ["Téléphone", 390, 844];
    return [name, this.format === "portrait" ? Math.min(a, b) : Math.max(a, b), this.format === "portrait" ? Math.max(a, b) : Math.min(a, b)];
  }

  /** La zone où se posent les cartes : le popup édité, sinon la page. */
  board(surface = this.page) {
    if (surface !== this.page) return this.shadowRoot.querySelector(`.screen .it[data-id="${surface.id}"] .gboard`);
    return this.shadowRoot.querySelector(this.popup ? ".screen .popup .board:not(.gboard)" : ".screen .board:not(.gboard)");
  }

  /** Fenêtre du popup telle qu'elle est affichée, en % de l'écran. */
  popupBox() {
    const zoom = this.shadowRoot.querySelector(".screen .zoom").getBoundingClientRect();
    const [refW, refH] = this.refSize();
    const own = popupRect(this.popup, this.format, Math.min(1, (refH / refW) / (zoom.height / zoom.width)));
    if (own) return [...own];
    const screen = this.shadowRoot.querySelector(".screen .zoom").getBoundingClientRect();
    const r = this.shadowRoot.querySelector(".screen .popup").getBoundingClientRect();
    return fitRect([((r.left - screen.left) / screen.width) * 100, ((r.top - screen.top) / screen.height) * 100, (r.width / screen.width) * 100, (r.height / screen.height) * 100]);
  }

  setWindow(rect, tag) {
    this.snap(tag);
    (this.popup.window ||= {})[this.format] = fitRect(rect);
    this.changed();
  }

  movePopup(event, drag) {
    const screen = this.shadowRoot.querySelector(".screen .zoom").getBoundingClientRect();
    const box = this.shadowRoot.querySelector(".screen .popup");
    const dx = ((event.clientX - drag.x) / screen.width) * 100, dy = ((event.clientY - drag.y) / screen.height) * 100;
    const [x, y, w, h] = drag.from;
    drag.rect = fitRect(drag.pwin === "size" ? [x, y, Math.min(w + dx, 100 - x), Math.min(h + dy, 100 - y)] : [x + dx, y + dy, w, h]);
    box.parentElement.className = "veil custom";
    Object.assign(box.style, { position: "absolute", left: `${drag.rect[0]}%`, top: `${drag.rect[1]}%`, width: `${drag.rect[2]}%`, height: `${drag.rect[3]}%`, maxHeight: "none" });
  }

  /** Taille (dp) de la tablette pour laquelle la version verticale est dessinée. */
  refSize() {
    // la tablette appairée qui affiche ce profil donne la vraie taille ; sinon celle de l'aperçu
    const tablet = this.info.devices.map((d) => d.profile === this.profile.id && /^(\d+)x(\d+)$/.exec(d.screen_size || ""))
      .find((m) => m && Math.min(+m[1], +m[2]) >= 500);
    const [, a, b] = tablet ? [0, +tablet[1], +tablet[2]] : this.devices()[this.device] || [];
    const style = this.profile.style || {};
    if (Math.min(a, b) >= 500) return [Math.min(a, b), Math.max(a, b)];
    return [style.ref_width || 800, style.ref_height || 1280];
  }

  /** Format que les modifications touchent : un téléphone sans disposition propre montre la verticale. */
  layoutKey(surface = this.page) {
    return this.format === "phone" && !surface.layout?.phone ? "portrait" : this.format;
  }

  /** La page garde les positions de ce format telles qu'elles sont affichées, avant d'en changer une. */
  places(surface = this.page) {
    const key = this.layoutKey(surface);
    const all = Object.fromEntries(resolve(surface, key));
    (surface.layout ||= {})[key] = all;
    return all;
  }

  /** Pose un widget neuf à l'endroit voulu s'il est libre, sinon à la première place. */
  putNew(w, at, surface = this.page) {
    const all = this.places(surface);
    delete all[w.id];
    const others = obstacles(surface, Object.entries(all), w);
    let [width, height] = defaultSize(w);
    if (this.layoutKey(surface) === "phone") width = Math.max(12, width);
    const wanted = at && fit([at[0], at[1], width, height]);
    all[w.id] = wanted && !others.some((p) => clash(p, wanted)) ? wanted : spot(others, width, height);
  }

  addFree(type, at) {
    this.snap();
    const places = this.places();
    const w = this.newWidget(type);
    delete w.span;
    if (type === "group") w.free = true;
    this.page.cols[0].push(w);
    this.page.layout[this.layoutKey()] = places;
    this.putNew(w, at);
    this.sel = this.shown = w.id;
    this.changed();
  }

  /** Une page en colonnes devient libre : chaque carte reste là où l'aperçu la dessine. */
  toFree() {
    this.snap();
    const page = this.page;
    const popup = Boolean(this.popup);
    this.format = "landscape";
    this.render();
    const screen = this.shadowRoot.querySelector(".screen .zoom");
    const [, width] = this.frame();
    const style = this.profile.style || {};
    const inner = width / ((style.size || 100) / 100);
    const edge = page.margin ?? 22;
    const left = (style.nav || "bottom") === "left" ? 88 : edge;
    const top = style.nav === "top" ? 92 : 20;
    const box = screen.getBoundingClientRect();
    const scale = box.width / inner;
    // dans un popup, la grille part du bord de ses colonnes
    const area = popup && screen.querySelector(".popup .pcols").getBoundingClientRect();
    const originX = popup ? (area.left - box.left) / scale - 4.5 : left;
    const originY = popup ? (area.top - box.top) / scale : top;
    const cell = (popup ? area.width / scale + 9 : inner - left - edge) / COLS;
    const found = [];
    for (const w of page.cols.flat()) {
      const el = screen.querySelector(`${popup ? ".popup " : ""}.it[data-id="${w.id}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const scrolled = el.closest(popup ? ".pcols" : ".col")?.scrollTop || 0;
      // 4,5 px de retrait autour de chaque carte dans sa case
      const x = ((r.left - box.left) / scale - originX - 4.5) / cell;
      const y = ((r.top - box.top) / scale + scrolled - originY - 4.5) / ROW;
      found.push([w.id, fit([x, y, (r.width / scale + 9) / cell, Math.ceil((r.height / scale + 9) / ROW)])]);
    }
    const placed = [];
    const layout = {};
    for (const [id, place] of found.sort((a, b) => a[1][1] - b[1][1] || a[1][0] - b[1][0])) {
      // l'arrondi peut faire mordre deux voisines : la seconde descend
      while (placed.some((p) => clash(p, place))) place[1]++;
      placed.push(place);
      layout[id] = place;
    }
    page.free = true;
    page.layout = { landscape: layout };
    this.sel = null;
    this.changed();
  }

  /** Pose une carte dans un groupe libre, à l'endroit visé si la place est libre. */
  putInside(group, w, at) {
    const surface = this.inner(group);
    const all = this.places(surface);
    delete w.span;
    surface.cols[0].push(w);
    surface.layout[this.layoutKey(surface)] = all;
    this.putNew(w, at, surface);
  }

  /** Un groupe posé librement s'agrandit quand ses cartes n'y tiennent plus ; ce qui le gêne descend. */
  roomFor(groupId) {
    const surface = groupId && this.surface(groupId);
    const card = this.shadowRoot.querySelector(`.screen [data-cell="${groupId}"] .gcard`);
    const board = card?.querySelector(".gboard");
    if (!surface || !board) return;
    const box = card.getBoundingClientRect();
    const scale = box.width / card.offsetWidth;
    // 4,5 px : la grille déborde d'autant de la marge de la carte ; 9 px : retrait de la case
    const need = (board.getBoundingClientRect().bottom - box.top) / scale + parseFloat(getComputedStyle(card).paddingBottom) - 4.5;
    const all = this.places(surface);
    const [x, y, w, h] = all[groupId];
    const rows = Math.min(400, Math.ceil((need + 9) / ROW - 0.05));
    if (rows <= h) return;
    all[groupId] = [x, y, w, rows];
    const settled = new Map([[groupId, all[groupId]]]);
    const widgets = surface.cols.flat();
    for (const [id, place] of Object.entries(all).filter(([id]) => id !== groupId).sort((a, b) => a[1][1] - b[1][1])) {
      const moved = [...place];
      const widget = widgets.find((o) => o.id === id);
      while (obstacles(surface, settled, widget).some((p) => clash(p, moved))) moved[1]++;
      all[id] = moved;
      settled.set(id, moved);
    }
    this.renderPreview();
  }

  /** Carte tirée hors de sa surface : vers un groupe, un onglet, une colonne ou la page. */
  transfer(id, zone, x, y) {
    const target = zone && !/^c\d$/.test(zone) ? this.find(zone.split(":")[0]).w : null;
    const group = target?.free && !zone.includes(":") ? target : null;
    const at = group ? this.cellAt(x, y, this.board(this.inner(group))) : !zone && this.free ? this.cellAt(x, y) : null;
    this.snap();
    const found = this.find(id);
    const [moved] = found.list.splice(found.i, 1);
    if (group) this.putInside(group, moved, at);
    else if (!zone && this.free) {
      const places = this.places();
      delete moved.span;
      this.page.cols[0].push(moved);
      this.page.layout[this.layoutKey()] = places;
      this.putNew(moved, at);
    } else {
      moved.span ??= 12;
      this.listOf(zone || "c0").push(moved);
    }
    this.sel = moved.id;
    this.changed();
    this.roomFor(group?.id);
  }

  /** Les cartes d'un groupe restent là où l'aperçu les dessine, et deviennent déplaçables. */
  freeGroup(id) {
    this.snap();
    this.render();
    const group = this.find(id).w;
    const zone = this.shadowRoot.querySelector(`.screen .it[data-id="${id}"] .flow[data-zone="${id}"]`);
    const found = [];
    if (zone) {
      const box = zone.getBoundingClientRect();
      const scale = box.width / zone.offsetWidth;
      const cell = (zone.offsetWidth + 9) / COLS;
      for (const w of group.items || []) {
        const el = zone.querySelector(`:scope > .it[data-id="${w.id}"]`);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        found.push([w.id, fit([(r.left - box.left) / scale / cell, (r.top - box.top) / scale / ROW, (r.width / scale + 9) / cell, Math.ceil((r.height / scale + 9) / ROW)])]);
      }
    }
    const placed = [];
    const layout = {};
    for (const [item, place] of found.sort((a, b) => a[1][1] - b[1][1] || a[1][0] - b[1][0])) {
      while (placed.some((p) => clash(p, place))) place[1]++;
      placed.push(place);
      layout[item] = place;
    }
    group.free = true;
    group.layout = { landscape: layout, portrait: clone(layout) };
    this.changed();
    this.roomFor(id);
  }

  /** Retour à la suite de cartes, dans l'ordre où elles sont posées. */
  listGroup(id) {
    this.snap();
    const group = this.find(id).w;
    const places = resolve(this.inner(group), this.format);
    group.items.sort((a, b) => places.get(a.id)[1] - places.get(b.id)[1] || places.get(a.id)[0] - places.get(b.id)[0]);
    for (const w of group.items) w.span = SPANS.map(([v]) => v).reduce((best, v) => (Math.abs(v * 2 - places.get(w.id)[2]) < Math.abs(best * 2 - places.get(w.id)[2]) ? v : best));
    delete group.free;
    delete group.layout;
    this.changed();
  }

  /** Case de la grille sous le pointeur. */
  cellAt(x, y, board = this.board()) {
    const r = board?.getBoundingClientRect();
    if (!r || x < r.left || x > r.right || y < r.top - 20) return null;
    const scale = r.width / board.offsetWidth;
    return [Math.floor((x - r.left) / (r.width / COLS)), Math.max(0, Math.floor((y - r.top) / (ROW * scale)))];
  }

  moveFree(event, drag, again) {
    const board = this.board(drag.surface);
    const scroller = board.closest(".freeform, .pfree, .col");
    drag.scrolled ??= scroller.scrollTop;
    drag.last = { clientX: event.clientX, clientY: event.clientY };
    const cell = board.querySelector(`[data-cell="${drag.free}"]`);
    const r = board.getBoundingClientRect();
    const scale = r.width / board.offsetWidth;
    const dx = Math.round((event.clientX - drag.x) / (r.width / COLS));
    // le défilement depuis la prise de la carte compte comme un déplacement
    const dy = Math.round((event.clientY - drag.y) / (ROW * scale) + (scroller.scrollTop - drag.scrolled) / ROW);
    const [x, y, w, h] = drag.from;
    drag.place = fit(drag.size ? [x, y, w + dx, h + dy] : [x + dx, y + dy, w, h]);
    cell.style.left = `${(drag.place[0] / COLS) * 100}%`;
    cell.style.top = `${drag.place[1] * ROW}px`;
    cell.style.width = `${(drag.place[2] / COLS) * 100}%`;
    cell.style.height = `${drag.place[3] * ROW}px`;
    board.style.height = `${Math.max(board.offsetHeight, (drag.place[1] + drag.place[3]) * ROW)}px`;
    // lâchée sur un groupe elle y entre, tirée hors du sien elle en sort
    this.clearMarks();
    delete drag.into;
    if (!drag.size && !["group", "tabs"].includes(this.find(drag.free).w.type)) this.target(event, drag, cell);
    const others = obstacles(drag.surface, resolve(drag.surface, this.format), this.find(drag.free).w);
    drag.bad = drag.into === undefined && others.some((p) => clash(p, drag.place));
    cell.classList.add("moving");
    cell.classList.toggle("bad", drag.bad);
    if (!again) this.autoScroll(drag, scroller);
  }

  target(event, drag, cell) {
    cell.style.pointerEvents = "none";
    const under = this.shadowRoot.elementFromPoint(event.clientX, event.clientY);
    cell.style.pointerEvents = "";
    if (!under?.closest(".screen")) return;
    const home = drag.surface === this.page ? null : drag.surface.id;
    const hit = under.closest(".screen [data-zone], .screen [data-group]");
    let zone = hit?.dataset.zone || hit?.dataset.group || null;
    if (zone && /^c\d$/.test(zone) && this.free) zone = null;
    if (zone === home || (home && under.closest(`.it[data-id="${home}"]`) && (!zone || !under.closest(`.it[data-id="${home}"] [data-zone]`)))) return;
    // une carte superposable se pose sur un groupe sans y entrer
    if (!home && (!zone || this.find(drag.free).w.overlap)) return;
    drag.into = zone;
    hit?.classList.add("zone-on");
  }

  /** Carte tirée près du haut ou du bas de l'écran : la page défile tant qu'on y reste. */
  autoScroll(drag, scroller) {
    clearInterval(this.scrollTimer);
    const r = scroller.getBoundingClientRect();
    const y = drag.last.clientY;
    const step = y > r.bottom - 50 ? 12 : y < r.top + 40 && scroller.scrollTop > 0 ? -12 : 0;
    if (!step) return;
    this.scrollTimer = setInterval(() => {
      if (this.drag !== drag || !scroller.isConnected) return clearInterval(this.scrollTimer);
      scroller.scrollTop += step;
      this.moveFree(drag.last, drag, true);
    }, 40);
  }

  /** Cartes superposées sous le pointeur : la suivante après celle déjà choisie. */
  below(drag) {
    const found = new Set(this.shadowRoot.elementsFromPoint(drag.x, drag.y).map((e) => e.closest?.(".screen [data-cell]")?.dataset.cell).filter(Boolean));
    const pile = (this.surface(this.sel) || this.page).cols.flat().map((w) => w.id).filter((id) => found.has(id));
    return pile.length > 1 ? pile[(pile.indexOf(this.sel) + 1) % pile.length] : null;
  }

  /** Amène dans l'écran la carte qu'on vient d'ajouter plus bas. */
  reveal(host) {
    const cell = host.querySelector(`[data-cell="${this.shown}"]`);
    this.shown = null;
    const scroller = cell?.closest(".freeform, .pfree");
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    const scale = box.height / scroller.offsetHeight;
    const r = cell.getBoundingClientRect();
    const top = (r.top - box.top) / scale + scroller.scrollTop;
    if (r.top < box.top || r.bottom > box.bottom) scroller.scrollTop = Math.max(0, top - 40);
  }

  dropFree(drag) {
    this.clearMarks();
    if (drag.into !== undefined) return this.transfer(drag.free, drag.into, drag.x2, drag.y2);
    // chevauchement refusé : la carte revient à sa place
    if (drag.bad || !drag.place || drag.place.join() === drag.from.join()) return this.renderPreview();
    this.snap();
    this.places(drag.surface)[drag.free] = drag.place;
    this.changed();
    this.roomFor(drag.surface.id);
  }

  nudge(event) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    const el = event.composedPath()[0];
    const surface = this.tab === "dash" && this.sel && this.surface(this.sel);
    if (!step || !surface || el.closest?.("input,select,textarea")) return;
    const current = resolve(surface, this.format).get(this.sel);
    if (!current) return;
    event.preventDefault();
    const [x, y, w, h] = current;
    this.setPlace(fit(event.shiftKey ? [x, y, w + step[0], h + step[1]] : [x + step[0], y + step[1], w, h]), "nudge");
  }

  setPlace(place, tag) {
    const surface = this.surface(this.sel);
    const others = obstacles(surface, resolve(surface, this.format), this.find(this.sel).w);
    if (others.some((p) => clash(p, place))) return this.render();
    this.snap(tag);
    this.places(surface)[this.sel] = place;
    this.changed();
    this.roomFor(surface.id);
  }

  /** Met la carte devant (1) ou derrière (-1) toutes celles de sa surface. */
  setLayer(w, side) {
    const others = this.surface(w.id).cols.flat().filter((o) => o.id !== w.id).map((o) => o.layer || 0);
    const layer = Math.max(-100, Math.min(100, side > 0 ? Math.max(0, ...others) + 1 : Math.min(0, ...others) - 1));
    w.layer = layer;
  }

  placeFields(w) {
    const [x, y, width, height] = resolve(this.surface(w.id), this.format).get(w.id);
    const box = (label, i, value, min, max) => `<label><span>${label}</span><input type="number" data-k="pos.${i}" value="${value}" min="${min}" max="${max}"></label>`;
    return `<div class="placebox">${box("Gauche", 0, x, 0, COLS - 1)}${box("Haut", 1, y, 0, 2000)}${box("Largeur", 2, width, 2, COLS)}${box("Hauteur", 3, height, 3, 400)}</div>`
      + select("Superposable", "w.overlap", w.overlap ? 1 : 0, [[0, "Non"], [1, "Oui"]])
      + (w.overlap ? '<div class="moves"><button data-layer="1">Premier plan</button><button data-layer="-1">Arrière-plan</button></div>' : "");
  }

  /** Les listes courtes deviennent des boutons ; le <select> caché reste la valeur. */
  enhance() {
    for (const list of this.shadowRoot.querySelectorAll(".inspector select[data-k]")) {
      const choices = [...list.options];
      const yesNo = choices.length === 2 && choices[0].text === "Oui" && choices[1].text === "Non";
      if (!yesNo && (choices.length > 4 || choices.reduce((n, o) => n + o.text.length, 0) > 34)) continue;
      const box = document.createElement("span");
      if (yesNo) {
        const on = list.value === choices[0].value;
        box.innerHTML = `<button type="button" role="switch" aria-checked="${on}" class="switch ${on ? "on" : ""}" data-seg="${esc(choices[on ? 1 : 0].value)}"><i></i></button>`;
        list.parentElement.classList.add("inline-switch");
      } else {
        box.className = "segments";
        box.innerHTML = choices.map((o) => `<button type="button" class="${o.value === list.value ? "on" : ""}" data-seg="${esc(o.value)}">${esc(o.text)}</button>`).join("");
      }
      list.hidden = true;
      list.after(box);
    }
  }

  /* ---------- éditeur de carte ---------- */
  composerView() {
    const w = this.find(this.composer)?.w;
    if (!w) return "";
    const look = w.look || {};
    const composed = look.composed && COMPOSABLE.includes(w.type);
    const parts = [];
    if (DRESSABLE.includes(w.type)) parts.push(["icon", "Icône"], ["primary", "Texte principal"], ["secondary", "Texte secondaire"]);
    if (BUTTONED.includes(w.type)) parts.push(["button", "Boutons"]);
    if (composed) parts.push(["active", "Apparence si actif"]);
    const part = parts.some(([k]) => k === this.lookPart) ? this.lookPart : parts[0][0];
    const spec = look[part] || {};
    const slider = (label, key, min, max, fallback) => `<label><span>${label} : <b>${spec[key] ?? fallback}</b></span><input type="range" data-look="${part}.${key}" min="${min}" max="${max}" value="${spec[key] ?? fallback}"></label>`;
    const tone = (label, key) => `<div class="colorrow"><span>${label}</span><input type="color" data-look="${part}.${key}" value="${spec[key] || "#ffffff"}" aria-label="${label}" class="${spec[key] ? "" : "unset"}">${spec[key] ? `<button data-lookset="${part}.${key}:" title="Automatique">✕</button>` : ""}</div>`;
    const choice = (label, key, list, fallback) => `<div class="field"><span>${label}</span><span class="segments">${list.map(([v, l]) => `<button data-lookset="${part}.${key}:${v}" class="${String(spec[key] ?? fallback) === String(v) ? "on" : ""}">${l}</button>`).join("")}</span></div>`;
    const where = (x, y) => `<div class="field"><span>Position dans la carte</span><div class="anchors">${[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) =>
      `<button data-anchor="${part}:${col}:${row}" class="${(spec.x ?? x) === col && (spec.y ?? y) === row ? "on" : ""}" aria-label="colonne ${col + 1}, ligne ${row + 1}">•</button>`)).join("")}</div></div>
      ${slider("Décalage horizontal", "dx", -150, 150, 0)}${slider("Décalage vertical", "dy", -150, 150, 0)}`;
    const hide = (key, on) => `<label class="inline"><input type="checkbox" data-lookflag="${key}" ${on ? "checked" : ""}> Masquer cet élément</label>`;
    let fields = "";
    if (part === "icon") {
      fields = hide("icon", spec.hide) + slider("Taille", "size", 12, 140, composed ? 40 : 22) + tone(composed ? "Couleur au repos" : "Couleur", "color")
        + (composed ? tone("Couleur quand actif", "on_color") : "") + choice("Fond rond", "halo", [["none", "Sans"], ["soft", "Discret"], ["solid", "Plein"]], composed ? "none" : "") + (composed ? where(1, 1) : "");
    } else if (part === "primary" || part === "secondary") {
      fields = hide(part, part === "primary" ? w.hide_primary : w.hide_secondary) + slider("Taille", "size", 8, 48, part === "primary" ? 15 : 12)
        + choice("Graisse", "weight", [[400, "Normal"], [500, "Moyen"], [700, "Gras"]], "") + tone("Couleur", "color") + (composed ? where(1, 2) : "");
    } else if (part === "button") {
      fields = choice("Style", "style", [["filled", "Plein"], ["tonal", "Teinté"], ["outline", "Contour"], ["ghost", "Nu"]], "filled")
        + choice("Forme", "shape", [["square", "Carré"], ["round", "Arrondi"], ["circle", "Rond"]], "") + tone("Couleur", "color")
        + '<p class="muted">La taille des boutons se règle dans Style › Boutons.</p>';
    } else {
      fields = tone("Fond", "bg") + slider("Opacité du fond", "bg_opacity", 0, 100, 45) + tone("Texte", "text")
        + choice("Texte en gras", "bold", [["true", "Oui"], ["false", "Non"]], "false") + '<p class="muted">L’icône active se règle dans « Icône ».</p>';
    }
    const same = widgetsOf(this.profile).filter((x) => x.type === w.type && x.id !== w.id).length;
    return `<div class="modal composer"><div class="dialog">
      <div class="dhead"><h2>Composer la carte · ${esc(TYPES[w.type].n)}</h2><span class="grow"></span>
        ${same ? `<button data-act="look-all">Appliquer aux ${same} autres « ${esc(TYPES[w.type].n)} »</button>` : ""}
        <button data-act="look-reset" ${w.look ? "" : "disabled"}>Réinitialiser</button><button class="primary" data-act="look-close">Terminé</button></div>
      <div class="cbody">
        <div class="cparts">${parts.map(([k, l]) => `<button data-lookpart="${k}" class="${k === part ? "on" : ""}">${l}${look[k] ? " •" : ""}</button>`).join("")}
          ${COMPOSABLE.includes(w.type) ? `<label class="inline free-toggle"><input type="checkbox" data-lookflag="composed" ${composed ? "checked" : ""}> Placer les éléments librement</label>` : ""}</div>
        <div class="cstage"><div id="cpreview"></div></div>
        <div class="cfields" data-scroll="composer">${fields}</div>
      </div></div></div>`;
  }

  /** La carte seule, à la taille qu'elle a sur la page. */
  renderComposer() {
    const host = this.shadowRoot.getElementById("cpreview");
    const w = host && this.find(this.composer)?.w;
    if (!w) return;
    const [, , cw, ch] = (this.surface(w.id) && resolve(this.surface(w.id), this.format).get(w.id)) || [0, 0, ...defaultSize(w)];
    const width = Math.round(cw * 51.5), height = ch * ROW;
    const fake = { style: { ...(this.profile.style || {}), nav: "none", size: 100 }, popups: [], pages: [{ name: "", free: true, margin: 0, cols: [[w]], layout: { landscape: { [w.id]: [0, 0, 24, ch] } } }] };
    const assets = { format: "landscape", image: (id) => this.image(id), history: (entity, hours) => this.curve(entity, hours), text: (source) => this.renderText(source) };
    host.innerHTML = screenHTML(fake, 0, this._hass, null, ["", width, height + 60], assets, null);
  }

  /** Écrit un réglage de l'éditeur de carte ; une valeur vide l'efface. */
  setLook(path, value) {
    const w = this.find(this.composer).w;
    const [part, key] = path.split(".");
    const look = (w.look ||= {});
    const spec = (look[part] ||= {});
    if (value === "") delete spec[key];
    else spec[key] = value;
    this.tidyLook(w);
  }

  tidyLook(w) {
    for (const [key, value] of Object.entries(w.look || {})) if (typeof value === "object" && !Object.keys(value).length) delete w.look[key];
    if (w.look && !Object.keys(w.look).length) delete w.look;
  }

  renderPreview() {
    const host = this.shadowRoot.getElementById("device");
    if (!host) return;
    const tops = [...host.querySelectorAll(".col")].map((c) => c.scrollTop);
    const scrolled = host.querySelector(".freeform")?.scrollTop || 0;
    const inPopup = host.querySelector(".pfree")?.scrollTop || 0;
    const assets = { format: this.format, ref: this.refSize(), tab: this.tabAt, image: (id) => this.image(id), history: (entity, hours) => this.curve(entity, hours), text: (source) => this.renderText(source),
      // la règle en cours d'édition est montrée même si elle n'est pas vraie
      force: this.itab === "states" && this.sel && this.ruleOpen >= 0 ? { id: this.sel, index: this.ruleOpen } : null };
    host.innerHTML = screenHTML(this.profile, this.pageIndex, this._hass, this.sel, this.frame(), assets, this.popup);
    const freeform = host.querySelector(".freeform");
    if (freeform) freeform.scrollTop = scrolled;
    const pfree = host.querySelector(".pfree");
    if (pfree) pfree.scrollTop = inPopup;
    host.classList.toggle("astablet", Boolean(this.asTablet));
    // trait « bas de l'écran » : ce qui est dessous demande de faire défiler
    const page = host.querySelector(".freeform");
    const screen = host.querySelector(".screen .zoom");
    if (page && screen) page.style.setProperty("--fold", `${screen.offsetHeight - parseFloat(page.style.paddingTop || 0)}px`);
    // cartes à condition empilées : la masquée passe derrière, celle qu'on règle devant.
    // Les cartes superposables gardent leur profondeur réelle.
    for (const cell of host.querySelectorAll(".cell")) {
      const w = this.find(cell.dataset.cell)?.w;
      cell.style.zIndex = w?.overlap ? "" : cell.dataset.cell === this.sel ? 2 : cell.querySelector(":scope > .it.faded") ? -1 : "";
    }
    if (this.shown) this.reveal(host);
    host.querySelectorAll(".col").forEach((c, i) => (c.scrollTop = tops[i] || 0));
    this._seen = this.entityStates();
    this.fit();
  }

  fit() {
    const stage = this.shadowRoot.getElementById("stage");
    const host = this.shadowRoot.getElementById("device");
    if (!stage || !host) return;
    const [, width, height] = this.frame();
    const scale = Math.min(stage.clientWidth / (width + 44), Math.max(360, window.innerHeight - 290) / (height + 44));
    host.style.transform = `scale(${scale})`;
    host.style.left = `${Math.max(0, (stage.clientWidth - (width + 44) * scale) / 2)}px`;
    stage.style.height = `${(height + 44) * scale}px`;
  }

  entityStates() {
    const ids = [...this.profile.pages[this.pageIndex].cols, ...(this.popup?.cols || [])].flat().flatMap((w) => [w, ...kids(w).flatMap((x) => [x, ...kids(x)])]).flatMap((w) => [
      ...(w.lines || []).map((r) => r.entity), ...(w.inputs || []).map((r) => r.entity), ...(w.servers || []).map((r) => r.entity), ...(w.toggles || []).map((r) => r.entity),
      ...(w.categories || []).flatMap((r) => r.entities || []), w.hum_entity, w.window_entity, w.mode_entity, w.energy_entity,
      w.entity, w.temp_entity, w.light_entity, w.power_entity, w.weather_entity, w.badge_entity, w.angle_entity, w.map_entity, w.floor_entity,
      w.visible?.entity, ...(w.visible?.more || []).map((r) => r.entity), ...(w.entities || []), ...(w.rooms || []), ...(w.rules || []).map((r) => r.entity),
    ]);
    return ids.filter(Boolean).map((id) => this._hass.states[id]);
  }

  /* Home Assistant pousse ses états en continu : on ne redessine que si la page affichée change. */
  livePreview() {
    if (this.tab !== "dash" || !this.info || this.drag?.moved) return;
    const now = this.entityStates();
    if (now.length !== this._seen?.length || now.some((s, i) => s !== this._seen[i])) this.renderPreview();
  }

  /* ---------- glisser-déposer ---------- */
  onDown(event) {
    this._swallow = false;
    this.drag = null;
    if (this.tab !== "dash" || event.button > 0) return;
    const path = event.composedPath().filter((n) => n.dataset);
    if (path.some((n) => n.dataset.goto !== undefined || n.dataset.gopopup !== undefined)) return;
    const pick = path.find((n) => n.dataset.tabsel !== undefined);
    if (pick) {
      const [wid, index] = pick.dataset.tabsel.split(":");
      this.tabAt[wid] = Number(index);
      this.sel = wid;
      this._swallow = true;
      this.render();
      return;
    }
    const pwin = this.popup && path.find((n) => n.dataset.pwin)?.dataset.pwin;
    if (pwin) {
      event.preventDefault();
      this.drag = { pwin, from: this.popupBox(), x: event.clientX, y: event.clientY };
      return;
    }
    const tab = path.find((n) => n.dataset.page !== undefined);
    if (tab) { this.drag = { page: Number(tab.dataset.page), x: event.clientX, y: event.clientY }; return; }
    const grip = path.find((n) => n.dataset.grip)?.dataset.grip;
    const cell = path.find((n) => n.dataset.cell)?.dataset.cell;
    const surface = cell && this.surface(grip || cell);
    if (surface && (grip || path.find((n) => n.classList?.contains("it"))?.dataset.id === cell)) {
      event.preventDefault();
      this.drag = { free: grip || cell, size: Boolean(grip), surface, from: resolve(surface, this.format).get(grip || cell), x: event.clientX, y: event.clientY };
      return;
    }
    const add = path.find((n) => n.dataset.add)?.dataset.add;
    const id = path.find((n) => n.classList?.contains("it"))?.dataset.id;
    if (!add && !id) return;
    if (id) event.preventDefault();
    this.drag = { add, id, x: event.clientX, y: event.clientY };
  }

  onMove(event) {
    const drag = this.drag;
    if (!drag || (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6)) return;
    drag.moved = true;
    drag.to = null;
    drag.x2 = event.clientX;
    drag.y2 = event.clientY;
    if (drag.pwin) return this.movePopup(event, drag);
    if (drag.free) return this.moveFree(event, drag);
    this.clearMarks();
    if (drag.page !== undefined) {
      const over = this.shadowRoot.elementFromPoint(event.clientX, event.clientY)?.closest("[data-page]");
      if (over) { over.classList.add("zone-on"); drag.to = Number(over.dataset.page); }
      return;
    }
    for (const col of this.shadowRoot.querySelectorAll(".screen .col")) {
      const r = col.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right) continue;
      if (event.clientY > r.bottom - 40) col.scrollTop += 24;
      else if (event.clientY < r.top + 40) col.scrollTop -= 24;
    }
    let zone = this.shadowRoot.elementFromPoint(event.clientX, event.clientY)?.closest(".screen [data-zone], .screen .col");
    if (zone?.classList.contains("col")) zone = zone.querySelector("[data-zone]");
    const isGroup = ["group", "tabs"].includes(drag.add) || (drag.id && ["group", "tabs"].includes(this.find(drag.id)?.w.type));
    while (zone && isGroup && !/^c\d$/.test(zone.dataset.zone)) zone = zone.parentElement.closest("[data-zone]");
    if (!zone || zone.dataset.zone === drag.id) return;
    const kids = [...zone.children].filter((e) => e.classList.contains("it") && e.dataset.id !== drag.id);
    let i = kids.findIndex((e) => {
      const r = e.getBoundingClientRect();
      // carte sur toute la largeur : sa moitié haute la précède ; carte en grille : sa moitié gauche
      const full = r.width > zone.getBoundingClientRect().width * 0.7;
      if (full) return event.clientY < r.top + r.height / 2;
      return event.clientY < r.top || (event.clientY < r.bottom && event.clientX < r.left + r.width / 2);
    });
    if (i < 0) i = kids.length;
    zone.classList.add("zone-on");
    if (kids[i]) kids[i].classList.add("insb");
    else kids[kids.length - 1]?.classList.add("insa");
    drag.to = { zone: zone.dataset.zone, before: kids[i]?.dataset.id };
  }

  clearMarks() {
    this.shadowRoot.querySelectorAll(".insb,.insa,.zone-on").forEach((e) => e.classList.remove("insb", "insa", "zone-on"));
  }

  onUp() {
    clearInterval(this.scrollTimer);
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    this.clearMarks();
    if (drag.pwin) {
      this._swallow = true;
      if (drag.moved && drag.rect) return this.setWindow(drag.rect);
      // simple toucher sur la fenêtre : ses réglages
      this.sel = null; this.side = "page";
      return this.render();
    }
    if (drag.page !== undefined) {
      if (!drag.moved) return;
      this._swallow = true;
      if (drag.to !== null) this.movePage(drag.page, drag.to);
      return;
    }
    if (drag.free && drag.moved) { this._swallow = true; this.sel = drag.free; return this.dropFree(drag); }
    if (!drag.moved) {
      drag.id ||= drag.free;
      if (drag.id && drag.id === this.sel) drag.id = this.below(drag) || drag.id;
      // simple toucher sur un widget de l'aperçu : on le sélectionne
      if (drag.id) { this._swallow = true; if (this.sel !== drag.id) { this.ruleOpen = -1; this.palette = null; } this.sel = drag.id; this._tag = null; this.render(); }
      return;
    }
    this._swallow = true;
    const { to } = drag;
    // en placement libre, lâcher sur la grille pose la carte à cet endroit
    if (this.free && (!to || /^c\d$/.test(to.zone))) {
      const at = this.cellAt(drag.x2, drag.y2);
      if (!at) return this.renderPreview();
      if (drag.add) return this.addFree(drag.add, at);
      this.snap();
      const places = this.places();
      const found = this.find(drag.id);
      const [moved] = found.list.splice(found.i, 1);
      delete moved.span;
      this.page.cols[0].push(moved);
      this.page.layout[this.layoutKey()] = places;
      this.putNew(moved, at);
      this.sel = moved.id;
      return this.changed();
    }
    if (!to) return this.renderPreview();
    this.snap();
    let moved;
    if (drag.add) moved = this.newWidget(drag.add);
    else {
      const found = this.find(drag.id);
      [moved] = found.list.splice(found.i, 1);
    }
    const into = !to.zone.includes(":") && !/^c\d$/.test(to.zone) && this.find(to.zone)?.w;
    if (into?.free) {
      this.putInside(into, moved, this.cellAt(drag.x2, drag.y2, this.board(this.inner(into))));
      this.sel = moved.id;
      this.changed();
      return this.roomFor(into.id);
    }
    const list = this.listOf(to.zone);
    const at = list.findIndex((w) => w.id === to.before);
    list.splice(at < 0 ? list.length : at, 0, moved);
    this.sel = moved.id;
    this.changed();
  }

  listOf(zone) {
    if (/^c\d$/.test(zone)) return this.page.cols[Number(zone[1])];
    const [id, tab] = zone.split(":");
    const owner = this.find(id).w;
    return tab === undefined ? owner.items : (owner.tabs[Number(tab)].items ||= []);
  }

  tabAt = {};

  /** Fenêtre d'ajout de widget : recherche, catégories et aperçu de chaque carte. */
  pickerView() {
    const base = { ...(this.profile.style || {}) };
    const shown = Object.entries(TYPES).map(([k, t]) => {
      let preview = "";
      try {
        const w = this.newWidget(k);
        const fake = { style: base, pages: [{ name: "", cols: [[w]], maxWidth: 0 }], popups: [] };
        preview = screenHTML(fake, 0, this._hass, null, ["", 300, 150], { image: () => "", history: () => null, text: (source) => this.renderText(source) }, null);
      } catch (e) { preview = ""; }
      return `<button class="pick" data-add="${k}" data-cat="${esc(t.cat)}" data-text="${esc(`${t.n} ${t.cat} ${t.i}`.toLowerCase())}">
        <span class="thumb">${preview}</span><b>${icon(t.i)} ${esc(t.n)}</b><small>${esc(t.cat)}</small></button>`;
    }).join("");
    return `<div class="modal" data-act="picker-close"><div class="dialog" data-stay>
      <div class="dhead"><input data-picker-q placeholder="Rechercher un widget…" autofocus><button data-act="picker-close">✕</button></div>
      <div class="cats"><button data-pcat="" class="on">Tous</button>${CATEGORIES.map((c) => `<button data-pcat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <div class="grid">${shown}</div></div></div>`;
  }

  /* ---------- import d'une carte Lovelace ---------- */
  yamlView() {
    const { text, result } = this.yaml;
    return `<div class="modal" data-act="yaml-close"><div class="dialog yaml" data-stay>
      <div class="dhead"><b>Importer une carte Lovelace</b><button data-act="yaml-close">✕</button></div>
      <textarea data-yaml spellcheck="false" placeholder="Colle le YAML d'une carte, d'une liste de cartes ou d'une vue (cards:). Il est analysé tout seul.">${esc(text)}</textarea>
      <div class="yresult">${this.yamlFound()}</div>
      <div class="yfoot"><button class="primary" data-act="yaml-add" ${result?.widgets.length ? "" : "disabled"}>Ajouter</button></div></div></div>`;
  }

  yamlFound() {
    const { result, error, busy } = this.yaml;
    if (busy) return '<p class="muted">Analyse…</p>';
    if (error) return `<p class="warn">${esc(error)}</p>`;
    if (!result) return "";
    return `<div class="yfound">${result.widgets.length
      ? `<b>${result.widgets.length} widget(s) :</b><ul>${result.widgets.map((w) => `<li>${esc(TYPES[w.type].n)}${w.name || w.entity || w.source ? ` · ${esc(w.name || w.entity || w.source)}` : ""}</li>`).join("")}</ul>`
      : "<b>Rien à ajouter.</b>"}${result.notes.length ? `<b>Non repris ou à vérifier :</b><ul class="ynotes">${result.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}</div>`;
  }

  /** Ne redessine que le résultat : la saisie garde le curseur. */
  showYaml() {
    const host = this.shadowRoot.querySelector(".yresult");
    if (!host) return;
    host.innerHTML = this.yamlFound();
    this.shadowRoot.querySelector('[data-act="yaml-add"]').disabled = !this.yaml.result?.widgets.length;
  }

  async readYaml() {
    const yaml = this.yaml;
    if (!yaml) return;
    const text = yaml.text;
    yaml.error = "";
    yaml.result = null;
    if (!text.trim()) return this.showYaml();
    yaml.busy = true;
    this.showYaml();
    let result = null, error = "";
    try {
      const { documents } = await this._hass.callWS({ type: "dash/yaml_parse", yaml: text });
      result = convert(documents);
    } catch (e) {
      error = e.code === "unknown_command" ? "Redémarre Home Assistant pour activer l'import." : `YAML illisible : ${e.message || e.code || e}`;
    }
    // le texte a changé pendant l'attente : une autre analyse suit
    if (this.yaml !== yaml || yaml.text !== text) return;
    Object.assign(yaml, { result, error, busy: false });
    this.showYaml();
  }

  /** Ajoute les widgets convertis après les autres ; en placement libre, à la première place libre. */
  addImported(widgets) {
    this.snap();
    const free = this.free;
    const places = free && this.places();
    for (const found of widgets) {
      const w = { id: uid("w"), span: 12, ...clone(found) };
      const columns = this.page.cols;
      if (free) {
        const [width, height] = defaultSize(w);
        const wide = found.span ? found.span * 2 : width;
        const others = Object.values(places);
        places[w.id] = spot(others, this.layoutKey() === "phone" ? Math.max(12, wide) : wide, height);
        delete w.span;
        columns[0].push(w);
      } else columns.reduce((a, c) => (c.length < a.length ? c : a)).push(w);
      this.sel = w.id;
    }
    this.shown = this.sel;
    if (free) this.page.layout[this.layoutKey()] = places;
    this.yaml = null;
    this.changed();
  }

  filterPicker() {
    const root = this.shadowRoot;
    const q = (root.querySelector("[data-picker-q]")?.value || "").trim().toLowerCase();
    const cat = root.querySelector("[data-pcat].on")?.dataset.pcat || "";
    root.querySelectorAll(".pick").forEach((b) => {
      b.hidden = !(b.dataset.text.includes(q) && (!cat || b.dataset.cat === cat));
    });
  }

  newWidget(type) {
    return { id: uid("w"), type, span: 12, ...clone(TYPES[type].add || {}) };
  }

  /* ---------- actions ---------- */
  onInput(event) {
    const el = event.composedPath()[0];
    if (el.dataset.search !== undefined) return this.searchIcons(el.value);
    if (el.dataset.pickerQ !== undefined) return this.filterPicker();
    if (el.dataset.yaml !== undefined) {
      this.yaml.text = el.value;
      // le résultat affiché ne correspond plus au texte : on ne l'ajoute pas
      this.yaml.result = null;
      this.showYaml();
      clearTimeout(this.yamlTimer);
      this.yamlTimer = setTimeout(() => this.readYaml(), 300);
      return;
    }
    if (el.dataset.list) {
      if (this.list?.input !== el) this.openList(el);
      return this.filterList(el.value);
    }
    if (el.dataset.look !== undefined) {
      this.snap(el.dataset.look);
      this.setLook(el.dataset.look, el.type === "range" ? Number(el.value) : el.value);
      const title = el.type === "range" && el.parentElement.querySelector("b");
      if (title) title.textContent = el.value;
      this.renderComposer();
      return this.renderPreview();
    }
    if (el.dataset.k && (el.type === "range" || el.type === "color")) {
      // sans reconstruire le panneau : le curseur garde le geste en cours
      this.snap(el.dataset.k);
      this.setField(el.dataset.k, el.value);
      const title = el.type === "range" && el.parentElement.querySelector("span");
      if (title) title.textContent = title.textContent.replace(/: [^:]*$/, `: ${el.value}`);
      return this.renderPreview();
    }
    if (!el.dataset.live) return;
    const [scope, key] = el.dataset.live.split(".");
    this.snap(el.dataset.live);
    const target = scope === "page" ? this.page : (this.profile.style ||= {});
    let value = Number(el.value);
    if (key === "maxWidth" && value >= 1000) value = 0;
    target[key] = value;
    if (el.nextElementSibling?.tagName === "OUTPUT") el.nextElementSibling.textContent = value || key !== "maxWidth" ? `${value}${key === "maxWidth" || key === "margin" ? " px" : ""}` : "sans limite";
    this.renderPreview();
  }

  setColumns(page, n) {
    const cols = page.cols;
    while (cols.length < n) cols.push([]);
    while (cols.length > n) { const last = cols.pop(); cols[cols.length - 1].push(...last); }
    if (page.widths) page.widths = cols.map((_, i) => page.widths[i] || 1);
  }

  async onClick(event) {
    if (this._swallow) { this._swallow = false; return; }
    const path = event.composedPath().filter((n) => n.dataset);
    const goto = path.find((n) => n.dataset.goto !== undefined);
    if (goto) { this.pageIndex = Number(goto.dataset.goto); this.popupId = null; this.sel = null; return this.render(); }
    const open = path.find((n) => n.dataset.gopopup !== undefined);
    if (open) { this.popupId = open.dataset.gopopup; this.sel = null; return this.render(); }
    if (this.picker && path.some((n) => n === this.picker.box)) {
      const button = path.find((n) => n instanceof HTMLButtonElement);
      if (button?.dataset.pick) {
        this.snap();
        this.iconTarget(this.picker.target).icon = button.dataset.pick;
        this.closeIcons();
        return this.changed();
      }
      if (button?.dataset.usepath !== undefined) {
        const typed = this.picker.box.querySelector("[data-iconpath]").value.trim();
        if (!isImageIcon(typed)) {
          this.picker.box.querySelector("[data-iconnote]").textContent = "Chemin attendu : /local/…, fichier SVG, PNG, JPG, WebP ou GIF (dossier www de Home Assistant).";
          return;
        }
        this.snap();
        this.iconTarget(this.picker.target).icon = typed;
        this.closeIcons();
        return this.changed();
      }
      // « Fermer », ou un clic à côté de la fenêtre
      if (button || event.composedPath()[0] === this.picker.box) this.closeIcons();
      return;
    }
    const el = path.find((n) => n instanceof HTMLButtonElement);
    if (el?.dataset.seg !== undefined) {
      const list = el.parentElement.previousElementSibling;
      list.value = el.dataset.seg;
      return list.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    }
    if (el?.dataset.lookpart) { this.lookPart = el.dataset.lookpart; return this.render(); }
    if (el?.dataset.lookset !== undefined) {
      const [target, value] = el.dataset.lookset.split(":");
      this.snap();
      const key = target.split(".")[1];
      this.setLook(target, key === "weight" ? Number(value) || "" : key === "bold" ? value === "true" || "" : value);
      return this.changed();
    }
    if (el?.dataset.anchor) {
      const [part, x, y] = el.dataset.anchor.split(":");
      this.snap();
      const w = this.find(this.composer).w;
      Object.assign(((w.look ||= {})[part] ||= {}), { x: Number(x), y: Number(y), dx: 0, dy: 0 });
      return this.changed();
    }
    if (!el) {
      // toucher le fond de l'aperçu revient aux réglages de la page
      if (this.sel && path.some((n) => n.classList?.contains("screen"))) { this.sel = null; this.render(); }
      return;
    }
    if (el.disabled) return;
    const { lradd, lrdel, lrmove, pcat, format, tab, page, act, add, cols, align, side, color, drop, noimage, popup, itab, part, palette, rule, rdrop, rmove, rdel } = el.dataset;
    if (part) { this.stylePart = part; this.palette = null; return this.render(); }
    if (palette) { this.palette = this.palette === palette ? null : palette; return this.render(); }
    if (rule) { this.ruleOpen = this.ruleOpen === Number(rule) ? -1 : Number(rule); this.palette = null; return this.render(); }
    if (el.dataset.layer !== undefined) {
      this.snap();
      this.setLayer(this.find(this.sel).w, Number(el.dataset.layer));
      return this.changed();
    }
    if (el.dataset.cdel !== undefined) {
      this.snap();
      const rule = this.find(this.sel).w.visible;
      rule.more.splice(Number(el.dataset.cdel), 1);
      if (!rule.more.length) delete rule.more;
      return this.changed();
    }
    if (rdrop || rmove || rdel) {
      const w = this.find(this.sel).w;
      this.snap();
      if (rdrop) {
        const [i, key] = rdrop.split(":");
        delete w.rules[i][key];
      } else if (rmove) {
        const [i, step] = rmove.split(":").map(Number);
        [w.rules[i], w.rules[i + step]] = [w.rules[i + step], w.rules[i]];
        this.ruleOpen = i + step;
      } else {
        w.rules.splice(Number(rdel), 1);
        if (!w.rules.length) delete w.rules;
        this.ruleOpen = -1;
      }
      this._tag = null;
      this.palette = null;
      return this.changed();
    }
    if (tab) { this.tab = tab; this.armed = null; return this.load(); }
    if (page) { this.pageIndex = Number(page); this.popupId = null; this.sel = null; return this.render(); }
    if (popup) { this.popupId = popup; this.sel = null; this.side = "page"; return this.render(); }
    if (itab) { this.itab = itab; this.palette = null; return this.render(); }
    if (side) { this.side = side; return this.render(); }
    if (lradd || lrdel || lrmove) {
      const w = this.find(this.sel).w;
      this.snap();
      if (lradd) w[lradd] = [...(w[lradd] || []), {}];
      else if (lrdel) { const [k, i] = lrdel.split(":"); w[k].splice(Number(i), 1); }
      else {
        const [k, i, step] = lrmove.split(":");
        const a = Number(i), b = a + Number(step);
        if (!w[k][b]) { this.history.pop(); return; }
        [w[k][a], w[k][b]] = [w[k][b], w[k][a]];
      }
      return this.changed();
    }
    if (el.dataset.tabsel !== undefined) {
      const [id, index] = el.dataset.tabsel.split(":");
      this.tabAt[id] = Number(index);
      this.sel = id;
      return this.render();
    }
    if (act === "picker") { this.widgetPicker = true; this.render(); return this.shadowRoot.querySelector("[data-picker-q]")?.focus(); }
    if (act === "as-tablet") {
      this.asTablet = !this.asTablet;
      try { localStorage.setItem("dash-astablet", this.asTablet ? "1" : ""); } catch { /* stockage refusé */ }
      return this.render();
    }
    if (act === "yaml-open") { this.yaml = { text: "" }; this.render(); return this.shadowRoot.querySelector("[data-yaml]")?.focus(); }
    if (act === "yaml-close") {
      if (event.composedPath()[0] !== el && el.classList.contains("modal")) return;
      this.yaml = null;
      return this.render();
    }
    if (act === "yaml-add") return this.addImported(this.yaml.result.widgets);
    if (act === "picker-close") {
      // un clic dans la fenêtre ne la ferme pas : seul le fond ou la croix le font
      if (el.classList.contains("modal") && event.composedPath()[0] !== el) return;
      this.widgetPicker = false;
      return this.render();
    }
    if (pcat !== undefined) {
      this.shadowRoot.querySelectorAll("[data-pcat]").forEach((b) => b.classList.toggle("on", b === el));
      return this.filterPicker();
    }
    if (add) {
      this.widgetPicker = false;
      const inside = this.sel && this.find(this.sel)?.w.type === "group" && add !== "group" && add !== "tabs";
      if (this.free && !inside) return this.addFree(add);
      // clic sans glisser : après le widget choisi, sinon dans la colonne la moins remplie
      this.snap();
      const w = this.newWidget(add);
      const current = this.sel && this.find(this.sel);
      const into = current?.w.type === "group" && add !== "group" && add !== "tabs" ? current.w : null;
      if (into?.free) this.putInside(into, w);
      else if (into) into.items.push(w);
      else {
        const columns = this.page.cols;
        (current ? columns[current.c] : columns.reduce((a, c) => (c.length < a.length ? c : a))).push(w);
      }
      this.sel = w.id;
      this.changed();
      return this.roomFor(into?.free && into.id);
    }
    if (format) { this.format = format; return this.render(); }
    if (cols) { this.snap(); this.setColumns(this.page, Number(cols)); return this.changed(); }
    if (align) { this.snap(); this.page.align = align; return this.changed(); }
    const { openicons, noicon, mmove, mdel, mclear, pmove } = el.dataset;
    if (openicons) return this.openIcons(openicons);
    if (noicon) { this.snap(); delete this.iconTarget(noicon).icon; return this.changed(); }
    if (pmove) {
      const [from, step] = pmove.split(":").map(Number);
      return this.movePage(from, from + step);
    }
    if (mmove || mdel || mclear) {
      const list = this.find(this.sel).w.members;
      if (mmove) {
        const [i, step] = mmove.split(":").map(Number);
        if (!list[i + step]) return;
        this.snap();
        [list[i], list[i + step]] = [list[i + step], list[i]];
      } else if (mdel) { this.snap(); list.splice(Number(mdel), 1); }
      else { this.snap(); delete list[Number(mclear)].color; }
      return this.changed();
    }
    if (color !== undefined) {
      this.snap();
      const [path_, value] = color.split(":");
      const [scope, key] = path_.split(".");
      const target = scope === "w" ? this.find(this.sel).w : scope[0] === "r" ? this.find(this.sel).w.rules[Number(scope.slice(1))] : (this.profile.style ||= {});
      this.palette = null;
      this._tag = null;
      if (value) target[key] = value;
      else delete target[key];
      return this.changed();
    }
    if (drop) {
      this.snap();
      const [key, index] = drop.split(":");
      this.find(this.sel).w[key].splice(Number(index), 1);
      return this.changed();
    }
    if (noimage) {
      this.snap();
      delete (noimage === "w" ? this.find(this.sel).w : noimage === "popup" ? this.popup : this.profile.style)[el.dataset.imgkey || "image"];
      return this.changed();
    }
    if (!act) return;
    const device = el.closest("[data-device]")?.dataset.device;
    const confirmKey = { revoke: device, "del-profile": "profile", "del-page": "page", "del-popup": "popup" }[act];
    if (confirmKey && this.armed !== confirmKey) { this.armed = confirmKey; return this.render(); }
    this.armed = null;
    const found = this.sel && this.find(this.sel);
    const swap = (d) => {
      const j = found.i + d;
      if (!found.list[j]) return;
      this.snap();
      [found.list[found.i], found.list[j]] = [found.list[j], found.list[found.i]];
      this.changed();
    };
    const shift = (d) => {
      const target = this.page.cols[found.c + d];
      if (!target) return;
      this.snap();
      target.push(...found.list.splice(found.i, 1));
      this.changed();
    };
    const unsaved = () => {
      if (!this.dirty) return false;
      this.error = "Enregistre ou annule d'abord tes modifications.";
      this.render();
      return true;
    };
    switch (act) {
      case "add-rule": {
        this.snap();
        const rules = (found.w.rules ||= []);
        rules.push({ op: "eq", value: "on" });
        this.ruleOpen = rules.length - 1;
        return this.changed();
      }
      case "pair": this.code = (await this.attempt(this.call("pair_start"))).code; return this.render();
      case "revoke": await this.attempt(this.call("device_remove", { device_id: device })); return this.load();
      case "pin": {
        const pin = this.shadowRoot.getElementById("pin").value;
        if (!/^\d{4,8}$/.test(pin)) { this.error = "Le code doit faire 4 à 8 chiffres."; return this.render(); }
        await this.attempt(this.call("settings_save", { pin })); return this.load();
      }
      case "pin-clear": await this.attempt(this.call("settings_save", { pin: "" })); return this.load();
      case "ca": await this.attempt(this.call("settings_save", { ca: this.shadowRoot.getElementById("ca").value })); return this.load();
      case "save": return this.saveProfile(this.profile);
      case "undo": return this.undo();
      case "cancel": this.openProfile(JSON.parse(this.saved)); return this.load();
      case "close": this.sel = null; return this.render();
      case "dup": {
        this.snap();
        const copy = freshIds(clone(found.w));
        // placement libre : la copie garde la taille de la carte, dans chaque format réglé
        const surface = this.surface(found.w.id);
        if (surface) {
          this.places(surface);
          for (const places of Object.values(surface.layout)) {
            if (!places[found.w.id]) continue;
            const [x, y, width, height] = places[found.w.id];
            const others = Object.values(places);
            const near = [[x + width, y, width, height], [x, y + height, width, height]]
              .find((p) => p[0] + p[2] <= COLS && !others.some((o) => clash(o, p)));
            places[copy.id] = near || spot(others, width, height);
          }
        }
        found.list.splice(found.i + 1, 0, copy);
        this.sel = copy.id; return this.changed();
      }
      case "new-profile": {
        if (unsaved()) return;
        const names = new Set(this.info.profiles.map((x) => x.name));
        let n = 2;
        while (names.has(`Profil ${n}`)) n++;
        this.side = "style";
        return this.saveProfile({ id: uid("p"), name: `Profil ${n}`, style: { accent: "#2196f3", card: 45, radius: 20 }, pages: [newPage("Accueil", "home")] });
      }
      case "dup-profile": {
        if (unsaved()) return;
        const copy = { ...clone(this.profile), id: uid("p"), name: `${this.profile.name} (copie)` };
        [...copy.pages, ...(copy.popups || [])].forEach((g) => {
          // les positions suivent les nouveaux identifiants
          const before = g.cols.flat().map((w) => w.id);
          g.cols.flat().forEach(freshIds);
          const after = g.cols.flat().map((w) => w.id);
          for (const [format, places] of Object.entries(g.layout || {})) {
            g.layout[format] = Object.fromEntries(before.map((id, i) => [after[i], places[id]]).filter(([, place]) => place));
          }
        });
        this.side = "style";
        return this.saveProfile(copy);
      }
      case "del-profile":
        await this.attempt(this.call("profile_delete", { profile_id: this.profile.id }));
        this.profile = null; this.sel = null; return this.load();
      case "add-page":
        this.snap();
        this.profile.pages.push(newPage("Nouvelle page", "star"));
        this.pageIndex = this.profile.pages.length - 1; this.popupId = null; this.sel = null; this.side = "page"; return this.changed();
      case "add-popup": {
        this.snap();
        const popups = (this.profile.popups ||= []);
        popups.push(newPopup(`Popup ${popups.length + 1}`));
        this.popupId = popups.at(-1).id; this.sel = null; this.side = "page"; return this.changed();
      }
      case "del-popup": {
        this.snap();
        const gone = this.popupId;
        this.profile.popups = this.profile.popups.filter((p) => p.id !== gone);
        widgetsOf(this.profile).forEach((w) => ALL_GESTURES.forEach(([g]) => { if (w[`${g}_action`]?.popup === gone) delete w[`${g}_action`]; }));
        this.popupId = null; this.sel = null; return this.changed();
      }
      case "del-page": {
        this.snap();
        const [gone] = this.profile.pages.splice(this.pageIndex, 1);
        widgetsOf(this.profile).forEach((w) => ALL_GESTURES.forEach(([g]) => { if (w[`${g}_action`]?.page === gone.id) delete w[`${g}_action`]; }));
        this.pageIndex = 0; this.sel = null; return this.changed();
      }
      case "cols-all":
        this.snap();
        for (const other of this.profile.pages) {
          this.setColumns(other, this.page.cols.length);
          if (this.page.widths) other.widths = [...this.page.widths];
          else delete other.widths;
          other.maxWidth = this.page.maxWidth ?? 600;
          other.align = this.page.align || "center";
        }
        return this.changed();
      case "to-free": return this.toFree();
      case "to-cols":
        this.snap();
        delete this.page.free;
        delete this.page.layout;
        return this.changed();
      case "auto-format":
        this.snap();
        delete this.page.layout?.[this.format];
        delete this.page.window?.[this.format];
        for (const group of this.freeGroups) delete group.layout?.[this.format];
        return this.changed();
      case "own-phone": {
        this.snap();
        // les hauteurs sont réduites comme à l'écran, pour partir de la même allure
        const scale = Math.min(1, 390 / this.refSize()[0]);
        for (const surface of [this.page, ...this.freeGroups.map((group) => this.inner(group))]) {
          const rows = [...resolve(surface, "portrait")].sort((a, b) => a[1][1] - b[1][1] || a[1][0] - b[1][0]);
          const placed = new Map();
          (surface.layout ||= {}).phone = Object.fromEntries(rows.map(([id, [x, y, w, h]]) => {
            const place = [x, Math.round(y * scale), w, Math.max(3, Math.round(h * scale))];
            const widget = surface.cols.flat().find((o) => o.id === id);
            while (obstacles(surface, placed, widget).some((p) => clash(p, place))) place[1]++;
            placed.set(id, place);
            return [id, place];
          }));
        }
        return this.changed();
      }
      case "window-reset":
        this.snap();
        delete this.popup.window;
        return this.changed();
      case "popup-nocolor": {
        this.snap();
        delete this.popup[el.dataset.imgkey];
        return this.changed();
      }
      case "composer": this.composer = this.sel; this.lookPart = null; return this.render();
      case "look-close": this.composer = null; return this.render();
      case "look-reset":
        this.snap();
        delete this.find(this.composer).w.look;
        return this.changed();
      case "look-all": {
        this.snap();
        const from = this.find(this.composer).w;
        for (const other of widgetsOf(this.profile).filter((x) => x.type === from.type && x.id !== from.id)) {
          if (from.look) other.look = clone(from.look);
          else delete other.look;
        }
        return this.changed();
      }
      case "theme-reset":
        this.snap();
        [...APPEARANCE, ...ELEMENTS].forEach(([key]) => { if (!(found.w.type === "banner" && key === "text_color")) delete found.w[key]; });
        return this.changed();
      case "group-free": return this.freeGroup(this.sel);
      case "group-list": return this.listGroup(this.sel);
      case "up": return swap(-1);
      case "down": return swap(1);
      case "left": return shift(-1);
      case "right": return shift(1);
      case "del": this.snap(); found.list.splice(found.i, 1); this.sel = null; return this.changed();
    }
  }

  /** Écrit la valeur d'un champ de l'éditeur dans le widget, la page ou le profil. */
  setField(path, raw) {
    const [scope, ...rest] = path.split(".");
    const value = raw.trim();
    if (scope === "win") {
      const rect = this.popupBox();
      if (value !== "") rect[Number(rest[0])] = Number(value);
      return this.setWindow(rect);
    }
    if (scope === "pos") {
      const place = [...resolve(this.surface(this.sel), this.format).get(this.sel)];
      if (value !== "") place[Number(rest[0])] = Number(value);
      return this.setPlace(fit(place));
    }
    if (/^r\d+$/.test(scope)) {
      const rule = this.find(this.sel).w.rules[Number(scope.slice(1))];
      const [key] = rest;
      // un changement vidé reste à l'écran ; seule l'entité redevient celle du widget
      if (value === "" && key === "entity") delete rule[key];
      else rule[key] = value;
      return;
    }
    if (scope === "w") {
      const w = this.find(this.sel).w;
      const [key, sub] = rest;
      if (key === "row") {
        const [listKey, index, column] = [rest[1], Number(rest[2]), rest[3]];
        const columns = (TYPES[w.type].f || []).find((f) => f[0] === listKey)?.[3] || [];
        const kind = columns.find((c) => c[0] === column)?.[2];
        const row = w[listKey][index];
        if (kind === "list") {
          const items = value.split("\n").map((x) => x.trim()).filter(Boolean);
          if (items.length) row[column] = items; else delete row[column];
        } else if (kind === "int") {
          if (value === "") delete row[column]; else row[column] = Math.round(Number(value));
        } else if (value) row[column] = column === "icon" || column === "button_icon" ? value.replace(/^mdi:/, "") : value;
        else delete row[column];
      } else if (key === "member") {
        const member = w.members[Number(sub)];
        if (value) member[rest[2]] = value;
        else delete member[rest[2]];
      } else if (key === "_page") {
        if (value) w.tap_action = { action: "navigate", page: value };
        else delete w.tap_action;
      } else if (key === "overlap") {
        if (value === "1") {
          w.overlap = true;
          this.setLayer(w, 1);
        } else {
          delete w.overlap;
          delete w.layer;
        }
      } else if (key === "visible") {
        const rule = (w.visible ||= {});
        if (sub === "add") {
          if (value) (rule.more ||= []).push({ entity: value });
        } else if (sub === "more") {
          const [, , index, part] = rest;
          const other = rule.more[Number(index)];
          if (part === "entity" && !value) rule.more.splice(Number(index), 1);
          else other[part] = part === "invert" || part === "or" ? value === "1" : value;
        } else rule[sub] = sub === "invert" ? value === "1" : value;
        // première condition vidée : la suivante prend sa place
        if (!rule.entity && rule.more?.length) {
          const { or, ...next } = rule.more.shift();
          Object.assign(rule, { state: undefined, invert: undefined }, next);
        }
        if (rule.more && !rule.more.length) delete rule.more;
        if (!rule.entity) delete w.visible;
      } else if (key.endsWith("_action")) {
        if (sub === "d") {
          const name = rest[2];
          const kind = w[key].service === "remote.send_command" ? ({ num_repeats: "number", hold_secs: "number" })[name]
            : SRC_ACTIONS.find(([s]) => `shield_remote_center.${s}` === w[key].service)?.[2].find(([id]) => id === name)?.[2];
          const data = (w[key].data ||= {});
          if (value === "" || (kind === "bool" && value === "0")) delete data[name];
          else if (name === "command" && w[key].service === "remote.send_command" && value.includes(",")) data[name] = value.split(",").map((c) => c.trim()).filter(Boolean);
          else data[name] = kind === "bool" ? true : kind === "number" ? Number(value) : value;
          // « Remplacer » et « En direct » sont actifs d'office côté SRC : « Non » doit être envoyé
          if (kind === "bool" && value === "0" && name === "live") data[name] = false;
          if (!Object.keys(data).length) delete w[key].data;
        } else if (sub === "action") {
          if (value === "keyboard") {
            const shield = Object.keys(this._hass.states).find((id) => id.startsWith("media_player.shield"));
            w[key] = { action: "keyboard", ...(shield ? { entity: shield } : {}) };
          } else if (value === "ir") {
            w[key] = { action: "perform-action", service: "remote.send_command" };
          } else if (value === "src") {
            const shield = Object.keys(this._hass.states).find((id) => id.startsWith("media_player.shield"));
            w[key] = { action: "perform-action", service: "shield_remote_center.send_toast", ...(shield ? { target: shield } : {}) };
          } else if (!value) delete w[key];
          else {
            const first = this.profile.popups?.[0];
            w[key] = { action: value, ...(value === "navigate" ? { page: this.profile.pages[0].id } : {}), ...(value === "popup" && first ? { popup: first.id } : {}) };
          }
        } else if (sub === "data") {
          if (!value) delete w[key].data;
          else {
            const data = JSON.parse(value);
            if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("un objet est attendu");
            w[key].data = data;
          }
        } else if (value) w[key][sub] = value;
        else delete w[key][sub];
      } else {
        const elements = ELEMENTS.map(([k, l]) => [k, l, "color"]);
        const def = [...(TYPES[w.type].f || []), ...APPEARANCE, ...elements].find((f) => f[0] === key);
        const kind = def?.[2];
        if (kind === "bool") w[key] = value === "1";
        else if (kind === "number" || kind === "int" || kind === "range" || key === "span") {
          if (value === "") delete w[key];
          else w[key] = Math.round(Number(value));
          if ((kind === "int" || kind === "range") && w[key] !== undefined) w[key] = Math.max(def[3][0], Math.min(def[3][1], w[key]));
        } else if (value === "" && (key === "entity" || kind === "entity" || kind === "color" || key === "topic")) delete w[key];
        else w[key] = key === "icon" ? value.replace(/^mdi:/, "") : value;
      }
      return;
    }
    const [key, sub] = rest;
    if (scope === "popup") {
      const popup = this.page;
      if (key === "trigger") {
        const trigger = (popup.trigger ||= {});
        if (value) trigger[sub] = value;
        else delete trigger[sub];
        if (!trigger.entity) delete popup.trigger;
      } else if (key === "id") {
        const wanted = String(value).trim();
        if (wanted === popup.id) return;
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(wanted)) { this.refusal = "Identifiant : lettres, chiffres, _ et - seulement (40 maximum)."; return; }
        if ((this.profile.popups || []).some((p) => p.id === wanted)) { this.refusal = "Un autre popup porte déjà cet identifiant."; return; }
        const old = popup.id;
        popup.id = wanted;
        widgetsOf(this.profile).forEach((w) => ALL_GESTURES.forEach(([g]) => { if (w[`${g}_action`]?.popup === old) w[`${g}_action`].popup = wanted; }));
        this.popupId = wanted;
      } else if (["wake", "dock"].includes(key)) popup[key] = value === "1";
      else if (["hide_title", "hide_close"].includes(key)) popup[key] = value === "0";
      else if (["timeout", "bg_opacity", "radius", "padding", "veil", "title_size"].includes(key)) popup[key] = Number(value);
      else popup[key] = value;
      return;
    }
    if (scope === "style" && key === "bg" && value === "halo" && !this.profile.style?.halo_base)
      Object.assign((this.profile.style ||= {}), haloFrom(this.profile.style?.bg || "aubergine"));
    const target = { profile: this.profile, style: (this.profile.style ||= {}), page: this.page }[scope];
    target[key] = key === "nav" && scope === "page" ? value === "1" : key === "icon" ? value.replace(/^mdi:/, "") : value;
  }

  async onChange(event) {
    const el = event.composedPath()[0];
    const { dev, nav, k, push, image, radd, multi } = el.dataset;
    const value = el.value;
    if (el.dataset.look !== undefined) {
      this.setLook(el.dataset.look, el.type === "range" ? Number(el.value) : el.value);
      el.blur();
      return this.changed();
    }
    if (el.dataset.lookflag !== undefined) {
      this.snap();
      const w = this.find(this.composer).w;
      const flag = el.dataset.lookflag;
      if (flag === "composed") (w.look ||= {}).composed = el.checked || undefined;
      else if (flag === "icon") ((w.look ||= {}).icon ||= {}).hide = el.checked || undefined;
      else w[`hide_${flag}`] = el.checked || undefined;
      w.look = w.look && JSON.parse(JSON.stringify(w.look));
      if (!w.look) delete w.look; else this.tidyLook(w);
      el.blur();
      return this.changed();
    }
    // cases à cocher d'un choix multiple
    if (multi !== undefined) {
      const w = this.find(this.sel).w;
      const [key, choice] = multi.split(":");
      const list = new Set(w[key] || (key === "remote_keys" ? REMOTE_DEFAULT : []));
      this.snap();
      if (el.checked) list.add(choice); else list.delete(choice);
      w[key] = [...list];
      el.blur();
      return this.changed();
    }
    if (el.dataset.pack !== undefined) return this.searchIcons(this.picker.box.querySelector("[data-search]").value);
    if (radd !== undefined) {
      if (!value) return;
      this.snap();
      this.find(this.sel).w.rules[Number(radd)][value] = RULE_CHANGES.find(([key]) => key === value)[3];
      el.blur();
      return this.changed();
    }
    // saisie incomplète dans un champ d'entité : on revient à la valeur précédente
    if (el.dataset.entity !== undefined && value && !this._hass.states[value]) return this.render();
    if (dev) {
      const device_id = el.closest("[data-device]").dataset.device;
      await this.attempt(this.call("device_update", { device_id, [dev]: value }));
      el.blur();
      return this.load();
    }
    if (el.dataset.halofrom !== undefined) {
      if (!value) return;
      this.snap();
      Object.assign((this.profile.style ||= {}), haloFrom(value));
      el.blur();
      return this.changed();
    }
    if (el.dataset.orientation !== undefined) {
      this.snap("orientation");
      (this.profile.style ||= {}).orientation = value;
      el.blur();
      return this.render();
    }
    if (nav === "device") {
      this.device = value;
      try { localStorage.setItem("dash-device", value); } catch { /* stockage refusé */ }
      return this.render();
    }
    if (nav === "profile") {
      if (this.dirty) { this.error = "Enregistre ou annule d'abord tes modifications."; return this.render(); }
      this.openProfile(this.info.profiles.find((p) => p.id === value));
      return this.render();
    }
    if (image) {
      const sel = this.sel;
      return this.upload(el.files[0], (id) => {
        this.snap();
        const key = el.dataset.imgkey || "image";
        if (image === "w") this.find(sel).w[key] = id;
        else if (image === "popup") this.popup[key] = id;
        else (this.profile.style ||= {})[key] = id;
        this.changed();
      });
    }
    if (el.dataset.dock !== undefined) {
      this.snap();
      this.profile.pages[Number(el.dataset.dock)].nav = el.checked;
      return this.changed();
    }
    if (el.dataset.addmember !== undefined) {
      if (!this._hass.states[value]) return;
      const w = this.find(this.sel).w;
      if (w.members?.some((m) => m.entity === value)) return;
      this.snap();
      w.members = [...(w.members || []), { entity: value }];
      return this.changed();
    }
    if (push) {
      if (!this._hass.states[value]) return;
      this.snap();
      const w = this.find(this.sel).w;
      w[push] = [...(w[push] || []), value];
      return this.changed();
    }
    if (el.dataset.width !== undefined) {
      this.snap();
      const widths = this.page.cols.map((_, i) => this.page.widths?.[i] || 1);
      widths[Number(el.dataset.width)] = Number(value);
      this.page.widths = widths;
      return this.changed();
    }
    if (!k) return;
    this.snap(el.type === "range" || el.type === "color" ? k : undefined);
    try {
      this.setField(k, value);
    } catch (err) {
      this.history.pop();
      this.error = `Valeur refusée : ${err.message}`;
      return this.render();
    }
    this._tag = null;
    this.changed();
  }
}

const STYLE = `
:host{--line:var(--divider-color,#8883);--soft:var(--secondary-background-color,#8881);--accent:var(--primary-color,#03a9f4);display:block;min-height:100vh;background:var(--primary-background-color);color:var(--primary-text-color);font:14px/1.45 var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
header{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:8px 16px;background:var(--card-background-color);border-bottom:1px solid var(--divider-color)}
h1{font-size:20px;margin:0;font-weight:500}h2{font-size:16px;margin:0 0 8px}h3{font-size:12px;margin:8px 0 4px;color:var(--secondary-text-color);font-weight:600}
nav{display:flex;gap:4px}
main{padding:16px;display:flex;flex-direction:column;gap:12px;max-width:1300px;margin:0 auto}
.card{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:12px;padding:14px}
button,input,select,textarea{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:7px 10px}
button{cursor:pointer}button:disabled{opacity:.4;cursor:default}
button.on,button.primary{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
input[type=color]{padding:2px;width:40px;height:32px}input[type=range]{padding:0}input[type=file]{max-width:100%;padding:5px}
textarea{display:block;width:100%;box-sizing:border-box;margin-bottom:8px;font-family:monospace;font-size:12px}
.bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;--mdc-icon-size:18px}
.grow{flex:1}
label,.field{display:flex;flex-direction:column;gap:3px}label>span,.field>span{font-size:12px;color:var(--secondary-text-color)}
.muted{color:var(--secondary-text-color)}
.error{margin:12px 16px 0;padding:10px 14px;border-radius:8px;border:1px solid var(--error-color);color:var(--error-color)}
.code{font-size:40px;font-weight:600;letter-spacing:4px;font-variant-numeric:tabular-nums;margin:8px 0}
code{word-break:break-all}
.device{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--divider-color)}
.dot{width:10px;height:10px;border-radius:50%;background:var(--disabled-text-color,#999)}.dot.ok{background:var(--success-color,#4caf50)}
.pages{display:flex;flex-wrap:wrap;gap:4px;align-items:center;--mdc-icon-size:18px}
main.dash{max-width:none;padding:0;gap:0}
.editor{display:grid;grid-template-columns:190px minmax(0,1fr) 340px;align-items:start}
.editor aside{display:flex;flex-direction:column;gap:12px;max-height:calc(100vh - 130px);overflow:auto;border:0;border-left:1px solid var(--line);border-radius:0;padding:16px}
.editor aside>*{flex:none}
.editor .palette{gap:2px}
.palette h3:first-child{margin-top:0}
.modal{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:20;display:flex;align-items:center;justify-content:center}
.dialog{background:var(--card-background-color,#1c1c1c);color:var(--primary-text-color,#fff);border-radius:16px;width:min(920px,94vw);height:min(680px,88vh);display:flex;flex-direction:column;gap:10px;padding:14px;box-shadow:0 12px 40px rgba(0,0,0,.5)}
.dhead{display:flex;gap:8px}.dhead input{flex:1;font-size:16px;padding:10px 12px}
.cats{display:flex;gap:6px;flex-wrap:wrap}.cats .on{background:var(--primary-color,#03a9f4);color:#fff}
.dialog .grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;align-content:start}
.pick{display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:8px;text-align:left;cursor:pointer;touch-action:auto;user-select:auto}
.pick[hidden]{display:none}.pick .thumb{display:block;height:110px;overflow:hidden;border-radius:10px;position:relative;pointer-events:none}
.pick .thumb .screen{transform:scale(.72);transform-origin:top left}.pick small{opacity:.6}
.palette>div{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.palette button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 2px;font-size:11.5px;line-height:1.2;touch-action:none;user-select:none;cursor:grab}
.center{min-width:0}
.tools{margin-bottom:8px;align-items:center}
.set{display:flex;gap:4px;align-items:center}
.tools .inline{flex-direction:row;align-items:center;gap:6px}
.tools output{min-width:76px}
#stage{position:relative;overflow:hidden}
#device{position:absolute;top:0;left:0;transform-origin:0 0;background:#050506;border-radius:36px;padding:22px}
#device .screen{border-radius:8px}
/* « comme sur la tablette » : une carte masquée ne se voit ni ne se touche ; en colonnes, les suivantes remontent */
#device.astablet .it.faded,#device.astablet .cell:has(>.it.faded){display:none}
/* en édition : de la place sous la page pour y poser des cartes, et la limite de l'écran (sans ascenseur : il fausserait les largeurs) */
#device .freeform .board:not(.gboard){margin-bottom:320px}
#device .freeform .board:not(.gboard)::after{content:"bas de l'écran";position:absolute;left:0;right:0;top:var(--fold,-99px);border-top:1px dashed #ffffff55;font-size:11px;color:#ffffff88;text-align:right;pointer-events:none}
.dialog.yaml{display:flex;flex-direction:column;gap:10px;max-width:720px;padding:16px;overflow:auto}
.yaml textarea{min-height:240px;font:13px/1.45 monospace;resize:vertical}
.yaml .yfound ul{margin:4px 0 10px;padding-left:20px}.yaml .ynotes{color:var(--warning-color,#ff9800)}
.yaml .yfoot{display:flex;gap:8px;justify-content:flex-end}
.picker{position:fixed;inset:0;z-index:20;background:#0008;display:flex;align-items:center;justify-content:center;padding:16px}
.sheet{width:min(760px,100%);height:min(620px,100%);display:flex;flex-direction:column;gap:8px;box-sizing:border-box}
.sheet input{flex:1}.sheet p{margin:0}
.icons{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));grid-auto-rows:max-content;gap:4px;--mdc-icon-size:28px}
.icons button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 2px;min-width:0}
.icons small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;color:var(--secondary-text-color)}
.iconfield{display:flex;gap:6px;--mdc-icon-size:20px}.iconfield button:first-child{flex:1;display:flex;gap:8px;align-items:center}
.pages button{touch-action:none;user-select:none}.pages button.zone-on{outline:2px dashed var(--primary-color)}
.pages .sep{margin-left:14px;font-size:12px;color:var(--secondary-text-color)}
.itabs{display:flex;border-bottom:1px solid var(--divider-color)}
.itabs button{flex:1;border:0;border-radius:0;background:none;padding:7px 2px;font-size:12.5px;border-bottom:2px solid transparent;color:var(--secondary-text-color)}
.itabs button.on{background:none;color:var(--primary-text-color);border-bottom-color:var(--primary-color)}
.itabs i{display:inline-block;width:6px;height:6px;margin-left:3px;border-radius:50%;background:var(--primary-color);vertical-align:top}
.inspector textarea{margin:0;resize:vertical}
.placebox{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.placebox input{width:100%;box-sizing:border-box}
.pagerow span{--mdc-icon-size:18px;display:flex;gap:6px;align-items:center}.pagerow span.cur{font-weight:600}
.inspector h2{margin:0;display:flex;gap:8px;align-items:center}
.inspector p{margin:0}
details{border:1px solid var(--divider-color);border-radius:8px;padding:8px}
summary{cursor:pointer}
details>label,.sub{margin-top:8px}
.inspector>.sub{margin-top:-4px}
.sub{display:flex;flex-direction:column;gap:8px;padding-left:10px;border-left:2px solid var(--divider-color)}
.row{display:flex;align-items:center;gap:6px}.row span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row button{padding:3px;--mdc-icon-size:16px}
.swatches{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.swatch{width:26px;height:26px;padding:0;border-radius:50%}
.swatch.on{outline:2px solid var(--primary-text-color);outline-offset:1px}
.thumb{width:100%;max-height:110px;object-fit:cover;border-radius:8px}
.moves{display:flex;gap:6px;flex-wrap:wrap;--mdc-icon-size:18px}
.colorrow{display:flex;align-items:center;gap:8px}.colorrow span{flex:1;font-size:12px;color:var(--secondary-text-color)}
.swatch.unset{background:linear-gradient(135deg,transparent 46%,var(--error-color,#f44336) 46% 54%,transparent 54%)}
.parts{display:flex;flex-wrap:wrap;gap:4px}.parts button{padding:4px 10px;border-radius:99px;font-size:12.5px}
.rule{border:1px solid var(--divider-color);border-radius:8px;padding:6px;display:flex;flex-direction:column;gap:8px}
.rule.open{border-color:var(--primary-color)}
.rulehead{display:flex;gap:6px;border:0;background:none;padding:2px;text-align:left}.rulehead span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rulehead em{font-size:11px;font-style:normal;color:var(--success-color,#4caf50)}
.when{display:grid;grid-template-columns:1fr 1fr;gap:6px}.when input,.when select{width:100%;box-sizing:border-box;min-width:0}
.change{display:flex;gap:6px;align-items:flex-start}.change>:first-child{flex:1;min-width:0}.change>button{border:0;background:none;padding:2px;--mdc-icon-size:16px}
.change>label>input,.change>label>select{width:100%;box-sizing:border-box}
.drop{position:fixed;z-index:30;overflow:auto;background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;box-shadow:0 8px 24px #0006}
.drop .opt{padding:6px 10px;cursor:pointer}.drop .opt:hover,.drop .opt.at{background:var(--secondary-background-color,#8883)}
.drop .opt b{display:block;font-weight:500}.drop .opt small{display:block;font-size:11px;color:var(--secondary-text-color);word-break:break-all}
.drop p{margin:0;padding:8px 10px;color:var(--secondary-text-color);font-size:12px}
header{padding:10px 20px}
header nav,.segments{display:inline-flex;gap:3px;padding:3px;border-radius:11px;background:var(--soft)}
header nav button,.segments button{border:0;background:none;border-radius:8px;padding:6px 14px;color:var(--secondary-text-color)}
header nav button.on,.segments button.on{background:var(--card-background-color);color:var(--primary-text-color);box-shadow:0 1px 3px #0003}
.segments{display:flex}.segments button{flex:1;padding:5px 6px;font-size:13px}
button{transition:background .12s,border-color .12s}button:hover:not(:disabled):not(.on):not(.primary){border-color:var(--accent)}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.topbar{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;padding:10px 20px;background:var(--card-background-color);border-bottom:1px solid var(--line);--mdc-icon-size:18px}
.topbar .primary{font-weight:600;padding:8px 18px}
.unsent{align-self:center;color:var(--warning-color,#ffa600);font-size:13px}
.unsent::before{content:"";display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:currentColor}
.rail{display:block;align-self:stretch;padding:14px 10px;border-right:1px solid var(--line)}
.rail .pages{flex-direction:column;align-items:stretch;gap:3px}
.rail h3{margin:8px 8px 4px;text-transform:uppercase;letter-spacing:.06em;font-size:11px}
.rail .pages button{border-color:transparent;background:none;text-align:left;border-radius:10px;padding:9px 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rail .pages button.on{background:color-mix(in srgb,var(--accent) 18%,transparent);border-color:transparent;color:var(--primary-text-color);font-weight:600}
.rail .pages button[data-act]{color:var(--secondary-text-color);border:1px dashed var(--line)}
.editor>.center{padding:14px 20px}
.tools{gap:8px}
details.pop{position:relative;border:0;padding:0}
details.pop>summary{list-style:none;border:1px solid var(--line);border-radius:8px;padding:7px 12px;background:var(--card-background-color)}
details.pop>summary::-webkit-details-marker{display:none}
details.pop[open]>summary{border-color:var(--accent)}
.popbody{position:absolute;z-index:12;top:calc(100% + 6px);left:0;display:flex;flex-wrap:wrap;gap:12px;align-items:center;width:max-content;max-width:min(560px,80vw);padding:14px;border-radius:14px;background:var(--card-background-color);border:1px solid var(--line);box-shadow:0 12px 32px #0005}
.popbody.column{flex-direction:column;align-items:stretch;width:230px}
.ihead{display:flex;align-items:center;gap:8px;--mdc-icon-size:18px}.ihead h2{flex:1;margin:0;font-size:16px}
.ihead button{padding:6px 8px;border-color:transparent;background:var(--soft)}
.ibadge{display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:11px;background:color-mix(in srgb,var(--accent) 20%,transparent);color:var(--accent);--mdc-icon-size:20px}
.group{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:14px;background:var(--soft)}
.group h3{margin:0;text-transform:uppercase;letter-spacing:.06em;font-size:11px}
.inline-switch{flex-direction:row!important;justify-content:space-between;align-items:center;gap:10px}
.inline-switch>span:first-child{font-size:13px!important;color:var(--primary-text-color)!important}
.switch{display:inline-flex;width:40px;height:22px;padding:2px;border:0;border-radius:12px;background:var(--disabled-text-color,#888);flex:none}
.switch i{width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .15s}
.switch.on{background:var(--accent);border:0}.switch.on i{transform:translateX(18px)}
select[hidden]{display:none}
.wide{width:100%}
label.inline{flex-direction:row;align-items:center;gap:8px}
.composer .dialog{width:min(1180px,96vw);height:min(760px,92vh)}
.composer h2{margin:0;font-size:17px;align-self:center}
.cbody{flex:1;min-height:0;display:grid;grid-template-columns:210px minmax(0,1fr) 300px;gap:14px}
.cparts{display:flex;flex-direction:column;gap:4px}.cparts>button{text-align:left;border-color:transparent;background:none;padding:10px}
.cparts>button.on{background:color-mix(in srgb,var(--accent) 18%,transparent);color:var(--primary-text-color)}
.free-toggle{margin-top:14px;font-size:13px}
.cstage{display:flex;align-items:center;justify-content:center;overflow:auto;border-radius:16px;background:#101014}
#cpreview .screen{border-radius:16px}
.cfields{display:flex;flex-direction:column;gap:14px;overflow:auto;padding-right:4px}.cfields p{margin:0}
.anchors{display:grid;grid-template-columns:repeat(3,46px);gap:4px}.anchors button{padding:4px 0}
input[type=color].unset{opacity:.35}
@media (max-width:1250px){.editor{grid-template-columns:minmax(0,1fr) 320px}.rail{grid-column:1/-1;border-right:0;border-bottom:1px solid var(--line)}.rail .pages{flex-direction:row;flex-wrap:wrap;align-items:center}}
@media (max-width:900px){.editor{grid-template-columns:minmax(0,1fr)}.editor aside{max-height:none;border-left:0}.cbody{grid-template-columns:minmax(0,1fr);overflow:auto}}
`;

customElements.define("dash-panel", DashPanel);
