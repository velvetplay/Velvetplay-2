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
let velvetRoute={page:"videos",overlay:null};
let handlingVelvetPopstate=false;
function pushVelvetRoute(page,overlay=null){
 velvetRoute={page:page||"videos",overlay:overlay||null};
 history.pushState({velvetPlay:true,page:velvetRoute.page,overlay:velvetRoute.overlay},"",location.pathname+location.search+(overlay==="video"?"#watching":""));
}
function setVisiblePage(page){
 document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
 const section=document.getElementById("page-"+page);if(section)section.classList.add("active");
 document.querySelectorAll(".nav-btn").forEach(b=>b.classList.remove("active"));
 const nav=document.getElementById("nav-"+page);if(nav)nav.classList.add("active");
 if(page==="packages")renderPackages();if(page==="profile")renderProfile();
 window.scrollTo({top:0,behavior:"smooth"});
}
function restoreVelvetRoute(route){
 handlingVelvetPopstate=true;
 const target=route&&route.velvetPlay?{page:route.page||"videos",overlay:route.overlay||null}:{page:"videos",overlay:null};
 const automaticCallDismissed=automaticCallCurrent&&target.overlay!=="call";
 const promoWasOpen=document.getElementById("promoScreen").classList.contains("show");
 if(automaticCallDismissed)automaticCallCurrent=false;
 const wasVideo=creatorVideoHistoryOpen||document.getElementById("callScreen")?.classList.contains("watching");
 creatorVideoHistoryOpen=false;if(creatorPlayer)creatorPlayer.exitFs();if(wasVideo)stopCreatorVideo(false);
 document.getElementById("callScreen").classList.remove("show","watching");document.body.style.overflow="";
 document.getElementById("promoScreen").classList.remove("show");
 stopPromoVideo();
 hidePayScreens();setVisiblePage(target.page);
 if(target.overlay==="call"){document.getElementById("callScreen").classList.add("show");document.body.style.overflow="hidden";}
 else if(target.overlay==="promo"){
  document.getElementById("promoScreen").classList.add("show");document.body.style.overflow="hidden";loadPromoVideo();
 }
 else if(["checkout","payment","authorize"].includes(target.overlay)){
  const id=target.overlay==="checkout"?"checkoutScreen":target.overlay==="payment"?"paymentScreen":"authorizeScreen";
  document.getElementById(id).classList.add("show");
 }
 velvetRoute=target;handlingVelvetPopstate=false;
 if(automaticCallDismissed){addActivity("Declined call · "+(currentCreator?currentCreator.name:"Creator"));if(target.page==="videos")scheduleAutomaticCall(AUTO_CALL_REPEAT_DELAY_MS);}
 else if(promoWasOpen&&automaticCallFlowEnabled&&target.page==="videos"&&!target.overlay)scheduleAutomaticCall(2000);
}
let currentPaymentId=null,paymentTimer=null,selectedPackage=null,selectedMethod="mpesa",paymentInProgress=false;
const activity=[];
const PENDING_PAYMENT_STORAGE_KEY="velvetplay_pending_payment";
let paymentPollDelay=5000;

let creatorPlayer=null,promoPlayer=null;
let automaticCallFlowEnabled=false,automaticCallCurrent=false,automaticCallAccepted=false;
let automaticCallTimer=null,lastAutomaticCreatorIndex=-1;
const AUTO_CALL_REPEAT_DELAY_MS=15000;
function clearAutomaticCallTimer(){if(automaticCallTimer!==null){clearTimeout(automaticCallTimer);automaticCallTimer=null;}}
function scheduleAutomaticCall(delay=2000){
 clearAutomaticCallTimer();
 if(!automaticCallFlowEnabled)return;
 automaticCallTimer=setTimeout(()=>{
  automaticCallTimer=null;
  const creatorsPage=document.getElementById("page-videos");
  const call=document.getElementById("callScreen");
  const promo=document.getElementById("promoScreen");
  const paymentScreens=["checkoutScreen","paymentScreen","authorizeScreen"];
  if(document.hidden||!creatorsPage?.classList.contains("active")||call?.classList.contains("show")||promo?.classList.contains("show")||paymentScreens.some(id=>document.getElementById(id)?.classList.contains("show")))return;
  if(!creators.length)return;
  let index=Math.floor(Math.random()*creators.length);
  if(creators.length>1&&index===lastAutomaticCreatorIndex)index=(index+1+Math.floor(Math.random()*(creators.length-1)))%creators.length;
  lastAutomaticCreatorIndex=index;automaticCallCurrent=true;startCall(index,true);
 },Math.max(0,delay));
}

