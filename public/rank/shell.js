/* Shared shell behaviour for /rank: theme, fullscreen, TV mode, showcase, idle attract, gamepad menu focus. */
(()=>{
"use strict";
const root=document.documentElement;
const KEY="ikoRank.theme";
function stored(){try{return localStorage.getItem(KEY);}catch(e){return null;}}
function systemDark(){return matchMedia("(prefers-color-scheme: dark)").matches;}
let theme=stored()||(systemDark()?"dark":"light");
root.dataset.theme=theme;
const wipe=document.createElement("div");wipe.id="wipe";
function applyTheme(next,animate){
 if(next===theme&&root.dataset.theme===next)return;
 theme=next;
 if(animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches){wipe.classList.remove("on");void wipe.offsetWidth;wipe.classList.add("on");}
 root.dataset.theme=theme;
 try{localStorage.setItem(KEY,theme);}catch(e){}
 document.querySelectorAll("[data-theme-label]").forEach(b=>{b.textContent=theme==="dark"?"Dark":"Light";b.setAttribute("aria-pressed",String(theme==="dark"));});
 dispatchEvent(new CustomEvent("ikotheme",{detail:{theme,dark:theme==="dark"?1:0}}));
}
/* theme mix for shaders: 0 light, 1 dark, lerped */
let mix=theme==="dark"?1:0;
function themeMix(dt){const target=theme==="dark"?1:0;const k=matchMedia("(prefers-reduced-motion: reduce)").matches?1:Math.min(1,dt*4);mix+=(target-mix)*k;return mix;}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",e=>{if(!stored())applyTheme(e.matches?"dark":"light",true);});

let showcase=false,tv=false;
function setShowcase(on){
 showcase=on;
 if(on){root.dataset.showcase="1";setTv(true,true);}else delete root.dataset.showcase;
 const b=document.getElementById("showcaseBtn");if(b)b.setAttribute("aria-pressed",String(on));
 if(on&&!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});
 if(on)startAttract();
 dispatchEvent(new CustomEvent("ikoshowcase",{detail:{on}}));
}
function setTv(on,silent){
 tv=on;if(on)root.dataset.tv="1";else delete root.dataset.tv;
 const b=document.getElementById("tvBtn");if(b)b.setAttribute("aria-pressed",String(on));
 if(!silent)dispatchEvent(new CustomEvent("ikotv",{detail:{on}}));
}
function toggleFull(){
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});
}
/* cursor hide after 2s in showcase */
let cursorT=0;
function pokeCursor(){root.classList.remove("hide-cursor");clearTimeout(cursorT);if(showcase)cursorT=setTimeout(()=>root.classList.add("hide-cursor"),2000);}

/* attract mode */
let idleT=performance.now(),attract=false;
const IDLE=30000;
function startAttract(){if(attract)return;attract=true;dispatchEvent(new CustomEvent("ikoattract",{detail:{on:true}}));}
function stopAttract(){if(!attract)return;attract=false;dispatchEvent(new CustomEvent("ikoattract",{detail:{on:false}}));}
function activity(){idleT=performance.now();if(attract&&!showcase)stopAttract();pokeCursor();}
["pointerdown","pointermove","keydown","wheel","touchstart"].forEach(ev=>addEventListener(ev,activity,{passive:true}));
setInterval(()=>{if(!attract&&performance.now()-idleT>IDLE)startAttract();},1000);

