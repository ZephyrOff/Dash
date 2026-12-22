const KEY="padcontrol-maquette-v3";
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const mdi=n=>`<i class="mdi mdi-${n}"></i>`;

let S={profiles:DEFAULTS(),pi:0,page:"home",dev:"a9",mode:"edit",imgs:{},rooms:clone(ROOMS)};
let E=clone(ENT);
try{const d=JSON.parse(localStorage.getItem(KEY));if(d&&d.S){S=Object.assign(S,d.S);for(const [k,v] of Object.entries(d.E))E[k]=v&&typeof v==="object"?{...E[k],...v}:v}}catch(e){}
const allItems=()=>S.profiles.flatMap(p=>p.pages.flatMap(g=>g.cols.flat().flatMap(i=>[i,...(i.items||[])])));
uid=Math.max(uid,...allItems().map(i=>+i.id.slice(1)||0))+1;

let live=null,press=null,sel=null,sheet=null,hist=[],drag=null,pressed=false,armed="",toast="",swallow=false;
const P=()=>S.profiles[S.pi];
const PAGE=()=>P().pages.find(g=>g.id===S.page)||P().pages[0];
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({S,E}))}catch(e){}};
const snap=()=>{hist.push(JSON.stringify([S.profiles,S.rooms]));if(hist.length>40)hist.shift()};
// une zone est une colonne ("c0") ou un groupe (son id)
const listOf=z=>/^c\d$/.test(z)?PAGE().cols[+z[1]]:find(z).item.items;
function find(id){
 for(const [c,list] of PAGE().cols.entries())for(const [i,item] of list.entries()){
  if(item.id===id)return{item,list,i,c};
  const j=(item.items||[]).findIndex(x=>x.id===id);
  if(j>=0)return{item:item.items[j],list:item.items,i:j,c,group:item}}
}

/* ---------- morceaux communs ---------- */
function spark(h,c){const a=Math.min(...h),b=Math.max(...h),p=h.map((v,i)=>`${i*100/(h.length-1)},${36-(v-a)/((b-a)||1)*30}`).join(" ");
 return `<svg class="spk" viewBox="0 0 100 40" preserveAspectRatio="none"><polygon points="0,40 ${p} 100,40" fill="${c}" opacity=".14"/><polyline points="${p}" fill="none" stroke="${c}" stroke-opacity=".55" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`}
const roomImg=(id,banner)=>`<img src="${S.imgs[id]||(banner&&id==="cuisine"?"img/banner-cuisine.jpg":`img/${id}.jpg`)}" alt="" onerror="this.remove()">`;
const label=(n,s)=>`<div class="lbl"><b>${esc(n)}</b>${s!==undefined?`<small>${esc(s)}</small>`:""}</div>`;
const ic=(i,on,c,act="")=>`<span class="ic ${on?"on":""}" style="--c:${c}" ${act?`data-do="${act}" role="button" tabindex="0"`:""}>${mdi(i)}</span>`;
const btn=(act,v,inner,cls="",attr="")=>`<button class="${cls}" data-do="${act}" data-v="${esc(v)}" ${attr}>${inner}</button>`;
const bar=(e,k,v,c)=>`<input class="bar" type="range" min="0" max="100" value="${v}" data-e="${e}" data-k="${k}" style="--c:${c};--p:${v}%" aria-label="${esc(E[e].n)}">`;
function camSvg(e){const j=e==="camera.jardin";return `<svg class="cam" viewBox="0 0 160 90"><rect width="160" height="90" fill="#37424c"/><rect y="55" width="160" height="35" fill="${j?"#36503a":"#4b565f"}"/>${j?'<circle cx="35" cy="40" r="18" fill="#2a4428"/><rect x="100" y="48" width="40" height="14" fill="#6b5844"/>':'<rect x="62" y="14" width="36" height="55" fill="#222b31"/><circle cx="92" cy="42" r="2" fill="#cfd8dc"/><rect x="112" y="30" width="30" height="24" fill="#5d7684"/>'}</svg>`}
const sceneBtn=(n,act="scene")=>btn(act,n,`<span class="ic">${mdi("palette")}</span><b>${n}</b>`,`scene ${E.scene===n?"sel":""}`,`style="--a:${SCENES[n][1]};--b:${SCENES[n][2]}"`);
const VMAP={RDC:[["Cuisine","#b5e0fb",[10,10,85,10,95,60,140,60,140,200,45,200,45,180,10,180]],["Salle à manger","#f9de7c",[145,10,340,10,340,200,145,200]],["Entrée","#a8c4f5",[70,205,140,205,140,400,85,400,85,300,70,300]],["Séjour","#b3d68c",[145,205,330,205,330,395,160,395,160,240,145,240]],["WC","#b3d68c",[10,355,80,355,80,400,10,400]],["Cagibi","#b5e0fb",[10,260,65,260,65,350,10,350]]],
 "1er":[["Chambre","#a8c4f5",[20,30,180,30,180,220,20,220]],["Salle de bain","#f9de7c",[185,30,330,30,330,150,185,150]],["Palier","#b3d68c",[20,225,330,225,330,390,20,390]]],
 "2eme":[["Bureau","#b5e0fb",[30,40,200,40,200,370,30,370]],["Salle de sport","#f9de7c",[205,40,330,40,330,370,205,370]]]};