function createPlayers(){
const st=document.getElementById("videoStatus");
const clearable=/^(Loading|Starting|Slow|Playback stopped|Tap play|Rotate|This video could not)/;
creatorPlayer=VelvetPlayer(document.getElementById("creatorVideo"),document.getElementById("callVideoArea"),{
screen:document.getElementById("callScreen"),
canPlay:()=>!!activeVideoSessionId,
start:()=>openCreatorVideo(),
beforePlay:()=>authorizeCreatorPlayback(),
blocked:()=>{st.className="video-status";st.textContent="Tap play to start with sound. Viewing minutes are used only while it plays.";
if(activeVideoSessionId){
const id=activeVideoSessionId;authorizedVideoSessionId=null;
videoPausePromise=videoPausePromise.catch(()=>{}).then(()=>enqueueVideoEvent({action:"pause",video_session_id:id})).catch(()=>{});
}},
status:(t,e)=>{st.className="video-status"+(e?" error":"");st.textContent=t;},
statusText:()=>st.textContent,
onPlaying:()=>{if(clearable.test(st.textContent)){st.className="video-status";st.textContent="";}}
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
let creatorVideoOpenPromise=null;
let authorizedVideoSessionId=null;
let videoResumePromise=null;
let videoPausePromise=Promise.resolve();

function creatorKey(name){return String(name||"").replace(/[^A-Za-z]/g,"");}
function creatorDriveDetails(value){
try{
const url=new URL(String(value||""),location.href);
const host=url.hostname.toLowerCase().replace(/^www\./,"");
if(host!=="drive.google.com"&&host!=="drive.usercontent.google.com")return null;
const id=url.searchParams.get("id")||(url.pathname.match(/\/file\/d\/([^/]+)/)||[])[1];
if(!id)return null;
const params=new URLSearchParams({id});
const resourceKey=url.searchParams.get("resourcekey");
if(resourceKey&&/^[A-Za-z0-9_-]{1,256}$/.test(resourceKey))params.set("resourcekey",resourceKey);
return {id,query:params.toString()};
}catch{return null;}
}
function creatorStreamUrl(value){
const drive=creatorDriveDetails(value);
return drive?"/api/video/redirect?"+drive.query:value;
}
function creatorProxyFallbackUrl(value){
const drive=creatorDriveDetails(value);
return drive?"/api/video/stream?"+drive.query:"";
}
function makeIdempotencyKey(){
if(window.crypto&&typeof window.crypto.randomUUID==="function")return window.crypto.randomUUID();
const bytes=new Uint8Array(16);
if(window.crypto&&typeof window.crypto.getRandomValues==="function")window.crypto.getRandomValues(bytes);
else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
const hex=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
return hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20);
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
await videoPausePromise.catch(()=>{});
await flushPendingVideoUsage(sessionId);
await enqueueVideoEvent({action:"stop",video_session_id:sessionId});
if(authorizedVideoSessionId===sessionId)authorizedVideoSessionId=null;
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
const creatorCount=document.getElementById("creatorCount");
if(creatorCount)creatorCount.textContent=list.length+" creators";
const profileCreatorCount=document.getElementById("profileCreatorCount");
if(profileCreatorCount)profileCreatorCount.textContent=creators.length;
}
function renderCallCreators(){document.getElementById("callCreatorGrid").innerHTML=creators.map(cardMarkup).join("");}

function showPage(page){
 clearAutomaticCallTimer();
if(!handlingVelvetPopstate){
 const next={velvetPlay:true,page:page,overlay:null};
 if(velvetRoute.overlay){history.replaceState(next,"",location.pathname+location.search);velvetRoute={page:page,overlay:null};}
 else pushVelvetRoute(page,null);
}
if(creatorPlayer)creatorPlayer.exitFs();creatorVideoHistoryOpen=false;stopCreatorVideo(false);
document.getElementById("callScreen").classList.remove("show","watching");document.body.style.overflow="";
stopPromoVideo();
document.getElementById("promoScreen").classList.remove("show");hidePayScreens();setVisiblePage(page);
 if(page==="videos"&&automaticCallFlowEnabled&&!automaticCallCurrent)scheduleAutomaticCall(AUTO_CALL_REPEAT_DELAY_MS);
}
function openPackages(){
 showPage("packages");
}
window.openPackages=openPackages;
window.showPage=showPage;

function showCallsPage(){
if(!handlingVelvetPopstate)pushVelvetRoute("calls",null);
hidePayScreens();setVisiblePage("calls");renderCallCreators();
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

function startCall(index,automatic=false){
 clearAutomaticCallTimer();automaticCallCurrent=!!automatic;automaticCallAccepted=false;
if(!handlingVelvetPopstate){const activePage=document.querySelector(".page.active");const page=activePage?activePage.id.replace("page-",""):"videos";pushVelvetRoute(page,"call");}
currentCreator=creators[index]||creators[0];const src=driveImage(currentCreator.image);
document.getElementById("callAvatar").src=src;document.getElementById("callBackdrop").src=src;
document.getElementById("callName").textContent=currentCreator.name;
document.getElementById("callContent").hidden=false;
document.getElementById("insufficientMinutesPanel").hidden=true;
document.getElementById("callScreen").classList.add("show");document.body.style.overflow="hidden";
addActivity("Incoming call · "+currentCreator.name);
}
function closeCall(fromPopState=false){
if(automaticCallCurrent){finishCall("declined");return;}
if(!fromPopState&&!handlingVelvetPopstate&&velvetRoute.overlay){history.back();return;}
creatorVideoHistoryOpen=false;if(creatorPlayer)creatorPlayer.exitFs();stopCreatorVideo(false);
document.getElementById("callScreen").classList.remove("show","watching");
document.getElementById("callContent").hidden=false;
document.getElementById("insufficientMinutesPanel").hidden=true;
document.body.style.overflow="";
}
function finishCall(action){
if(action==="answered"){
 const name=currentCreator?currentCreator.name:"Creator";
 automaticCallCurrent=false;automaticCallAccepted=false;
 if(availableViewingSeconds()<=0){
  clearAutomaticCallTimer();
  stopViewerCamera();
  stopCreatorVideo(false);
  document.getElementById("callVideoArea").classList.remove("show");
  document.getElementById("callScreen").classList.remove("watching");
  document.getElementById("callContent").hidden=true;
  document.getElementById("insufficientMinutesPanel").hidden=false;
  document.getElementById("insufficientMinutesText").textContent="You don't have enough minutes to answer this call with "+name+".";
  addActivity("Insufficient minutes · "+name);
  return;
 }
 /* Handle automatic and manually opened calls through the same balance check. */
 const key=currentCreator?creatorKey(currentCreator.name):"";
 const hasVideo=!!creatorVideoUrls[key];
 if(hasVideo)startViewerCamera();
 openCreatorVideo();
 return;
}
const name=currentCreator?currentCreator.name:"Creator";
const wasAutomatic=automaticCallCurrent;automaticCallCurrent=false;automaticCallAccepted=false;
closeCall(true);addActivity("Declined call · "+name);
/* Every declined call returns to creator profiles. showPage schedules the next simulator after 15 seconds when the flow is enabled. */
showPage("videos");
}

async function openCreatorVideoInternal(){
const creator=currentCreator;
if(!creator)return;
document.getElementById("callScreen").classList.add("watching");
const key=creatorKey(creator.name);
const configuredVideos=creatorVideoUrls[key];
const playlist=Array.isArray(configuredVideos)?configuredVideos:(configuredVideos?[configuredVideos]:[]);
const video=document.getElementById("creatorVideo");
const area=document.getElementById("callVideoArea");
const status=document.getElementById("videoStatus");
if(!playlist.length){
stopViewerCamera();
status.className="video-status error";
status.textContent=creator.name+"'s video is not available yet.";
area.classList.add("show");
return;
}
if(availableViewingSeconds()<=0){
stopViewerCamera();
showVideoInsufficientMinutes("You don't have enough minutes to continue watching.");
area.classList.add("show");
return;
}
const previousSessionStopped=await stopCreatorVideo(false,true);
if(currentCreator!==creator)return;
if(!previousSessionStopped){
stopViewerCamera();
status.className="video-status error";
status.textContent="Could not finish syncing the previous video session. Try again.";
area.classList.add("show");
return;
}
if(!creatorVideoHistoryOpen){if(velvetRoute.overlay==="call"){velvetRoute={page:"videos",overlay:null};history.replaceState({velvetPlay:true,page:"videos",overlay:null},"",location.pathname+location.search);}pushVelvetRoute("videos","video");creatorVideoHistoryOpen=true;}
activeCreatorVideo=creator;
pendingVideoSeconds=0;
pendingVideoEvent=null;
pendingVideoSessionId=null;
lastVideoTime=0;
document.getElementById("videoCreatorName").textContent=creator.name;
updateVideoMinutes();
status.className="video-status";
status.textContent="Starting video...";
area.classList.add("show");
addActivity("Started video · "+creator.name);
document.getElementById("callScreen").classList.add("watching");
activeCreatorPlaylist=playlist.slice();
activeCreatorPlaylistIndex=0;
playlistAdvanceInProgress=false;
await startCreatorVideoClip();
}
function openCreatorVideo(){
if(creatorVideoOpenPromise)return creatorVideoOpenPromise;
let tracked;
tracked=openCreatorVideoInternal().finally(()=>{
if(creatorVideoOpenPromise===tracked)creatorVideoOpenPromise=null;
});
creatorVideoOpenPromise=tracked;
return tracked;
}
async function authorizeCreatorPlayback(){
const sessionId=activeVideoSessionId;
if(!sessionId)throw new Error("No active video session.");
if(authorizedVideoSessionId===sessionId)return true;
await videoPausePromise.catch(()=>{});
if(activeVideoSessionId!==sessionId)throw new Error("Video session changed.");
if(authorizedVideoSessionId===sessionId)return true;
if(videoResumePromise){
await videoResumePromise;
if(activeVideoSessionId!==sessionId)throw new Error("Video session changed.");
if(authorizedVideoSessionId===sessionId)return true;
}
const pending=enqueueVideoEvent({action:"resume",video_session_id:sessionId}).then(result=>{
if(activeVideoSessionId!==sessionId)throw new Error("Video session changed.");
authorizedVideoSessionId=sessionId;
return result;
});
videoResumePromise=pending;
try{await pending;return true;}
finally{if(videoResumePromise===pending)videoResumePromise=null;}
}
async function startCreatorVideoClip(){
const video=document.getElementById("creatorVideo");
const status=document.getElementById("videoStatus");
if(!activeCreatorVideo||!activeCreatorPlaylist[activeCreatorPlaylistIndex])return;
if(availableViewingSeconds()<=0){
showVideoInsufficientMinutes("You don't have enough minutes to continue watching.");
return;
}
lastVideoTime=0;
const selectedVideoUrl=activeCreatorPlaylist[activeCreatorPlaylistIndex];
video.dataset.driveFallbackUrl=creatorProxyFallbackUrl(selectedVideoUrl);
video.dataset.driveFallbackAttempted="false";
video.src=creatorStreamUrl(selectedVideoUrl);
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
authorizedVideoSessionId=null;
videoResumePromise=null;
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
showVideoInsufficientMinutes("You don't have enough minutes to continue watching.");
addActivity("Insufficient minutes · "+activeCreatorVideo.name);
}
}
function handleCreatorPlay(){
if(!activeVideoSessionId){
const video=document.getElementById("creatorVideo");if(video)video.pause();
return;
}
lastVideoTime=document.getElementById("creatorVideo").currentTime;
}
function handleCreatorPauseOrEnd(){
const video=document.getElementById("creatorVideo");
if(video)lastVideoTime=video.currentTime;
if(video&&video.ended)return;
const id=activeVideoSessionId;
if(!id)return;
authorizedVideoSessionId=null;
const pauseTask=videoPausePromise.catch(()=>{}).then(()=>flushPendingVideoUsage(id)).then(()=>{
if(activeVideoSessionId===id)return enqueueVideoEvent({action:"pause",video_session_id:id});
});
videoPausePromise=pauseTask.catch(()=>{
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
authorizedVideoSessionId=null;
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
const video=document.getElementById("creatorVideo");
const fallbackUrl=video&&video.dataset.driveFallbackUrl;
if(fallbackUrl&&video.dataset.driveFallbackAttempted!=="true"){
video.dataset.driveFallbackAttempted="true";
status.className="video-status";
status.textContent="Reconnecting to the video...";
video.src=fallbackUrl;
if(creatorPlayer)creatorPlayer.play();
return;
}
status.className="video-status error";
status.textContent="Playback stopped. No additional minutes will be used.";
if(video&&!video.paused)video.pause();
}
async function stopCreatorVideo(recordActivity=true,keepViewerCamera=false){
if(!keepViewerCamera)stopViewerCamera();
const video=document.getElementById("creatorVideo");
const sessionId=activeVideoSessionId||pendingVideoStopSessionId||pendingVideoSessionId;
activeVideoSessionId=null;
authorizedVideoSessionId=null;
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
const remainingSeconds=availableViewingSeconds();
const remainingMinutes=Math.max(0,Math.ceil(remainingSeconds/60));
document.getElementById("videoMinutes").textContent=remainingMinutes+" min";
const status=document.getElementById("videoStatus");
const buyButton=document.querySelector(".video-buy-bottom");
if(remainingSeconds>0&&status.classList.contains("insufficient")){
status.className="video-status";
status.textContent="";
}
if(buyButton)buyButton.hidden=!(remainingSeconds<=0&&status.classList.contains("insufficient"));
}
function showVideoInsufficientMinutes(message){
const status=document.getElementById("videoStatus");
status.className="video-status error insufficient";
status.textContent=message||"You don't have enough minutes to continue watching.";
updateVideoMinutes();
}
function stopCreatorVideoAndBuy(){
/* showPage owns video cleanup; do not launch a second stop request here. */
showPage("packages");
document.getElementById("paymentMessage").textContent="Choose a minutes package to continue.";
}
function toggleVideoFullscreen(){if(creatorPlayer)creatorPlayer.fs();}

let promoFailureHandled=false;
function handlePromoPlaybackFailure(){
 if(promoFailureHandled)return;
 promoFailureHandled=true;
 automaticCallFlowEnabled=true;
 closePromoVideo();
}

function createBunnyPromoPlayer(frame){
 const note=document.querySelector("#promoScreen .promo-note");
 if(!window.playerjs||typeof window.playerjs.Player!=="function"){
  note.textContent="The video player could not load. Please refresh and try again.";
  handlePromoPlaybackFailure();
  return;
 }
 let player;
 try{player=new window.playerjs.Player(frame);}catch(error){
  handlePromoPlaybackFailure();
  return;
 }
 promoPlayer=player;
 player.on("ready",()=>{
  if(promoPlayer!==player)return;
  note.textContent="";
  player.play();
 });
 player.on("ended",()=>{
  if(promoPlayer!==player)return;
  try{localStorage.setItem(PROMO_WATCHED_KEY,"true");}catch(error){}
  automaticCallFlowEnabled=true;
  closePromoVideo();
 });
 player.on("error",()=>handlePromoPlaybackFailure());
}

function loadPromoVideo(){
 const frame=document.getElementById("freePromoVideo");
 if(!frame)return;
 frame.onload=()=>{
  if(frame.getAttribute("src")===freePromoVideoUrl)createBunnyPromoPlayer(frame);
 };
 frame.src=freePromoVideoUrl;
}

function stopPromoVideo(){
 const frame=document.getElementById("freePromoVideo");
 if(promoPlayer){try{promoPlayer.pause();}catch(error){}}
 promoPlayer=null;
 if(frame){frame.onload=null;frame.removeAttribute("src");}
}

function initializePromoVideo(){
 clearAutomaticCallTimer();automaticCallCurrent=false;automaticCallAccepted=false;
 let promoAlreadyWatched=false;
 try{promoAlreadyWatched=localStorage.getItem(PROMO_WATCHED_KEY)==="true";}catch(e){}
 if(promoAlreadyWatched){
  automaticCallFlowEnabled=true;
  stopPromoVideo();
  const screen=document.getElementById("promoScreen");
  screen.classList.remove("show");document.body.style.overflow="";
  if(!handlingVelvetPopstate&&velvetRoute.overlay==="promo"){
   history.back();
  }else if(!handlingVelvetPopstate){
   setVisiblePage("videos");scheduleAutomaticCall(2000);
  }
  return;
 }
 automaticCallFlowEnabled=false;promoFailureHandled=false;
 if(!handlingVelvetPopstate)pushVelvetRoute("videos","promo");
 const screen=document.getElementById("promoScreen");
 screen.classList.add("show");
 document.body.style.overflow="hidden";
 loadPromoVideo();
}
function closePromoVideo(){
if(!handlingVelvetPopstate&&velvetRoute.overlay==="promo"){history.back();return;}
stopPromoVideo();
const screen=document.getElementById("promoScreen");
screen.classList.remove("show");
document.body.style.overflow="";
if(automaticCallFlowEnabled&&!handlingVelvetPopstate&&document.getElementById("page-videos")?.classList.contains("active")){
scheduleAutomaticCall(2000);
}
}

function renderPackages(){
const labels={50:{description:"Quick Video Call"},100:{tag:"🔥 MOST POPULAR",description:"Standard Call"},150:{tag:"EXTENDED SESSION",description:"Extended Session"},200:{tag:"⭐ BEST VALUE",description:"VIP Call"}};
document.getElementById("packageGrid").innerHTML=packages.map((p,i)=>{
const details=labels[p.price]||{};
const starburst=i===0?"<div class=\"package-badge hot-offer-starburst starwrap\" aria-hidden=\"true\"><div class=\"starbreath\"><svg class=\"offer-burst-svg\" viewBox=\"0 0 440 330\" xmlns=\"http://www.w3.org/2000/svg\" role=\"presentation\"><defs><linearGradient id=\"velvetOfferFire\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#FFD52B\"/><stop offset=\"48%\" stop-color=\"#FF9900\"/><stop offset=\"100%\" stop-color=\"#F12624\"/></linearGradient><linearGradient id=\"velvetOfferRays\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#FFDB25\"/><stop offset=\"100%\" stop-color=\"#F12627\"/></linearGradient></defs><g class=\"rays\" fill=\"url(#velvetOfferRays)\"><path d=\"M220 160 L165 5 L202 55 L226 0 L248 65 L291 12 L281 91 L365 25 L324 112 L425 89 L348 151 L430 185 L341 201 L395 285 L307 235 L280 325 L240 246 L210 330 L187 244 L105 309 L137 220 L20 235 L116 180 L12 137 L120 139 L53 55 L157 113 Z\"/></g><g fill=\"#F12D27\"><path d=\"M115 117 L32 47 L148 94Z\"/><path d=\"M296 95 L371 25 L336 120Z\"/><path d=\"M321 210 L420 236 L313 236Z\"/><path d=\"M143 232 L48 288 L129 196Z\"/></g><g class=\"spark\"><path d=\"M84 61 L90 77 L106 83 L90 89 L84 105 L78 89 L62 83 L78 77Z\" fill=\"#FBC52C\"/><path d=\"M346 53 L352 67 L366 73 L352 79 L346 93 L340 79 L326 73 L340 67Z\" fill=\"#FF3430\"/><path d=\"M380 234 L386 247 L400 253 L386 259 L380 273 L374 259 L360 253 L374 247Z\" fill=\"#FFC32B\"/><path d=\"M58 192 L64 205 L77 211 L64 217 L58 230 L52 217 L39 211 L52 205Z\" fill=\"#FBC52C\"/><circle cx=\"145\" cy=\"35\" r=\"7\" fill=\"#FFB21B\"/><circle cx=\"305\" cy=\"25\" r=\"7\" fill=\"#F33C25\"/><circle cx=\"338\" cy=\"294\" r=\"6\" fill=\"#F5A51B\"/><path d=\"M214 32 L220 44 L232 50 L220 56 L214 68 L208 56 L196 50 L208 44Z\" fill=\"#080808\"/><path d=\"M76 264 L82 276 L94 282 L82 288 L76 300 L70 288 L58 282 L70 276Z\" fill=\"#080808\"/></g><g class=\"badge\" text-anchor=\"middle\" font-family=\"Arial Black, Impact, sans-serif\" font-weight=\"1000\"><text x=\"220\" y=\"117\" font-size=\"31\" fill=\"white\" stroke=\"#080808\" stroke-width=\"12\" paint-order=\"stroke\" stroke-linejoin=\"round\">TODAY ONLY</text><text x=\"220\" y=\"204\" font-size=\"79\" fill=\"url(#velvetOfferFire)\" stroke=\"#080808\" stroke-width=\"21\" paint-order=\"stroke\" stroke-linejoin=\"round\">OFFER!</text><text x=\"220\" y=\"204\" font-size=\"79\" fill=\"url(#velvetOfferFire)\" stroke=\"#FFF4DA\" stroke-width=\"2\" paint-order=\"stroke\" stroke-linejoin=\"round\">OFFER!</text><text x=\"220\" y=\"244\" font-size=\"17\" fill=\"#FFF1C2\" stroke=\"#080808\" stroke-width=\"9\" paint-order=\"stroke\" letter-spacing=\"2\">★ SPECIAL DEAL ★</text><text x=\"220\" y=\"244\" font-size=\"17\" fill=\"#FFF1C2\" letter-spacing=\"2\">★ SPECIAL DEAL ★</text></g></svg></div></div>":"";
const videoIcon='<div class="package-camera" aria-hidden="true"><svg viewBox="10 10 100 100"><circle cx="60" cy="60" r="50" fill="#2D8CFF"/><path d="M27.5 42.5H65a7.5 7.5 0 0 1 7.5 7.5V77.5H35a7.5 7.5 0 0 1-7.5-7.5Z" fill="#fff"/><path d="M77.5 52.5L92.5 42.5V77.5L77.5 67.5Z" fill="#fff"/></svg></div>';
return `
<article class="package-card card${p.price===100?" pop":""}" data-i="${i}" onclick="buyPackage(${i})">
${starburst}
<div class="package-tag tag">${details.tag||""}</div>
<div class="package-top top">
${videoIcon}
<div class="package-minutes minutes">${p.minutes} Minutes</div>
<div class="package-description duration">${details.description||"Video Call"}</div>
</div>
<div class="package-price price"><small>KSH</small><span class="package-ksh ksh">${p.price}</span><span class="package-usd usd">${usdApprox(p.price)}</span></div>
<button class="package-buy action" type="button" onclick="event.stopPropagation();buyPackage(${i})" aria-label="Select ${p.minutes} minutes for KSh ${p.price}"><span class="lbl">Select Plan</span></button>
</article>`;
}).join("");
}
function usdApprox(ksh){return "≈ $"+(ksh*0.00775).toFixed(2);}

function buyPackage(index){
if(!packages[index])return;
if(currentPaymentId){
paymentMessage("A payment is still pending. Wait for its result before starting another payment.","warning");
return;
}
clearTimeout(paymentTimer);
clearStoredPendingPayment();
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
function showPayScreen(id){
const overlay=id==="checkoutScreen"?"checkout":id==="paymentScreen"?"payment":"authorize";
if(!handlingVelvetPopstate)pushVelvetRoute("packages",overlay);
hidePayScreens();document.getElementById(id).classList.add("show");window.scrollTo(0,0);
}
function backFromCheckout(){if(velvetRoute.overlay)history.back();else{hidePayScreens();showPage("packages");}}
function backToPayScreen(targetId){
if(velvetRoute.overlay==="payment"||velvetRoute.overlay==="authorize"){history.back();return;}
showPayScreen(targetId);
}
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
if(!selectedPackage||paymentInProgress||currentPaymentId)return;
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
paymentPollDelay=5000;
savePendingPayment();
document.getElementById("authMessage").textContent=data.message||"Payment request sent. Check your phone and enter your M-Pesa PIN on the official prompt.";
addActivity("Payment request · KSh "+selectedPackage.price);
button.textContent="Payment pending…";
checkPayment(selectedPackage);
}catch(error){
document.getElementById("authMessage").textContent=(error.message||"Payment failed.")+" No minutes have been added.";
}
finally{
paymentInProgress=false;
if(!currentPaymentId){button.disabled=false;button.textContent="Send Prompt";}
}
}
function savePendingPayment(){
try{
sessionStorage.setItem(PENDING_PAYMENT_STORAGE_KEY,JSON.stringify({
id:currentPaymentId,
minutes:selectedPackage?.minutes,
price:selectedPackage?.price,
phone:normalizeKenyanPhone(document.getElementById("phoneNumber").value)
}));
}catch(error){}
}
function clearStoredPendingPayment(){try{sessionStorage.removeItem(PENDING_PAYMENT_STORAGE_KEY);}catch(error){}}
function finishPendingPayment(){
clearTimeout(paymentTimer);
currentPaymentId=null;
clearStoredPendingPayment();
const button=document.getElementById("sendPromptButton");
if(button){button.disabled=false;button.textContent="Send Prompt";}
}
function restorePendingPayment(){
try{
const saved=JSON.parse(sessionStorage.getItem(PENDING_PAYMENT_STORAGE_KEY)||"null");
if(!saved||typeof saved.id!=="string"||!saved.id)return;
currentPaymentId=saved.id;
selectedPackage={minutes:Number(saved.minutes),price:Number(saved.price)};
if(!Number.isFinite(selectedPackage.minutes)||!Number.isFinite(selectedPackage.price))return;
document.getElementById("phoneNumber").value=saved.phone||"";
document.getElementById("checkoutMinutes").textContent=selectedPackage.minutes+" Minutes";
document.getElementById("checkoutPrice").textContent="Ksh "+selectedPackage.price.toFixed(2);
document.getElementById("paymentAmount").textContent="Ksh "+selectedPackage.price.toFixed(2);
document.getElementById("authAmount").textContent="KES "+selectedPackage.price;
document.getElementById("authPhone").textContent=saved.phone||"Your registered phone";
document.getElementById("sendPromptButton").disabled=true;
document.getElementById("sendPromptButton").textContent="Payment pending…";
document.getElementById("authMessage").textContent="Checking your previous payment request. Do not send another prompt while it is pending.";
showPayScreen("authorizeScreen");
paymentPollDelay=5000;
checkPayment(selectedPackage);
}catch(error){}
}
async function checkPayment(pkg){
clearTimeout(paymentTimer);if(!currentPaymentId)return;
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
addActivity("Payment confirmed");
finishPendingPayment();
return;
}
if(["failed","cancelled","canceled","rejected","expired"].includes(status)){
document.getElementById("authMessage").textContent="Payment was not completed. Please try again.";
finishPendingPayment();
return;
}
}
}catch(e){}
if(currentPaymentId===paymentId){
paymentTimer=setTimeout(()=>checkPayment(pkg),paymentPollDelay);
paymentPollDelay=Math.min(20000,Math.round(paymentPollDelay*1.5));
}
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
document.addEventListener("keydown",e=>{if(e.key==="Escape"){
if(document.fullscreenElement){document.exitFullscreen?.();return;}
if(velvetRoute.overlay)history.back();else{closeCall(true);hidePayScreens();}
}});
history.replaceState({velvetPlay:true,page:"videos",overlay:null},"",location.pathname+location.search);
window.addEventListener("popstate",event=>restoreVelvetRoute(event.state));
document.addEventListener("visibilitychange",()=>{
const video=document.getElementById("creatorVideo");
if(document.hidden){if(video&&!video.paused)video.pause();clearAutomaticCallTimer();}
else if(automaticCallFlowEnabled&&!automaticCallCurrent)scheduleAutomaticCall(AUTO_CALL_REPEAT_DELAY_MS);
});
window.addEventListener("pageshow",event=>{if(event.persisted){clearAutomaticCallTimer();initializePromoVideo();}});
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
restorePendingPayment();
