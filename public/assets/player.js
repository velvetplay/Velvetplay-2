"use strict";

/* ===== Velvet Player: custom controls shared by the free preview and creator videos ===== */
const VP_SPEEDS=[0.5,0.75,1,1.25,1.5,2];
const vpPrefs={volume:1,muted:false};
const VPI={
play:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>',
pause:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
back:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><text x="12" y="15.5" font-size="8" font-weight="700" text-anchor="middle" fill="#fff" stroke="none">10</text></svg>',
fwd:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/><text x="12" y="15.5" font-size="8" font-weight="700" text-anchor="middle" fill="#fff" stroke="none">10</text></svg>',
vol:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l5 4V5L7 9z"/><path d="M16 8a5 5 0 0 1 0 8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
mute:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 9v6h4l5 4V5L7 9z"/><path d="M16 9l5 6m0-6l-5 6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
gear:'<svg viewBox="0 0 24 24" fill="#fff"><path fill-rule="evenodd" d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.7-1L15 3h-4l-.4 3a7 7 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.4 3h4l.4-3a7 7 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg>',
fs:'<svg class="fsi" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg><svg class="xfs" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'
};
function vpFmt(s){if(!isFinite(s)||s<0)s=0;s=Math.floor(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),c=s%60;return(h?h+":"+String(m).padStart(2,"0"):m)+":"+String(c).padStart(2,"0");}