/* ---------- un rendu par type de widget ---------- */
function content(w){
 const e=E[w.e],name=w.name||e?.n||"";
 switch(w.type){
 case "title":return `<div class="head">${mdi(w.icon)}<span>${esc(w.name)}</span></div>`;
 case "banner":return `<div class="card banner">${roomImg(w.room,1)}${w.room==="cuisine"&&!S.imgs.cuisine?"":`<h2>${esc(S.rooms[w.room].n)}</h2>`}</div>`;
 case "room":{const r=S.rooms[w.room],on=E[r.light].on,sub=r.t===null?undefined:r.t+" °C";
  if(w.style==="card")return `<div class="card room tall ${on?"lit":""}" data-do="go" data-v="${w.room}">${roomImg(w.room)}${ic("lightbulb",on,"#ffc107","roomlight")}<b>${esc(r.n)}</b><span class="temp">${sub===undefined?"":mdi("thermometer")+sub}</span></div>`;
  return `<div class="card room" data-do="go" data-v="${w.room}" role="button" tabindex="0">${roomImg(w.room)}<span class="ic">${mdi(r.i)}</span>${label(r.n,sub)}</div>`}
 case "shortcut":return btn("page",w.page,`<i class="mdi mdi-${w.icon}" style="color:${w.color}"></i>${esc(w.name)}`,"card short");
 case "pill":{const m={alarm:["shield-home","Désactivée","#fff"],presence:["home-account","","#ffc107"],power:["flash",Object.values(E).reduce((a,x)=>a+(x.watt&&x.on?x.watt:0),0)+" W","#ffa000"],door:["door","Fermé","#fff"],battery:["battery-70","72 %","#4caf50"]}[w.kind];
  return `<span class="pill"><i class="mdi mdi-${w.icon||m[0]}" style="color:${w.color||m[2]}"></i>${esc(w.name||m[1])}</span>`}
 case "notif":return `<div class="notif line">${ic(w.icon,0,"#fff")}${label(w.name)}<span class="badge">${esc(w.badge)}</span></div>`;
 case "sensor":return `<div class="card line sensor">${w.graph?spark(e.h,w.color||e.c):""}<span class="ic" style="color:${w.color||e.c}">${mdi(w.icon||e.i)}</span>${label(e.val+" "+e.unit,name)}</div>`;
 case "clock":{const d=new Date();return `<div class="card clock"><div><div class="big">${d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})}</div>${d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})}</div><div class="center"><i class="mdi mdi-weather-partly-cloudy" style="font-size:44px;color:#ffc107"></i><br>4 °C</div></div>`}
 case "battery":return `<div class="card pad16">${[["Galaxy Tab A9+",84],["Galaxy Tab S9+",46],["Téléphone",18]].map(([n,v])=>`<div class="batt"><span>${n}</span><span class="track"><span style="width:${v}%;background:${v<=20?"#ef4444":v<=50?"#f59e0b":"#22c55e"}"></span></span><b>${v} %</b></div>`).join("")}</div>`;
 case "camera":return `<div class="camwrap" data-do="cam">${camSvg(w.e)}<span class="tag">${esc(name)} · simulée</span></div>`;
 case "lightall":{const any=w.list.some(i=>E[i].on);return `<div class="card line" data-long="${w.list.join(",")}">${ic(any?"lightbulb-group":"lightbulb-group-off",any,"#ffc107","all")}${label(w.name,any?"Allumé":"Éteint")}</div>`}
 case "light":{const row=(id,n,kid)=>{const x=E[id];return `<div class="line ${kid?"kid":""}" data-long="${id}">${btn("toggle",id,mdi(w.icon||x.i),`ic ${x.on?"on":""}`,`style="--c:${x.rgb}" aria-label="Allumer ${esc(n)}"`)}<div class="lbl" data-do="toggle" data-v="${id}"><b>${esc(n)}</b><small>${x.on?x.bri+" %":"Éteint"}</small></div>${x.kids?btn("expand",id,mdi(E.open===id?"chevron-up":"chevron-down"),"sq",'aria-label="Déplier"'):""}${w.slider?`<div class="half">${bar(id,"bri",x.on?x.bri:0,x.rgb)}</div>`:""}</div>`};
  return `<div class="card">${row(w.e,name)}${E.open===w.e&&e.kids?e.kids.map(k=>row(k,E[k].n,1)).join(""):""}</div>`}
 case "strip":{const seg=e.seg||[e.rgb];return `<div class="card line" data-long="${w.e}">${btn("toggle",w.e,mdi(w.icon||e.i),`ic ${e.on?"on":""}`,`style="--c:${seg[0]}" aria-label="Allumer"`)}<div class="lbl" data-do="toggle" data-v="${w.e}"><b>${esc(name)}</b><small>${e.on?e.bri+" %":"Éteint"}</small></div><div class="half">${bar(w.e,"bri",e.on?e.bri:0,seg[0])}</div></div>`}
 case "scene":return sceneBtn(w.scene);
 case "allscenes":return btn("scenes","",`<span class="ic">${mdi("dots-horizontal")}</span><b>Toutes les scènes</b>`,"scene",'style="--a:#ffffff14;--b:#ffffff14"');
 case "cover":return `<div class="card" style="--c:#2196f3"><div class="line">${ic(w.icon||"window-shutter",e.pos>0,w.color||"#2196f3")}${label(name,(e.pos?"Ouvert":"Fermé")+" · "+e.pos+" %")}<div class="half">${bar(w.e,"pos",e.pos,w.color||"#2196f3")}</div></div>${w.presets?`<div class="btns">${[["Ouvrir",100],["Projection",30],["Fermer",0]].map(([n,v])=>btn("pos",v,n,e.pos===v?"sel":"")).join("")}</div>`:""}</div>`;
 case "climate":return `<div class="card line" style="--c:#4caf50">${ic(w.icon||"thermostat",e.mode!=="Off",w.color||"#4caf50")}${label(name,e.mode+" · "+e.cur+" °C")}<div class="step">${btn("set",-.5,"−","",'aria-label="Moins"')}<b>${String(e.set).replace(".",",")}</b>${btn("set",.5,"+","",'aria-label="Plus"')}</div>${btn("mode","",mdi(e.mode==="Auto"?"autorenew":e.mode==="Off"?"power":"fire"),"sq",'aria-label="Mode"')}</div>`;
 case "fan":return `<div class="card" style="--c:#29b6f6"><div class="line">${btn("power","",mdi(e.on?"fan":"fan-off"),`ic ${e.on?"on":""}`,'style="--c:#29b6f6" aria-label="Allumer"')}${label(name,e.on?e.pct+" %":"Éteint")}</div><div class="fanrow">${bar(w.e,"pct",e.on?e.pct:0,"#29b6f6")}${btn("osc","",mdi(e.osc?"arrow-oscillating":"arrow-oscillating-off"),`sq ${e.osc?"sel":""}`,'aria-label="Oscillation"')}</div>${w.extra?`<div class="fanrow">${btn("preset","",mdi("leaf")+e.preset,"pill")}${btn("turn","",mdi("arrow-left"),"sq",'aria-label="Gauche"')}${btn("turn","",mdi("arrow-right"),"sq",'aria-label="Droite"')}<select data-e="${w.e}" data-k="angle" aria-label="Angle">${[30,60,90,120].map(a=>`<option ${a==e.angle?"selected":""}>${a}</option>`).join("")}</select></div>`:""}</div>`;
 case "plug":return `<div class="card line sensor round" data-do="power" role="button" tabindex="0">${w.graph&&e.on?spark(e.h,w.color||"#4caf50"):""}<span class="ic ${e.on?"on":""}" style="--c:${w.color||"#4caf50"}">${mdi(w.icon||(e.on?"power-plug":"power-plug-off"))}</span>${label(name,e.on?e.watt+" W":"Éteinte")}</div>`;
 case "button":{const c=w.color||"var(--acc)",st=w.e==="switch.portail"?(e.on?"Ouverture":"Fermé"):e.on?"Activé":"Désactivé";
  if(w.style==="tile")return btn("power","",`<i class="mdi mdi-${w.icon||e.i}"></i>${esc(name)}`,`card short ${e.on?"active":""}`,`style="--c:${c}"`);
  return `<div class="card line round" data-do="power" role="button" tabindex="0">${ic(w.icon||e.i,e.on,c)}${label(name,st)}</div>`}
 case "vacuum":return `<div class="card" style="--c:var(--acc)"><div class="btns top8"><button>${e.state}</button>${Object.keys(VMAP).map(f=>btn("floor",f,f,e.floor===f?"sel":"")).join("")}</div>${w.map?`<svg class="map" viewBox="0 0 350 410">${VMAP[e.floor].map(([n,col,p])=>{const xs=p.filter((_,i)=>!(i%2)),ys=p.filter((_,i)=>i%2),m=a=>(Math.min(...a)+Math.max(...a))/2;return `<path d="M${p.join(" ")}Z" fill="${col}" data-do="vroom" data-v="${n}" class="${e.rooms.includes(n)?"sel":""}"/><text x="${m(xs)}" y="${m(ys)}">${e.rooms.includes(n)?"✓ ":""}${n}</text>`}).join("")}</svg>`:`<div class="btns wrap">${VMAP[e.floor].map(([n])=>btn("vroom",n,n,e.rooms.includes(n)?"sel":"")).join("")}</div>`}<div class="btns">${btn("start","",mdi("play")+(e.rooms.length?` Nettoyer ${e.rooms.length} pièce(s)`:" Tout nettoyer"))}${btn("dock","",mdi("home-lightning-bolt")+" Base")}</div></div>`;
 case "media":{const [t,a]=TRACKS[e.track];return `<div class="card pad16">${w.art?`<div class="art">${mdi("music-note")}</div>`:""}<div class="center"><b>${t}</b><br><small>${a} · ${esc(e.source)}</small></div><div class="transport">${btn("prev","",mdi("skip-previous"),"sq",'aria-label="Précédent"')}${btn("play","",mdi(e.on?"pause":"play"),"sq big2",'aria-label="Lecture"')}${btn("next","",mdi("skip-next"),"sq",'aria-label="Suivant"')}</div><div class="fanrow">${btn("mute","",mdi(e.mute?"volume-off":"volume-high"),`sq ${e.mute?"sel":""}`,'aria-label="Muet"')}${bar(w.e,"vol",e.vol,"var(--acc)")}</div></div>`}
 case "remote":return `<div class="card pad16"><div class="dpad">${[["up","chevron-up"],["left","chevron-left"],["ok","circle-medium"],["right","chevron-right"],["down","chevron-down"]].map(([k,i])=>btn("key",k,mdi(i),k,`aria-label="${k}"`)).join("")}</div><div class="transport">${[["Retour","keyboard-backspace"],["Accueil","home"],["Menu","menu"],["Réglages","cog"],["Lecture","play-pause"]].map(([k,i])=>btn("key",k,mdi(i),"sq",`aria-label="${k}"`)).join("")}</div></div>`;
 case "app":return btn("app",w.app,`<i class="mdi mdi-${w.icon||APPS[w.app]}"></i><span>${w.app}</span>`,"card short");
 case "source":return btn("source",w.source,esc(w.source),`card short text ${E["media.ambeo"].source===w.source?"active":""}`,'style="--c:#4caf50"');
 }
}
const visible=w=>S.mode==="edit"||!w.show||E[w.show]?.on;
function item(w){
 if(!visible(w))return"";
 const edit=S.mode==="edit",cls=`it ${w.type==="group"?"grp":"leaf"} ${edit&&sel===w.id?"cur":""} ${edit&&w.show&&!E[w.show]?.on?"faded":""}`;
 const style=w.span==="auto"?"":`width:calc((100% + var(--g)) * ${w.span/12} - var(--g))`;
 let body;
 if(w.type==="group"){const kids=w.items.map(item).join("");
  body=(w.title?`<div class="gtitle">${esc(w.title)}</div>`:"")+`<div class="flow ${w.bg?"card inbg":""}" data-zone="${w.id}">${kids||(edit?'<div class="empty">Glisse des widgets ici</div>':"")}</div>`;
 }else body=content(w);
 return `<div class="${cls}" data-id="${w.id}" style="${style}">${body}${w.perm==="pin"?`<span class="lock">${mdi("lock")}</span>`:""}</div>`;
}

