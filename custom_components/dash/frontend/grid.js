// Placement libre : grille de 24 cases de large, hauteur par pas de 8 px.
// android/.../Grid.kt fait exactement le même calcul : les deux doivent rester d'accord.
export const COLS = 24;
export const ROW = 8;
export const FORMATS = [["landscape", "Horizontale"], ["portrait", "Verticale"], ["phone", "Téléphone"]];

// taille d'un widget qu'on ajoute : [largeur en cases, hauteur en pas]
const HEIGHTS = { clock: 14, date: 8, pill: 6, title: 6, banner: 10, sensor: 18, camera: 28, media: 44, remote: 40, src_nav: 36, src_keyboard: 10, src_player: 24, volume: 10, light: 14, strip: 14,
  toggle: 10, shortcut: 12, app: 12, source: 12, scene: 12, cover: 16, weather: 24, calendar: 36, agenda: 24, alarm: 30, historygraph: 24, room: 16 };
const NARROW = ["shortcut", "app", "source", "scene", "pill"];

export function defaultSize(w) {
  if (w.type === "media" && w.media_mode === "volume") return [8, 8];
  return [NARROW.includes(w.type) ? 4 : 8, HEIGHTS[w.type] || 16];
}

export const clash = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

export const fit = ([x, y, w, h]) => {
  const width = Math.max(2, Math.min(COLS, Math.round(w)));
  return [Math.max(0, Math.min(COLS - width, Math.round(x))), Math.max(0, Math.min(2000, Math.round(y))), width, Math.max(3, Math.min(400, Math.round(h)))];
};

// deux cartes à condition d'affichage peuvent se partager la place : l'une ou l'autre se montre
export const conditional = (w) => Boolean(w?.visible?.entity);

// paire qui a le droit de se recouvrir : l'une est superposable, ou les deux sont à condition
const stackable = (a, b) => Boolean(a?.overlap || b?.overlap || (conditional(a) && conditional(b)));

/** Les positions qui gênent ce widget : toutes les autres, sauf celles qu'il a le droit de recouvrir. */
export function obstacles(page, places, widget) {
  const shared = new Set(page.cols.flat().filter((w) => stackable(widget, w)).map((w) => w.id));
  return [...places].filter(([id]) => id !== widget?.id && !shared.has(id)).map(([, place]) => place);
}

/** Première place libre, de haut en bas puis de gauche à droite. */
export function spot(placed, w, h) {
  const bottom = placed.reduce((m, p) => Math.max(m, p[1] + p[3]), 0);
  for (let y = 0; y < bottom; y++) {
    for (let x = 0; x + w <= COLS; x++) if (!placed.some((p) => clash(p, [x, y, w, h]))) return [x, y, w, h];
  }
  return [0, bottom, w, h];
}

/** Position de chaque widget de la page pour ce format : celle enregistrée, sinon calculée. */
export function resolve(page, format) {
  // le téléphone non réglé est la version verticale, à l'identique
  if (format === "phone" && !page.layout?.phone) return resolve(page, "portrait");
  const widgets = page.cols.flat();
  const stored = page.layout?.[format] || {};
  const out = new Map();
  for (const w of widgets) if (stored[w.id]) out.set(w.id, stored[w.id]);
  const missing = widgets.filter((w) => !out.has(w.id));
  if (!missing.length) return out;
  const base = format === "landscape" ? null : resolve(page, format === "phone" ? "portrait" : "landscape");
  if (base) missing.sort((a, b) => base.get(a.id)[1] - base.get(b.id)[1] || base.get(a.id)[0] - base.get(b.id)[0]);
  for (const widget of missing) {
    let [w, h] = defaultSize(widget);
    if (base) {
      const from = base.get(widget.id);
      w = format === "phone" ? from[2] : from[2] <= 12 ? 12 : COLS;
      h = from[3];
    }
    // superposée sur le format d'origine : elle reste superposée ici
    const twin = base && widgets.find((o) => o.id !== widget.id && stackable(widget, o) && out.has(o.id) && clash(base.get(o.id), base.get(widget.id)));
    // le décalage entre les deux cartes est conservé
    out.set(widget.id, twin
      ? fit([out.get(twin.id)[0] + base.get(widget.id)[0] - base.get(twin.id)[0], out.get(twin.id)[1] + base.get(widget.id)[1] - base.get(twin.id)[1], w, h])
      : spot([...out.values()], w, h));
  }
  return out;
}

/** Fenêtre d'un popup en % de l'écran [gauche, haut, largeur, hauteur] ; rien si elle suit sa position prédéfinie. */
export function popupRect(popup, format, squash = 1) {
  const own = popup.window?.[format];
  if (own) return own;
  if (format === "phone") {
    // plus allongé que la tablette : la fenêtre garde sa forme, la place en trop reste en bas
    const upright = popupRect(popup, "portrait");
    return upright && [upright[0], upright[1] * squash, upright[2], upright[3] * squash];
  }
  const base = popup.window?.landscape;
  if (!base) return null;
  const [, y, w, h] = base;
  const width = Math.max(w, 80);
  return [(100 - width) / 2, y, width, h];
}

export const fitRect = ([x, y, w, h]) => {
  const tenth = (v) => Math.round(v * 10) / 10;
  const width = Math.max(10, Math.min(100, w)), height = Math.max(10, Math.min(100, h));
  return [tenth(Math.max(0, Math.min(100 - width, x))), tenth(Math.max(0, Math.min(100 - height, y))), tenth(width), tenth(height)];
};
