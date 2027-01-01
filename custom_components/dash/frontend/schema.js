// Catalogue des widgets : palette, réglages de l'éditeur et actions par défaut.
// L'application Android applique les mêmes valeurs par défaut.

const TOGGLES = ["switch", "input_boolean", "light", "fan", "script", "scene", "button", "input_button", "automation"];
export const SPANS = [[12, "Pleine"], [9, "Trois quarts"], [8, "Deux tiers"], [6, "Moitié"], [4, "Tiers"], [3, "Quart"]];

// champ : [clé, libellé, genre, options]
const F = {
  image: (label) => ["image", label, "image"],
  graph: [["graph", "Courbe en fond", "bool", false], ["graph_color", "Couleur de la courbe", "color"], ["graph_style", "Tracé de la courbe", "select", [["full", "Avancé (tous les détails)"], ["smooth", "Lissé"]]], ["graph_opacity", "Opacité de la courbe (%)", "range", [5, 100, 55]], ["hours", "Durée de la courbe", "number", [[6, "6 h"], [12, "12 h"], [24, "24 h"], [72, "3 jours"], [168, "7 jours"]]]],
  color: ["color", "Couleur", "color"],
  members: [["members", "Membres (double appui pour les afficher ; bandeau à dégradé : un point de couleur par membre)", "members"], ["expand", "Flèche pour déplier", "bool", true], ["members_bg", "Fond du volet des membres", "color"]],
  swap: ["swap", "Inverser texte principal et secondaire", "bool", false],
  // alignement et masquage des textes d'une carte (« auto » : à gauche en ligne, centré en tuile)
  text: [["text_align", "Alignement du texte", "select", [["auto", "Automatique"], ["left", "À gauche"], ["center", "Au centre"], ["right", "À droite"]]],
    ["hide_primary", "Masquer le texte principal", "bool", false], ["hide_secondary", "Masquer le texte secondaire", "bool", false]],
  gradient: (when) => [
    ["points", "Points de couleur", "range", [2, 9, 5], when],
    ["device_type", "Type de bande (Zigbee2MQTT)", "select", [["hue", "Philips Hue Gradient"], ["aqara", "Aqara T1"]], when],
    ["segments", "Segments réels (vide : un par point ; Aqara : selon la longueur)", "int", [2, 50], when],
    ["topic", "Nom Zigbee2MQTT (si différent de l'appareil)", "text", undefined, when],
  ],
  buttons: ["button_size", "Taille des boutons (%)", "range", [70, 160, 100]],
};

// n : nom, i : icône, cat : catégorie, d : domaines de l'entité principale (absent : pas d'entité principale)
// touches de la télécommande : commande envoyée, icône, libellé
export const REMOTE_KEYS = [["BACK", "keyboard-backspace", "Retour"], ["HOME", "home", "Accueil"], ["MENU", "menu", "Menu"], ["SETTINGS", "cog", "Paramètres"],
  ["INFO", "information-outline", "Info"], ["MEDIA_REWIND", "rewind", "Recul"], ["MEDIA_PLAY_PAUSE", "play-pause", "Lecture / pause"], ["MEDIA_FAST_FORWARD", "fast-forward", "Avance"],
  ["MEDIA_PREVIOUS", "skip-previous", "Précédent"], ["MEDIA_NEXT", "skip-next", "Suivant"], ["VOLUME_DOWN", "volume-minus", "Volume −"], ["VOLUME_UP", "volume-plus", "Volume +"],
  ["VOLUME_MUTE", "volume-mute", "Muet"], ["POWER", "power", "Marche / arrêt"]];
export const REMOTE_DEFAULT = ["BACK", "HOME", "MENU", "SETTINGS", "MEDIA_PLAY_PAUSE"];

