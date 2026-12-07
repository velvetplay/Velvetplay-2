"use strict";

function driveImage(id){
const value=String(id||"").trim();
if(/^https?:\/\//i.test(value)){
  try{
    const url=new URL(value);
    if(url.hostname.endsWith("dropbox.com")){
      url.searchParams.delete("dl");
      url.searchParams.set("raw","1");
    }
    return url.toString();
  }catch(_){return value;}
}
return "https://drive.google.com/thumbnail?id="+encodeURIComponent(value)+"&sz=w900";
}

let currentCreator=null,minutesBalance=0,balanceSeconds=0,memberName="Guest Member";
let creatorVideoHistoryOpen=false;
let currentPaymentId=null,paymentTimer=null,selectedPackage=null,selectedMethod="mpesa",paymentInProgress=false;
const activity=[];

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
'<div class="vp-surface"></div><div class="vp-rip l"></div><div class="vp-rip r"></div><div class="vp-spin"></div>'+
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
P.play=function(){
if(o.canPlay&&!o.canPlay()){if(o.start)o.start();return;}
const p=video.play();
if(p&&p.catch)p.catch(e=>{
if(e&&e.name==="NotAllowedError"){P.needTap(true);if(o.blocked)o.blocked();}
else if(e&&e.name!=="AbortError")status("This video could not be played.",true);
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
}
});
icons();rate();update();
return P;
}

let creatorPlayer=null,promoPlayer=null;
function createPlayers(){
const st=document.getElementById("videoStatus"),note=document.querySelector("#promoScreen .promo-note");
const clearable=/^(Loading|Starting|Slow|Playback stopped|Tap play|Rotate|This video could not)/;
creatorPlayer=VelvetPlayer(document.getElementById("creatorVideo"),document.getElementById("callVideoArea"),{
screen:document.getElementById("callScreen"),
canPlay:()=>!!activeVideoSessionId,
start:()=>openCreatorVideo(),
blocked:()=>{st.className="video-status";st.textContent="Tap play to start with sound. Viewing minutes are used only while it plays.";
if(activeVideoSessionId)enqueueVideoEvent({action:"pause",video_session_id:activeVideoSessionId}).catch(()=>{});},
status:(t,e)=>{st.className="video-status"+(e?" error":"");st.textContent=t;},
statusText:()=>st.textContent,
onPlaying:()=>{if(clearable.test(st.textContent)){st.className="video-status";st.textContent="";}}
});
promoPlayer=VelvetPlayer(document.getElementById("freePromoVideo"),document.getElementById("promoScreen"),{
status:t=>{note.textContent=t;},statusText:()=>note.textContent,
onPlaying:()=>{if(clearable.test(note.textContent))note.textContent="";}
});
}

let activeCreatorVideo=null;
let activeVideoSessionId=null;
let pendingVideoSessionId=null;
let pendingVideoStopSessionId=null;
let lastVideoTime=0;
let pendingVideoSeconds=0;
let pendingVideoEvent=null;
let pendingVideoFlushPromise=null;
let videoRequestQueue=Promise.resolve();
let activeCreatorPlaylist=[];
let activeCreatorPlaylistIndex=0;
let playlistAdvanceInProgress=false;

