/* Rank extras: run recording + attract reel, Builder Tune overlay, in-engine A/B voting, fork library icons. */
(()=>{
"use strict";
const OS=window.IkoOS;if(!OS)return;
const page=document.body.dataset.page||"hub";
const q=new URLSearchParams(location.search);
const REDUCED=matchMedia("(prefers-reduced-motion: reduce)").matches;
const ROMS=window.IKO_ROMS||{};
const TUN=window.IKO_TUNABLES||{};
const TITLES={"star-lanes":"Star Lanes",station:"Orbital Station","orbit-pop":"Orbit Pop",drop:"Dropped ROM"};
const BASE=["star-lanes","station","orbit-pop"];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

/* ---------- shared: RPC to an arbitrary ROM iframe ---------- */
const waits=new WeakMap();
addEventListener("message",e=>{const m=e.data;if(!m||m.iko!==1||m.type!=="reply")return;const w=waits.get(e.source);if(w&&w.has(m.id)){const {res,rej}=w.get(m.id);w.delete(m.id);m.error?rej(new Error(m.error)):res(m.result);}});
let xid=900000;
function call(win,method,...args){return new Promise((res,rej)=>{let w=waits.get(win);if(!w){w=new Map();waits.set(win,w);}const id=++xid;w.set(id,{res,rej});win.postMessage({iko:1,id,method,args},"*");setTimeout(()=>{if(w.has(id)){w.delete(id);rej(new Error("timeout"));}},4000);});}
function makeFrame(cls){const f=document.createElement("iframe");f.className=cls;f.setAttribute("sandbox","allow-scripts");f.setAttribute("tabindex","-1");f.setAttribute("aria-hidden","true");f.title="Attract ROM";return f;}
function loadFrame(f,src){return new Promise(res=>{const on=e=>{const m=e.data;if(e.source===f.contentWindow&&m&&m.iko===1&&m.type==="ready"){removeEventListener("message",on);res(true);}};addEventListener("message",on);f.srcdoc=src;setTimeout(()=>{removeEventListener("message",on);res(false);},6000);});}

/* ---------- forks ---------- */
let forks=[];
async function refreshForks(){forks=await OS.listForks();return forks;}
function forkById(id){return forks.find(f=>f.id===id)||null;}
async function applyFork(win,f){if(!f)return;const t=f.tune||{};for(const k of ["speed","spawn"])if(t[k]!=null)await call(win,"tuneSet",k,t[k]).catch(()=>{});const fl=f.flags||{};for(const k in fl)await call(win,"setFlag",k,fl[k]).catch(()=>{});}

/* ================= ATTRACT REEL ================= */
const reel=document.createElement("div");reel.id="reel";reel.hidden=true;reel.setAttribute("aria-hidden","true");
reel.innerHTML='<div class="reelstage"></div><div class="reelwipe"></div><div class="reelcard"><small></small><b></b><span></span></div><div class="reelhud">ATTRACT · ANY INPUT TO RETURN</div>';
document.body.append(reel);
const stage=reel.querySelector(".reelstage"),wipe=reel.querySelector(".reelwipe"),card=reel.querySelector(".reelcard");
let deck=[],deckPos=0,clipTimer=0,reelOn=false,cur=null,nextPrep=null,clipNo=0;

function botRun(rom){
 /* deterministic bot: seeded LCG picks steering changes */
 let s=(rom.length*2654435761)>>>0;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
 const log=[];const L=rom==="station"?["ArrowUp","ArrowLeft","ArrowRight"]:rom==="orbit-pop"?["ArrowLeft","ArrowRight"]:["ArrowLeft","ArrowRight","ShiftLeft"];
 let held=null;
 for(let st=30;st<1500;st+=18+Math.floor(rnd()*30)){if(held){log.push([st,held,0]);held=null;}if(rnd()<.85){held=L[Math.floor(rnd()*L.length)];log.push([st,held,1]);}}
 if(held)log.push([st0(log),held,0]);
 return {rom,seed:Math.floor(rnd()*1e6),log,score:0,bot:true};
}
function st0(log){return log.length?log[log.length-1][0]+10:1500;}

async function buildDeck(){
 await refreshForks();
 const items=BASE.map(id=>({id,rom:id,fork:null,title:TITLES[id]}));
 forks.forEach(f=>items.push({id:f.base+"~"+f.id,rom:f.base,fork:f,title:f.name}));
 const {order,returning}=OS.attractOrder(items.map(i=>i.id));
 deck=order.map(id=>items.find(i=>i.id===id));deckPos=0;reel.dataset.returning=returning?"1":"0";
}
function nextItem(){if(deckPos>=deck.length){const prev=deck[deck.length-1];buildDeckSync();if(deck.length>1&&deck[0]===prev){deck.push(deck.shift());}}return deck[deckPos++];}
function buildDeckSync(){ /* reshuffle without immediate repeat; personalization re-read */
 const items=deck.slice();const ids=items.map(i=>i.id);const {order}=OS.attractOrder(ids);
 deck=order.map(id=>items.find(i=>i.id===id));deckPos=0;
}
async function pickRun(item){
 const runs=(await OS.runsFor(item.rom)).filter(r=>(r.fork||null)===(item.fork?item.fork.id:null)&&!r.bot&&r.steps>=300);
 if(runs.length){runs.sort((a,b)=>b.score-a.score);const r=runs[Math.floor(Math.random()*Math.min(runs.length,2))];return {run:r,kind:"you"};}
 return {run:botRun(item.rom),kind:"bot"};
}
async function prepare(item){
 const f=makeFrame("reelframe");f.style.opacity="0";stage.append(f);
 const src=ROMS[item.rom];if(!src){f.remove();return null;}
 const ok=await loadFrame(f,src);
 if(!ok){f.remove();return null;}
 const pick=await pickRun(item);
 try{
  await call(f.contentWindow,"display",{dpr:Math.min(devicePixelRatio||1,2),scale:1});
  if(item.fork)await applyFork(f.contentWindow,item.fork);
  await call(f.contentWindow,"replay",pick.run);
  await call(f.contentWindow,"pause");
 }catch(e){}
 return {frame:f,item,pick};
}
function showCard(p){
 const it=p.item;card.querySelector("b").textContent=it.title;
 card.querySelector("small").textContent=it.fork?"FORK · "+(TITLES[it.rom]||it.rom):"ROM";
 const tag=card.querySelector("span");
 if(p.pick.kind==="bot"){tag.textContent="BOT DEMO · no player runs yet";tag.className="bot";}
 else{tag.textContent="YOU · best run · score "+(p.pick.run.score|0);tag.className="you";}
 card.classList.remove("in");void card.offsetWidth;card.classList.add("in");
}
async function playClip(){
 if(!reelOn)return;
 let p=nextPrep;nextPrep=null;
 if(!p)p=await prepare(nextItem());
 if(!reelOn){if(p)p.frame.remove();return;}
 if(!p){clipTimer=setTimeout(playClip,500);return;}
 const old=cur;cur=p;
 /* squircle wipe transition */
 if(old&&!REDUCED){wipe.classList.remove("go");void wipe.offsetWidth;wipe.classList.add("go");}
 const reveal=()=>{p.frame.style.opacity="1";if(old){old.frame.remove();}try{call(p.frame.contentWindow,"resume");}catch(e){}};
 if(old&&!REDUCED)setTimeout(reveal,380);else reveal();
 showCard(p);
 clipNo++;reel.dataset.clip=String(clipNo);reel.dataset.kind=p.pick.kind;reel.dataset.item=p.item.id;
 const dur=15000+Math.floor(Math.random()*10000);
 /* preload next ROM during this clip */
 setTimeout(()=>{if(reelOn&&!nextPrep){const it=nextItem();prepare(it).then(n=>{if(reelOn)nextPrep=n;else if(n)n.frame.remove();});}},Math.max(1000,dur-5000));
 clipTimer=setTimeout(playClip,dur);
}
async function startReel(){
 if(reelOn||q.get("noattract")==="1")return;
 reelOn=true;clipNo=0;reel.hidden=false;
 await buildDeck();
 if(!reelOn)return;
 playClip();
}
function stopReel(){
 if(!reelOn)return;reelOn=false;clearTimeout(clipTimer);
 [cur,nextPrep].forEach(p=>{if(p)p.frame.remove();});cur=null;nextPrep=null;
 reel.hidden=true;wipe.classList.remove("go");
}
addEventListener("ikoattract",e=>{if(e.detail.on)startReel();else stopReel();});
if(window.IkoShell&&IkoShell.attract)startReel();

/* ================= PLAY PAGE: recording, tune, voting ================= */
if(page==="play"){
 const frame=document.getElementById("rom");
 const forkId=q.get("fork");
 let activeFork=null,recStart=0,recTimer=0;
 const R=()=>window.demo&&demo.rpc;
 async function beginRecord(){
  if(!R()||reelOn)return;
  try{await demo.rpc("record",true);recStart=performance.now();}catch(e){}
 }
 async function saveCurrentRun(){
  if(!R()||performance.now()-recStart<8000)return;
  try{
   const st=await demo.rpc("runState");
   if(!st||st.step<300)return;
   const log=(st.log||[]).filter(e=>e[0]<=1500);
   await OS.saveRun({rom:demo.rom,fork:activeFork?activeFork.id:null,seed:st.seed,log,score:st.score,steps:Math.min(st.step,1500),tune:st.tune,flags:st.flags});
  }catch(e){}
 }
 demo.saveRun=saveCurrentRun;
 /* start recording when a ROM becomes ready; save the previous run first */
 let wasReady=false,lastRom=null,romReady=false;
 addEventListener("message",e=>{const m=e.data;if(!m||m.iko!==1)return;if(e.source===frame.contentWindow){if(m.type==="ready"){romReady=true;setTimeout(beginRecord,0);}} });
 const fr=frame;new MutationObserver(()=>{romReady=false;}).observe(fr,{attributes:true,attributeFilter:["srcdoc"]});
 setInterval(async()=>{
  const readyNow=romReady;
  if(readyNow&&(!wasReady||lastRom!==demo.rom)){
   if(wasReady&&lastRom)await saveCurrentRun();
   wasReady=true;lastRom=demo.rom;
   if(forkId&&!activeFork){await refreshForks();activeFork=forkById(forkId);if(activeFork&&activeFork.base===demo.rom){await applyFork(frame.contentWindow,activeFork);showForkBadge();}}
   else if(activeFork&&activeFork.base!==demo.rom){activeFork=null;showForkBadge();}
   beginRecord();
  } else if(!readyNow&&wasReady){wasReady=false;}
 },400);
 addEventListener("pagehide",()=>{saveCurrentRun();});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)saveCurrentRun();});
 recTimer=setInterval(()=>{if(!document.hidden)saveCurrentRun();},20000);

 const badge=document.createElement("div");badge.id="forkBadge";badge.hidden=true;document.body.append(badge);
 function showForkBadge(){badge.hidden=!activeFork;if(activeFork)badge.textContent="FORK · "+activeFork.name;}

 /* ----- Tune overlay (Builder only) ----- */
 const tune=document.createElement("div");tune.id="tunePanel";tune.hidden=true;tune.setAttribute("role","dialog");tune.setAttribute("aria-label","Tune ROM");
 document.body.append(tune);
 let tuneVals={tune:{},flags:{}};
 function schema(){return TUN[demo.rom]||[];}
 async function openTune(){
  if(!OS.builder){toastMsg("Tune is Builder mode only");return;}
  if(!romReady)return;
  try{tuneVals=await demo.rpc("tuneGet");}catch(e){tuneVals={tune:{},flags:{}};}
  renderTune();tune.hidden=false;
  const first=tune.querySelector("input,button");if(first)first.focus();
 }
 function closeTune(){tune.hidden=true;try{frame.contentWindow.focus();}catch(e){}}
 function toastMsg(m){if(typeof toast==="function")toast(m);}
 function renderTune(){
  const rows=schema().map(t=>{
   if(t.type==="range"){const v=tuneVals.tune[t.id]!=null?tuneVals.tune[t.id]:t.value;return '<label class="trow"><span>'+esc(t.label)+'</span><input type="range" data-t="'+t.id+'" min="'+t.min+'" max="'+t.max+'" step="'+t.step+'" value="'+v+'"><output>'+(+v).toFixed(2)+'</output></label>';}
   const key=t.flag||t.id;const cur=tuneVals.flags[key];
   return '<div class="trow"><span>'+esc(t.label)+'</span><span class="tchoices">'+t.options.map(o=>'<button class="btn tchoice" data-flag="'+key+'" data-v="'+esc(o)+'" aria-pressed="'+(cur===o)+'">'+esc(o)+'</button>').join("")+'</span></div>';
  }).join("");
  tune.innerHTML='<div class="tcard"><h2>Tune · '+esc((activeFork&&activeFork.name)||TITLES[demo.rom]||demo.rom)+'</h2><p class="sysmeta">Builder · edits apply live</p>'+rows+
   '<label class="trow"><span>Fork name</span><input id="forkName" maxlength="24" value="'+esc(((activeFork&&activeFork.name)||TITLES[demo.rom]||demo.rom)+" fork")+'"></label>'+
   '<div class="trow"><button class="btn" id="forkSave">Save as fork</button><button class="btn" id="voteStart">A/B vote</button><button class="btn" id="tuneClose">Close</button></div><p class="sysmeta" id="tuneMsg"></p></div>';
  tune.querySelectorAll("input[type=range]").forEach(inp=>{inp.oninput=async()=>{inp.nextElementSibling.textContent=(+inp.value).toFixed(2);try{tuneVals=await demo.rpc("tuneSet",inp.dataset.t,+inp.value);}catch(e){}};});
  tune.querySelectorAll(".tchoice").forEach(b=>{b.onclick=async()=>{try{await demo.rpc("tuneSet",b.dataset.flag,b.dataset.v);tuneVals=await demo.rpc("tuneGet");renderTune();}catch(e){}};});
  tune.querySelector("#forkSave").onclick=saveForkNow;
  tune.querySelector("#voteStart").onclick=()=>{closeTune();startVote();};
  tune.querySelector("#tuneClose").onclick=closeTune;
 }
 async function saveForkNow(){
  const name=(tune.querySelector("#forkName").value||"Fork").trim().slice(0,24);
  let v;try{v=await demo.rpc("tuneGet");}catch(e){return;}
  await refreshForks();
  const n=forks.filter(f=>f.base===demo.rom).length+1;
  const f={id:demo.rom+"-f"+Date.now().toString(36),base:demo.rom,name:name||(TITLES[demo.rom]+" fork "+n),tune:v.tune,flags:v.flags,at:Date.now(),by:OS.profile().handle||"@you"};
  await OS.saveFork(f);activeFork=f;showForkBadge();
  tune.querySelector("#tuneMsg").textContent="Saved fork “"+f.name+"” · see Library";
  OS.blip&&OS.blip();
 }
 /* Tab while paused, or Y on gamepad, toggles Tune */
 addEventListener("keydown",e=>{
  if(!tune.hidden&&e.code==="Escape"){e.preventDefault();e.stopImmediatePropagation();closeTune();return;}
  if(e.code==="Tab"&&!tune.hidden){return;}
  const pm=document.getElementById("pauseMenu");const pausedNow=!!(pm&&!pm.hidden);
  if(e.code==="Tab"&&pausedNow&&OS.builder){e.preventDefault();e.stopImmediatePropagation();if(pm&&!pm.hidden){const r=document.getElementById("pmResume");if(r)r.click();else pm.hidden=true;}openTune();}
 },true);
 /* tune button in system menu settings is overkill; add a small Builder button */
 const tb=document.createElement("button");tb.className="barbtn";tb.id="tuneBtn";tb.textContent="Tune";tb.onclick=()=>{if(tune.hidden)openTune();else closeTune();};
 const sb=document.getElementById("sysBtn");if(sb)sb.before(tb);else document.querySelector("header").append(tb);
 function builderUI(){tb.hidden=!OS.builder;}
 builderUI();addEventListener("ikolib",builderUI);

 /* ----- A/B voting (Builder) ----- */
 const vote=document.createElement("div");vote.id="voteBar";vote.hidden=true;document.body.append(vote);
 let vs=null;
 async function variants(){
  await refreshForks();
  const mine=forks.filter(f=>f.base===demo.rom);
  const base={id:null,name:(TITLES[demo.rom]||demo.rom)+" (original)",base:demo.rom,tune:{speed:1,spawn:1},flags:{}};
  if(mine.length>=2)return [mine[mine.length-2],mine[mine.length-1]];
  if(mine.length===1)return [base,mine[0]];
  return null;
 }
 async function applyVariant(v){
  try{
   await demo.rpc("tuneSet","speed",(v.tune&&v.tune.speed)||1);await demo.rpc("tuneSet","spawn",(v.tune&&v.tune.spawn)||1);
   const fl=v.flags||{};for(const k in fl)await demo.rpc("setFlag",k,fl[k]).catch(()=>{});
   if(!v.id){const sch=schema().filter(t=>t.type==="choice");for(const t of sch){} }
  }catch(e){}
 }
 async function startVote(){
  if(!OS.builder){toastMsg("Voting is Builder mode only");return;}
  const pair=await variants();
  if(!pair){toastMsg("Save at least one fork in Tune to vote");return;}
  vs={pair,phase:"A",votes:[0,0]};
  await applyVariant(pair[0]);
  renderVote();
 }
 function renderVote(result){
  vote.hidden=false;
  if(result){
   const [a,b]=vs.pair;const tot=vs.votes[0]+vs.votes[1]||1;
   vote.innerHTML='<b>RESULTS</b><span>1 · '+esc(a.name)+' — '+vs.votes[0]+' ('+Math.round(vs.votes[0]/tot*100)+'%)</span><span>2 · '+esc(b.name)+' — '+vs.votes[1]+' ('+Math.round(vs.votes[1]/tot*100)+'%)</span><button class="btn" id="voteEnd">Close</button>';
   vote.querySelector("#voteEnd").onclick=()=>{vote.hidden=true;vs=null;};
   return;
  }
  const cur=vs.phase==="A"?vs.pair[0]:vs.pair[1];
  vote.innerHTML='<b>A/B VOTE · PLAYING '+vs.phase+'</b><span>'+esc(cur.name)+'</span><span>'+(vs.phase==="A"?"Press 2 / RB to switch to B":"Press 1 / LB for A · vote: 1 or 2")+'</span>'+(vs.phase==="B"?'<button class="btn" data-v="0">Vote A (1)</button><button class="btn" data-v="1">Vote B (2)</button>':'<button class="btn" id="toB">Play B (2)</button>');
  const tb2=vote.querySelector("#toB");if(tb2)tb2.onclick=toB;
  vote.querySelectorAll("[data-v]").forEach(b=>b.onclick=()=>castVote(+b.dataset.v));
 }
 async function toB(){if(!vs||vs.phase!=="A")return;vs.phase="B";await applyVariant(vs.pair[1]);renderVote();}
 async function castVote(i){
  if(!vs||vs.phase!=="B")return;
  vs.votes[i]++;
  const f=vs.pair[i];OS.recordVote(f.id||f.base+"~orig",demo.rom);
  renderVote(true);
 }
 function voteKey(code){
  if(!vs||vote.hidden)return false;
  if(vs.phase==="A"&&code==="Digit2"){toB();return true;}
  if(vs.phase==="B"&&(code==="Digit1"||code==="Digit2")){castVote(code==="Digit1"?0:1);return true;}
  if(vs.phase==="B"&&code==="Digit1"){return true;}
  return false;
 }
 addEventListener("keydown",e=>{if(vs&&!vote.hidden&&/^Digit[12]$/.test(e.code)){e.preventDefault();e.stopImmediatePropagation();voteKey(e.code);}},true);
 addEventListener("message",e=>{const m=e.data;if(m&&m.iko===1&&m.type==="key"&&vs&&!vote.hidden&&/^Digit[12]$/.test(m.code)&&!m.repeat)voteKey(m.code);},true);
 /* gamepad: Y (3) toggles tune, bumpers vote */
 const padPrev={};
 setInterval(()=>{const pads=navigator.getGamepads?navigator.getGamepads():[];for(const p of pads){if(!p)continue;
  const y=!!p.buttons[3]?.pressed;if(y&&!padPrev.y&&OS.builder){if(tune.hidden)openTune();else closeTune();}padPrev.y=y;
  const lb=!!p.buttons[4]?.pressed,rb=!!p.buttons[5]?.pressed;
  if(vs&&!vote.hidden){if(lb&&!padPrev.lb)voteKey("Digit1");if(rb&&!padPrev.rb)voteKey("Digit2");}
  padPrev.lb=lb;padPrev.rb=rb;}},120);
 demo.startVote=startVote;demo.openTune=openTune;
}

