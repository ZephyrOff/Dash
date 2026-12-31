"""Constantes de Dash."""

DOMAIN = "dash"
PROTOCOL = 1
WS_URL = "/api/dash/ws"
STATIC_URL = "/dash_static"

PAIR_TTL = 300
PAIR_ATTEMPTS = 5
PIN_ATTEMPTS = 5
PIN_LOCK = 60

TOGGLE_DOMAINS = ("switch", "input_boolean", "light", "fan", "script", "scene", "button", "input_button", "automation")

# type de widget -> domaines acceptés pour l'entité principale (vide : libre ou sans entité)
WIDGET_DOMAINS = {
    "title": (),
    "group": (),
    "banner": (),
    "room": (),
    "shortcut": (),
    "pill": (),
    "notif": (),
    "clock": (),
    "battery": (),
    "lightall": (),
    "allscenes": (),
    "sensor": ("sensor", "binary_sensor", "input_number", "number"),
    "camera": ("camera", "image"),
    "light": ("light",),
    "strip": ("light",),
    "scene": ("scene", "script"),
    "toggle": TOGGLE_DOMAINS,
    "cover": ("cover",),
    "climate": ("climate",),
    "fan": ("fan",),
    "plug": ("switch", "input_boolean"),
    "vacuum": ("vacuum",),
    "media": ("media_player",),
    "remote": ("remote",),
    # SRC - Shield Remote Center
    "src_nav": ("remote",),
    "src_keyboard": ("media_player",),
    "src_player": ("media_player",),
    "volume": ("media_player",),
    "time": (),
    "date": (),
    "calendar": (),
    "agenda": (),
    "weather": ("weather",),
    "alarm": ("alarm_control_panel",),
    "energy": ("sensor", "input_number", "number"),
    "historygraph": (),
    "roomheader": (),
    "servers": (),
    "toggles": (),
    "lines": (),
    "sensors": (),
    "multigraph": (),
    "inputs": (),
    "labelsel": (),
    "scenes": ("light",),
    "tabs": (),
    **{f"atom_{k}": () for k in ("stats", "cluster", "health", "pause", "clients", "top", "log", "upstreams", "check", "chips")},
    "app": ("remote", "media_player"),
    "source": ("media_player", "select", "input_select"),
}

# champs d'un widget qui désignent d'autres entités que la principale
ENTITY_KEYS = (
    "temp_entity",
    "light_entity",
    "power_entity",
    "weather_entity",
    "badge_entity",
    "angle_entity",
    "map_entity",
    "floor_entity",
    "start_entity",
    "mode_entity",
    "energy_entity",
    "hum_entity",
    "window_entity",
)
ENTITY_LISTS = ("entities", "rooms")
# listes de lignes (une entité, un nom, une icône… par ligne) propres à certains widgets
ROW_LISTS = ("servers", "toggles", "lines", "categories", "inputs", "labels")

# entités d'Atom suivies par tous ses widgets
ATOM_STATES = (
    "sensor.atom_queries", "sensor.atom_blocked_percent", "sensor.atom_latency", "sensor.atom_cache_hit", "sensor.atom_hourly",
    "sensor.atom_nodes_online", "sensor.atom_problems", "switch.atom_filtering", "sensor.atom_pause_until",
    "binary_sensor.atom_filtering", "binary_sensor.atom_dns",
)
ATOM_BUTTONS = ("button.atom_pause_5", "button.atom_pause_30", "button.atom_pause_60", "button.atom_resume")
GRADIENT_SCENES = "sensor.alex_light_studio_gradient_scenes"

ALARM_MODES = {
    "arm_home": "alarm_arm_home",
    "arm_away": "alarm_arm_away",
    "arm_night": "alarm_arm_night",
    "arm_vacation": "alarm_arm_vacation",
}

GESTURES = ("tap", "hold", "double_tap", "icon_tap", "icon_hold", "icon_double_tap")

# champs qui peuvent être un modèle Jinja, et widgets qui l'acceptent
TEMPLATE_TYPES = ("toggle", "pill", "notif", "title")
TEMPLATE_FIELDS = ("name", "secondary", "text")

# couleurs par élément : sur un widget ou dans le thème du profil
ELEMENT_COLORS = (
    "slider_color", "track_color", "button_color", "button_text_color",
    "active_color", "icon_color", "icon_idle_color", "icon_bg",
)

REMOTE_COMMANDS = (
    "DPAD_UP", "DPAD_DOWN", "DPAD_LEFT", "DPAD_RIGHT", "DPAD_CENTER",
    "BACK", "HOME", "MENU", "SETTINGS", "MEDIA_PLAY_PAUSE", "INFO", "MEDIA_REWIND", "MEDIA_FAST_FORWARD",
    "MEDIA_PREVIOUS", "MEDIA_NEXT", "VOLUME_DOWN", "VOLUME_UP", "VOLUME_MUTE", "POWER",
)

# seuls ces attributs quittent le serveur
ATTRIBUTES = (
    "friendly_name",
    "unit_of_measurement",
    "device_class",
    "brightness",
    "rgb_color",
    "color_temp_kelvin",
    "min_color_temp_kelvin",
    "max_color_temp_kelvin",
    "supported_color_modes",
    "entity_id",
    "current_position",
    "current_temperature",
    "current_humidity",
    "humidity",
    "temperature",
    "min_temp",
    "max_temp",
    "target_temp_step",
    "hvac_modes",
    "hvac_action",
    "percentage",
    "percentage_step",
    "oscillating",
    "direction",
    "preset_mode",
    "preset_modes",
    "options",
    "media_title",
    "media_artist",
    "app_name",
    "media_duration",
    "media_position",
    "media_position_updated_at",
    "supported_features",
    "keyboard_active",
    "keyboard_text",
    "keyboard_password",
    "volume_level",
    "is_volume_muted",
    "source",
    "source_list",
    "battery_level",
    "fan_speed",
    "wind_speed",
    "wind_speed_unit",
    "temperature_unit",
    "code_format",
    "code_arm_required",
    "message",
    "start_time",
    "location",
    "min",
    "max",
    "step",
    "has_date",
    "has_time",
    "scenes",
    "nodes",
    "problems",
    "hours",
    "total",
    "top_blocked",
    "top_domains",
    "top_clients",
    "atom_role",
    "order",
    "address",
    "latency_ms",
    "enabled",
    "error",
    "backup",
    "blocked_until",
    "name",
)

DEFAULT_PROFILE = {
    "id": "default",
    "name": "Famille",
    "style": {"accent": "#2196f3", "card": 45, "radius": 20},
    "pages": [
        {
            "id": "home",
            "name": "Accueil",
            "icon": "home",
            "nav": True,
            "maxWidth": 600,
            "align": "center",
            "cols": [
                [{"id": "w1", "type": "title", "name": "Bienvenue dans Dash", "icon": "tablet-dashboard", "span": 12}],
            ],
        }
    ],
}

IDLE_OPTIONS = {"never": 0, "30s": 30, "1min": 60, "5min": 300, "15min": 900}

SIGNAL_UPDATE = f"{DOMAIN}_update"
SIGNAL_NEW_DEVICE = f"{DOMAIN}_new_device"