function creatorKey(name){return String(name||"").replace(/[^A-Za-z]/g,"");}
function makeIdempotencyKey(){
if(window.crypto&&typeof window.crypto.randomUUID==="function")return window.crypto.randomUUID();
return "vp-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,12);
}
function availableViewingSeconds(){return Math.max(0,Number(balanceSeconds)||0);}
function enqueueVideoEvent(event){
const run=async()=>{
const response=await fetch("/api/video/usage",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify(event)});
const data=await response.json().catch(()=>({}));
if(!response.ok)throw new Error(data.error||"Could not update video usage.");
if(Number.isFinite(Number(data.balance_seconds)))balanceSeconds=Math.max(0,Number(data.balance_seconds)-pendingVideoSeconds);
updateMinutes();
return data;
};
const next=videoRequestQueue.then(run,run);
videoRequestQueue=next.catch(()=>{});
return next;
}
function flushPendingVideoUsage(sessionId=activeVideoSessionId){
if(!sessionId)return Promise.resolve();
if(pendingVideoSessionId&&pendingVideoSessionId!==sessionId)return Promise.reject(new Error("Video usage belongs to another session."));
if(pendingVideoFlushPromise)return pendingVideoFlushPromise.then(()=>flushPendingVideoUsage(sessionId));
const flush=async()=>{
while(true){
if(!pendingVideoEvent){
const seconds=Math.min(15,Math.floor(pendingVideoSeconds));
if(seconds<1)return videoRequestQueue;
pendingVideoSeconds-=seconds;
pendingVideoSessionId=sessionId;
pendingVideoEvent={action:"usage",video_session_id:sessionId,seconds:seconds,idempotency_key:makeIdempotencyKey()};
}
const event=pendingVideoEvent;
await enqueueVideoEvent(event);
if(pendingVideoEvent===event)pendingVideoEvent=null;
if(pendingVideoSeconds<1){
if(!pendingVideoEvent)pendingVideoSessionId=null;
return;
}
}
};
const tracked=flush().finally(()=>{if(pendingVideoFlushPromise===tracked)pendingVideoFlushPromise=null;});
pendingVideoFlushPromise=tracked;
return tracked;
}
async function stopVideoSession(sessionId){
if(!sessionId)return true;
try{
await flushPendingVideoUsage(sessionId);
await enqueueVideoEvent({action:"stop",video_session_id:sessionId});
if(pendingVideoStopSessionId===sessionId)pendingVideoStopSessionId=null;
return true;
}catch(error){
pendingVideoStopSessionId=sessionId;
return false;
}
}

function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
const cameraSvg='<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 13a4 4 0 0 0-4 4v17a4 4 0 0 0 4 4h23a4 4 0 0 0 4-4v-3l8 6c2 1 4 0 4-3V14c0-3-2-4-4-2l-8 6v-1a4 4 0 0 0-4-4H8z"/></svg>';

function cardMarkup(c){
const i=creators.indexOf(c);
return `<article class="creator-card"><img class="creator-photo" src="${driveImage(c.image)}" alt="${escapeHtml(c.name)}" loading="lazy" decoding="async" width="360" height="450" onerror="this.onerror=null;this.src='https://drive.google.com/uc?export=view&id=${encodeURIComponent(c.image)}'">
${c.online?'<div class="live"><span class="dot online"></span> LIVE</div>':''}<span class="age">${c.age}</span>
<div class="card-info"><div class="creator-name">${escapeHtml(c.name)}</div><div class="creator-meta"><span class="dot ${c.online?'online':'offline'}"></span>${c.online?'Online':'Offline'} · ${c.flag} ${c.country}</div></div>
<button class="camera" aria-label="Call ${escapeHtml(c.name)}" onclick="startCall(${i})">${cameraSvg}</button></article>`;
}
function renderCreators(){
const q=(document.getElementById("creatorSearch").value||"").trim().toLowerCase();
const list=creators.filter(c=>(c.name+" "+c.country).toLowerCase().includes(q));
document.getElementById("creatorGrid").innerHTML=list.length?list.map(cardMarkup).join(""):'<div class="empty">No creators found.</div>';
document.getElementById("creatorCount").textContent=list.length+" creators";
}
function renderCallCreators(){document.getElementById("callCreatorGrid").innerHTML=creators.map(cardMarkup).join("");}

function showPage(page){
closeCall();hidePayScreens();
document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
const section=document.getElementById("page-"+page);if(section)section.classList.add("active");
document.querySelectorAll(".nav-btn").forEach(b=>b.classList.remove("active"));
const nav=document.getElementById("nav-"+page);if(nav)nav.classList.add("active");
if(page==="packages")renderPackages();if(page==="profile")renderProfile();
window.scrollTo({top:0,behavior:"smooth"});
}
function showCallsPage(){
hidePayScreens();document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
document.getElementById("page-calls").classList.add("active");
document.querySelectorAll(".nav-btn").forEach(b=>b.classList.remove("active"));
document.getElementById("nav-calls").classList.add("active");renderCallCreators();
let i=Math.floor(Math.random()*creators.length);
if(currentCreator&&creators.length>1&&creators[i]===currentCreator)i=(i+1)%creators.length;
startCall(i);
}
let viewerCameraStream=null;
let viewerCameraFacing="user";
let viewerCameraRequest=0;
let viewerCameraEnabled=false;