/* ---------- écran ---------- */
function screen(){
 const p=P(),s=p.style,d=DEVICES[S.dev],el=$("#screen"),g=PAGE();
 const tops=[...el.querySelectorAll(".col")].map(c=>c.scrollTop),same=el.dataset.page===p.id+g.id,st=el.querySelector(".sheet")?.scrollTop||0;
 el.className=`${S.mode} nav-${s.nav}`;el.dataset.page=p.id+g.id;
 const cw=g.maxw??600;
 el.style.cssText=`--cw:${cw<1000?`calc(${cw}px / ${s.size/100})`:"1fr"};--cj:${g.align||"center"};width:${d.w}px;height:${d.h}px;--tbg:${s.bg==="image"&&S.imgs.bg?`linear-gradient(#0007,#0007),url(${S.imgs.bg}) center/cover`:(BGS[s.bg]||BGS.aubergine).v};--card:${s.card/100};--rad:${s.radius}px;--acc:${s.accent};--zoom:${s.size/100}`;
 const nav=s.nav==="none"?(g!==p.pages[0]?`<button class="back" data-do="page" data-v="${p.pages[0].id}" aria-label="Accueil">${mdi("home")}</button>`:""):`<nav class="nav">${p.pages.filter(x=>x.nav).map(x=>btn("page",x.id,mdi(x.icon),x===g?"sel":"",`aria-label="${esc(x.name)}" title="${esc(x.name)}"`)).join("")}</nav>`;
 el.innerHTML=`<div class="page" style="--n:${g.cols.length}">${g.cols.map((col,i)=>`<div class="col flow" data-zone="c${i}">${col.map(item).join("")}</div>`).join("")}</div>${nav}${overlay()}${tabletLayer()}${toast?`<div class="toast">${esc(toast)}</div>`:""}`;
 if(same)el.querySelectorAll(".col").forEach((c,i)=>c.scrollTop=tops[i]||0);
 const sh=el.querySelector(".sheet");if(sh)sh.scrollTop=st;
 fit();
}
function overlay(){
 if(!sheet)return"";
 const top=(i,t)=>`<div class="stop"><span class="pill">${mdi(i)}${esc(t)}</span><button class="x" data-do="close" aria-label="Fermer">${mdi("close")}</button></div>`;
 let h="";
 if(sheet.pin!==undefined)h=top("lock","Code PIN")+`<div class="center dotsp">${"●".repeat(sheet.pin.length)||"····"}</div><div class="center">${sheet.err?"Code incorrect.":"Maquette : le code est 1234."}</div><div class="keys">${[1,2,3,4,5,6,7,8,9,"",0,"⌫"].map(k=>k===""?"<span></span>":btn("pin",k,k)).join("")}</div>`;
 else if(sheet.scenes)h=top("palette","Scènes")+["Dynamique","Détente"].map(c=>`<div class="head">${mdi("lightbulb")}<span>${c}</span></div><div class="two">${Object.keys(SCENES).filter(n=>SCENES[n][0]===c).map(n=>sceneBtn(n)).join("")}</div>`).join("");
 else if(sheet.cam)h=top("cctv",E[sheet.cam].n)+camSvg(sheet.cam);
 else h=lightSheet(top);
 return `<div class="over"><div class="sheet">${h}</div></div>`;
}
/* ---------- réglage d'une lumière (appui long) ---------- */
const hex=v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,"0");
function hsvHex(h,s){const f=n=>{const k=(n+h/60)%6;return 255*(1-s*Math.max(0,Math.min(k,4-k,1)))};return "#"+hex(f(5))+hex(f(3))+hex(f(1))}
function hexHs(c){const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255),M=Math.max(r,g,b),d=M-Math.min(r,g,b);
 const h=!d?0:M===r?((g-b)/d+6)%6:M===g?(b-r)/d+2:(r-g)/d+4;return[h*60,M?d/M:0]}