export const TYPES = {
  group: { n: "Carte groupe", i: "card-outline", cat: "Mise en page", name: "Titre (facultatif)", noIcon: true, f: [["background", "Fond de carte", "bool", true], ["gap", "Espacement entre les cartes", "range", [0, 30, 4]]], add: { items: [] } },
  title: { n: "Titre de section", i: "format-title", cat: "Mise en page", name: "Titre", add: { name: "Section", icon: "lightbulb" } },
  banner: { n: "Bannière", i: "image-outline", cat: "Mise en page", name: "Texte", noIcon: true,
    f: [F.image("Image"), ["shade", "Assombrir l'image (%)", "range", [0, 90, 0]], ["height", "Hauteur", "range", [80, 400, 148]],
      ["text_size", "Taille du texte", "range", [12, 80, 32]], ["text_color", "Couleur du texte", "color"],
      ["text_bg", "Fond derrière le texte", "color"], ["text_bg_opacity", "Opacité de ce fond (%)", "range", [0, 100, 60]],
      ["text_align", "Texte : position horizontale", "select", [["center", "Au centre"], ["left", "À gauche"], ["right", "À droite"]]],
      ["text_valign", "Texte : position verticale", "select", [["middle", "Au milieu"], ["top", "En haut"], ["bottom", "En bas"]]],
      ["text_shadow", "Ombre du texte", "bool", true]] },
  room: {
    n: "Bouton de pièce", i: "floor-plan", cat: "Navigation", name: "Nom de la pièce", add: { name: "Pièce", icon: "sofa", span: 6 },
    f: [["style", "Apparence", "select", [["band", "Bandeau"], ["card", "Grande carte avec ampoule"]]], F.image("Photo de la pièce"),
      ["temp_entity", "Température de la pièce", "entity", ["sensor"]], ["light_entity", "Lumière de la pièce", "entity", ["light", "switch"]], ["_page", "Ouvre la page", "page"]],
  },
  shortcut: { n: "Raccourci", i: "view-grid-plus-outline", cat: "Navigation", name: "Nom", add: { name: "Page", icon: "home", color: "#2196f3", span: 4 }, f: [F.color, ["_page", "Ouvre la page", "page"], ...F.text.slice(0, 2), ["text_valign", "Position verticale", "select", [["middle", "Au milieu"], ["top", "En haut"], ["bottom", "En bas"]]]] },
  pill: {
    n: "Pastille d'état", i: "label-outline", cat: "Informations", name: "Texte fixe (facultatif)", add: { kind: "state", span: 0 }, spans: [[0, "Selon le contenu"], ...SPANS],
    f: [["kind", "Information", "select", [["state", "État d'une entité"], ["presence", "Présence"], ["power", "Puissance totale"], ["open", "Portes et fenêtres"], ["battery", "Batterie la plus faible"]]],
      ["entity", "Entité", "entity", [], (w) => (w.kind || "state") === "state"],
      ["entities", "Entités suivies", "entities", ["person", "device_tracker", "sensor", "binary_sensor"], (w) => (w.kind || "state") !== "state"], F.color],
  },
  notif: { n: "Notification", i: "bell-outline", cat: "Informations", name: "Message", add: { name: "Poubelle à sortir", icon: "trash-can" }, f: [["badge_entity", "Valeur en étiquette", "entity", ["sensor", "input_number", "input_text"]], ["text", "Étiquette fixe", "template"]] },
  sensor: { n: "Capteur", i: "thermometer", cat: "Informations", d: ["sensor", "binary_sensor", "input_number", "number"], add: { graph: true, span: 6 }, f: [F.swap, ...F.text, ...F.graph, F.color] },
  time: { n: "Heure", i: "clock-digital", cat: "Informations", noName: true, noIcon: true, add: { span: 6 },
    f: [["hour12", "Format 12 heures", "bool", false], ["seconds", "Afficher les secondes", "bool", false], ["text_size", "Taille du texte", "range", [20, 80, 56]],
      ["text_align", "Alignement", "select", [["center", "Au centre"], ["left", "À gauche"], ["right", "À droite"]]]] },
  date: { n: "Date", i: "calendar-today", cat: "Informations", noName: true, noIcon: true, add: { span: 6 },
    f: [["format", "Format", "select", [["long", "Lundi 22 décembre"], ["short", "lun. 22 déc."], ["numeric", "22/12/2025"], ["weekday", "Jour de la semaine"], ["day", "Grand numéro du jour"]]],
      ["text_size", "Taille du texte", "range", [12, 80, 22]], ["text_align", "Alignement", "select", [["center", "Au centre"], ["left", "À gauche"], ["right", "À droite"]]]] },
  calendar: { n: "Calendrier", i: "calendar-month", cat: "Informations", noName: true, noIcon: true, add: { span: 6 },
    f: [["week_start", "Premier jour de la semaine", "select", [["mon", "Lundi"], ["sun", "Dimanche"]]], ["entities", "Agendas (jours avec événements marqués)", "entities", ["calendar"]], ["refresh", "Rafraîchissement", "number", [[1, "Toutes les minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 heure"], [180, "3 heures"], [720, "12 heures"], [1440, "24 heures"]]]]  },
  agenda: { n: "Événements du calendrier", i: "calendar-clock", cat: "Informations", name: "Titre (facultatif)", noIcon: true, add: { span: 6 },
    f: [["entities", "Agendas", "entities", ["calendar"]], ["days", "Jours à regarder", "range", [1, 31, 7]], ["count", "Nombre d'événements", "range", [1, 20, 6]], ["refresh", "Rafraîchissement", "number", [[1, "Toutes les minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 heure"], [180, "3 heures"], [720, "12 heures"], [1440, "24 heures"]]]]  },
  weather: { n: "Météo", i: "weather-partly-cloudy", cat: "Informations", d: ["weather"], name: "Libellé (facultatif)", noIcon: true, add: { span: 6, forecast: "daily", forecast_count: 5 },
    f: [["forecast", "Prévisions", "select", [["none", "Aucune"], ["daily", "Par jour"], ["hourly", "Par heure"]]], ["forecast_count", "Nombre de prévisions", "range", [1, 8, 5], (w) => w.forecast && w.forecast !== "none"],
      ["forecast_layout", "Style des prévisions", "select", [["icons", "Icônes"], ["bars", "Jauges de température"], ["chart", "Courbes max / min"]], (w) => w.forecast && w.forecast !== "none"], ["details", "Humidité et vent", "bool", true], ["refresh", "Rafraîchissement", "number", [[1, "Toutes les minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 heure"], [180, "3 heures"], [720, "12 heures"], [1440, "24 heures"]]]]  },
  alarm: { n: "Alarme", i: "shield-home", cat: "Appareils", d: ["alarm_control_panel"], name: "Nom", noIcon: true, add: { span: 6 },
    f: [["arming", "Boutons d'armement", "select", [["all", "Présent, absent, nuit, vacances"], ["home_away", "Présent et absent"], ["away", "Absent seulement"], ["none", "Aucun (désarmer seulement)"]]],
      ["mode_entity", "Modes (liste de choix, ex. Sentinel)", "entity", ["select", "input_select"]]] },
  energy: { n: "Consommation", i: "flash", cat: "Informations", d: ["sensor", "input_number", "number"], name: "Titre", add: { span: 6, name: "Consommation" },
    f: [["energy_entity", "Énergie du jour", "entity", ["sensor"]], ["entities", "Appareils (une barre chacun)", "entities", ["sensor"]]] },
  historygraph: { n: "Graphique historique", i: "chart-line", cat: "Informations", name: "Titre (facultatif)", noIcon: true, add: { span: 12, hours: 24 },
    f: [["entities", "Entités", "entities", ["sensor", "binary_sensor", "input_number", "number", "climate"]], ["hours", "Période (heures)", "range", [1, 168, 24]],
      ["height", "Hauteur", "range", [80, 400, 130]], ["color", "Couleur de la 1re courbe", "color"], ["color2", "Couleur de la 2e courbe", "color"]] },
  roomheader: { n: "En-tête de pièce", i: "home-thermometer", cat: "Navigation", name: "Nom de la pièce", add: { name: "Salon", icon: "sofa", span: 12 },
    f: [["secondary", "Sous-titre", "text"], ["temp_entity", "Température", "entity", ["sensor"]], ["hum_entity", "Humidité", "entity", ["sensor"]],
      ["window_entity", "Ouvrants (capteur, volet ou groupe)", "entity", ["binary_sensor", "cover", "group"]]] },
  servers: { n: "Serveurs", i: "server", cat: "Appareils", name: "Titre", noIcon: true, add: { name: "Serveurs", span: 6, servers: [] },
    f: [["servers", "Serveurs", "rows", [["name", "Nom", "text"], ["secondary", "Sous-titre (ex. adresse IP)", "text"], ["icon", "Icône", "text"], ["entity", "Interrupteur de démarrage", "entity", ["switch", "input_boolean"]]]],
      ["on_color", "Couleur « en ligne »", "color"], ["off_color", "Couleur « hors ligne »", "color"]] },
  toggles: { n: "Liste d'interrupteurs", i: "toggle-switch-outline", cat: "Appareils", name: "Titre", add: { name: "Interrupteurs", span: 6, toggles: [] },
    f: [["toggles", "Interrupteurs", "rows", [["name", "Nom", "text"], ["icon", "Icône", "text"], ["entity", "Entité", "entity", ["switch", "input_boolean", "automation", "light", "fan", "script"]], ["color", "Couleur de l'icône", "color"]]],
      ["on_color", "Couleur de l'interrupteur actif", "color"], ["off_color", "Couleur de l'interrupteur inactif", "color"]] },
  lines: { n: "Liste d'entités", i: "format-list-bulleted", cat: "Informations", name: "Titre", add: { name: "Portes", span: 6, entity_type: "opening", lines: [] },
    f: [["entity_type", "Type d'entités", "select", [["opening", "Ouvrants (ouvert / fermé)"], ["lock", "Verrous"], ["detector", "Détecteurs"], ["boolean", "Actif / inactif"], ["alarm", "Alarmes"]]],
      ["lines", "Entités", "rows", [["name", "Nom", "text"], ["icon", "Icône", "text"], ["entity", "Entité", "entity", []], ["color", "Couleur de l'icône", "color"]]]] },
  sensors: { n: "Synthèse de capteurs", i: "shield-home-outline", cat: "Informations", name: "Titre", add: { name: "Sécurité", span: 6, categories: [] },
    f: [["categories", "Catégories", "rows", [["name", "Nom", "text"], ["type", "Type", "select", [["opening", "Ouvrants"], ["lock", "Verrous"], ["detector", "Détecteurs"], ["boolean", "Actif / inactif"], ["alarm", "Alarme"]]],
      ["icon", "Icône", "text"], ["entities", "Entités (une par ligne)", "list"]]], ["on_color", "Couleur « tout va bien »", "color"], ["off_color", "Couleur d'alerte", "color"]] },
  multigraph: { n: "Pile de graphiques", i: "chart-timeline-variant", cat: "Informations", name: "Titre (facultatif)", noIcon: true, add: { span: 6, hours: 24 },
    f: [["entities", "Capteurs", "entities", ["sensor", "number", "input_number"]], ["hours", "Période (heures)", "range", [1, 168, 24]], ["height", "Hauteur de chaque graphique", "range", [80, 400, 100]], ["color", "Couleur des courbes", "color"]] },
  inputs: { n: "Contrôles (choix, nombres, boutons…)", i: "tune-variant", cat: "Appareils", name: "Titre", add: { name: "Réglages", span: 6, inputs: [] },
    f: [["inputs", "Contrôles", "rows", [["name", "Nom", "text"], ["icon", "Icône", "text"], ["entity", "Entité", "entity", ["input_select", "select", "input_number", "number", "input_datetime", "input_button", "script", "button", "switch", "automation", "input_boolean"]],
      ["exclude", "Options à masquer (une par ligne)", "list"], ["step_minutes", "Pas de l'heure (minutes)", "int", [1, 720]], ["button_text", "Texte du bouton", "text"]]],
      ["chip_style", "Style des choix", "select", [["separate", "Puces séparées"], ["switch", "Interrupteur à positions"]]]] },
  labelsel: { n: "Étiquettes (choix multiples)", i: "label-multiple-outline", cat: "Appareils", name: "Titre", add: { name: "Ambiances", span: 6, labels: [], lines: [] },
    f: [["labels", "Étiquettes", "rows", [["name", "Nom affiché", "text"], ["label_id", "Étiquette Home Assistant", "labels"], ["color", "Couleur quand active", "color"]]],
      ["lines", "Entités", "rows", [["name", "Nom", "text"], ["icon", "Icône", "text"], ["entity", "Entité", "entity", []]]], ["refresh", "Rafraîchissement", "number", [[1, "Toutes les minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 heure"], [180, "3 heures"], [720, "12 heures"], [1440, "24 heures"]]]] },
  scenes: { n: "Scènes de dégradé", i: "palette-swatch", cat: "Lumières", d: ["light"], name: "Titre", add: { name: "Scènes", span: 6, device_type: "hue" },
    f: [["device_type", "Type de bandeau", "select", [["hue", "Philips Hue Gradient"], ["aqara", "Aqara LED Strip T1"]]], ["friendly_name", "Nom Zigbee2MQTT (si différent)", "text"]] },
  tabs: { n: "Onglets", i: "tab", cat: "Mise en page", name: "Titre (facultatif)", noIcon: true, add: { tabs: [{ name: "Onglet 1", items: [] }, { name: "Onglet 2", items: [] }], span: 12 },
    f: [["tabs", "Onglets", "rows", [["name", "Nom", "text"], ["icon", "Icône", "text"]]], ["bar_style", "Style de la barre", "select", [["switch", "Interrupteur à pilule"], ["chips", "Puces"], ["tabs", "Onglets soulignés"]]]] },
  atom_stats: { n: "Atom : statistiques", i: "dns", cat: "Atom", name: "Titre", add: { name: "Atom", span: 6, show_chart: true }, noIcon: true, f: [["show_chart", "Courbe des 24 heures", "bool", true], ["compact", "Affichage compact", "bool", false]] },
  atom_cluster: { n: "Atom : cluster", i: "server-network", cat: "Atom", name: "Titre", add: { name: "Cluster Atom", span: 6 }, noIcon: true },
  atom_health: { n: "Atom : alertes de santé", i: "heart-pulse", cat: "Atom", name: "Titre", add: { name: "Santé", span: 6 }, noIcon: true, f: [["hide_when_ok", "Masquer quand tout va bien", "bool", false]] },
  atom_pause: { n: "Atom : filtrage et pause", i: "shield-check", cat: "Atom", noName: true, noIcon: true, add: { span: 6 } },
  atom_clients: { n: "Atom : clients et coupures", i: "devices", cat: "Atom", name: "Titre", add: { name: "Clients", span: 6, show_groups: true, show_queries: true }, noIcon: true,
    f: [["show_groups", "Afficher les groupes", "bool", true], ["show_queries", "Afficher le nombre de requêtes", "bool", true], ["refresh", "Rafraîchissement", "number", [[1, "Toutes les minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 heure"], [180, "3 heures"], [720, "12 heures"], [1440, "24 heures"]]]]},
  atom_top: { n: "Atom : classements", i: "podium", cat: "Atom", name: "Titre", add: { span: 6, ranking: "blocked", limit: 5 }, noIcon: true,
    f: [["ranking", "Classement", "select", [["blocked", "Domaines les plus bloqués"], ["domains", "Domaines les plus demandés"], ["clients", "Clients les plus actifs"]]], ["limit", "Nombre de lignes", "range", [1, 15, 5]]] },
  atom_log: { n: "Atom : journal", i: "text-box-search-outline", cat: "Atom", name: "Titre", add: { name: "Journal", span: 6, limit: 8 }, noIcon: true,
    f: [["limit", "Nombre de lignes", "range", [1, 30, 8]], ["only_blocked", "Seulement les requêtes bloquées", "bool", false], ["refresh", "Rafraîchissement", "number", [[1, "Toutes les minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 heure"], [180, "3 heures"], [720, "12 heures"], [1440, "24 heures"]]]]},
  atom_upstreams: { n: "Atom : upstreams", i: "arrow-up-bold-network-outline", cat: "Atom", name: "Titre", add: { name: "Upstreams", span: 6 }, noIcon: true },
  atom_check: { n: "Atom : testeur de domaine", i: "magnify-scan", cat: "Atom", name: "Titre", add: { name: "Tester un domaine", span: 6 }, noIcon: true },
  atom_chips: { n: "Atom : pastilles", i: "label-multiple-outline", cat: "Atom", noName: true, noIcon: true, add: { span: 12, chips: ["toggle", "pct", "cluster", "alert", "paused", "dns", "latency", "cut"] },
    f: [["chips", "Pastilles affichées", "multi", [["toggle", "Filtrage"], ["pct", "Part bloquée"], ["cluster", "Nœuds en ligne"], ["alert", "Alertes de santé"], ["paused", "Pause en cours"], ["dns", "DNS arrêté"], ["latency", "Latence"], ["cut", "Clients coupés"]]]] },
  clock: { n: "Heure et météo", i: "clock-outline", cat: "Informations", noName: true, noIcon: true, f: [["weather_entity", "Météo", "entity", ["weather"]]] },
  battery: { n: "Batteries", i: "battery-70", cat: "Informations", name: "Titre (facultatif)", noIcon: true, f: [["entities", "Capteurs de batterie", "entities", ["sensor"]]] },
  camera: { n: "Caméra", i: "cctv", cat: "Informations", d: ["camera", "image"], noIcon: true },
  lightall: { n: "Toutes les lumières", i: "lightbulb-group", cat: "Lumières", add: { name: "Tout" }, f: [F.swap, ...F.text, ["entities", "Lumières commandées", "entities", ["light"]]] },
  light: { n: "Lumière", i: "lightbulb", cat: "Lumières", d: ["light"], f: [F.swap, ...F.text, ["slider", "Curseur de luminosité", "bool", true], ["gradient", "Bandeau à dégradé (couleurs par segment dans « Plus d'infos »)", "bool", false], ...F.gradient((w) => w.gradient && !w.members?.length), ...F.members] },
  strip: {
    n: "Bande LED à dégradé", i: "led-strip-variant", cat: "Lumières", d: ["light"], add: { points: 5, device_type: "hue" },
    f: [F.swap, ...F.text, ["slider", "Curseur de luminosité", "bool", true], ...F.gradient((w) => !w.members?.length), ...F.members],
  },
  scene: { n: "Scène", i: "palette", cat: "Lumières", d: ["scene", "script"], add: { color: "#4f7a6a", color2: "#d9d3b0", span: 6 }, f: [["color", "Couleur de gauche", "color"], ["color2", "Couleur de droite", "color"]] },
  allscenes: { n: "Toutes les scènes", i: "dots-horizontal", cat: "Lumières", add: { name: "Toutes les scènes", span: 6 }, f: [["entities", "Scènes proposées", "entities", ["scene", "script"]]] },
  toggle: { n: "Bouton", i: "gesture-tap-button", cat: "Appareils", d: TOGGLES, name: "Texte principal", add: { span: 6 }, f: [["swap", "Inverser texte principal et secondaire", "bool", false, (w) => w.style !== "tile"], ...F.text, ["text_valign", "Position verticale", "select", [["middle", "Au milieu"], ["top", "En haut"], ["bottom", "En bas"]], (w) => w.style === "tile"], ["secondary", "Texte secondaire", "template"], ["secondary_color", "Couleur du texte secondaire", "color"], ["style", "Apparence", "select", [["row", "Ligne"], ["tile", "Tuile"]]], F.color] },
  cover: { n: "Volet", i: "window-shutter", cat: "Appareils", d: ["cover"], add: { buttons: true, projection: 30 }, f: [F.swap, ...F.text, ["buttons", "Afficher des boutons", "bool", true], ["button_open", "Bouton Ouvrir", "bool", true, (w) => w.buttons !== false],
    ["button_stop", "Bouton Stop", "bool", true, (w) => w.buttons !== false], ["button_close", "Bouton Fermer", "bool", true, (w) => w.buttons !== false], ["projection", "Position « Projection » (0 : pas de bouton)", "int", [0, 100]], F.buttons, F.color] },
  climate: { n: "Radiateur", i: "radiator", cat: "Appareils", d: ["climate"], f: [F.swap, ...F.text, F.buttons, F.color] },
  fan: { n: "Ventilateur", i: "fan", cat: "Appareils", d: ["fan"], add: { extra: true }, f: [F.swap, ...F.text, ["extra", "Mode et sens de rotation", "bool", false], ["angle_entity", "Angle d'oscillation", "entity", ["input_select", "select", "number"]], F.buttons] },
  plug: { n: "Prise", i: "power-plug", cat: "Appareils", d: ["switch", "input_boolean"], add: { graph: true }, f: [F.swap, ...F.text, ["power_entity", "Capteur de puissance", "entity", ["sensor"]], ...F.graph, F.color] },
  vacuum: {
    n: "Aspirateur", i: "robot-vacuum", cat: "Appareils", d: ["vacuum"],
    f: [["map_entity", "Plan (caméra ou image)", "entity", ["camera", "image"]], ["floor_entity", "Choix de l'étage", "entity", ["select", "input_select"]],
      ["rooms", "Pièces à cocher (interrupteurs)", "entities", ["input_boolean", "switch"]], ["start_entity", "Script de lancement (facultatif)", "entity", ["script", "button", "input_button"]], F.buttons],
  },
  media: { n: "Lecteur média", i: "speaker", cat: "Média", d: ["media_player"], add: { art: true }, f: [["media_mode", "Affichage", "select", [["full", "Complet"], ["volume", "Volume seul"]]], ["mute_button", "Bouton muet", "bool", true],
    ["art", "Pochette", "bool", true, (w) => w.media_mode !== "volume"], F.buttons] },
  remote: { n: "Télécommande", i: "remote-tv", cat: "Média", d: ["remote"], noIcon: true, f: [["remote_nav", "Navigation", "select", [["arrows", "Croix directionnelle"], ["pad", "Pavé tactile (glisser, toucher pour OK)"], ["none", "Aucune"]]],
    ["remote_keys", "Boutons affichés", "multi", REMOTE_KEYS.map(([command, , label]) => [command, label])], F.buttons] },
  src_nav: { n: "Shield : navigation", i: "gamepad-circle", cat: "Shield (SRC)", d: ["remote"], noIcon: true, add: { span: 6, remote_keys: ["BACK", "HOME"] },
    f: [["remote_nav", "Navigation", "select", [["arrows", "Flèches"], ["pad", "Trackpad (glisser, toucher pour OK)"]]], ["long_press", "Appui long sur les flèches et OK", "bool", true],
      ["remote_keys", "Boutons sous la navigation", "multi", REMOTE_KEYS.map(([command, , label]) => [command, label])], F.buttons] },
  src_keyboard: { n: "Shield : clavier", i: "keyboard", cat: "Shield (SRC)", d: ["media_player"], name: "Texte du bouton", add: { span: 6 },
    f: [["auto_open", "Ouvrir quand un champ de saisie s'affiche sur la TV", "bool", false]] },
  src_player: { n: "Shield : lecteur", i: "play-box-outline", cat: "Shield (SRC)", d: ["media_player"], name: "Titre au repos", noIcon: true, add: { span: 6, art: true },
    f: [["art", "Pochette", "bool", true], F.buttons] },
  volume: { n: "Volume", i: "volume-high", cat: "Média", d: ["media_player"], noIcon: true, add: {},
    f: [["mute_button", "Bouton muet", "bool", true], ["volume_buttons", "Boutons − et +", "bool", true], ["show_level", "Niveau en %", "bool", true],
      ["collapsible", "Masquer quand l'appareil est éteint", "bool", false], F.buttons] },
  app: { n: "Application", i: "apps", cat: "Média", d: ["remote", "media_player"], name: "Nom", add: { name: "Application", icon: "apps", span: 3 }, f: [["activity", "Application (ex. com.netflix.ninja)", "text"], ...F.text.slice(0, 2), ["text_valign", "Position verticale", "select", [["middle", "Au milieu"], ["top", "En haut"], ["bottom", "En bas"]]]] },
  source: { n: "Source", i: "video-input-hdmi", cat: "Média", d: ["media_player", "select", "input_select"], name: "Nom affiché", add: { span: 4 }, f: [["source", "Source à sélectionner", "source"], F.color, ...F.text.slice(0, 2), ["text_valign", "Position verticale", "select", [["middle", "Au milieu"], ["top", "En haut"], ["bottom", "En bas"]]]] },
};