function stopViewerCamera(){
viewerCameraRequest++;
if(viewerCameraStream){
viewerCameraStream.getTracks().forEach(track=>track.stop());
viewerCameraStream=null;
}
const preview=document.getElementById("viewerCameraVideo");
if(preview)preview.srcObject=null;
viewerCameraEnabled=false;
const pip=document.getElementById("viewerCameraPip");
if(pip)pip.classList.add("camera-off");
const message=document.getElementById("viewerCameraMessage");
if(message){message.hidden=false;message.textContent="Camera is off";}
const toggle=document.getElementById("viewerCameraToggle");
if(toggle)toggle.textContent="Camera on";
const swap=document.getElementById("viewerCameraSwitch");
if(swap)swap.disabled=true;
}

async function waitForViewerCameraFrame(preview,request){
if(preview.videoWidth>0&&preview.videoHeight>0)return;
await new Promise((resolve,reject)=>{
let settled=false;
const finish=(error)=>{
if(settled)return;
settled=true;
clearTimeout(timeout);
preview.removeEventListener("loadeddata",check);
preview.removeEventListener("playing",check);
preview.removeEventListener("resize",check);
if(error)reject(error);else resolve();
};
const check=()=>{
if(request!==viewerCameraRequest){finish(new Error("Camera request was cancelled."));return;}
if(preview.videoWidth>0&&preview.videoHeight>0)finish();
};
const timeout=setTimeout(()=>finish(new Error("The camera did not produce a video frame.")),6000);
preview.addEventListener("loadeddata",check);
preview.addEventListener("playing",check);
preview.addEventListener("resize",check);
check();
});
}

async function startViewerCamera(){
const pip=document.getElementById("viewerCameraPip");
const message=document.getElementById("viewerCameraMessage");
const toggle=document.getElementById("viewerCameraToggle");
const swap=document.getElementById("viewerCameraSwitch");
const preview=document.getElementById("viewerCameraVideo");
if(!pip||!message||!preview){return;}
if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
message.hidden=false;
message.textContent="Camera preview is not supported in this browser. Creator video will continue.";
pip.classList.add("camera-off");
if(toggle)toggle.textContent="Try camera";
if(swap)swap.disabled=true;
return;
}
const request=++viewerCameraRequest;
viewerCameraEnabled=false;
if(toggle){toggle.disabled=true;toggle.textContent="Starting…";}
if(swap)swap.disabled=true;
message.hidden=false;
message.textContent="Requesting camera permission…";
pip.classList.add("camera-off");
try{
const stream=await navigator.mediaDevices.getUserMedia({
audio:false,
video:{facingMode:{ideal:viewerCameraFacing},width:{ideal:640},height:{ideal:960}}
});
if(request!==viewerCameraRequest||!document.getElementById("callScreen")?.classList.contains("show")||!document.getElementById("callScreen")?.classList.contains("watching")){
stream.getTracks().forEach(track=>track.stop());
return;
}
if(viewerCameraStream)viewerCameraStream.getTracks().forEach(track=>track.stop());
viewerCameraStream=stream;
preview.autoplay=true;
preview.muted=true;
preview.playsInline=true;
preview.setAttribute("playsinline","");
preview.setAttribute("webkit-playsinline","");
preview.srcObject=stream;
await preview.play();
await waitForViewerCameraFrame(preview,request);
if(request!==viewerCameraRequest)throw new Error("Camera request was cancelled.");
if(!stream.getVideoTracks().some(track=>track.readyState==="live"))throw new Error("The camera stream ended before video started.");
viewerCameraEnabled=true;
pip.classList.remove("camera-off");
message.hidden=true;
if(toggle)toggle.textContent="Camera off";
if(swap)swap.disabled=false;
}catch(error){
if(request!==viewerCameraRequest)return;
if(viewerCameraStream){viewerCameraStream.getTracks().forEach(track=>track.stop());viewerCameraStream=null;}
preview.pause();
preview.srcObject=null;
viewerCameraEnabled=false;
pip.classList.add("camera-off");
message.hidden=false;
if(error&&error.name==="NotAllowedError"){
message.textContent="Camera permission denied. Allow camera access in your browser settings, then try again. Creator video will continue.";
}else if(error&&error.name==="NotFoundError"){
message.textContent="No camera was found on this device. Creator video will continue.";
}else if(error&&error.name==="NotReadableError"){
message.textContent="The camera is busy in another app. Close that app and try again.";
}else if(error&&error.name==="SecurityError"){
message.textContent="Camera access requires a secure HTTPS connection. Creator video will continue.";
}else{
message.textContent="Camera could not start or produce a picture. Check browser permissions and try again.";
}
if(toggle)toggle.textContent="Try camera";
if(swap)swap.disabled=true;
}finally{
if(request===viewerCameraRequest&&toggle)toggle.disabled=false;
}
}
async function toggleViewerCamera(){
if(viewerCameraEnabled){stopViewerCamera();return;}
await startViewerCamera();
}

