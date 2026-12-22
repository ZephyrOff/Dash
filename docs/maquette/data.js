// Données d'exemple : pièces, entités, catalogue de widgets, profils de départ
const DEVICES={t805:{n:"Galaxy Tab S 10.5 (SM-T805)",w:1280,h:800},a9:{n:"Galaxy Tab A9+",w:1280,h:800},s9:{n:"Galaxy Tab S9+",w:1400,h:876}};

const room=(n,i,t,light)=>({n,i,t,light});
const ROOMS={
 cuisine:room("Cuisine","fridge",21.5,"light.evier"),manger:room("Salle à manger","table-furniture",19.1,"light.manger"),
 salon:room("Salon","sofa",18.5,"light.salon"),entree:room("Entrée","door",19.5,"light.entree"),
 chambre:room("Chambre","bed",19,"light.chambre"),palier:room("Palier","stairs",null,"light.palier"),
 sdb:room("Salle de bain","bathtub-outline",19.5,"light.sdb"),sport:room("Salle de sport","dumbbell",19.1,"light.sport"),
 bureau:room("Bureau","desk",20.4,"light.bureau"),buanderie:room("Buanderie","tshirt-crew",10.6,"light.buanderie"),
 soussol:room("Sous-sol","bottle-wine",17.4,"light.soussol"),jardin:room("Jardin","tree",8,"light.jardin")
};

const L=(n,i,o={})=>({n,i,on:0,bri:70,rgb:"#ffb454",...o});
const ENT={
 "light.plafond":L("Plafond","lightbulb-spot",{kids:["light.plafond1","light.plafond2","light.plafond3"]}),
 "light.plafond1":L("Plafond 1","lightbulb-spot"),"light.plafond2":L("Plafond 2","lightbulb-spot"),"light.plafond3":L("Plafond 3","lightbulb-spot"),
 "light.evier":L("Évier","led-strip-variant",{on:1,bri:55,rgb:"#62b6ff"}),
 "light.top_meuble":L("Top meuble","led-strip-variant",{on:1,bri:35,rgb:"#a78bfa"}),
 "light.salon":L("Lampe salon","floor-lamp",{on:1}),"light.tv":L("TV","led-strip-variant",{on:1,bri:60,seg:["#62b6ff","#a78bfa","#f06292"]}),
 "light.meuble":L("Meuble","led-strip-variant",{seg:["#ffb454","#ff6b6b","#a78bfa"]}),
 "light.chambre":L("Chevet","lamp",{on:1,bri:30}),"light.dressing":L("Dressing","led-strip-variant"),
 "light.manger":L("Salle à manger","ceiling-light"),"light.entree":L("Entrée","ceiling-light"),"light.palier":L("Palier","ceiling-light"),
 "light.sdb":L("Salle de bain","ceiling-light"),"light.sport":L("Sport","ceiling-light"),"light.bureau":L("Bureau","desk-lamp",{on:1}),
 "light.buanderie":L("Buanderie","ceiling-light"),"light.soussol":L("Sous-sol","ceiling-light"),"light.jardin":L("Jardin","outdoor-lamp"),
 "cover.cuisine":{n:"Volet cuisine",pos:100},"cover.salon":{n:"Volet salon",pos:60},"cover.manger":{n:"Volet salle à manger",pos:100},"cover.chambre":{n:"Volet chambre",pos:0},
 "climate.cuisine":{n:"Vanne cuisine",set:19.5,cur:21.5,mode:"Auto"},"climate.salon":{n:"Vanne salon",set:19,cur:18.5,mode:"Auto"},"climate.chambre":{n:"Vanne chambre",set:18,cur:19,mode:"Auto"},"climate.bureau":{n:"Vanne bureau",set:20,cur:20.4,mode:"Chauffe"},
 "fan.salon":{n:"Ventilateur salon",on:0,pct:40,osc:0,preset:"Nature",angle:60},
 "plug.lave_linge":{n:"Machine à laver",on:1,watt:74,h:[4,4,5,4,6,5,4,40,8,60]},
 "plug.bureau":{n:"Bureau",on:1,watt:96,h:[20,22,80,95,110,100,90,94,99,96]},
 "plug.tv":{n:"Meuble TV",on:1,watt:38,h:[30,31,30,60,75,70,40,38,39,38]},
 "plug.canape":{n:"Canapé",on:0,watt:4,h:[4,4,4,4,4,4,4,4,4,4]},
 "sensor.temp":{n:"Température",i:"thermometer",val:21.5,unit:"°C",c:"#ff9800",h:[18,18,18.1,18.6,19,19.4,21,21.8,21.6,21.5]},
 "sensor.hum":{n:"Humidité",i:"water",val:50,unit:"%",c:"#4dd0b5",h:[55,54,56,50,49,52,58,59,49,50]},
 "sensor.co2":{n:"CO2",i:"molecule-co2",val:640,unit:"ppm",c:"#b3a27a",h:[500,520,560,700,810,760,690,660,650,640]},
 "switch.proxmox":{n:"Proxmox",i:"server",on:1},"switch.portail":{n:"Portail",i:"gate",on:0},"switch.vmc":{n:"VMC grande vitesse",i:"fan",on:0},"switch.invite":{n:"Mode invité",i:"account-group",on:0},"switch.cinema":{n:"Mode cinéma",i:"movie-open",on:0},
 "switch.apps":{n:"Applications",i:"apps",on:1},"switch.sources":{n:"Sources",i:"video-input-hdmi",on:0},
 "media.ambeo":{n:"Barre de son",on:1,vol:30,mute:0,track:0,source:"HDMI TV"},
 "vacuum.robot":{n:"Aspirateur",state:"Sur sa base",floor:"RDC",rooms:[]},
 "camera.entree":{n:"Caméra entrée"},"camera.jardin":{n:"Caméra jardin"}
};
// ce que chaque lampe sait faire : intensité, blanc, couleur
for(const [k,e] of Object.entries(ENT))if(k.startsWith("light."))e.modes=/evier|top_meuble|salon$|chambre$|tv|meuble|dressing|plafond/.test(k)?["bri","color","temp"]:/manger|bureau|sdb/.test(k)?["bri","temp"]:["bri"];
const TRACKS=[["Titre d'exemple","Artiste fictif"],["Deuxième morceau","Groupe imaginaire"],["Nuit calme","Orchestre test"]];

