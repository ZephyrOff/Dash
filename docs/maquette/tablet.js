/* La tablette vue comme un appareil Home Assistant : capteurs qui remontent, commandes qui descendent. */
const TAB_DEF={name:"Tablette Cuisine",battery:64,charging:1,screen:1,bright:80,autobright:0,vol:40,volnotif:60,dnd:0,kiosk:1,wake:1,idle:0,msg:"Le dîner est prêt !",tts:"La machine à laver est terminée."};
let fx=null,lastTouch=Date.now(),touchLabel="à l'instant";

function tab(){
 S.tabs=S.tabs||{};
 return S.tabs[S.dev]=Object.assign({},TAB_DEF,S.tabs[S.dev]);
}
const slug=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_");

/* ce que la tablette affiche par-dessus le dashboard */
function tabletLayer(){
 if(S.mode==="edit")return"";
 const t=tab();
 if(fx?.k==="boot")return `<div class="tlayer off">${mdi("loading mdi-spin")} Redémarrage…</div>`;
 if(!t.screen)return `<div class="tlayer off" data-tab="touch"><span>Écran éteint${t.wake?" · touche pour réveiller":""}</span></div>`;
 let h=t.bright<100&&!t.autobright?`<div class="tlayer dim" style="opacity:${(100-t.bright)*.0075}"></div>`:"";
 if(!t.kiosk)h+=`<div class="androidbar">${mdi("triangle-outline mdi-rotate-270")}${mdi("circle-outline")}${mdi("square-outline")}</div>`;
 if(t.dnd)h+=`<span class="dnd">${mdi("minus-circle")}</span>`;
 if(fx?.k==="msg")h+=`<div class="notice">${mdi("home-assistant")}<div class="lbl"><b>Home Assistant</b><small>${esc(fx.text)}</small></div><button class="x" data-tab="closefx" aria-label="Fermer">${mdi("close")}</button></div>`;
 if(fx?.k==="vol")h+=`<div class="hud">${mdi(fx.v?"volume-high":"volume-off")}<span class="track"><span style="width:${fx.v}%"></span></span><b>${fx.v} %</b></div>`;
 if(fx?.k==="ring")h+=`<div class="hud">${mdi("bell-ring mdi-spin")} La tablette sonne</div>`;
 if(fx?.k==="tts")h+=`<div class="hud">${mdi("account-voice")} « ${esc(fx.text)} »</div>`;
 return h;
}
function effect(f,ms){
 fx=f;clearTimeout(effect.t);screen();
 if(ms)effect.t=setTimeout(()=>{fx=null;screen()},ms);
}

/* la fiche de l'appareil, côté Home Assistant */
function haPanel(){
 const t=tab(),g=PAGE(),id=slug(t.name);
 const row=(icon,n,eid,ctl)=>`<div class="ent">${mdi(icon)}<div class="lbl"><b>${n}</b><small>${eid}</small></div>${ctl}</div>`;
 const sw=(k,v)=>`<button class="sw ${v?"on":""}" data-tab="${k}" role="switch" aria-checked="${!!v}" aria-label="${k}"><span></span></button>`;
 const rg=(k,v)=>`<span class="rg"><input type="range" min="0" max="100" value="${v}" data-tr="${k}" aria-label="${k}"><output>${v} %</output></span>`;
 const sel=(k,v,list)=>`<select data-ts="${k}" aria-label="${k}">${list.map(([a,b])=>opt(a,b,v)).join("")}</select>`;
 const bt=(a,l)=>`<button class="btn" data-tab="${a}">${l}</button>`;
 const val=v=>`<span class="val">${v}</span>`;
 const e=(d,s)=>`${d}.${id}_${s}`;
 return `<div class="devhead">${mdi("tablet")}<div class="lbl"><b>${esc(t.name)}</b><small>${DEVICES[S.dev].n} · connectée</small></div></div>
 <label class="f"><span>Nom de l'appareil</span><input type="text" data-ts="name" value="${esc(t.name)}"></label>
 <h3>Commandes</h3>
 ${row("monitor","Écran",e("switch","ecran"),sw("screen",t.screen))}
 ${row("brightness-6","Luminosité",e("number","luminosite"),rg("bright",t.bright))}
 ${row("brightness-auto","Luminosité auto",e("switch","luminosite_auto"),sw("autobright",t.autobright))}
 ${row("volume-high","Volume média",e("number","volume_media"),rg("vol",t.vol))}
 ${row("bell","Volume notifications",e("number","volume_notif"),rg("volnotif",t.volnotif))}
 ${row("minus-circle","Ne pas déranger",e("switch","ne_pas_deranger"),sw("dnd",t.dnd))}
 ${row("view-dashboard","Page affichée",e("select","page"),sel("page",g.id,P().pages.map(x=>[x.id,x.name])))}
 ${row("account-switch","Profil",e("select","profil"),sel("profile",S.pi,S.profiles.map((x,i)=>[i,x.name])))}
 ${row("timer-sand","Mise en veille",e("select","veille"),sel("idle",t.idle,[[0,"Jamais"],[10,"10 s"],[60,"1 min"],[300,"5 min"]]))}
 ${row("gesture-tap","Réveil au toucher",e("switch","reveil_toucher"),sw("wake",t.wake))}
 ${row("lock","Mode kiosque",e("switch","kiosque"),sw("kiosk",t.kiosk))}
 <h3>Actions</h3>
 <label class="f"><span>Message à afficher</span><input type="text" data-ts="msg" value="${esc(t.msg)}"></label>
 <div class="row">${bt("notify",mdi("message-alert")+" Afficher")}${bt("ring",mdi("bell-ring")+" Faire sonner")}</div>
 <label class="f"><span>Texte à faire dire</span><input type="text" data-ts="tts" value="${esc(t.tts)}"></label>
 <div class="row">${bt("say",mdi("account-voice")+" Dire")}${bt("reload",mdi("refresh")+" Recharger")}${bt("reboot",mdi("restart")+" Redémarrer")}</div>
 <h3>Capteurs</h3>
 ${row(t.charging?"battery-charging":"battery-70","Batterie",e("sensor","batterie"),val(t.battery+" %"))}
 <div class="f"><span>Simuler le niveau</span>${rg("battery",t.battery)}</div>
 ${row("power-plug","En charge",e("binary_sensor","en_charge"),sw("charging",t.charging))}
 ${row("thermometer","Température batterie",e("sensor","temperature_batterie"),val((t.charging?31:27)+" °C"))}
 ${row("gesture-tap","Dernière interaction",e("sensor","derniere_interaction"),val(touchLabel))}
 ${row("file-eye","Page courante",e("sensor","page_courante"),val(esc(g.name)))}
 ${row("wifi","Signal Wi-Fi",e("sensor","wifi"),val("-58 dBm"))}
 ${row("ip-network","Adresse IP",e("sensor","ip"),val("192.168.1.57"))}
 ${row("cellphone-information","Version de l'app",e("sensor","version"),val("0.1.0"))}
 <p class="muted">Valeurs simulées. Dans la version finale, chaque ligne sera une entité utilisable dans les automatisations.</p>`;
}
const refreshPanel=()=>{if(S.mode!=="ha")return;const p=$("#right"),top=p.scrollTop;p.innerHTML=haPanel();p.scrollTop=top};
const commit=()=>{screen();refreshPanel();save()};