async function switchViewerCamera(){
if(!viewerCameraEnabled)return;
viewerCameraFacing=viewerCameraFacing==="user"?"environment":"user";
stopViewerCamera();
await startViewerCamera();
}

function startCall(index){
currentCreator=creators[index]||creators[0];const src=driveImage(currentCreator.image);
document.getElementById("callAvatar").src=src;document.getElementById("callBackdrop").src=src;
document.getElementById("callName").textContent=currentCreator.name;
document.getElementById("callScreen").classList.add("show");document.body.style.overflow="hidden";
addActivity("Incoming call · "+currentCreator.name);
}
function closeCall(fromPopState=false){
if(creatorVideoHistoryOpen){
creatorVideoHistoryOpen=false;
if(!fromPopState)history.back();
}
if(creatorPlayer)creatorPlayer.exitFs();
stopCreatorVideo(false);
document.getElementById("callScreen").classList.remove("show");document.body.style.overflow="";
}
function finishCall(action){
if(action==="answered"){
/* Request the viewer camera directly from the Answer tap. On Android,
   delaying getUserMedia until after network/video awaits can lose the
   browser's user-activation permission window. */
const key=currentCreator?creatorKey(currentCreator.name):"";
const hasVideo=!!creatorVideoUrls[key];
if(hasVideo&&availableViewingSeconds()>0){
startViewerCamera();
}
openCreatorVideo();
return;
}
const name=currentCreator?currentCreator.name:"Creator";
closeCall();
addActivity("Declined call · "+name);
showPage("packages");
document.getElementById("paymentMessage").textContent="Choose a minutes package to continue.";
}