const SCENES={
 "Beauté hivernale":["Dynamique","#4f7a6a","#d9d3b0"],"Éclosion ambrée":["Dynamique","#8a2b12","#ff8a3d"],"Magnéto":["Dynamique","#06224a","#12b0c9"],
 "Aurore boréale":["Détente","#0d3b3a","#3fbf8f"],"Galaxie":["Détente","#1a0b2e","#8c3b5e"],"Honolulu":["Détente","#3a0a10","#ff6b4a"],"Osaka":["Détente","#2a0a1c","#d03a5a"],"Sommeil":["Détente","#3a1c05","#c96a12"],"Tokyo":["Détente","#0c1445","#d2459b"],"Planète bleue":["Détente","#0f5f6e","#a7d9c4"],"Première lumière":["Détente","#2b2f55","#d9a066"]
};
const APPS={Netflix:"netflix",YouTube:"youtube",Twitch:"twitch",Jellyfin:"jellyfish",Musique:"music",Canal:"television-classic",Prime:"filmstrip",Accueil:"home"};
const SOURCES=["HDMI TV","HDMI 1","HDMI 2","Optique","Bluetooth"];

// n : nom, i : icône, cat : catégorie de la palette, d : domaines d'entité, def : valeurs par défaut
const TYPES={
 group:{n:"Carte groupe",i:"card-outline",cat:"Mise en page",def:{span:12,title:"",bg:1}},
 title:{n:"Titre de section",i:"format-title",cat:"Mise en page",def:{span:12,name:"Section",icon:"lightbulb"}},
 banner:{n:"Bannière",i:"image-outline",cat:"Mise en page",def:{span:12,room:"cuisine"}},
 room:{n:"Bouton de pièce",i:"floor-plan",cat:"Navigation",def:{span:6,room:"cuisine",style:"band"}},
 shortcut:{n:"Raccourci",i:"view-grid-plus-outline",cat:"Navigation",def:{span:4,name:"Page",icon:"home",color:"#2196f3",page:"home"}},
 pill:{n:"Pastille d'état",i:"label-outline",cat:"Informations",def:{span:"auto",kind:"power"}},
 notif:{n:"Notification",i:"bell-outline",cat:"Informations",def:{span:12,name:"Poubelle verte à sortir",badge:"77 %",icon:"trash-can"}},
 sensor:{n:"Capteur",i:"thermometer",cat:"Informations",d:["sensor"],def:{span:6,e:"sensor.temp",graph:1}},
 clock:{n:"Heure et météo",i:"clock-outline",cat:"Informations",def:{span:12}},
 battery:{n:"Batteries",i:"battery-70",cat:"Informations",def:{span:12}},
 camera:{n:"Caméra",i:"cctv",cat:"Informations",d:["camera"],def:{span:12,e:"camera.entree"}},
 lightall:{n:"Toutes les lumières",i:"lightbulb-group",cat:"Lumières",def:{span:12,name:"Tout",list:["light.plafond","light.evier","light.top_meuble"]}},
 light:{n:"Lumière",i:"lightbulb",cat:"Lumières",d:["light"],def:{span:12,e:"light.salon",slider:1}},
 strip:{n:"Bande LED à segments",i:"led-strip-variant",cat:"Lumières",d:["light"],seg:1,def:{span:12,e:"light.tv"}},
 scene:{n:"Scène",i:"palette",cat:"Lumières",def:{span:6,scene:"Beauté hivernale"}},
 allscenes:{n:"Toutes les scènes",i:"dots-horizontal",cat:"Lumières",def:{span:6}},
 cover:{n:"Volet",i:"window-shutter",cat:"Appareils",d:["cover"],def:{span:12,e:"cover.cuisine",presets:1}},
 climate:{n:"Radiateur",i:"radiator",cat:"Appareils",d:["climate"],def:{span:12,e:"climate.cuisine"}},
 fan:{n:"Ventilateur",i:"fan",cat:"Appareils",d:["fan"],def:{span:12,e:"fan.salon",extra:1}},
 plug:{n:"Prise",i:"power-plug",cat:"Appareils",d:["plug"],def:{span:12,e:"plug.lave_linge",graph:1}},
 button:{n:"Bouton",i:"gesture-tap-button",cat:"Appareils",d:["switch"],def:{span:6,e:"switch.proxmox",style:"row"}},
 vacuum:{n:"Aspirateur",i:"robot-vacuum",cat:"Appareils",d:["vacuum"],def:{span:12,e:"vacuum.robot",map:1}},
 media:{n:"Lecteur média",i:"speaker",cat:"Média",d:["media"],def:{span:12,e:"media.ambeo",art:1}},
 remote:{n:"Télécommande",i:"remote-tv",cat:"Média",def:{span:12}},
 app:{n:"Application",i:"apps",cat:"Média",def:{span:3,app:"Netflix"}},
 source:{n:"Source",i:"video-input-hdmi",cat:"Média",def:{span:4,source:"HDMI TV"}}
};