function kelvinHex(k){const t=(k-2000)/4500,mix=(a,b,x)=>a+(b-a)*x,[a,b,x]=t<.55?[[255,138,30],[255,244,232],t/.55]:[[255,244,232],[196,218,255],(t-.55)/.45];return "#"+a.map((v,i)=>hex(mix(v,b[i],x))).join("")}
const MODES={bri:["brightness-6","Intensité"],color:["palette","Couleur"],temp:["thermometer","Blanc"],grad:["gradient-horizontal","Dégradé"]};
const sheetModes=()=>{const all=sheet.ids.map(i=>E[i]),m=["bri","color","temp"].filter(k=>all.some(e=>e.modes.includes(k)));if(sheet.ids.length===1&&all[0].seg)m.push("grad");return m};
const dot=(c,i,sel)=>{const [h,s]=hexHs(c),a=h*Math.PI/180;return `<span class="dot ${sel?"sel":""}" data-dot="${i}" style="left:${50+50*s*Math.cos(a)}%;top:${50+50*s*Math.sin(a)}%;background:${c}">${i>=0?i+1:""}</span>`};
function lightSheet(top){
 const e=E[sheet.ids[0]],many=sheet.ids.length>1,modes=sheetModes(),on=sheet.ids.some(i=>E[i].on);
 if(!modes.includes(sheet.tab))sheet.tab=modes[0];
 const t=sheet.tab,k=e.k||3200,bri=on?e.bri:0;
 let big="",body="";
 if(t==="bri"){big=on?bri+" %":"Éteint";body=`<div class="vs" data-ctl="bri" style="--p:${bri}%;--c:${e.rgb}" role="slider" tabindex="0" aria-label="Intensité" aria-valuenow="${bri}"><span></span></div>`}
 if(t==="temp"){big=k+" K";body=`<div class="vs temp-s" data-ctl="temp" style="--p:${(k-2000)/45}%" role="slider" tabindex="0" aria-label="Température de blanc" aria-valuenow="${k}"><span></span></div>`}
 if(t==="color"){big=on?e.bri+" %":"Éteint";body=`<div class="wheel" data-ctl="color">${dot(e.rgb,-1,1)}</div>`}
 if(t==="grad"){const g=e.seg;sheet.pt=Math.min(sheet.pt||0,g.length-1);big=g.length+" points";
  body=`<div class="wheel" data-ctl="grad">${g.map((c,i)=>dot(c,i,i===sheet.pt)).join("")}</div><div class="strip" style="background:linear-gradient(90deg,${g.join(",")})"></div><div class="row2">${btn("delpt","",mdi("minus")+" Point","pill",g.length<=2?"disabled":"")}${btn("addpt","",mdi("plus")+" Point","pill",g.length>=8?"disabled":"")}</div>${brightBar(sheet.ids[0],e)}`}
 return top(many?"lightbulb-group":e.i,many?"Toutes les lumières":e.n)+`<div class="bignum">${big}</div>${body}<div class="modes">${btn("lpower","",mdi("power"),`round-b ${on?"sel":""}`,'aria-label="Allumer ou éteindre"')}<span class="sep"></span>${modes.map(m=>btn("tab",m,mdi(MODES[m][0]),`round-b ${m===t?"sel":""}`,`aria-label="${MODES[m][1]}" title="${MODES[m][1]}"`)).join("")}</div><div class="center muted2">${MODES[t][1]}</div>`;
}
const brightBar=(id,e)=>bar(id,"bri",e.on?e.bri:0,"var(--acc)");
// glisser dans le curseur vertical ou la roue : on met à jour sans redessiner, puis on redessine au relâcher
function control(el,ev){
 const r=el.getBoundingClientRect(),kind=el.dataset.ctl,lamps=sheet.ids.map(i=>E[i]);
 if(kind==="bri"||kind==="temp"){
  const p=Math.max(0,Math.min(100,Math.round((r.bottom-ev.clientY)/r.height*100)));
  el.style.setProperty("--p",p+"%");
  if(kind==="bri"){lamps.forEach(e=>{e.on=p?1:0;if(p)e.bri=p});el.parentElement.querySelector(".bignum").textContent=p?p+" %":"Éteint"}
  else{const k=2000+p*45;lamps.filter(e=>e.modes.includes("temp")).forEach(e=>{e.k=k;e.rgb=kelvinHex(k);e.on=1});el.parentElement.querySelector(".bignum").textContent=k+" K"}
  return}
 const x=(ev.clientX-r.left)/r.width*2-1,y=(ev.clientY-r.top)/r.height*2-1,h=(Math.atan2(y,x)*180/Math.PI+360)%360,s=Math.min(1,Math.hypot(x,y)),c=hsvHex(h,s);
 const d=el.querySelector(kind==="grad"?`[data-dot="${sheet.pt}"]`:".dot"),a=h*Math.PI/180;
 d.style.left=50+50*s*Math.cos(a)+"%";d.style.top=50+50*s*Math.sin(a)+"%";d.style.background=c;
 if(kind==="grad"){const e=lamps[0];e.seg[sheet.pt]=c;e.on=1;el.parentElement.querySelector(".strip").style.background=`linear-gradient(90deg,${e.seg.join(",")})`}
 else lamps.filter(e=>e.modes.includes("color")).forEach(e=>{e.rgb=c;e.on=1});
}
function openLight(ids,w){guard(w,()=>sheet={ids:ids.split(","),tab:"bri"})}
function fit(){
 const d=DEVICES[S.dev],f=$("#fit"),w=d.w+44,h=d.h+44,s=Math.min(f.clientWidth/w,Math.max(360,innerHeight-110)/h);
 $("#device").style.transform=`scale(${s})`;$("#device").style.left=Math.max(0,(f.clientWidth-w*s)/2)+"px";f.style.height=h*s+"px";
}
function say(t){toast=t;screen();clearTimeout(say.t);say.t=setTimeout(()=>{toast="";screen()},1800)}