async function openCreatorVideo(){
if(!currentCreator)return;
document.getElementById("callScreen").classList.add("watching");
const key=creatorKey(currentCreator.name);
const configuredVideos=creatorVideoUrls[key];
const playlist=Array.isArray(configuredVideos)?configuredVideos:(configuredVideos?[configuredVideos]:[]);
const video=document.getElementById("creatorVideo");
const area=document.getElementById("callVideoArea");
const status=document.getElementById("videoStatus");
if(!playlist.length){
stopViewerCamera();
status.className="video-status error";
status.textContent="This creator's video is not available yet.";
area.classList.add("show");
return;
}
if(availableViewingSeconds()<=0){
stopViewerCamera();
status.className="video-status error insufficient";
status.textContent="You don't have enough minutes to continue watching.";
area.classList.add("show");
return;
}
const previousSessionStopped=await stopCreatorVideo(false,true);
if(!previousSessionStopped){
stopViewerCamera();
status.className="video-status error";
status.textContent="Could not finish syncing the previous video session. Try again.";
area.classList.add("show");
return;
}
if(!creatorVideoHistoryOpen){
history.pushState({velvetPlayOverlay:"creator-video"},"", "#watching");
creatorVideoHistoryOpen=true;
}
activeCreatorVideo=currentCreator;
pendingVideoSeconds=0;
pendingVideoEvent=null;
pendingVideoSessionId=null;
lastVideoTime=0;
document.getElementById("videoCreatorName").textContent=currentCreator.name;
updateVideoMinutes();
status.className="video-status";
status.textContent="Starting video...";
area.classList.add("show");
addActivity("Started video · "+currentCreator.name);
document.getElementById("callScreen").classList.add("watching");
activeCreatorPlaylist=playlist.slice();
activeCreatorPlaylistIndex=0;
playlistAdvanceInProgress=false;
await startCreatorVideoClip();
}
async function startCreatorVideoClip(){
const video=document.getElementById("creatorVideo");
const status=document.getElementById("videoStatus");
if(!activeCreatorVideo||!activeCreatorPlaylist[activeCreatorPlaylistIndex])return;
if(availableViewingSeconds()<=0){
status.className="video-status error insufficient";
status.textContent="You don't have enough minutes to continue watching.";
return;
}
lastVideoTime=0;
video.src=activeCreatorPlaylist[activeCreatorPlaylistIndex];
creatorPlayer.reset();
status.className="video-status";
status.textContent=activeCreatorPlaylistIndex===0?"Loading video...":"Loading next video...";
if(!activeVideoSessionId){
let session;
try{session=await enqueueVideoEvent({action:"start",creator:activeCreatorVideo.name});}
catch(error){
stopViewerCamera();
status.className="video-status error";
status.textContent=(error&&error.message)||"Could not start the video. Tap play to try again.";
creatorPlayer.needTap(true);return;
}
activeVideoSessionId=session.video_session_id;
}
creatorPlayer.play();
}
function handleCreatorTimeUpdate(){
const video=document.getElementById("creatorVideo");
if(!activeCreatorVideo||!activeVideoSessionId||!video||video.paused||video.ended||video.readyState<2)return;
const delta=video.currentTime-lastVideoTime;
lastVideoTime=video.currentTime;
if(delta>0&&delta<2){
const chargedDelta=Math.min(delta,balanceSeconds);
pendingVideoSessionId=activeVideoSessionId;
pendingVideoSeconds+=chargedDelta;
balanceSeconds=Math.max(0,balanceSeconds-chargedDelta);
updateMinutes();
if(pendingVideoSeconds>=10)flushPendingVideoUsage().catch(()=>{
video.pause();
document.getElementById("videoStatus").textContent="Connection issue — playback paused.";
});
}
updateVideoMinutes();
if(availableViewingSeconds()<=0){
video.pause();
const status=document.getElementById("videoStatus");
status.className="video-status error insufficient";
status.textContent="You don't have enough minutes to continue watching.";
addActivity("Insufficient minutes · "+activeCreatorVideo.name);
}
}
function handleCreatorPlay(){
if(!activeVideoSessionId)return;
const id=activeVideoSessionId;
enqueueVideoEvent({action:"resume",video_session_id:id}).catch(()=>{
const video=document.getElementById("creatorVideo");if(video)video.pause();
document.getElementById("videoStatus").textContent="Playback could not be authorized.";
});
}
function handleCreatorPauseOrEnd(){
const video=document.getElementById("creatorVideo");
if(video)lastVideoTime=video.currentTime;
if(video&&video.ended)return;
const id=activeVideoSessionId;
if(!id)return;
flushPendingVideoUsage(id).then(()=>{
if(activeVideoSessionId===id)return enqueueVideoEvent({action:"pause",video_session_id:id});
}).catch(()=>{
document.getElementById("videoStatus").textContent="Usage could not be synchronized.";
});
}
async function handleCreatorEnded(){
if(playlistAdvanceInProgress)return;
playlistAdvanceInProgress=true;
const id=activeVideoSessionId;
const hasNext=Boolean(activeCreatorVideo&&activeCreatorPlaylistIndex+1<activeCreatorPlaylist.length&&availableViewingSeconds()>0);
if(id&&hasNext){
try{
await flushPendingVideoUsage(id);
}catch(error){
const status=document.getElementById("videoStatus");
status.className="video-status error";
status.textContent="Usage could not be synchronized. Playback has stopped safely.";
playlistAdvanceInProgress=false;
return;
}
}else if(id){
activeVideoSessionId=null;
pendingVideoStopSessionId=id;
const stopped=await stopVideoSession(id);
if(!stopped){
const status=document.getElementById("videoStatus");
status.className="video-status error";
status.textContent="Usage could not be synchronized. Playback has stopped safely.";
playlistAdvanceInProgress=false;
return;
}
pendingVideoSeconds=0;
pendingVideoSessionId=null;
pendingVideoEvent=null;
}
if(hasNext){
activeCreatorPlaylistIndex++;
playlistAdvanceInProgress=false;
await startCreatorVideoClip();
return;
}
if(activeCreatorVideo){
addActivity("Finished video sequence · "+activeCreatorVideo.name);
const status=document.getElementById("videoStatus");
status.className=availableViewingSeconds()>0?"video-status":"video-status error insufficient";
status.textContent=availableViewingSeconds()>0?"All videos finished. Choose another creator or buy more minutes.":"You don't have enough minutes to continue watching.";
}
playlistAdvanceInProgress=false;
}
function handleCreatorError(){
const status=document.getElementById("videoStatus");
status.className="video-status error";
status.textContent="Playback stopped. No additional minutes will be used.";
const video=document.getElementById("creatorVideo");
if(video&&!video.paused)video.pause();
}
async function stopCreatorVideo(recordActivity=true,keepViewerCamera=false){
if(!keepViewerCamera)stopViewerCamera();
const video=document.getElementById("creatorVideo");
const sessionId=activeVideoSessionId||pendingVideoStopSessionId||pendingVideoSessionId;
activeVideoSessionId=null;
if(video){
video.pause();
video.removeAttribute("src");
video.load();
}
if(activeCreatorVideo&&recordActivity)addActivity("Stopped video · "+activeCreatorVideo.name);
activeCreatorVideo=null;
activeCreatorPlaylist=[];
activeCreatorPlaylistIndex=0;
playlistAdvanceInProgress=false;
lastVideoTime=0;
document.getElementById("callVideoArea").classList.remove("show");
document.getElementById("callScreen").classList.remove("watching");
const status=document.getElementById("videoStatus");
status.className="video-status";status.textContent="";
return stopVideoSession(sessionId);
}
function updateVideoMinutes(){
const remainingMinutes=Math.max(0,Math.ceil(availableViewingSeconds()/60));
document.getElementById("videoMinutes").textContent=remainingMinutes+" min";
}
function stopCreatorVideoAndBuy(){
stopCreatorVideo();
showPage("packages");
document.getElementById("paymentMessage").textContent="Choose a minutes package to continue.";
}
function toggleVideoFullscreen(){if(creatorPlayer)creatorPlayer.fs();}