function tabletAct(a){
 const t=tab();
 if(["screen","autobright","dnd","kiosk","wake","charging"].includes(a)){t[a]=t[a]?0:1;if(a==="screen")lastTouch=Date.now();return commit()}
 if(a==="touch"){if(t.wake){t.screen=1;lastTouch=Date.now();commit()}return}
 if(a==="closefx"){fx=null;return screen()}
 if(a==="reboot"){effect({k:"boot"},2500);return}
 if(a==="reload"){sheet=null;t.screen=1;say("Tableau de bord rechargé.");return commit()}
 if(a==="notify"){t.screen=1;commit();return effect({k:"msg",text:t.msg},8000)}
 if(t.dnd)return say("Ne pas déranger est actif : aucun son.");
 if(a==="ring")return effect({k:"ring"},3000);
 if(a==="say"){
  effect({k:"tts",text:t.tts},4000);
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.tts);u.lang="fr-FR";u.volume=t.vol/100;speechSynthesis.speak(u)}catch(e){}
 }
}
document.addEventListener("click",ev=>{const b=ev.target.closest("[data-tab]");if(b)tabletAct(b.dataset.tab)});
document.addEventListener("pointerdown",ev=>{if(S.mode!=="edit"&&ev.target.closest("#screen")){lastTouch=Date.now();touchLabel="à l'instant"}});
document.addEventListener("input",ev=>{
 const el=ev.target;if(!el.dataset.tr)return;
 const k=el.dataset.tr,v=+el.value,t=tab();
 t[k]=v;el.parentElement.querySelector("output").textContent=v+" %";
 if(k==="vol"||k==="volnotif")return effect({k:"vol",v},1500);
 if(k==="bright")t.autobright=0;
 screen();
});
document.addEventListener("change",ev=>{
 const el=ev.target,k=el.dataset.ts;
 if(el.dataset.tr){save();return refreshPanel()}
 if(!k)return;
 if(k==="page"){tab().screen=1;go(el.value);return}
 if(k==="profile"){S.pi=+el.value;S.page="home";sheet=null;return render()}
 tab()[k]=k==="idle"?+el.value:el.value;commit();
});
setInterval(()=>{
 const t=tab(),s=Math.round((Date.now()-lastTouch)/1000);
 touchLabel=s<5?"à l'instant":s<60?`il y a ${s} s`:`il y a ${Math.floor(s/60)} min`;
 if(t.screen&&t.idle&&s>=t.idle&&S.mode!=="edit"){t.screen=0;sheet=null;screen();save()}
 if(S.mode==="ha"&&!$("#right").contains(document.activeElement))refreshPanel();
},2000);