/* ---------- panneaux d'édition ---------- */
const opt=(v,l,c)=>`<option value="${esc(v)}" ${v==c?"selected":""}>${esc(l)}</option>`;
const field=(l,h)=>`<label class="f"><span>${l}</span>${h}</label>`;
const select=(l,k,v,list)=>field(l,`<select id="s-${k}" data-set="${k}">${list.map(([a,b])=>opt(a,b,v)).join("")}</select>`);
const slider=(l,k,v,min,max)=>field(`${l} : <output>${v}</output>`,`<input type="range" id="s-${k}" data-set="${k}" min="${min}" max="${max}" value="${v}">`);
const text=(l,k,v,ph="")=>field(l,`<input type="text" id="s-${k}" data-set="${k}" value="${esc(v)}" placeholder="${esc(ph)}">`);
const yesno=(l,k,v)=>select(l,k,v,[[1,"Oui"],[0,"Non"]]);
const upload=(key,l)=>field(l,`<input type="file" accept="image/*" id="u-${key}" data-img="${key}">`);
const swatches=(k,v)=>`<div class="row">${ACCENTS.map(c=>`<button class="swatch ${c===v?"sel":""}" style="background:${c}" data-sw="${k}" data-val="${c}" aria-label="Couleur ${c}"></button>`).join("")}</div>`;
const iconPick=(k,v)=>`<div class="row">${ICONS.map(i=>`<button class="btn ico ${i===v?"sel":""}" data-sw="${k}" data-val="${i}" aria-label="${i}">${mdi(i)}</button>`).join("")}</div>`;
const eb=(a,l,cls="")=>`<button class="btn ${cls}" data-act="${a}">${l}</button>`;
const danger=(a,l)=>eb(a,armed===a?"Confirmer ?":l,"danger");
const roomsList=()=>Object.entries(S.rooms).map(([k,r])=>[k,r.n]);
const ofDomain=d=>Object.entries(E).filter(([k])=>k.startsWith(d+".")).map(([k,e])=>[k,e.n]);

function inspector(f){
 const w=f.item,t=TYPES[w.type],pages=P().pages.map(x=>[x.id,x.name]);
 let h=`<h3>${mdi(t.i)} ${t.n}</h3>${f.group?`<p class="muted">Dans un groupe. ${eb("parent","Sélectionner le groupe")}</p>`:""}`;
 h+=select("Largeur","w.span",w.span,[[12,"Pleine"],[6,"Moitié"],[4,"Tiers"],[3,"Quart"],["auto","Selon le contenu"]]);
 if(w.type==="group")h+=text("Titre (facultatif)","w.title",w.title)+yesno("Fond de carte","w.bg",w.bg);
 if(t.d){let list=t.d.flatMap(ofDomain);if(t.seg)list=list.filter(([k])=>E[k].seg);h+=select("Entité","w.e",w.e,list)}
 if(["banner","room"].includes(w.type))h+=select("Pièce","w.room",w.room,roomsList())+upload(w.room,"Photo de la pièce");
 if(w.type==="room")h+=select("Apparence","w.style",w.style,[["band","Bandeau"],["card","Grande carte avec ampoule"]]);
 if(w.type==="pill")h+=select("Information","w.kind",w.kind,[["alarm","Alarme"],["presence","Présence"],["power","Consommation"],["door","Porte"],["battery","Batterie"]]);
 if(w.type==="scene")h+=select("Scène","w.scene",w.scene,Object.keys(SCENES).map(n=>[n,n]));
 if(w.type==="app")h+=select("Application","w.app",w.app,Object.keys(APPS).map(n=>[n,n]));
 if(w.type==="source")h+=select("Source","w.source",w.source,SOURCES.map(n=>[n,n]));
 if(w.type==="shortcut")h+=select("Ouvre la page","w.page",w.page,pages);
 if(w.type==="button")h+=select("Apparence","w.style",w.style,[["row","Ligne"],["tile","Tuile"]]);
 if(w.type==="lightall")h+=`<div class="f checks"><span>Lumières commandées</span>${ofDomain("light").map(([k,n])=>`<label><input type="checkbox" id="c-${k}" data-check="list" value="${k}" ${w.list.includes(k)?"checked":""}>${esc(n)}</label>`).join("")}</div>`;
 if(["title","shortcut","notif","lightall","light","strip","cover","climate","fan","plug","button","sensor","camera","pill"].includes(w.type))h+=text("Nom affiché","w.name",w.name||"",E[w.e]?.n||"");
 if(w.type==="notif")h+=text("Étiquette","w.badge",w.badge);
 if(w.type==="light")h+=yesno("Curseur de luminosité","w.slider",w.slider);
 if(w.type==="sensor"||w.type==="plug")h+=yesno("Courbe en fond","w.graph",w.graph);
 if(w.type==="cover")h+=yesno("Boutons Ouvrir, Projection, Fermer","w.presets",w.presets);
 if(w.type==="fan")h+=yesno("Mode, orientation et angle","w.extra",w.extra);
 if(w.type==="vacuum")h+=yesno("Afficher le plan","w.map",w.map);
 if(w.type==="media")h+=yesno("Pochette","w.art",w.art);
 if(["shortcut","pill","sensor","cover","climate","plug","button"].includes(w.type))h+=`<div class="f"><span>Couleur</span>${swatches("w.color",w.color)}</div>`;
 if(["title","shortcut","notif","pill","sensor","light","strip","cover","climate","plug","button","app"].includes(w.type))h+=`<div class="f"><span>Icône</span>${iconPick("w.icon",w.icon)}</div>`;
 h+=select("Visible","w.show",w.show,[["","Toujours"],...Object.entries(E).filter(([k])=>/^(switch|light|plug)\./.test(k)).map(([k,e])=>[k,"Si « "+e.n+" » est actif"])]);
 if(w.type!=="group")h+=select("Droit sur cette tablette","w.perm",w.perm,[["read","Lecture seule"],["cmd","Commande"],["pin","Commande avec code PIN"]]);
 return h+`<div class="row">${eb("before",mdi("arrow-up"))}${eb("after",mdi("arrow-down"))}${eb("left",mdi("arrow-left")+" Colonne")}${eb("right","Colonne "+mdi("arrow-right"))}</div><div class="row">${eb("dup","Dupliquer")}${eb("del","Retirer","danger")}${eb("deselect","Fermer")}</div>`;
}
function pagePanel(){
 const p=P(),g=PAGE(),s=p.style,r=S.rooms[g.id];
 return `<h3>Page</h3>${select("Page affichée","nav.page",g.id,p.pages.map(x=>[x.id,x.name]))}${text("Nom","pg.name",g.name)}${select("Colonnes","pg.ncols",g.cols.length,[1,2,3,4,5,6].map(i=>[i,i]))}${yesno("Dans la barre de navigation","pg.nav",g.nav)}<div class="f"><span>Icône</span>${iconPick("pg.icon",g.icon)}</div>
 <div class="row">${eb("addpage",mdi("plus")+" Page")}${g!==p.pages[0]?danger("delpage","Supprimer"):""}</div>
 ${r?`<h3>Pièce</h3>${text("Nom","rm.n",r.n)}${upload(g.id,"Photo de la pièce")}`:""}
 <h3>Style du profil</h3>${select("Fond","st.bg",s.bg,[...Object.entries(BGS).map(([k,b])=>[k,b.n]),["image","Mon image"]])}${upload("bg","Image de fond")}${select("Barre de navigation","st.nav",s.nav,[["bottom","En bas"],["left","À gauche"],["none","Aucune"]])}
 <div class="f"><span>Couleur d'accent</span>${swatches("st.accent",s.accent)}</div>
 ${slider("Opacité des cartes","st.card",s.card,0,90)}${slider("Arrondi","st.radius",s.radius,0,40)}${slider("Taille du contenu (%)","st.size",s.size,80,140)}
 <h3>Profil</h3>${text("Nom","pr.name",p.name)}<div class="row">${eb("dupprofile","Dupliquer")}${S.profiles.length>1?danger("delprofile","Supprimer"):""}</div>`;
}
function chrome(){
 const edit=S.mode==="edit";
 $("#top").innerHTML=`${eb("edit",mdi("pencil")+" Configurer",edit?"sel":"")}${eb("use",mdi("gesture-tap")+" Tester",S.mode==="use"?"sel":"")}${eb("ha",mdi("home-assistant")+" Côté Home Assistant",S.mode==="ha"?"sel":"")}
 <label>Profil <select id="profile">${S.profiles.map((x,i)=>opt(i,x.name,S.pi)).join("")}</select></label>
 <label>Tablette <select id="dev">${Object.entries(DEVICES).map(([k,d])=>opt(k,d.n,S.dev)).join("")}</select></label>
 <span class="sp"></span><button class="btn" data-act="undo" ${hist.length?"":"disabled"}>${mdi("undo")} Annuler</button>${eb("export","Configuration JSON")}${danger("reset","Tout réinitialiser")}`;
 $("#work").className=S.mode;
 const n=PAGE().cols.length;
 $("#hint").innerHTML=edit?`<span class="colbar">Colonnes ${[1,2,3,4,5,6].map(i=>`<button class="btn ${i===n?"sel":""}" data-cols="${i}">${i}</button>`).join("")}</span><label class="colbar">Largeur max <input type="range" id="s-maxw" data-set="pg.maxw" min="280" max="1000" step="20" value="${PAGE().maxw??600}"><output>${(PAGE().maxw??600)<1000?(PAGE().maxw??600)+" px":"sans limite"}</output></label><span class="colbar">Alignement ${[["start","format-horizontal-align-left","À gauche"],["center","format-horizontal-align-center","Centré"],["space-evenly","arrow-expand-horizontal","Réparti"]].map(([v,i,l])=>`<button class="btn ${(PAGE().align||"center")===v?"sel":""}" data-align="${v}" title="${l}" aria-label="${l}">${mdi(i)}</button>`).join("")}</span><span class="colbar">${eb("colsall","Appliquer à toutes les pages")}</span><span>Glisse un widget depuis la liste ou sur l'écran, y compris dans une carte groupe.</span>`:S.mode==="ha"?"Actionne les commandes à droite et regarde la tablette réagir.":"Touche une lumière pour l'allumer, reste appuyé pour la régler. Code PIN : 1234.";
 if(S.mode==="ha")refreshPanel();
 if(!edit)return;
 const f=sel&&find(sel),rt=$("#right").scrollTop,lt=$("#left").scrollTop;
 const cats=[...new Set(Object.values(TYPES).map(t=>t.cat))];
 $("#left").innerHTML=cats.map(c=>`<h3>${c}</h3><div class="pal">${Object.entries(TYPES).filter(([,t])=>t.cat===c).map(([k,t])=>`<button class="btn" data-add="${k}">${mdi(t.i)}${t.n}</button>`).join("")}</div>`).join("");
 $("#right").innerHTML=f?inspector(f):pagePanel();
 $("#right").scrollTop=rt;$("#left").scrollTop=lt;
}
function render(){if(sel&&!find(sel))sel=null;chrome();screen();save()}