/* gamepad: menu focus navigation + buttons forwarded as keys */
let padPrev={},navPrev={},lastNav=0;
function focusables(){return [...document.querySelectorAll("button,select,a[href],input,[tabindex]")].filter(el=>!el.disabled&&el.offsetParent!==null&&!el.closest("[hidden]"));}
function moveFocus(dx,dy){
 const els=focusables();if(!els.length)return;
 const cur=document.activeElement;
 if(!els.includes(cur)){els[0].focus();return;}
 const a=cur.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
 let best=null,bd=Infinity;
 for(const el of els){if(el===cur)continue;const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  const vx=x-ax,vy=y-ay;if(dx&&Math.sign(vx)!==dx)continue;if(dy&&Math.sign(vy)!==dy)continue;
  const d=Math.hypot(vx,vy)+(dx?Math.abs(vy)*2:Math.abs(vx)*2);if(d<bd){bd=d;best=el;}}
 if(best)best.focus();
}
function pollPad(){
 const pads=navigator.getGamepads?navigator.getGamepads():[];
 for(const p of pads){if(!p)continue;
  const now=performance.now();
  const ax=p.axes[0]||0,ay=p.axes[1]||0;
  const dir=[p.buttons[14]?.pressed||ax<-.5?-1:p.buttons[15]?.pressed||ax>.5?1:0,p.buttons[12]?.pressed||ay<-.5?-1:p.buttons[13]?.pressed||ay>.5?1:0];
  const inMenu=!document.activeElement||document.activeElement===document.body||document.activeElement.matches("button,select,a,input");
  if((dir[0]||dir[1])&&now-lastNav>220&&document.body.dataset.padNav!=="game"){moveFocus(dir[0],dir[1]);lastNav=now;activity();}
  const map=[[0,"Enter"],[1,"Escape"],[9,"Escape"],[8,"Slash"],[4,"KeyQ"],[5,"KeyE"]];/* A confirm, B back, Start back/pause, Back/Select legend, bumpers cycle */
  for(const [i,code] of map){const pr=!!p.buttons[i]?.pressed;if(pr&&!padPrev[i]){activity();
    if(code==="Enter"&&document.activeElement&&document.activeElement.matches("button,a"))document.activeElement.click();
    else dispatchEvent(new KeyboardEvent("keydown",{code,key:code,bubbles:true}));}
   padPrev[i]=pr;}
 }
 requestAnimationFrame(pollPad);
}
requestAnimationFrame(pollPad);

addEventListener("keydown",e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.matches&&e.target.matches("input,textarea,select")&&e.code!=="Escape")return;
 if(e.code==="KeyT"&&!e.repeat)applyTheme(theme==="dark"?"light":"dark",true);
 else if(e.code==="KeyF"&&!e.repeat)toggleFull();
 /* S is a movement key (WASD): showcase only via ?showcase=1 or its button. */
 else if(e.code==="KeyV"&&!e.repeat&&e.shiftKey)setTv(!tv);
 if(root.dataset.tv&&["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)&&document.body.dataset.padNav!=="game"){
  const ae=document.activeElement;
  if(!ae||ae===document.body||ae.matches("button,a,select")){
   e.preventDefault();
   moveFocus(e.code==="ArrowLeft"?-1:e.code==="ArrowRight"?1:0,e.code==="ArrowUp"?-1:e.code==="ArrowDown"?1:0);
  }
 }
});

window.IkoShell={applyTheme,themeMix,get theme(){return theme;},setShowcase,setTv,toggleFull,get showcase(){return showcase;},get attract(){return attract;},startAttract,stopAttract,moveFocus};
document.addEventListener("DOMContentLoaded",()=>{
 document.body.append(wipe);
 document.querySelectorAll("[data-theme-toggle]").forEach(b=>{b.onclick=()=>applyTheme(theme==="dark"?"light":"dark",true);b.textContent=theme==="dark"?"Dark":"Light";});
 const f=document.getElementById("fullBtn");if(f)f.onclick=toggleFull;
 const s=document.getElementById("showcaseBtn");if(s)s.onclick=()=>setShowcase(!showcase);
 const t=document.getElementById("tvBtn");if(t)t.onclick=()=>setTv(!tv);
 const q=new URLSearchParams(location.search);
 if(q.get("showcase")==="1")setShowcase(true);
 if(q.get("tv")==="1")setTv(true);
 if(q.get("theme")==="dark"||q.get("theme")==="light")applyTheme(q.get("theme"),false);
});
})();
