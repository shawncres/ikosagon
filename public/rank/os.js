/* Rank console OS: profile, IndexedDB screenshots, system menu, boot, squircle icons, UI sounds. */
(()=>{
"use strict";
const KEY="ikoRank.v1";
function load(){try{return JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch(e){return {};}}
function save(p){const s=Object.assign(load(),p);try{localStorage.setItem(KEY,JSON.stringify(s));}catch(e){}return s;}
const page=document.body.dataset.page||"hub";

/* ---------- squircle clip (superellipse n=5) ---------- */
function squirclePoints(n=5,steps=72){
 const pts=[];
 for(let i=0;i<steps;i++){const t=i/steps*Math.PI*2,c=Math.cos(t),s=Math.sin(t);
  const x=Math.sign(c)*Math.pow(Math.abs(c),2/n),y=Math.sign(s)*Math.pow(Math.abs(s),2/n);
  pts.push((50+50*x).toFixed(2)+"% "+(50+50*y).toFixed(2)+"%");}
 return "polygon("+pts.join(",")+")";
}
const SQ=squirclePoints();
document.documentElement.style.setProperty("--squircle",SQ);

/* ---------- profile ---------- */
let profileCache=null,profileReady=null;
function profile(){
 const s=load();
 const p=Object.assign({handle:"@you",level:1,history:[],last:null,builder:false},{...(profileCache||s.profile||{})});
 p.level=s.level||p.level||1;
 return p;
}
function saveProfile(patch){const p=Object.assign(profile(),patch);profileCache=p;save({profile:p});idbPut("profile",p);return p;}
async function kvGet(k){try{const d=await db();return await new Promise(res=>{const tx=d.transaction("kv","readonly");const r=tx.objectStore("kv").get(k);r.onsuccess=()=>res(r.result?r.result.v:undefined);r.onerror=()=>res(undefined);});}catch(e){return undefined;}}
async function idbPut(k,v){try{const d=await db();await new Promise(res=>{const tx=d.transaction("kv","readwrite");tx.objectStore("kv").put({k,v,at:Date.now()});tx.oncomplete=res;tx.onerror=res;});}catch(e){}}
/* Profile lives in IndexedDB; localStorage mirrors it and is the fallback when IDB is unavailable. */
profileReady=(async()=>{
 const v=await kvGet("profile");
 if(v&&typeof v==="object"){profileCache=v;save({profile:v});}
 else{const s=load();if(s.profile){profileCache=s.profile;idbPut("profile",s.profile);}}
 dispatchEvent(new CustomEvent("ikolib"));
 return profile();
})();

/* ---------- runs (seed + input log) and forks ---------- */
const RUN_CAP_EVENTS=1500, RUNS_PER_ROM=3;
async function saveRun(run){
 if(!run||!run.rom||!Array.isArray(run.log))return false;
 const log=run.log.slice(0,RUN_CAP_EVENTS).map(e=>[e[0]|0,String(e[1]).slice(0,16),typeof e[2]==="number"?e[2]:(e[2]?1:0)]);
 if(JSON.stringify(log).length>24000)return false;
 const rec={rom:run.rom,fork:run.fork||null,seed:run.seed>>>0,log,score:run.score|0,steps:run.steps|0,tune:run.tune||null,flags:run.flags||null,bot:!!run.bot,at:Date.now()};
 try{
  const d=await db();
  await new Promise((res,rej)=>{const tx=d.transaction("runs","readwrite");tx.objectStore("runs").add(rec);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});
  const all=await runsFor(run.rom);
  const same=all.filter(r=>(r.fork||null)===(run.fork||null));
  same.sort((a,b)=>(b.score-a.score)||(b.at-a.at));
  const drop=same.slice(RUNS_PER_ROM);
  if(drop.length)await new Promise(res=>{const tx=d.transaction("runs","readwrite");drop.forEach(r=>tx.objectStore("runs").delete(r.id));tx.oncomplete=res;tx.onerror=res;});
  return true;
 }catch(e){return false;}
}
async function runsFor(rom){
 try{const d=await db();return await new Promise(res=>{const tx=d.transaction("runs","readonly");const r=rom?tx.objectStore("runs").index("rom").getAll(rom):tx.objectStore("runs").getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([]);});}catch(e){return [];}
}
async function listForks(){try{const d=await db();return await new Promise(res=>{const tx=d.transaction("forks","readonly");const r=tx.objectStore("forks").getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([]);});}catch(e){return [];}}
async function getFork(id){try{const d=await db();return await new Promise(res=>{const tx=d.transaction("forks","readonly");const r=tx.objectStore("forks").get(id);r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null);});}catch(e){return null;}}
async function saveFork(f){
 const d=await db();
 await new Promise((res,rej)=>{const tx=d.transaction("forks","readwrite");tx.objectStore("forks").put(f);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});
 const p=profile();const forks=Object.assign({},p.forks||{});forks[f.base]=1;saveProfile({forks});libChanged();return f;
}
function recordVote(forkId,base){const p=profile();const votes=Object.assign({},p.votes||{});votes[base||forkId]=(votes[base||forkId]||0)+1;const fv=Object.assign({},p.forkVotes||{});fv[forkId]=(fv[forkId]||0)+1;saveProfile({votes,forkVotes:fv});libChanged();}

function recordPlay(rom,title){
 const p=profile();
 p.history=[{rom,title,at:Date.now()}].concat((p.history||[]).filter(h=>h.rom!==rom)).slice(0,20);
 p.last=rom;saveProfile(p);
}
/* playtime + plays per ROM, for personalized library order and attract weighting */
function addPlaytime(rom,ms){
 if(!rom||!(ms>0))return;
 const p=profile();const st=p.stats||(p.stats={});
 const r=st[rom]||(st[rom]={plays:0,ms:0,lastAt:0});
 r.ms+=Math.min(ms,60000);r.lastAt=Date.now();saveProfile(p);
}
function countPlay(rom){const p=profile();const st=p.stats||(p.stats={});const r=st[rom]||(st[rom]={plays:0,ms:0,lastAt:0});r.plays++;r.lastAt=Date.now();saveProfile(p);}
/* Attract pick: first-time visitors get an even shuffle; returning users get ~60% personal (played ROMs, forks built/voted) / 40% discovery. */
function attractOrder(ids,rnd){
 rnd=rnd||Math.random;
 const p=profile();const st=p.stats||{};const forks=p.forks||{};const votes=p.votes||{};
 const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
 const fv=p.forkVotes||{};
 const personal=ids.filter(id=>{const base=String(id).split("~")[0];return st[id]||st[base]||forks[id]||forks[base]||votes[id]||votes[base]||fv[id];});
 if(!personal.length)return {returning:false,order:shuffle(ids)};
 const disc=ids.filter(id=>!personal.includes(id));
 const P=shuffle(personal),D=shuffle(disc),out=[];let pi=0,di=0;
 while(pi<P.length||di<D.length){
  const wantP=di>=D.length||(pi<P.length&&rnd()<0.6);
  out.push(wantP?P[pi++]:D[di++]);
 }
 return {returning:true,order:out};
}

/* ---------- IndexedDB screenshots ---------- */
let dbP=null;
function db(){
 if(dbP)return dbP;
 dbP=new Promise((res,rej)=>{
  if(!window.indexedDB){rej(new Error("no idb"));return;}
  const r=indexedDB.open("ikoRankShots",2);
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains("shots"))d.createObjectStore("shots",{keyPath:"id",autoIncrement:true}).createIndex("rom","rom");
   if(!d.objectStoreNames.contains("kv"))d.createObjectStore("kv",{keyPath:"k"});
   if(!d.objectStoreNames.contains("runs"))d.createObjectStore("runs",{keyPath:"id",autoIncrement:true}).createIndex("rom","rom");
   if(!d.objectStoreNames.contains("forks"))d.createObjectStore("forks",{keyPath:"id"});};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
 });
 return dbP;
}
async function addShot(rom,dataUrl,meta={}){
 if(!dataUrl||typeof dataUrl!=="string"||!dataUrl.startsWith("data:image"))return false;
 try{
  const d=await db();
  await new Promise((res,rej)=>{const tx=d.transaction("shots","readwrite");tx.objectStore("shots").add({rom,dataUrl,at:Date.now(),score:meta.score||0,kind:meta.kind||"play"});tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});
  await trim(rom);
  notify(rom);
  return true;
 }catch(e){return false;}
}
async function shotsFor(rom){
 try{const d=await db();return await new Promise((res)=>{const tx=d.transaction("shots","readonly");const ix=tx.objectStore("shots").index("rom");const r=ix.getAll(rom);r.onsuccess=()=>res((r.result||[]).sort((a,b)=>b.at-a.at));r.onerror=()=>res([]);});}catch(e){return [];}
}
async function trim(rom){
 const all=await shotsFor(rom);
 if(all.length<=6)return;
 /* keep most recent 4 plus best score 2 */
 const keep=new Set(all.slice(0,4).map(s=>s.id));
 all.slice().sort((a,b)=>(b.score||0)-(a.score||0)).slice(0,2).forEach(s=>keep.add(s.id));
 const d=await db();
 await new Promise(res=>{const tx=d.transaction("shots","readwrite");const st=tx.objectStore("shots");all.forEach(s=>{if(!keep.has(s.id))st.delete(s.id);});tx.oncomplete=res;});
}
let bc=null;try{bc=new BroadcastChannel("ikoRank");}catch(e){}
function notify(rom){
 dispatchEvent(new CustomEvent("ikoshots",{detail:{rom}}));
 if(bc)try{bc.postMessage({type:"shots",rom});}catch(e){}
 try{localStorage.setItem("ikoRank.shotPing",String(Date.now())+":"+rom);}catch(e){}
}
if(bc)bc.onmessage=e=>{if(e.data&&e.data.type==="shots")dispatchEvent(new CustomEvent("ikoshots",{detail:{rom:e.data.rom}}));if(e.data&&e.data.type==="lib")dispatchEvent(new CustomEvent("ikolib"));};
addEventListener("storage",e=>{if(e.key==="ikoRank.shotPing")dispatchEvent(new CustomEvent("ikoshots",{detail:{rom:(e.newValue||"").split(":")[1]}}));if(e.key===KEY)dispatchEvent(new CustomEvent("ikolib"));});
function libChanged(){if(bc)try{bc.postMessage({type:"lib"});}catch(e){}dispatchEvent(new CustomEvent("ikolib"));}