/* ---------- actions de l'éditeur ---------- */
const reid=w=>{w.id="w"+uid++;(w.items||[]).forEach(reid);return w};
function go(id){
 const p=P();
 if(!p.pages.some(g=>g.id===id)){
  if(!S.rooms[id])return;
  return say("Aucune page configurée pour "+S.rooms[id].n+".")}
 S.page=id;sel=sheet=null;render();
}
function act(a){
 const p=P(),g=PAGE(),f=sel&&find(sel);
 if(["reset","delpage","delprofile"].includes(a)&&armed!==a){armed=a;return chrome()}
 armed="";
 if(a==="edit"||a==="use"||a==="ha"){S.mode=a;sel=sheet=null}
 else if(a==="deselect")sel=null;
 else if(a==="parent")sel=f.group.id;
 else if(a==="undo"){if(hist.length){[S.profiles,S.rooms]=JSON.parse(hist.pop());S.pi=Math.min(S.pi,S.profiles.length-1)}}
 else if(a==="reset"){S.profiles=DEFAULTS();S.rooms=clone(ROOMS);S.imgs={};S.tabs={};E=clone(ENT);S.pi=0;S.page="home";sel=null;hist=[]}
 else if(a==="addpage"){snap();const id="pg"+uid++;p.pages.push(PG(id,"Nouvelle page","star",[[],[],[]],1));S.page=id;sel=null}
 else if(a==="delpage"){snap();p.pages.splice(p.pages.indexOf(g),1);S.page=p.pages[0].id}
 else if(a==="before"||a==="after"){const j=f.i+(a==="before"?-1:1);if(f.list[j]){snap();[f.list[f.i],f.list[j]]=[f.list[j],f.list[f.i]]}}
 else if(a==="left"||a==="right"){const to=g.cols[f.c+(a==="left"?-1:1)];if(to){snap();to.push(...f.list.splice(f.i,1))}}
 else if(a==="dup"){snap();const n=reid(clone(f.item));f.list.splice(f.i+1,0,n);sel=n.id}
 else if(a==="del"){snap();f.list.splice(f.i,1);sel=null}
 else if(a==="dupprofile"){snap();const n=clone(p);n.id="pr"+uid++;n.name+=" (copie)";n.pages.forEach(x=>x.cols.flat().forEach(reid));S.profiles.push(n);S.pi=S.profiles.length-1;sel=null}
 else if(a==="delprofile"){snap();S.profiles.splice(S.pi,1);S.pi=0;S.page="home";sel=null}
 else if(a==="export")return exportDialog();
 else if(a==="colsall"){snap();const n=g.cols.length,cur=S.page;p.pages.forEach(x=>{S.page=x.id;apply("pg.ncols",n);x.maxw=g.maxw;x.align=g.align});S.page=cur}
 render();
}
function exportDialog(){
 const m=document.createElement("div");m.id="modal";
 m.innerHTML=`<div><b>Configuration actuelle</b><span>Copie ce texte et colle-le dans la conversation pour que je le reprenne comme base (les images ajoutées ne sont pas incluses).</span><textarea readonly></textarea><div class="row"><button class="btn sel" id="copy">Copier</button><button class="btn" id="shut">Fermer</button></div></div>`;
 document.body.append(m);const t=m.querySelector("textarea");t.value=JSON.stringify({profils:S.profiles,pieces:S.rooms});
 m.querySelector("#shut").onclick=()=>m.remove();
 m.querySelector("#copy").onclick=async ev=>{try{await navigator.clipboard.writeText(t.value);ev.target.textContent="Copié"}catch(e){t.select();ev.target.textContent="Sélectionné, fais Ctrl+C"}};
}
function apply(k,v){
 const [o,f]=k.split("."),p=P(),g=PAGE();
 if(o==="nav"){S.page=v;return}
 if(["bg","graph","presets","extra","map","art","slider","card","radius","size","ncols","nav","maxw"].includes(f)&&o!=="st"||["card","radius","size"].includes(f))v=+v;
 if(f==="span"&&v!=="auto")v=+v;
 if(f==="ncols"){while(g.cols.length<v)g.cols.push([]);while(g.cols.length>v){const x=g.cols.pop();g.cols[g.cols.length-1].push(...x)}return}
 const t=o==="w"?find(sel).item:{pg:g,st:p.style,pr:p,rm:S.rooms[g.id]}[o];
 t[f]=v;
}
function loadImage(file,key){
 if(!file)return;
 const im=new Image(),url=URL.createObjectURL(file);
 im.onload=()=>{const s=Math.min(1,(key==="bg"?1280:700)/im.width),c=document.createElement("canvas");c.width=im.width*s;c.height=im.height*s;c.getContext("2d").drawImage(im,0,0,c.width,c.height);
  S.imgs[key]=c.toDataURL("image/jpeg",.82);if(key==="bg")P().style.bg="image";URL.revokeObjectURL(url);render()};
 im.src=url;
}