// image de fond d'une carte : rognée, adaptée, étirée ou à taille réelle, avec position, zoom, opacité et voile
export const CARD_IMAGE = [["card_image", "Image de fond de la carte", "image"],
  ["card_image_fit", "Ajustement", "select", [["cover", "Remplir (rogner)"], ["contain", "Adapter (entière)"], ["fill", "Étirer"], ["none", "Taille réelle"]]],
  ["card_image_zoom", "Zoom (%)", "range", [25, 400, 100]], ["card_image_x", "Position horizontale (%)", "range", [0, 100, 50]],
  ["card_image_y", "Position verticale (%)", "range", [0, 100, 50]], ["card_image_opacity", "Opacité de l'image (%)", "range", [0, 100, 100]],
  ["card_image_shade", "Assombrir l'image (%)", "range", [0, 90, 0]]];

// apparence propre à un widget : remplace le thème du dashboard
export const APPEARANCE = [["card_color", "Couleur de fond", "color"], ["card_opacity", "Opacité du fond (%)", "range", [0, 100, 45]],
  ["card_side", "Fond appliqué", "select", [["all", "Partout"], ["left", "Côté gauche seulement"], ["right", "Côté droit seulement"]]],
  ["text_color", "Couleur du texte", "color"], ["radius", "Arrondi", "range", [0, 40, 20]], ["border_color", "Bordure", "color"],
  ["margin_top", "Marge au-dessus", "range", [0, 80, 0]], ["margin_bottom", "Marge en dessous", "range", [0, 80, 0]], ...CARD_IMAGE];