/* ================= HUB: fork icons in library ================= */
if(page==="hub"){
 const grid=document.getElementById("libGrid");
 async function addForkTiles(){
  if(!grid)return;
  await refreshForks();
  grid.querySelectorAll(".tile.fork").forEach(t=>t.remove());
  const prof=OS.profile();
  const list=forks.slice().sort((a,b)=>b.at-a.at);
  for(const f of list){
   const t=document.createElement("button");t.className="tile fork";t.dataset.rom=f.base;t.dataset.fork=f.id;t.setAttribute("role","listitem");
   t.innerHTML='<span class="icon"><span class="ph">Fork</span><span class="last forkbadge">FORK</span></span><span class="name"></span><span class="sub"></span>';
   t.querySelector(".name").textContent=f.name;
   const votes=(prof.forkVotes||{})[f.id]||0;
   t.querySelector(".sub").textContent="Fork of "+(TITLES[f.base]||f.base)+(votes?" · "+votes+" vote"+(votes>1?"s":""):"");
   const shots=await OS.shotsFor(f.base);
   if(shots.length){const img=document.createElement("img");img.alt=f.name+" screenshot";img.src=shots[0].dataUrl;t.querySelector(".icon").prepend(img);t.querySelector(".ph").hidden=true;}
   t.onclick=()=>{location.href="/rank/play?rom="+encodeURIComponent(f.base)+"&fork="+encodeURIComponent(f.id);};
   const baseTile=grid.querySelector('.tile[data-rom="'+f.base+'"]:not(.fork)');
   if(baseTile&&baseTile.nextSibling)grid.insertBefore(t,baseTile.nextSibling);else grid.append(t);
  }
 }
 let pend=0;
 const sched=()=>{clearTimeout(pend);pend=setTimeout(addForkTiles,60);};
 if(grid){new MutationObserver(muts=>{if(muts.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&!n.classList.contains("fork"))))sched();}).observe(grid,{childList:true});}
 addEventListener("ikolib",sched);sched();
}
})();