/* ---------- sounds ---------- */
let actx=null;
function muted(){return !!load().muted;}
function blip(freq=660,dur=.06,vol=.03){
 if(muted())return;
 try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const t=actx.currentTime,o=actx.createOscillator(),g=actx.createGain();
  o.type="sine";o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(actx.destination);o.start(t);o.stop(t+dur+.02);}catch(e){}
}
document.addEventListener("focusin",e=>{if(e.target.matches&&e.target.matches("button,a,select,[tabindex]"))blip(880,.035,.015);});

/* ---------- system menu ---------- */
const menu=document.createElement("div");
menu.id="sysMenu";menu.hidden=true;menu.setAttribute("role","dialog");menu.setAttribute("aria-modal","true");menu.setAttribute("aria-label","System menu");
function builder(){return !!profile().builder;}
function menuItems(){
 const items=[];
 if(page==="play")items.push(["resume","Resume"]);
 items.push(["library","Library"],["cloud","Cloud"]);
 if(builder())items.push(["build","Build"]);
 items.push(["profile","Profile"],["settings","Settings"],["leave","Leave"]);
 return items;
}
function renderMenu(){
 const p=profile();const s=load();
 menu.innerHTML='<div class="syscard"><div class="syshead"><div class="avatar sq" aria-hidden="true"></div><div><b></b><small class="sysmeta"></small></div><span class="spacer"></span><span class="badge sq">'+(builder()?"BUILDER":"PLAYER")+'</span></div>'+
 '<div class="sysbody"><nav class="sysnav" aria-label="System"></nav><div class="syspane" id="sysPane"></div></div></div>';
 menu.querySelector(".syshead b").textContent=p.handle;
 menu.querySelector(".sysmeta").textContent="LV "+(s.level||1)+" · honorary "+(+(s.ownership||.01)).toFixed(3)+"% · example";
 const nav=menu.querySelector(".sysnav");
 menuItems().forEach(([id,label],i)=>{const b=document.createElement("button");b.className="btn sysitem";b.dataset.sys=id;b.textContent=label;b.onclick=()=>sysAction(id);nav.append(b);});
}
let menuOpen=false,pane="home";
function openMenu(which){
 if(page==="play"){const pm=document.getElementById("pauseMenu");if(pm&&!pm.hidden)pm.hidden=true;}
 menuOpen=true;renderMenu();menu.hidden=false;
 if(page==="play"&&window.demo&&demo.rpc){demo.rpc("pause").catch(()=>{});}
 blip(520,.08,.03);
 const first=menu.querySelector(".sysitem");if(first)first.focus();
 if(which)sysAction(which);
}
function closeMenu(){
 if(!menuOpen)return;menuOpen=false;menu.hidden=true;
 if(page==="play"&&window.demo&&demo.rpc&&!document.getElementById("pauseMenu"))demo.rpc("resume").catch(()=>{});
 if(page==="play"&&window.demo&&demo.rpc)demo.rpc("resume").catch(()=>{});
 blip(420,.06,.025);
}
function sysAction(id){
 const paneEl=menu.querySelector("#sysPane");
 menu.querySelectorAll(".sysitem").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.sys===id)));
 if(id==="resume"){closeMenu();return;}
 if(id==="library"){location.href="/rank?view=library";return;}
 if(id==="cloud"){location.href="/rank?view=cloud";return;}
 if(id==="build"){location.href="/rank?view=build";return;}
 if(id==="leave"){location.href="/rank?view=library&noboot=1";return;}
 if(id==="profile"){
  const p=profile();const s=load();
  paneEl.innerHTML='<h3>Profile</h3><label>Handle <input id="pfHandle" maxlength="20"></label><p class="sysmeta"></p><h3>Play history</h3><ul class="hist"></ul><h3>Recent screenshots</h3><div class="shots"></div><p class="small">Stored only in this browser. Example stakes, not equity.</p>';
  const inp=paneEl.querySelector("#pfHandle");inp.value=p.handle;
  inp.onchange=()=>{saveProfile({handle:inp.value.trim()||"@you"});renderMenu();sysAction("profile");};
  paneEl.querySelector(".sysmeta").textContent="LV "+(s.level||1)+" · honorary "+(+(s.ownership||.01)).toFixed(3)+"%"+(s.pending?" + "+(+s.pending).toFixed(3)+"% pending":"")+" · trust "+(s.trust==null?.5:+s.trust).toFixed(2);
  const ul=paneEl.querySelector(".hist");
  (p.history||[]).slice(0,6).forEach(h=>{const li=document.createElement("li");li.textContent=h.title+" · "+new Date(h.at).toLocaleTimeString();ul.append(li);});
  if(!(p.history||[]).length)ul.innerHTML="<li>No plays yet.</li>";
  const box=paneEl.querySelector(".shots");
  Promise.all(["star-lanes","station","orbit-pop","drop"].map(shotsFor)).then(all=>{all.flat().sort((a,b)=>b.at-a.at).slice(0,6).forEach(sh=>{const im=document.createElement("img");im.src=sh.dataUrl;im.alt=sh.rom+" screenshot";im.className="sq";box.append(im);});});
  inp.focus();
  return;
 }
 if(id==="settings"){
  const s=load();
  paneEl.innerHTML='<h3>Settings</h3><div class="row"><button class="btn" id="stTheme">Theme</button><button class="btn" id="stSound">Sound</button></div>'+
   '<div class="row"><button class="btn" id="stBuilder" aria-pressed="'+builder()+'">Builder mode: '+(builder()?"on":"off")+'</button></div>'+
   '<h3>Controls</h3><ul class="hist"><li>WASD / arrows move, orbit · Shift boost</li><li>Enter / Space confirm · Esc system menu</li><li>Q / E or Tab cycle · C credits</li><li>H hype · M mark · R round · 1-4 quick-pick</li><li>T theme · F fullscreen · ? legend</li><li>Gamepad: A confirm · B back · Start menu · bumpers cycle</li></ul><p class="small">Builder mode is an example toggle. There is no real sign-in yet.</p>';
  paneEl.querySelector("#stTheme").onclick=()=>{if(window.IkoShell)IkoShell.applyTheme(IkoShell.theme==="dark"?"light":"dark",true);};
  paneEl.querySelector("#stSound").onclick=()=>{save({muted:!muted()});paneEl.querySelector("#stSound").textContent="Sound: "+(muted()?"off":"on");const m=document.getElementById("mute");if(m){m.textContent="Sound: "+(muted()?"off":"on");m.setAttribute("aria-pressed",String(muted()));}};
  paneEl.querySelector("#stSound").textContent="Sound: "+(muted()?"off":"on");
  paneEl.querySelector("#stBuilder").onclick=()=>{saveProfile({builder:!builder()});renderMenu();sysAction("settings");libChanged();};
  paneEl.querySelector("#stTheme").focus();
 }
}
menu.addEventListener("keydown",e=>{
 if(e.key!=="Tab"&&!["ArrowDown","ArrowUp"].includes(e.code))return;
 if(e.code==="ArrowDown"||e.code==="ArrowUp"){
  const items=[...menu.querySelectorAll(".sysitem")];const i=items.indexOf(document.activeElement);
  if(i>=0){e.preventDefault();items[(i+(e.code==="ArrowDown"?1:-1)+items.length)%items.length].focus();}
 }
});