// widgets dont les textes acceptent un modèle Jinja ({{ … }}), calculé par Home Assistant
export const TEMPLATE_TYPES = ["toggle", "pill", "notif", "title"];

// couleurs par élément : [clé, libellé, widgets concernés]
const SLIDERS = ["light", "strip", "cover", "fan", "media"];
const BUTTONS = ["light", "strip", "cover", "climate", "fan", "vacuum", "media", "remote", "src_nav", "src_player", "volume"];
const BUBBLES = ["light", "strip", "lightall", "sensor", "toggle", "cover", "climate", "fan", "plug", "room", "notif", "scene", "allscenes"];
const TILES = ["shortcut", "app", "source"];
export const ELEMENTS = [
  ["slider_color", "Curseur : remplissage", SLIDERS],
  ["track_color", "Curseur : fond", [...SLIDERS, "battery"]],
  ["button_color", "Boutons : fond", BUTTONS],
  ["button_text_color", "Boutons : texte et icônes", BUTTONS],
  ["active_color", "Bouton actif (projection, oscillation, étage…)", ["cover", "fan", "vacuum", "media"]],
  ["icon_color", "Icône quand l'appareil est actif", [...BUBBLES, ...TILES]],
  ["icon_idle_color", "Icône au repos", [...BUBBLES, ...TILES, "pill"]],
  ["icon_bg", "Fond de l'icône", BUBBLES],
];
// réglages d'un type de widget qui vont dans l'onglet Style
export const STYLE_KEYS = ["color", "color2", "button_size", "shade", "height", "text_size", "text_color", "text_bg", "text_bg_opacity",
  "text_align", "text_valign", "hide_primary", "hide_secondary", "text_shadow", "secondary_color", "graph_color", "graph_opacity", "graph_style", "members_bg", "gap"];