function initializePromoVideo(){
let watched=false;
try{watched=localStorage.getItem(PROMO_WATCHED_KEY)==="true";}catch(e){}
if(watched)return;
const video=document.getElementById("freePromoVideo");
const screen=document.getElementById("promoScreen");
promoPlayer.reset();
video.src=freePromoVideoUrl;
screen.classList.add("show");
document.body.style.overflow="hidden";
video.addEventListener("ended",function onPromoEnded(){
video.removeEventListener("ended",onPromoEnded);
try{localStorage.setItem(PROMO_WATCHED_KEY,"true");}catch(e){}
closePromoVideo();
},{once:true});
promoPlayer.play(); /* with sound; if the browser blocks it a single "Play with sound" button appears */
}
function closePromoVideo(){
if(promoPlayer)promoPlayer.exitFs();
const video=document.getElementById("freePromoVideo");
const screen=document.getElementById("promoScreen");
video.pause();
if(video.ended){
try{localStorage.setItem(PROMO_WATCHED_KEY,"true");}catch(e){}
}
screen.classList.remove("show");
document.body.style.overflow="";
video.removeAttribute("src");
video.load();
}

function renderPackages(){
document.getElementById("packageGrid").innerHTML=packages.map((p,i)=>`
<article class="package-card"><button class="package-buy" onclick="buyPackage(${i})" aria-label="Buy ${p.minutes} minutes for KSh ${p.price}">
<div class="package-top">${p.hot?'<span class="hot-badge">🔥 HOT</span>':''}<div class="package-camera">${cameraSvg}</div><div class="package-minutes">${p.minutes} Mins</div></div>
<div class="package-price"><div class="package-ksh">Ksh ${p.price}</div><div class="package-usd">${usdApprox(p.price)}</div></div></button></article>`).join("");
}
function usdApprox(ksh){return "≈ $"+(ksh*0.00775).toFixed(2);}