/* ---------- commandes sur la tablette ---------- */
// droits : lecture seule bloque, PIN exige le code avant d'exécuter
function guard(w,fn){
 if(w?.perm==="read")return say("Lecture seule sur cette tablette.");
 if(w?.perm==="pin"&&!w.open){sheet={pin:"",id:w.id,fn};return screen()}
 fn();screen();save();
}
const setLight=(id,on)=>{E[id].on=on;(E[id].kids||[]).forEach(k=>E[k].on=on)};
function command(w,a,v){
 const e=E[w?.e];
 const run={
  toggle:()=>setLight(v,E[v].on?0:1),
  all:()=>{const on=w.list.some(i=>E[i].on)?0:1;w.list.forEach(i=>setLight(i,on))},
  roomlight:()=>setLight(S.rooms[w.room].light,E[S.rooms[w.room].light].on?0:1),
  scene:()=>{E.scene=v;["light.evier","light.top_meuble","light.salon","light.chambre"].forEach(i=>Object.assign(E[i],{on:1,rgb:SCENES[v][2]}));say("Scène « "+v+" » activée.")},
  pos:()=>e.pos=+v,
  set:()=>e.set=Math.max(7,Math.min(28,e.set+ +v)),
  mode:()=>e.mode=e.mode==="Auto"?"Chauffe":e.mode==="Chauffe"?"Off":"Auto",
  power:()=>{e.on=e.on?0:1;if(w.e==="switch.portail"&&e.on){say("Le portail s'ouvre.");setTimeout(()=>{e.on=0;screen()},4000)}},
  osc:()=>e.osc=e.osc?0:1,
  preset:()=>e.preset=e.preset==="Nature"?"Normal":e.preset==="Normal"?"Nuit":"Nature",
  turn:()=>say("Ventilateur orienté."),
  floor:()=>{e.floor=v;e.rooms=[]},
  vroom:()=>e.rooms=e.rooms.includes(v)?e.rooms.filter(x=>x!==v):[...e.rooms,v],
  start:()=>{e.state="Nettoyage";say("L'aspirateur démarre.")},
  dock:()=>{e.state="Sur sa base";e.rooms=[]},
  prev:()=>e.track=(e.track+TRACKS.length-1)%TRACKS.length,
  next:()=>e.track=(e.track+1)%TRACKS.length,
  play:()=>e.on=e.on?0:1,
  mute:()=>e.mute=e.mute?0:1,
  key:()=>say("Télécommande : "+v),
  app:()=>say(v+" s'ouvre sur la Shield."),
  source:()=>{E["media.ambeo"].source=v},
  cam:()=>sheet={cam:w.e}
 }[a];
 if(run)run();
}
function tablet(el){
 const a=el.dataset.do,v=el.dataset.v,w=find(el.closest("[data-id]")?.dataset.id)?.item;
 if(a==="close"){sheet=null;return screen()}
 if(a==="pin"){sheet.err=0;sheet.pin=v==="⌫"?sheet.pin.slice(0,-1):sheet.pin+v;
  if(sheet.pin.length===4){if(sheet.pin==="1234"){const {id,fn}=sheet,x=find(id).item;sheet=null;x.open=1;fn();setTimeout(()=>delete x.open,15000);save()}else{sheet.pin="";sheet.err=1}}
  return screen()}
 if(a==="tab"){sheet.tab=v;return screen()}
 if(a==="lpower"){const on=sheet.ids.some(i=>E[i].on)?0:1;sheet.ids.forEach(i=>setLight(i,on));screen();return save()}
 if(a==="addpt"||a==="delpt"){const g=E[sheet.ids[0]].seg;if(a==="addpt"){g.push(g[g.length-1]);sheet.pt=g.length-1}else{g.splice(sheet.pt,1);sheet.pt=0}screen();return save()}
 if(a==="page"||a==="go")return go(v);
 if(a==="expand"){E.open=E.open===v?null:v;return screen()}
 if(a==="scenes"){sheet={scenes:1};return screen()}
 if(a==="cam"){sheet={cam:w.e};return screen()}
 guard(w,()=>command(w,a,v));
}

document.addEventListener("click",ev=>{
 if(swallow){swallow=false;return}
 const t=ev.target;
 if(t.closest("#modal"))return;
 const d=s=>t.closest(`[data-${s}]`)?.dataset;
 if(d("act"))return act(d("act").act);
 if(d("align")){snap();apply("pg.align",d("align").align);return render()}
 if(d("cols")){snap();apply("pg.ncols",d("cols").cols);return render()}
 if(d("sw")){const x=d("sw"),cur=x.sw.startsWith("w.")?find(sel).item[x.sw.slice(2)]:null;snap();apply(x.sw,cur===x.val?"":x.val);return render()}
 if(d("add"))return insert(d("add").add);
 if(!t.closest("#screen"))return;
 if(t.classList.contains("over")){sheet=null;return screen()}
 const el=t.closest("[data-do]");
 if(el&&(S.mode!=="edit"||t.closest(".nav,.back,.over")))tablet(el);
});
document.addEventListener("keydown",ev=>{
 const c=ev.target.closest?.(".vs"),step={ArrowUp:5,ArrowDown:-5}[ev.key];
 if(c&&step){ev.preventDefault();const r=c.getBoundingClientRect(),p=parseFloat(c.style.getPropertyValue("--p"))+step,kind=c.dataset.ctl;control(c,{clientY:r.bottom-r.height*p/100});screen();save();return $(`#screen [data-ctl="${kind}"]`)?.focus()}if((ev.key==="Enter"||ev.key===" ")&&ev.target.matches("[data-do][role=button]")){ev.preventDefault();tablet(ev.target)}});