export const CATEGORIES = [...new Set(Object.values(TYPES).map((t) => t.cat))];

export const GESTURES = [["tap", "Appui"], ["double_tap", "Double appui"], ["hold", "Appui long"]];
// gestes sur l'icône seule : sans réglage, ils suivent la carte
export const ICON_GESTURES = [["icon_tap", "Appui sur l'icône"], ["icon_double_tap", "Double appui sur l'icône"], ["icon_hold", "Appui long sur l'icône"]];
export const ALL_GESTURES = [...GESTURES, ...ICON_GESTURES];
export const ACTIONS = [["toggle", "Basculer"], ["more-info", "Plus d'infos"], ["navigate", "Aller à une page"], ["popup", "Ouvrir un popup"], ["perform-action", "Exécuter une action"], ["src", "Action Shield (SRC)"], ["ir", "Commande télécommande / IR"], ["keyboard", "Ouvrir le clavier Shield (SRC)"], ["none", "Rien"]];

// actions de l'intégration SRC, saisies par un formulaire : [service, libellé, champs [clé, libellé, genre, choix]]
const NOTE = [["primary", "Titre", "text"], ["secondary", "Message", "text"], ["icon", "Icône (ex. mdi:bell)", "text"], ["color", "Couleur (ex. #4caf50)", "text"], ["timeout", "Durée en secondes", "number"], ["sound", "Avec un son", "bool"]];
const CAM = [["camera_entity", "Caméra", "entity", ["camera"]], ["live", "En direct", "bool"]];
export const SRC_ACTIONS = [
  ["send_toast", "Notification discrète", NOTE], ["send_banner", "Bandeau", NOTE], ["send_popup", "Fenêtre", [...NOTE, ...CAM]], ["send_camera", "Vue caméra", [...NOTE, ...CAM]],
  ["dismiss", "Fermer les notifications", [["kind", "Lesquelles", "select", [["", "Toutes"], ["toast", "Discrètes"], ["banner", "Bandeaux"], ["popup", "Fenêtres"], ["camera", "Caméras"]]]]],
  ["send_text", "Saisir un texte", [["text", "Texte", "text"], ["replace", "Remplacer le contenu du champ", "bool"], ["submit", "Valider ensuite", "bool"]]],
  ["submit_text", "Valider le champ de saisie", []], ["delete_text", "Effacer des caractères", [["count", "Combien", "number"]]],
  ["force_stop", "Arrêter une application", [["app", "Application (nom ou paquet)", "text"]]],
  ["adb_shell", "Commande ADB", [["command", "Commande", "text"]]], ["install_apk", "Installer un APK", [["url", "Adresse de l'APK", "text"]]],
];