let uid=1;
const X=(type,o={})=>{const it={id:"w"+uid++,type,perm:"cmd",show:"",...JSON.parse(JSON.stringify(TYPES[type].def)),...o};if(type==="group")it.items=o.items||[];return it};
const G=(items,o={})=>X("group",{items,...o});
const T=(name,icon)=>X("title",{name,icon});
const PG=(id,name,icon,cols,nav=0)=>({id,name,icon,cols,nav});
const rm=r=>X("room",{room:r});
const sc=n=>X("scene",{scene:n});
const sh=(name,icon,color,page)=>X("shortcut",{name,icon,color,page});
const li=(e,o={})=>X("light",{e,...o});
const sensors=()=>[X("sensor"),X("sensor",{e:"sensor.hum"})];

const DEFAULTS=()=>[
 {id:"famille",name:"Famille",style:{bg:"aubergine",card:42,radius:22,accent:"#2196f3",size:100,nav:"bottom"},pages:[
  PG("home","Accueil","home",[
   [X("pill",{kind:"alarm"}),X("pill",{kind:"presence"}),X("pill"),X("pill",{kind:"door"}),X("notif"),
    sh("House","home","#2196f3","home"),sh("Media","speaker","#00bcd4","media"),sh("Infra","server","#ffc107","secure"),sh("Secure","shield","#4caf50","secure"),sh("Shutter","window-shutter","#9575cd","volets"),sh("Heat","radiator","#f44336","chauffage"),X("clock")],
   Object.keys(ROOMS).map(rm),
   [X("camera"),T("Énergie","flash"),X("plug"),X("plug",{e:"plug.bureau"})]],1),
  PG("cuisine","Cuisine","fridge",[
   [X("banner"),...sensors(),T("Chauffage","radiator"),X("climate")],
   [T("Lumières","lightbulb"),G([X("lightall"),li("light.plafond"),li("light.evier"),li("light.top_meuble")]),sc("Beauté hivernale"),sc("Éclosion ambrée"),sc("Magnéto"),X("allscenes")],
   [T("Volet","window-shutter"),X("cover"),T("Appareils","power-plug"),X("plug")]]),
  PG("salon","Salon","sofa",[
   [X("banner",{room:"salon"}),...sensors(),G([X("lightall",{list:["light.salon","light.tv","light.meuble"]}),li("light.salon"),X("strip"),X("strip",{e:"light.meuble"})])],
   [X("cover",{e:"cover.salon"}),X("fan"),T("Prises","power-plug"),X("plug",{e:"plug.tv",span:6}),X("plug",{e:"plug.canape",span:6})],
   [T("Aspirateur","robot-vacuum"),X("vacuum")]],1),
  PG("chambre","Chambre","bed",[
   [X("banner",{room:"chambre"}),...sensors()],
   [T("Lumières","lightbulb"),G([li("light.chambre"),li("light.dressing")]),sc("Sommeil"),sc("Galaxie")],
   [X("cover",{e:"cover.chambre"}),X("climate",{e:"climate.chambre"})]]),
  PG("volets","Volets","window-shutter",[
   [X("cover",{e:"cover.salon"}),X("cover",{e:"cover.manger"})],[X("cover"),X("cover",{e:"cover.chambre"})],[]]),
  PG("chauffage","Chauffage","radiator",[
   [X("climate"),X("climate",{e:"climate.salon"})],[X("climate",{e:"climate.chambre"}),X("climate",{e:"climate.bureau"})],[X("button",{e:"switch.vmc",span:12})]]),
  PG("media","Média","television",[
   [X("media")],
   [X("button",{e:"switch.apps",span:6,style:"tile"}),X("button",{e:"switch.sources",span:6,style:"tile"}),
    G(Object.keys(APPS).map(a=>X("app",{app:a})),{title:"Applications",show:"switch.apps"}),
    G(SOURCES.map(s=>X("source",{source:s})),{title:"Sources",show:"switch.sources"})],
   [X("remote")]],1),
  PG("secure","Sécurité","shield-home",[
   [X("camera")],[X("camera",{e:"camera.jardin"}),X("button",{e:"switch.portail",span:12,perm:"pin"})],
   [X("battery"),X("button",{e:"switch.proxmox",span:12,perm:"pin"}),X("sensor",{e:"sensor.co2",span:12})]],1)
 ]},
 {id:"enfants",name:"Enfants",style:{bg:"ocean",card:38,radius:30,accent:"#ffb300",size:115,nav:"none"},pages:[
  PG("home","Ma chambre","bed",[
   [X("banner",{room:"chambre"}),li("light.chambre",{name:"Ma lampe"}),...sensors().map(s=>({...s,perm:"read",graph:0}))],
   [sc("Sommeil"),sc("Galaxie"),sc("Aurore boréale"),sc("Tokyo"),X("cover",{e:"cover.chambre",presets:0})]],1)
 ]}
];