function buyPackage(index){
if(!packages[index])return;
clearTimeout(paymentTimer);
currentPaymentId=null;
selectedPackage=packages[index];selectedMethod="mpesa";
document.getElementById("checkoutMinutes").textContent=selectedPackage.minutes+" Minutes";
document.getElementById("checkoutPrice").textContent="Ksh "+selectedPackage.price.toFixed(2);
document.getElementById("paymentAmount").textContent="Ksh "+selectedPackage.price.toFixed(2);
document.getElementById("checkoutMessage").textContent="";
document.getElementById("phoneMessage").textContent="";
document.getElementById("authMessage").textContent="";
document.getElementById("phoneNumber").value="";
selectMethod("mpesa");showPayScreen("checkoutScreen");
}
function hidePayScreens(){document.querySelectorAll(".pay-page").forEach(el=>el.classList.remove("show"));}
function showPayScreen(id){hidePayScreens();document.getElementById(id).classList.add("show");window.scrollTo(0,0);}
function backFromCheckout(){hidePayScreens();showPage("packages");}
function selectMethod(method){
selectedMethod=method;
document.getElementById("methodMpesa").classList.toggle("selected",method==="mpesa");
document.getElementById("methodPaypal").classList.toggle("selected",method==="paypal");
}
function proceedCheckout(){
if(!selectedPackage)return;
if(selectedMethod==="paypal"){
document.getElementById("checkoutMessage").textContent="PayPal checkout is not configured yet. Please select M-Pesa.";
return;
}
showPayScreen("paymentScreen");
}
function normalizeKenyanPhone(value){
const compact=String(value||"").replace(/\s+/g,"").replace(/^\+/,"");
if(!compact)return null;
if(compact.startsWith("254")&&/^254[17]\d{8}$/.test(compact))return compact;
if(compact.startsWith("0")&&/^0[17]\d{8}$/.test(compact))return "254"+compact.slice(1);
if(/^[17]\d{8}$/.test(compact))return "254"+compact;
return null;
}
function goToAuthorization(){
const raw=document.getElementById("phoneNumber").value;
const normalized=normalizeKenyanPhone(raw);
if(!normalized){
document.getElementById("phoneMessage").textContent="Enter a valid Kenyan M-Pesa number, e.g. 0712345678.";
return;
}
document.getElementById("authAmount").textContent="KES "+selectedPackage.price;
document.getElementById("authPhone").textContent=normalized;
document.getElementById("authMessage").textContent="";
showPayScreen("authorizeScreen");
}
function paymentMessage(text,type=""){
const el=document.getElementById("paymentMessage");el.className="message "+type;el.textContent=text;
}
async function sendStkPrompt(){
if(!selectedPackage||paymentInProgress)return;
const phone=normalizeKenyanPhone(document.getElementById("phoneNumber").value);
if(!phone){document.getElementById("authMessage").textContent="Enter a valid phone number first.";return;}
paymentInProgress=true;
const button=document.getElementById("sendPromptButton");
button.disabled=true;button.textContent="Sending...";
document.getElementById("authMessage").textContent="Connecting to the payment service...";
try{
const session=await fetch("/api/session",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({})});
if(!session.ok)throw new Error("Payment service is not available. Configure your backend first.");
const response=await fetch("/api/payments/stk",{
method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},
body:JSON.stringify({phone:phone,amount:selectedPackage.price,minutes:selectedPackage.minutes})
});
const data=await response.json().catch(()=>({}));
if(!response.ok)throw new Error(data.message||data.error||"Could not start payment.");
currentPaymentId=data.payment_id||data.paymentId||data.id;
if(!currentPaymentId)throw new Error("No payment reference was returned by the server.");
document.getElementById("authMessage").textContent="Payment request sent. Check your phone and enter your M-Pesa PIN on the official prompt.";
addActivity("Payment request · KSh "+selectedPackage.price);
checkPayment(selectedPackage);
}catch(error){
document.getElementById("authMessage").textContent=(error.message||"Payment failed.")+" No minutes have been added.";
}
finally{paymentInProgress=false;button.disabled=false;button.textContent="Send Prompt";}
}
async function checkPayment(pkg){
clearTimeout(paymentTimer);if(!currentPaymentId||!pkg)return;
const paymentId=currentPaymentId;
try{
const response=await fetch("/api/payments/"+encodeURIComponent(paymentId),{credentials:"include"});
const data=await response.json().catch(()=>({}));
if(response.ok){
const status=String(data.status||"").toLowerCase();
if(["paid","confirmed","success","completed"].includes(status)){
const meResponse=await fetch("/api/me",{credentials:"include"});
if(meResponse.ok){
const me=await meResponse.json();
const balance=Number(me.balance_seconds);
if(Number.isFinite(balance))balanceSeconds=Math.max(0,balance);
}
updateMinutes();
document.getElementById("authMessage").textContent="Payment confirmed. Your minutes balance has been refreshed.";
addActivity("Payment confirmed");return;
}
if(["failed","cancelled","canceled","rejected","expired"].includes(status)){
document.getElementById("authMessage").textContent="Payment was not completed. Please try again.";return;
}
}
}catch(e){}
if(currentPaymentId===paymentId)paymentTimer=setTimeout(()=>checkPayment(pkg),4000);
}