/** Ce que fait un geste quand aucune action n'est choisie. */
export function defaultAction(type, gesture) {
  if (gesture.startsWith("icon_")) return "Comme la carte";
  if (gesture === "double_tap") return "Rien";
  const toggles = ["light", "strip", "lightall", "toggle", "plug", "fan"];
  const info = ["sensor", "camera", "cover", "climate", "media", "vacuum", "pill"];
  if (gesture === "tap") {
    if (toggles.includes(type)) return "Basculer";
    if (info.includes(type)) return "Plus d'infos";
    return { scene: "Lancer la scène", allscenes: "Ouvrir la liste", app: "Lancer l'application", source: "Choisir la source", room: "Aller à la page choisie", shortcut: "Aller à la page choisie" }[type] || "Rien";
  }
  if (["light", "strip", "lightall"].includes(type)) return "Réglage de la lumière";
  return [...toggles, ...info, "scene"].includes(type) ? "Plus d'infos" : "Rien";
}

// dégradé à deux côtés : une couleur de base et un halo de chaque bord
export const HALO = {
  halo_base: "#22064f", halo_left: "#46607c", halo_right: "#8f3449",
  halo_left_size: 90, halo_left_power: 100, halo_left_y: 55,
  halo_right_size: 80, halo_right_power: 100, halo_right_y: 35,
};