document.addEventListener("input",ev=>{
 const t=ev.target;
 if(t.matches("input.bar")){
  const w=find(t.closest("[data-id]")?.dataset.id)?.item;
  if(w&&(w.perm==="read"||w.perm==="pin"&&!w.open))return;
  const e=E[t.dataset.e];e[t.dataset.k]=+t.value;if(["bri","pct"].includes(t.dataset.k))e.on=+t.value?1:0;
  t.style.setProperty("--p",t.value+"%");return}
 if(t.dataset.set&&t.type==="range"){if(!t.dataset.dirty){snap();t.dataset.dirty=1}apply(t.dataset.set,t.value);t.parentElement.querySelector("output").textContent=t.dataset.set==="pg.maxw"?(+t.value<1000?t.value+" px":"sans limite"):t.value;screen()}
});
document.addEventListener("change",ev=>{
 const t=ev.target;
 if(t.id==="profile"){S.pi=+t.value;S.page="home";sel=sheet=null;return render()}
 if(t.id==="dev"){S.dev=t.value;return render()}
 if(t.dataset.img)return loadImage(t.files[0],t.dataset.img);
 if(t.dataset.check){snap();const w=find(sel).item;w.list=t.checked?[...w.list,t.value]:w.list.filter(x=>x!==t.value);return render()}
 if(t.dataset.e){const w=find(t.closest("[data-id]")?.dataset.id)?.item;
  if(t.matches("select"))return guard(w,()=>E[t.dataset.e][t.dataset.k]=+t.value);
  if(w&&w.perm!=="cmd"&&!w.open)return guard(w,()=>{});
  screen();return save()}
 if(t.dataset.set){if(t.type==="range")return render();snap();apply(t.dataset.set,t.value);render()}
});

/* ---------- glisser-déposer ---------- */
function insert(type,zone,index){
 snap();const w=X(type);
 if(!zone){
  const f=sel&&find(sel);
  if(f&&f.item.type==="group"&&type!=="group"){zone=f.item.id}
  else if(f){zone="c"+f.c}
  else{const cols=PAGE().cols;zone="c"+cols.indexOf(cols.reduce((a,c)=>c.length<a.length?c:a))}
 }
 const list=listOf(zone);list.splice(index??list.length,0,w);sel=w.id;render();
 $(`[data-id="${w.id}"]`)?.scrollIntoView({block:"nearest"});
}
const clearMarks=()=>document.querySelectorAll(".insb,.zone-on").forEach(e=>e.classList.remove("insb","zone-on"));
document.addEventListener("pointerdown",ev=>{
 pressed=true;swallow=false;
 const ctl=ev.target.closest("[data-ctl]");
 if(ctl){ev.preventDefault();const d=ev.target.closest("[data-dot]");if(d&&ctl.dataset.ctl==="grad"){sheet.pt=+d.dataset.dot;ctl.querySelectorAll(".dot").forEach(x=>x.classList.toggle("sel",x===d))}live=ctl;control(ctl,ev);return}
 if(S.mode!=="edit"){
  const row=ev.target.closest("#screen [data-long]");
  if(row&&!ev.target.closest("input,.sq")){const ids=row.dataset.long,w=find(row.closest("[data-id]").dataset.id)?.item;
   press={x:ev.clientX,y:ev.clientY,t:setTimeout(()=>{press=null;swallow=true;openLight(ids,w)},500)}}
  return}
 const add=ev.target.closest("[data-add]");
 if(add){drag={type:add.dataset.add,x:ev.clientX,y:ev.clientY};return}
 if(!ev.target.closest("#screen")||ev.target.closest(".over,.back,.nav"))return;
 const el=ev.target.closest(".it");
 if(!el){if(sel){sel=null;render()}return}
 ev.preventDefault();
 drag={id:el.dataset.id,x:ev.clientX,y:ev.clientY};
});
const unpress=()=>{if(press){clearTimeout(press.t);press=null}};
document.addEventListener("contextmenu",ev=>{if(ev.target.closest("#screen"))ev.preventDefault()});
document.addEventListener("pointermove",ev=>{
 if(live)return control(live,ev);
 if(press&&Math.hypot(ev.clientX-press.x,ev.clientY-press.y)>10)unpress();
 if(!drag||!drag.moved&&Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)<6)return;
 drag.moved=true;drag.to=null;clearMarks();
 let zone=document.elementFromPoint(ev.clientX,ev.clientY)?.closest("#screen [data-zone]");
 const isGroup=drag.type==="group"||drag.id&&find(drag.id).item.type==="group";
 while(zone&&isGroup&&!/^c\d$/.test(zone.dataset.zone))zone=zone.parentElement.closest("[data-zone]");
 if(!zone||zone.dataset.zone===drag.id)return;
 const kids=[...zone.children].filter(e=>e.classList.contains("it")&&e.dataset.id!==drag.id);
 let i=kids.findIndex(e=>{const r=e.getBoundingClientRect();return ev.clientY<r.top||ev.clientY<r.bottom&&ev.clientX<r.left+r.width/2});
 if(i<0)i=kids.length;
 zone.classList.add("zone-on");kids[i]?.classList.add("insb");
 drag.to={zone:zone.dataset.zone,before:kids[i]?.dataset.id};
});
function drop(){
 pressed=false;unpress();
 if(live){live=null;swallow=true;screen();return save()}
 if(!drag)return;
 const {id,type,moved,to}=drag;drag=null;clearMarks();
 if(!moved){if(id){sel=id;render()}return}
 swallow=true;
 if(!to)return render();
 const at=list=>{const i=list.findIndex(x=>x.id===to.before);return i<0?list.length:i};
 if(type)return insert(type,to.zone,at(listOf(to.zone)));
 snap();const f=find(id),[m]=f.list.splice(f.i,1),list=listOf(to.zone);list.splice(at(list),0,m);sel=id;render();
}
document.addEventListener("pointerup",drop);
document.addEventListener("pointercancel",drop);
addEventListener("resize",fit);
setInterval(()=>{
 if(pressed||drag||sheet||document.activeElement?.matches?.("#screen select,#screen input"))return;
 for(const e of Object.values(E))if(e&&e.watt&&e.on){e.watt=Math.max(2,e.watt+Math.round(Math.random()*8-4));e.h=[...e.h.slice(1),e.watt]}
 screen();
},6000);
render();