function VelvetPlayer(video,host,o){
o=o||{};
const vol='<input class="vp-vol" type="range" min="0" max="1" step="0.05" aria-label="Volume">';
host.insertAdjacentHTML("beforeend",
'<div class="vp-surface"></div><div class="vp-rip l"></div><div class="vp-rip r"></div><div class="vp-wave-loader" aria-hidden="true"><div class="vp-wave-ring">'+Array.from({length:20},(_,i)=>'<div class="vp-wave-arm" style="--i:'+i+'"><div class="vp-wave-pill"></div></div>').join('')+'</div><div class="vp-wave-label">Loading video</div></div>'+
'<div class="vp-center"><button class="vp-sound" type="button">▶ Play with sound</button></div>'+
'<div class="vp-menu" role="menu"><b>Playback speed</b>'+VP_SPEEDS.map(s=>'<button type="button" role="menuitemradio" data-r="'+s+'">'+s+'×'+(s===1?' (Normal)':'')+'</button>').join("")+'<div class="vp-vol-menu"><b>Volume</b>'+vol+'</div></div>'+
'<div class="vp-bar"><div class="vp-seek" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0"><div class="vp-track"><div class="vp-buf"></div><div class="vp-fill"></div><div class="vp-thumb"></div></div><div class="vp-tip"></div></div>'+
'<div class="vp-row"><button class="vp-b vp-play" type="button"></button><button class="vp-b vp-back" type="button" aria-label="Rewind 10 seconds">'+VPI.back+'</button><button class="vp-b vp-fwd" type="button" aria-label="Forward 10 seconds">'+VPI.fwd+'</button>'+
'<button class="vp-b vp-mute" type="button"></button><span class="vp-vol-in">'+vol+'</span><span class="vp-time">0:00 / 0:00</span><span class="vp-sp"></span>'+
'<button class="vp-b vp-gear" type="button" aria-label="Settings" aria-expanded="false">'+VPI.gear+'</button><button class="vp-b vp-fsb" type="button" aria-label="Fullscreen">'+VPI.fs+'</button></div></div>');
const q=s=>host.querySelector(s),surf=q(".vp-surface"),seek=q(".vp-seek"),buf=q(".vp-buf"),fill=q(".vp-fill"),thumb=q(".vp-thumb"),tip=q(".vp-tip"),
bPlay=q(".vp-play"),bMute=q(".vp-mute"),time=q(".vp-time"),menu=q(".vp-menu"),bar=q(".vp-bar"),vols=host.querySelectorAll(".vp-vol"),rips=host.querySelectorAll(".vp-rip");
const so=window.screen&&window.screen.orientation,pfsEl=o.screen||host,P={};
let hideT,busyT,slowT,ripT,tapT=0,drag=false,overBar=false,menuOn=false,retries=0,down=null,lastTap={t:0,side:0},streakSide=0,streakUntil=0,acc=0,lastPtr="touch";
const dur=()=>isFinite(video.duration)?video.duration:0;
const fsEl=()=>document.fullscreenElement||document.webkitFullscreenElement;
const status=(t,e)=>{if(o.status)o.status(t,e);};

function arm(){clearTimeout(hideT);if(!video.paused&&!drag&&!menuOn&&!overBar)hideT=setTimeout(()=>host.classList.add("vp-ui-off"),3000);}
function show(){host.classList.remove("vp-ui-off");arm();}
function hide(){setMenu(false);host.classList.add("vp-ui-off");}
function setMenu(on){menuOn=on;menu.classList.toggle("on",on);q(".vp-gear").setAttribute("aria-expanded",on);arm();}
function paint(f){fill.style.width=f*100+"%";thumb.style.left=f*100+"%";}
function update(){if(drag)return;const d=dur(),t=video.currentTime;paint(d?Math.min(1,t/d):0);time.textContent=vpFmt(t)+" / "+vpFmt(d);seek.setAttribute("aria-valuenow",Math.floor(t));seek.setAttribute("aria-valuemax",Math.floor(d));seek.setAttribute("aria-valuetext",vpFmt(t));}
function buffered(){const d=dur(),b=video.buffered;let e=0;for(let i=0;i<b.length;i++)if(b.start(i)<=video.currentTime+.5&&b.end(i)>e)e=b.end(i);buf.style.width=d?Math.min(100,e/d*100)+"%":"0";}
function icons(){const p=video.paused;bPlay.innerHTML=p?VPI.play:VPI.pause;bPlay.setAttribute("aria-label",p?"Play":"Pause");const m=video.muted||video.volume===0;bMute.innerHTML=m?VPI.mute:VPI.vol;bMute.setAttribute("aria-label",m?"Unmute":"Mute");vols.forEach(v=>v.value=m?0:video.volume);}
function rate(){menu.querySelectorAll("[data-r]").forEach(b=>b.setAttribute("aria-checked",+b.dataset.r===video.playbackRate));}

P.needTap=on=>host.classList.toggle("vp-needtap",!!on);
P.play=async function(){
if(o.canPlay&&!o.canPlay()){if(o.start)o.start();return;}
if(o.beforePlay){
try{await o.beforePlay();}
catch(e){P.needTap(true);status("Playback could not be authorized.",true);return;}
}
if(o.canPlay&&!o.canPlay())return;
const p=video.play();
if(p&&p.catch)p.catch(e=>{
if(e&&e.name==="NotAllowedError"){P.needTap(true);if(o.blocked)o.blocked();}
else if(e&&e.name!=="AbortError"){\n/* A play() promise can reject transiently while the media request is still resolving.\n   Let the video element error event report a confirmed playback failure instead. */\nif(video.error&&o.onError)o.onError(video.error);\n}
});
};
P.toggle=()=>{video.paused||video.ended?P.play():video.pause();};
P.skip=function(d){const t=dur();if(!t)return;video.currentTime=Math.max(0,Math.min(t,video.currentTime+d));update();show();};
P.reset=function(){retries=0;P.needTap(false);host.classList.remove("vp-busy","vp-ui-off","vp-drag");drag=false;setMenu(false);
video.playbackRate=1;video.volume=vpPrefs.volume;video.muted=vpPrefs.muted;icons();rate();update();buffered();};

/* tap / double-tap gestures */
function flash(side){
acc=(Date.now()<streakUntil&&side===streakSide)?acc+10:10;
rips.forEach(r=>r.classList.remove("on"));
const r=q(".vp-rip."+(side<0?"l":"r"));r.innerHTML='<span style="font-size:24px">'+(side<0?"«":"»")+"</span>"+acc+" s";r.classList.add("on");
clearTimeout(ripT);ripT=setTimeout(()=>{rips.forEach(x=>x.classList.remove("on"));acc=0;},700);
}
function gestureSkip(side){if(!dur())return;flash(side);streakSide=side;streakUntil=Date.now()+700;P.skip(side*10);}
const toggleUi=()=>host.classList.contains("vp-ui-off")?show():hide();
const sideOf=e=>{const r=surf.getBoundingClientRect(),f=(e.clientX-r.left)/(r.width||1);return f<.35?-1:f>.65?1:0;};
surf.addEventListener("pointerdown",e=>{lastPtr=e.pointerType;down=e.isPrimary?{x:e.clientX,y:e.clientY}:null;});
surf.addEventListener("pointercancel",()=>{down=null;});
surf.addEventListener("contextmenu",e=>e.preventDefault());
surf.addEventListener("pointerup",e=>{
const d=down;down=null;
if(!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>12)return;
if(menuOn){setMenu(false);return;}
if(e.pointerType==="mouse"){if(e.button===0){P.toggle();show();}return;}
const side=sideOf(e),now=Date.now();
if(side&&side===streakSide&&now<streakUntil){gestureSkip(side);return;}
if(side&&tapT&&side===lastTap.side&&now-lastTap.t<300){clearTimeout(tapT);tapT=0;gestureSkip(side);return;}
clearTimeout(tapT);tapT=0;
if(!side){toggleUi();return;}
lastTap={t:now,side};tapT=setTimeout(()=>{tapT=0;toggleUi();},290);
});
surf.addEventListener("dblclick",e=>{if(lastPtr!=="mouse")return;const s=sideOf(e);if(s)gestureSkip(s);else P.fs();});

/* progress bar: drag to seek (seek is applied on release to save mobile data) */
const frac=e=>{const r=seek.getBoundingClientRect();return Math.min(1,Math.max(0,(e.clientX-r.left)/(r.width||1)));};
function preview(f){const d=dur(),w=seek.clientWidth;paint(f);tip.textContent=vpFmt(f*d);tip.style.left=Math.min(Math.max(f*w,24),w-24)+"px";time.textContent=vpFmt(f*d)+" / "+vpFmt(d);}
seek.addEventListener("pointerdown",e=>{if(!dur())return;drag=true;try{seek.setPointerCapture(e.pointerId);}catch(x){}host.classList.add("vp-drag");clearTimeout(hideT);preview(frac(e));e.preventDefault();});
seek.addEventListener("pointermove",e=>{if(drag)preview(frac(e));});
const endDrag=(e,ok)=>{if(!drag)return;drag=false;host.classList.remove("vp-drag");if(ok)video.currentTime=frac(e)*dur();update();arm();};
seek.addEventListener("pointerup",e=>endDrag(e,true));
seek.addEventListener("pointercancel",e=>endDrag(e,false));
seek.addEventListener("keydown",e=>{const k={ArrowLeft:-5,ArrowRight:5}[e.key];if(k)P.skip(k);else if(e.key==="Home"&&dur())video.currentTime=0;else if(e.key==="End"&&dur())video.currentTime=dur();else return;e.preventDefault();});

/* buttons */
bPlay.onclick=()=>{P.toggle();show();};
q(".vp-back").onclick=()=>P.skip(-10);
q(".vp-fwd").onclick=()=>P.skip(10);
bMute.onclick=()=>{video.muted=!video.muted;if(!video.muted&&video.volume===0)video.volume=.5;show();};
vols.forEach(v=>{v.oninput=()=>{video.volume=+v.value;video.muted=+v.value===0;arm();};});
q(".vp-gear").onclick=()=>setMenu(!menuOn);
q(".vp-fsb").onclick=()=>P.fs();
q(".vp-sound").onclick=()=>{P.needTap(false);P.play();};
menu.onclick=e=>{const b=e.target.closest("[data-r]");if(b){video.playbackRate=+b.dataset.r;setMenu(false);}};
bar.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"){overBar=true;clearTimeout(hideT);}});
bar.addEventListener("pointerleave",()=>{overBar=false;arm();});
bar.addEventListener("click",arm);
host.addEventListener("pointermove",e=>{if(e.pointerType==="mouse"&&host.classList.contains("vp-ui-off"))show();});

/* fullscreen + orientation (landscape lock only for landscape videos; portrait videos stay free) */
function unlock(){try{if(so&&so.unlock)so.unlock();}catch(e){}}
function lock(){
const w=video.videoWidth,h=video.videoHeight;if(!w||w<h)return;
const hint=()=>{if(window.matchMedia("(orientation:portrait)").matches){const m="Rotate your phone to landscape for a wider view.";status(m);setTimeout(()=>{if(o.statusText&&o.statusText()===m)status("");},3500);}};
try{if(so&&so.lock)so.lock("landscape").catch(hint);else hint();}catch(e){hint();}
}
P.inFs=()=>fsEl()===host||pfsEl.classList.contains("vp-pfs");
P.exitFs=function(){
if(fsEl()===host){try{(document.exitFullscreen||document.webkitExitFullscreen).call(document);}catch(e){}}
pfsEl.classList.remove("vp-pfs");host.classList.remove("vp-fs");unlock();
};
P.fs=async function(){
if(P.inFs()){P.exitFs();return;}
const rq=host.requestFullscreen||host.webkitRequestFullscreen;
if(rq){try{await rq.call(host,{navigationUI:"hide"});host.classList.add("vp-fs");lock();return;}catch(e){}}
if(video.webkitSupportsFullscreen&&video.webkitEnterFullscreen){try{video.webkitEnterFullscreen();return;}catch(e){}}
pfsEl.classList.add("vp-pfs");host.classList.add("vp-fs");lock();
};
["fullscreenchange","webkitfullscreenchange"].forEach(n=>document.addEventListener(n,()=>{
const on=fsEl()===host||pfsEl.classList.contains("vp-pfs");host.classList.toggle("vp-fs",on);if(!on)unlock();
}));

/* keyboard (desktop) */
document.addEventListener("keydown",e=>{
if(!host.classList.contains("show")||e.ctrlKey||e.metaKey||e.altKey||(e.target.closest&&e.target.closest("input,button,[role=slider]")))return;
const k=e.key.toLowerCase();
if(k===" "||k==="k")P.toggle();else if(k==="arrowleft"||k==="j")P.skip(-10);else if(k==="arrowright"||k==="l")P.skip(10);else if(k==="m")bMute.click();else if(k==="f")P.fs();else return;
e.preventDefault();show();
});

/* video events */
const ev=(n,f)=>video.addEventListener(n,f);
const busy=on=>{clearTimeout(busyT);if(on)busyT=setTimeout(()=>host.classList.add("vp-busy"),400);else host.classList.remove("vp-busy");};
["play","pause","ended"].forEach(n=>ev(n,()=>{icons();if(n==="play")P.needTap(false);show();}));
["loadedmetadata","durationchange","seeked"].forEach(n=>ev(n,()=>{update();buffered();}));
ev("timeupdate",()=>{update();buffered();});ev("progress",buffered);
ev("volumechange",()=>{vpPrefs.volume=video.volume;vpPrefs.muted=video.muted;icons();});
ev("ratechange",rate);
ev("waiting",()=>{busy(true);clearTimeout(slowT);slowT=setTimeout(()=>status("Slow connection — still buffering…"),8000);});
["playing","canplay","seeked","pause","error","emptied"].forEach(n=>ev(n,()=>{busy(false);clearTimeout(slowT);}));
ev("playing",()=>{retries=0;if(o.onPlaying)o.onPlaying();});
ev("error",()=>{ /* one-off recovery from a network drop: reload and resume from the same second */
const e=video.error;
if(e&&e.code===2&&retries<2&&video.getAttribute("src")&&(!o.canPlay||o.canPlay())){
retries++;const t=video.currentTime;
setTimeout(()=>{if(!video.getAttribute("src"))return;video.addEventListener("loadedmetadata",()=>{video.currentTime=t;},{once:true});video.load();P.play();},1500);
}else if(o.onError){o.onError(e);}
});
icons();rate();update();
return P;
}