/** Réglages de départ tirés d'un fond existant. */
export function haloFrom(name) {
  const [, base, spots] = BACKGROUNDS[name] || BACKGROUNDS.aubergine;
  const values = { ...HALO, halo_base: base };
  for (const [side, spot] of [["left", spots.find((s) => s[0] < 0.5)], ["right", spots.find((s) => s[0] >= 0.5)]]) {
    if (!spot) values[`halo_${side}_power`] = 0;
    else Object.assign(values, { [`halo_${side}`]: spot[3], [`halo_${side}_size`]: Math.round(spot[2] * 100), [`halo_${side}_y`]: Math.round(spot[1] * 100), [`halo_${side}_power`]: 100 });
  }
  return values;
}

export const BACKGROUNDS = {
  aubergine: ["Aubergine", "#3a1c55", [[0, 0.55, 0.9, "#46607c"], [1, 0.35, 0.8, "#8f3449"], [0, 0, 1, "#22064f"]]],
  ocean: ["Océan", "#0b2038", [[1, 0, 0.9, "#1d7a74"], [0, 1, 0.9, "#3b3f8f"]]],
  braise: ["Braise", "#22101c", [[1, 1, 0.8, "#a8481f"], [0, 0, 0.8, "#5a1638"]]],
  foret: ["Forêt", "#0e1f18", [[0.9, 0.1, 0.8, "#2f6b45"], [0, 1, 0.9, "#1f4f5c"]]],
  noir: ["Noir", "#08080a", []],
};