/* Esc / Start opens system menu from anywhere. Capture phase so page handlers don't also fire. */
addEventListener("keydown",e=>{
 if(e.code!=="Escape"||e.repeat)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(menuOpen)closeMenu();else openMenu();
},true);

/* ---------- boot ---------- */
function boot(){
 const q=new URLSearchParams(location.search);
 if(page!=="hub"||q.get("noboot")==="1"||sessionStorage.getItem("ikoRank.booted")==="1")return;
 const b=document.createElement("div");b.id="boot";b.setAttribute("aria-label","Boot");
 b.innerHTML='<div class="bootcard"><div class="bootlogo sq">IKOSAGON</div><div class="bootlines"></div><small>Press any key to skip</small></div>';
 document.body.append(b);
 const lines=["IKOSAGON CONSOLE OS","checking ROM store ......... ok","mounting library ........... ok","screenshot cache ........... ok","profile: local ............. ok","welcome, tuner"];
 const box=b.querySelector(".bootlines");let i=0;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 const iv=setInterval(()=>{if(i<lines.length){const d=document.createElement("div");d.textContent=lines[i++];box.append(d);blip(600+i*60,.04,.015);} },reduced?60:230);
 function end(){clearInterval(iv);b.classList.add("out");try{sessionStorage.setItem("ikoRank.booted","1");}catch(e){}setTimeout(()=>b.remove(),reduced?0:450);removeEventListener("keydown",end,true);b.removeEventListener("pointerdown",end);}
 addEventListener("keydown",end,true);b.addEventListener("pointerdown",end);
 setTimeout(end,reduced?500:1900);
}

document.addEventListener("DOMContentLoaded",()=>{document.body.append(menu);boot();});
window.IkoOS={load,save,profile,saveProfile,recordPlay,addPlaytime,countPlay,attractOrder,addShot,saveRun,runsFor,listForks,getFork,saveFork,recordVote,get profileReady(){return profileReady;},shotsFor,openMenu,closeMenu,blip,libChanged,squirclePoints,get builder(){return builder();},get menuOpen(){return menuOpen;}};
})();