const BGS={
 aubergine:{n:"Aubergine (le tien)",v:"radial-gradient(90% 60% at 0% 55%,#46607c 0%,transparent 70%),radial-gradient(80% 70% at 100% 35%,#8f3449 0%,transparent 75%),radial-gradient(100% 60% at 0% 0%,#22064f 0%,transparent 80%),#3a1c55"},
 ocean:{n:"Océan",v:"radial-gradient(90% 80% at 100% 0%,#1d7a74,transparent 70%),radial-gradient(90% 90% at 0% 100%,#3b3f8f,transparent 70%),#0b2038"},
 braise:{n:"Braise",v:"radial-gradient(80% 70% at 100% 100%,#a8481f,transparent 70%),radial-gradient(80% 80% at 0% 0%,#5a1638,transparent 75%),#22101c"},
 foret:{n:"Forêt",v:"radial-gradient(80% 80% at 90% 10%,#2f6b45,transparent 70%),radial-gradient(90% 80% at 0% 100%,#1f4f5c,transparent 70%),#0e1f18"},
 noir:{n:"Noir",v:"#08080a"}
};
const ACCENTS=["#2196f3","#00bcd4","#4caf50","#ffc107","#f44336","#9575cd","#ec6fa9"];
const ICONS=["home","lightbulb","window-shutter","radiator","fan","power-plug","speaker","television","server","shield","cctv","robot-vacuum","flash","sofa","bed","fridge","tree","trash-can","gate","star"];