// onglet Style : un élément à la fois
export const PARTS = [["card", "Carte"], ["icon", "Icône"], ["text", "Texte"], ["slider", "Curseur"], ["buttons", "Boutons"]];
export function partOf(key) {
  if (["icon_color", "icon_idle_color", "icon_bg", "color"].includes(key)) return "icon";
  if (key.startsWith("text_") || key.startsWith("hide_") || key === "secondary_color") return "text";
  if (["slider_color", "track_color"].includes(key)) return "slider";
  if (["button_color", "button_text_color", "active_color", "button_size"].includes(key)) return "buttons";
  return "card";
}

/* ---------- apparence selon un état ---------- */
export const RULE_OPS = [["eq", "est"], ["ne", "n'est pas"], ["lt", "est inférieur à"], ["gt", "est supérieur à"]];
// changements possibles : [clé, libellé, genre, valeur de départ, widgets concernés (absent : tous)]
export const RULE_CHANGES = [
  ["icon", "Icône", "icon", "alert"],
  ["icon_color", "Couleur de l'icône", "color", "#f44336"],
  ["icon_bg", "Fond de l'icône", "color", "#5a1d1d"],
  ["anim", "Animation de l'icône", "anim", "pulse"],
  ["card_color", "Fond de la carte", "color", "#f44336"],
  ["border_color", "Bordure", "color", "#f44336"],
  ["text_color", "Couleur du texte", "color", "#ffc107"],
  ["secondary", "Texte secondaire", "text", ""],
  ["hide_graph", "Cacher la courbe", "hide", true, ["sensor", "plug"]],
  ["hide_slider", "Cacher le curseur", "hide", true, ["light", "strip"]],
  ["hide_buttons", "Cacher les boutons", "hide", true, ["cover"]],
  ["slider_color", "Curseur : remplissage", "color", "#f44336", SLIDERS],
  ["track_color", "Curseur : fond", "color", "#5a1d1d", SLIDERS],
  ["button_color", "Boutons : fond", "color", "#f44336", BUTTONS],
  ["button_text_color", "Boutons : texte", "color", "#ffffff", BUTTONS],
];

export function ruleMatches(rule, state) {
  const value = String(rule.value ?? "").trim().toLowerCase();
  const current = String(state).toLowerCase();
  if (rule.op === "lt" || rule.op === "gt") {
    const a = Number(current), b = Number(value.replace(",", "."));
    if (!value || current === "" || isNaN(a) || isNaN(b)) return false;
    return rule.op === "lt" ? a < b : a > b;
  }
  return (current === value) !== (rule.op === "ne");
}

/** Position de la première règle vraie, ou -1. L'application Android suit la même logique. */
export function activeRule(w, states) {
  return (w.rules || []).findIndex((rule) => {
    const entity = rule.entity || w.entity;
    return Boolean(entity) && ruleMatches(rule, states[entity]?.state ?? "unavailable");
  });
}

/** Le widget tel qu'il s'affiche quand la règle `index` est vraie. */
export function ruled(w, index) {
  const rule = w.rules?.[index];
  if (!rule) return w;
  const out = { ...w };
  for (const [key] of RULE_CHANGES) if (rule[key] !== undefined && rule[key] !== "") out[key] = rule[key];
  if (rule.hide_graph) out.graph = false;
  if (rule.hide_slider) out.slider = false;
  if (rule.hide_buttons) out.buttons = false;
  if (rule.icon_color || rule.icon_bg) out.icon_always = true;
  if (rule.icon_color && ["pill", "sensor", "shortcut"].includes(w.type)) out.color = rule.icon_color;
  if (rule.card_color) out.card_opacity = w.card_opacity ?? 80;
  if (rule.secondary) {
    if (w.type === "toggle") out.secondary = rule.secondary;
    else if (w.type === "pill") out.name = rule.secondary;
    else if (w.type === "notif") out.text = rule.secondary;
    else out.state_text = rule.secondary;
  }
  return out;
}

/* ---------- éditeur de carte ---------- */
// cartes faites seulement d'une icône et de textes : leurs éléments se placent librement
export const COMPOSABLE = ["toggle", "source", "app", "shortcut", "scene", "sensor", "plug"];
// cartes à icône et textes, dont on règle taille, couleur et graisse
export const DRESSABLE = [...COMPOSABLE, "light", "strip", "lightall", "cover", "climate", "fan", "room"];
// cartes à boutons
export const BUTTONED = ["light", "strip", "cover", "climate", "fan", "vacuum", "media", "remote", "src_nav", "src_keyboard", "src_player", "volume"];
export const hasComposer = (type) => DRESSABLE.includes(type) || BUTTONED.includes(type);