async function refreshMember(){
try{
const response=await fetch("/api/me",{credentials:"include"});if(!response.ok)return;
const me=await response.json();const balance=Number(me.balance_seconds);
if(Number.isFinite(balance))balanceSeconds=Math.max(0,balance);
if(me.name||me.full_name)memberName=me.name||me.full_name;
updateMinutes();renderProfile();
}catch(e){}
}
function updateMinutes(){
minutesBalance=Math.ceil(Math.max(0,balanceSeconds)/60);
document.getElementById("minutesHeader").textContent=minutesBalance+" min";
document.getElementById("minutesProfile").textContent=minutesBalance;
updateVideoMinutes();
}
function renderProfile(){
document.getElementById("profileName").textContent=memberName;updateMinutes();
document.getElementById("activityList").innerHTML=activity.length
?activity.slice(0,8).map(a=>`<div style="padding:9px 0;border-bottom:1px solid #ffffff10">${escapeHtml(a)}</div>`).join("")
:"No recent activity.";
}
function editName(){
const name=prompt("Enter your display name:",memberName);
if(name&&name.trim()){memberName=name.trim().slice(0,60);renderProfile();}
}
function addActivity(text){
activity.unshift(new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})+" · "+text);
if(activity.length>20)activity.pop();renderProfile();
}
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeCall();hidePayScreens();}});
window.addEventListener("popstate",()=>{
if(creatorVideoHistoryOpen)closeCall(true);
});
document.addEventListener("visibilitychange",()=>{
const video=document.getElementById("creatorVideo");
if(document.hidden&&video&&!video.paused)video.pause();
});
window.addEventListener("pagehide",()=>{stopCreatorVideo(false);});

function bindCreatorVideoEvents(){
const video=document.getElementById("creatorVideo");
video.addEventListener("loadedmetadata",()=>{lastVideoTime=video.currentTime;});
video.addEventListener("play",()=>{if(!activeVideoSessionId){video.pause();return;}lastVideoTime=video.currentTime;handleCreatorPlay();});
video.addEventListener("timeupdate",handleCreatorTimeUpdate);
video.addEventListener("pause",handleCreatorPauseOrEnd);
video.addEventListener("ended",handleCreatorEnded);
video.addEventListener("error",handleCreatorError);
}

renderCreators();renderCallCreators();renderPackages();updateMinutes();refreshMember();
createPlayers();bindCreatorVideoEvents();
initializePromoVideo();
