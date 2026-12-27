
(function(){
"use strict";
// This module runs in the Programs page and shares its BLE-MIDI connection.
const bridge=window.RD2000Bridge;
const embedded=true;
const $=id=>document.getElementById("rt-"+id);
const SERVICE="03b80e5a-ede8-4b33-a751-6ce34ec4c700";
const CHAR="7772e5db-3868-4112-a1a9-f2669d106bf3";
const DEV_ID=0x10;
const BT_ID_KEY="rd2000_bt_device_v1", BT_AUTO_KEY="rd2000_bt_auto_v1",FAV_KEY="rd2000_rhythm_favorites_v1";
const catalog=Array.isArray(window.RD2000_RHYTHMS)?window.RD2000_RHYTHMS:[];
const addresses={mode:[0x10,0,2,0],volume:[0x10,0,2,1],pattern:[0x10,0,2,2],output:[0x10,0,2,4],tempo:[0x10,0,0,0x20]};
const sizes={mode:1,volume:1,pattern:2,output:1,tempo:3};
let device=null,ch=null,connectingPromise=null,wantsReconnect=true,reconnectAttempt=0,reconnectTimer=null;
let observedDevices=new WeakSet(),observedChars=new WeakSet(),pending=null,rxSysex=[],inSysex=false,busy=false,hasRead=false;
let current={mode:null,volume:null,pattern:null,tempo:null},favorites=new Set();
let tempoHold=null; // one exclusive BLE session per continuous press; requests are coalesced
let tapSession=null,tapApplying=null;
const TAP_MIN_INTERVAL_MS=190,TAP_MAX_GAP_MS=2500;
const TEMPO_REPEAT_DELAY=380,TEMPO_REPEAT_MS=260;
function tempoStep(elapsedMs){return elapsedMs<3000?1:elapsedMs<6000?5:10}
function log(s){if(console&&console.debug)console.debug("[RD-2000 Rhythms]",s)}
// Only errors are displayed. The previous actionStatus success panel is gone.
const feedbackIds={pattern:"patternError",tempo:"tempoError",tap:"tapTempoStatus",volume:"volumeError",library:"libraryError"};
let feedbackTarget="pattern";
function feedbackFor(label){
 if(/volume/i.test(label))return "volume";
 if(/tempo/i.test(label))return "tempo";
 return "pattern";
}
function status(el,msg,outcome){
 const target=$(feedbackIds[el==="actionStatus"?feedbackTarget:el]);
 if(!target){log(msg);return}
 if(outcome===false||outcome==="err"){
  target.textContent=msg;
  target.hidden=!msg;
 }else if(outcome===true||outcome==="ok"){
  target.textContent="";
  target.hidden=true;
 }
 log(msg);
}
function clearFeedback(){
 for(const id of Object.values(feedbackIds)){
  const target=$(id);
  if(target){target.textContent="";target.hidden=true}
 }
}
function connected(){return !!bridge&&bridge.connected()}
const sum=bytes=>(128-(bytes.reduce((a,b)=>a+b,0)%128))%128;
function timestamp(){let time=Math.floor(performance.now())%8192;return [0x80|((time>>7)&0x3f),0x80|(time&0x7f)]}
function packet(sysEx){
 const [head,low]=timestamp();
 const result=Uint8Array.from([head,low,...sysEx.slice(0,-1),low,0xf7]);
 if(result.length>20)throw Error("Bluetooth SysEx packet exceeds 20-byte safe MIDI payload");
 return result;
}
function message(command,address,data){
 let bytes=[0xf0,0x41,DEV_ID,0,0,0x75,command,...address,...data];
 bytes.push(sum(address.concat(data)),0xf7);return bytes;
}
async function write(packetData){
 if(bridge)return bridge.write(packetData);
 if(!connected())throw Error("MD-BT01 disconnected");
 if(ch.properties.writeWithoutResponse&&ch.writeValueWithoutResponse)await ch.writeValueWithoutResponse(packetData);
 else if(ch.properties.write&&ch.writeValueWithResponse)await ch.writeValueWithResponse(packetData);
 else if(ch.writeValue)await ch.writeValue(packetData);
 else throw Error("No available Bluetooth MIDI write method");
}
function notify(evt){
 const v=evt.target.value;
 const bytes=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
 let pos=1;
 if(bytes.length>1&&(bytes[1]&0x80)&&(!inSysex||bytes[1]<0xf0))pos=2;
 for(;pos<bytes.length;pos++){
  const b=bytes[pos];
  if(b===0xf0){rxSysex=[0xf0];inSysex=true;continue}
  if(!inSysex)continue;
  if(b===0xf7){rxSysex.push(b);consumeSysEx(rxSysex);rxSysex=[];inSysex=false;continue}
  if(b>=0xf8||b>=0x80)continue; // additional BLE timestamp/status data
  rxSysex.push(b);
  if(rxSysex.length>1024){rxSysex=[];inSysex=false}
 }
}
function consumeSysEx(bytes){
 if(bytes.length<13||bytes[0]!==0xf0||bytes[1]!==0x41||
    bytes[2]!==DEV_ID||bytes[3]!==0||bytes[4]!==0||bytes[5]!==0x75||bytes[6]!==0x12)return;
 let address=bytes.slice(7,11),data=bytes.slice(11,-2),check=bytes[bytes.length-2];
 if(sum(address.concat(data))!==check){log("Ignoring invalid SysEx checksum");return}
 if(pending&&address.every((v,i)=>v===pending.address[i])&&data.length===pending.length){
  let p=pending;pending=null;clearTimeout(p.timer);p.resolve(data);
 }
}
function request(address,length,timeoutMs=3200){
 if(pending)return Promise.reject(new Error("Another SysEx request is pending"));
 if(!connected())return Promise.reject(new Error("Connect Bluetooth MIDI first"));
 let size=[0,0,0,length];
 return new Promise((resolve,reject)=>{
  let timer=setTimeout(()=>{pending=null;reject(new Error("No SysEx reply from RD-2000. Try again."))},timeoutMs);
  pending={address,length,timer,resolve,reject};
  write(packet(message(0x11,address,size))).catch(e=>{
   if(pending){clearTimeout(pending.timer);pending=null;reject(e)}
  });
 });
}
async function readParameter(key){
 let values=await request(addresses[key],sizes[key]);
 switch(key){
  case "pattern":return (values[0]<<4)|values[1];
  case "tempo":return (values[0]<<8)|(values[1]<<4)|values[2];
  default:return values[0];
 }
}
function encode(key,val){
 if(!Number.isInteger(val))throw Error("Expected integer");
 switch(key){
  case "pattern":
   if(val<0||val>200)throw Error("Pattern must be between 000 and 200");
   return [(val>>4)&15,val&15];
  case "tempo":
   if(val<5||val>300)throw Error("Tempo must be between 5 and 300 BPM");
   return [(val>>8)&15,(val>>4)&15,val&15];
  case "volume":
   if(val<0||val>127)throw Error("Volume must be 0–127");return [val];
  case "output":
  case "mode":
   if(val!==0&&val!==1)throw Error("Value must be 0 or 1");
   return [val];
 }
 throw Error("Unknown rhythm parameter "+key);
}
function updateControls(){
 const inactive=busy||!hasRead||!connected()||!!tapApplying;
 // Do not disable held buttons mid-press: on iOS disabling can cancel pointer capture.
 const holdActive=!!tempoHold&&connected()&&hasRead;
 for(const id of ["tempoMinus","tempoPlus"])
  $(id).disabled=inactive&&!holdActive;
 for(const id of ["tempo","volume"])
  $(id).disabled=inactive;
 // Tap timing is local: accept taps during other short MIDI reads and queue final BPM.
 $("tapTempo").disabled=!hasRead||!connected()||!!tempoHold||!!tapApplying;
 
 
 for(const b of document.querySelectorAll("#rt-results .rt-pick"))b.disabled=inactive;
}
function setBusy(flag){busy=flag;updateControls()}
function applyRead(p){
 current={...p};hasRead=true;
 clearFeedback();
 const item=catalog.find(x=>x.number===p.pattern);
 $("selectedName").textContent=item?String(item.number).padStart(3,"0")+" · "+item.name:"Pattern "+p.pattern;
 $("selectedKit").textContent=item?item.kit:"No factory match; check keyboard";
 $("tempo").value=String(p.tempo);
 $("volume").value=String(p.volume);
 $("volumeValue").textContent=String(p.volume);
 
 
 $("readFlag").textContent="Verified from keyboard";
 updateControls();
 render();
}
async function runAction(label,job,isWrite=false){
 feedbackTarget=feedbackFor(label);
 if(busy){status("actionStatus","Another MIDI operation is still running.",false);return false}
 if(tapSession)resetTapTempo("Tap sequence canceled by another operation.");
 if(!connected()){status("actionStatus","Bluetooth is disconnected. Open Settings → Bluetooth MIDI.",false);return false}
 if(bridge&&!bridge.acquire(!isWrite)){
  status("actionStatus",bridge.hasPendingRename()?"Finish pending Program-name WRITE verification before changing rhythms.":"The MIDI connection is busy with another operation. Retry.",false);return false;
 }
 setBusy(true);
 try{status("actionStatus",label+"…");await job();return true}
 catch(e){
  if(isWrite||label==="Reading current rhythm"){hasRead=false;$("readFlag").textContent="Unverified · reopen Rhythms"}
  status("actionStatus","Operation failed: "+e.message+(isWrite?". The actual keyboard value may have changed; reopen Rhythms to verify.":""),false);
  return false;
 }
 finally{setBusy(false);if(bridge)bridge.release()}
}
function readCurrentSettings(){
 return runAction("Reading current rhythm",async()=>{
  const p={};
  for(const key of ["mode","pattern","tempo","volume"]){
   p[key]=await readParameter(key);
   await new Promise(r=>setTimeout(r,65));
  }
  if(!Number.isInteger(p.pattern)||p.pattern<0||p.pattern>200||
     !Number.isInteger(p.tempo)||p.tempo<5||p.tempo>300||
     !Number.isInteger(p.volume)||p.volume<0||p.volume>127||
     ![0,1].includes(p.mode))
   throw Error("RD-2000 returned out-of-range rhythm data. No changes were sent.");
  applyRead(p);
  status("actionStatus","Current rhythm settings verified from the RD-2000. No changes were made.",true);
 });
}
// Automatic read is performed each time Rhythms tab is activated.

// Only a lightweight, read-only five-parameter request runs on entering the tab.
// The disruptive 300-Program synchronization stays on its separate, confirmed flow.
function rhythmTabIsVisible(){
 const pane=document.getElementById("rhythmPane");
 return !!pane&&!pane.hidden;
}
async function change(key,value,label){
 feedbackTarget=key==="volume"?"volume":key==="tempo"?"tempo":"pattern";
 if(!hasRead){status("actionStatus","Reopen Rhythms to read the current keyboard settings first.",false);return false}
 if(key==="pattern"&&current.mode!==1){
  if(!confirm("RD-2000 is in SONG mode. Switch to RHYTHM mode before selecting this pattern? This modifies temporary settings only."))return false;
  if(!await change("mode",1,"Rhythm mode"))return false;
 }
 return await runAction("Updating "+label,async()=>{
  await write(packet(message(0x12,addresses[key],encode(key,value))));
  await new Promise(resolve=>setTimeout(resolve,190));
  const received=await readParameter(key);
  if(received!==value)throw Error("Readback was "+received+" rather than "+value+". Changes not confirmed.");
  current[key]=value;
  applyRead({...current});
  const displayValue=key==="pattern"?(catalog[value]?.name||value):key==="output"?(value===0?"MAIN":"SUB"):key==="mode"?(value===1?"RHYTHM":"SONG"):value;
  status("actionStatus",label+" set to "+displayValue+". Readback confirmed. Temporary memory only; WRITE on RD-2000 to save.",true);
 },true);
}
function applyTempoValue(value){
 feedbackTarget="tempo";
 if(tapSession)resetTapTempo("Tap sequence canceled: adjusting tempo directly.");
 if(!hasRead){status("actionStatus","Tap Read current settings first.",false);return}
 if(!Number.isInteger(value)||value<5||value>300){
  $("tempo").value=String(current.tempo);
  status("actionStatus","Tempo must be a whole number between 5 and 300 BPM.",false);
  return;
 }
 if(value!==current.tempo)change("tempo",value,"Tempo");
 else $("tempo").value=String(current.tempo);
}
// TEMPO LONG-PRESS. A single press changes 1 BPM immediately. Holding repeats
// every 260 ms after a short delay and accelerates by duration:
// 0–3 seconds: ±1, 3–6 seconds: ±5, 6 seconds onward: ±10 BPM per tick.
// Only one MIDI write/readback is outstanding; intermediate desired values
// are coalesced. This keeps BLE traffic bounded without dropping the final BPM.
function stopTempoRepeat(hold){
 if(hold.delayTimer!==null){clearTimeout(hold.delayTimer);hold.delayTimer=null}
 if(hold.repeatTimer!==null){clearInterval(hold.repeatTimer);hold.repeatTimer=null}
}
function endTempoHold(){
 const h=tempoHold;
 if(!h||!h.pressed)return;
 h.pressed=false;
 stopTempoRepeat(h);
 if(!h.flushing)drainTempoHold(h);
}
function finishTempoHold(h){
 if(tempoHold!==h)return;
 stopTempoRepeat(h);tempoHold=null;
 busy=false;bridge.release();
 $("tempo").value=String(current.tempo);
 $("readFlag").textContent="Verified from keyboard";
 updateControls();
 status("actionStatus","Tempo "+current.tempo+" BPM · confirmed on RD-2000.","ok");
}
function failTempoHold(h,error){
 if(tempoHold!==h)return;
 stopTempoRepeat(h);h.pressed=false;tempoHold=null;
 busy=false;bridge.release();
 hasRead=false;$("readFlag").textContent="Unverified";
 $("tempo").value=String(current.tempo);
 updateControls();
 status("actionStatus","Tempo change interrupted: "+error.message+
  ". Actual BPM may differ. Reopen Rhythms to read the keyboard before editing.","err");
}
async function drainTempoHold(h){
 if(h.flushing||tempoHold!==h)return;
 h.flushing=true;
 try{
  while(tempoHold===h&&h.target!==current.tempo){
   if(!connected())throw Error("Bluetooth disconnected");
   const next=h.target;
   await write(packet(message(0x12,addresses.tempo,encode("tempo",next))));
   await new Promise(resolve=>setTimeout(resolve,140));
   const confirmed=await readParameter("tempo");
   if(confirmed!==next)throw Error("RD-2000 returned "+confirmed+" BPM, expected "+next);
   current.tempo=confirmed;
   // Do not flicker back to stale values while the finger is still moving.
   if(h.target===confirmed)$("tempo").value=String(confirmed);
  }
 }catch(e){failTempoHold(h,e);return}
 finally{h.flushing=false}
 if(tempoHold!==h)return;
 if(h.target!==current.tempo){drainTempoHold(h);return}
 if(!h.pressed)finishTempoHold(h);
}
function tempoRepeatTick(h){
 if(tempoHold!==h||!h.pressed)return;
 const step=tempoStep(performance.now()-h.startedAt);
 const requested=Math.max(5,Math.min(300,h.target+h.direction*step));
 if(requested===h.target)return;
 h.target=requested;
 $("tempo").value=String(requested);
 $("readFlag").textContent="Adjusting…";

 drainTempoHold(h);
}
function startTempoHold(direction,event){
 feedbackTarget="tempo";
 if(event?.cancelable)event.preventDefault();
 if(!hasRead||!connected())return;
 if(tapSession)resetTapTempo("Tap sequence canceled: adjusting tempo with ±.");
 let h=tempoHold;
 if(h&&h.pressed)return;
 if(!h){
  if(busy||!bridge.acquire(false))return;
  busy=true;
  h={direction,startedAt:performance.now(),target:current.tempo,
     pressed:true,flushing:false,delayTimer:null,repeatTimer:null};
  tempoHold=h;
 }else{
  // Another quick tap while the previous MIDI readback is in flight:
  // keep the same lock, and add the step instead of losing that tap.
  h.direction=direction;h.startedAt=performance.now();h.pressed=true;
 }
 updateControls();
 tempoRepeatTick(h); // instant ±1 for a simple tap
 h.delayTimer=setTimeout(()=>{
  h.delayTimer=null;
  if(tempoHold!==h||!h.pressed)return;
  h.repeatTimer=setInterval(()=>tempoRepeatTick(h),TEMPO_REPEAT_MS);
 },TEMPO_REPEAT_DELAY);
}
function bindTempoButton(id,direction){
 const button=$(id);
 button.addEventListener("pointerdown",event=>{
  if(event.isPrimary===false||event.button>0)return;
  if(event.cancelable)event.preventDefault();
  try{button.setPointerCapture?.(event.pointerId)}catch(e){}
  startTempoHold(direction,event);
 });
 button.addEventListener("pointerup",event=>{
  if(event.cancelable)event.preventDefault();
  endTempoHold();
  try{if(button.hasPointerCapture?.(event.pointerId))
    button.releasePointerCapture(event.pointerId)}catch(e){}
 });
 button.addEventListener("pointercancel",endTempoHold);
 button.addEventListener("lostpointercapture",endTempoHold);
 button.addEventListener("pointermove",event=>{
  if(tempoHold?.pressed&&event.cancelable)event.preventDefault();
 });
 button.addEventListener("touchmove",event=>{
  if(tempoHold?.pressed&&event.cancelable)event.preventDefault();
 },{passive:false});
 button.addEventListener("contextmenu",event=>event.preventDefault());
 button.addEventListener("gesturestart",event=>event.preventDefault());
 // Click generated after pointerdown must not add another BPM. Keyboard
 // activation (Enter/Space, detail===0) still performs a one-step adjustment.
 button.addEventListener("click",event=>{
  if(event.detail!==0)return;
  startTempoHold(direction,event);
  endTempoHold();
 });
 // Fallback for older Bluefy engines that lack Pointer Events.
 if(typeof window.PointerEvent==="undefined"){
  button.addEventListener("touchstart",event=>{
   if(event.cancelable)event.preventDefault();
   startTempoHold(direction,event);
  },{passive:false});
  button.addEventListener("touchend",event=>{
   if(event.cancelable)event.preventDefault();endTempoHold();
  },{passive:false});
  button.addEventListener("touchcancel",endTempoHold);
  button.addEventListener("mousedown",event=>{
   if(event.button===0)startTempoHold(direction,event);
  });
  window.addEventListener("mouseup",endTempoHold);
 }
}
bindTempoButton("tempoMinus",-1);
bindTempoButton("tempoPlus",1);

// TAP TEMPO. All taps are local until the user pauses: calculate a robust
// recent-beat estimate, send one DT1 tempo update, then RQ1-verify it.
// This must never stream MIDI at the speed of physical tapping.
function resetTapTempo(message){
 if(tapSession?.timer!==null&&tapSession?.timer!==undefined)clearTimeout(tapSession.timer);
 tapSession=null;
 $("tapTempo").textContent="TAP TEMPO";
 if(message&&(/Tap 3|Tap at least|not sent|disconnected/i).test(message))status("tap",message,false);
 else status("tap","",true);
 updateControls();
}
function estimateTapTempo(times){
 const intervals=[];
 for(let i=1;i<times.length;i++)intervals.push(times[i]-times[i-1]);
 const recent=intervals.slice(-5).sort((a,b)=>a-b);
 const stable=recent.length>=4?recent.slice(1,-1):recent;
 const average=stable.reduce((a,b)=>a+b,0)/stable.length;
 return {
  bpm:Math.max(5,Math.min(300,Math.round(60000/average))),
  interval:average
 };
}
// Serializes one final tempo update with the shared BLE lease; no MIDI per tap.
// Readback is retried on slow or missing responses, then an idempotent resend.
async function applyTapTempoBpm(bpm,task){
 feedbackTarget="tap";
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const deadline=performance.now()+4500;
 let leased=false;
 try{
  while(!leased){
   if(task.canceled||!rhythmTabIsVisible())throw Error("Tap tempo canceled when leaving Rhythms");
   if(!connected())throw Error("MD-BT01 disconnected");
   if(bridge.hasPendingRename?.())throw Error("Complete the pending Program rename first");
   if(!busy&&bridge.acquire(false)){leased=true;break}
   if(performance.now()>=deadline)throw Error("Bluetooth is busy; could not apply tap tempo");
   $("tapTempo").textContent="WAITING · "+bpm+" BPM";
   await sleep(120);
  }
  setBusy(true);
  let errors=[];
  for(let attempt=0;attempt<2;attempt++){
   if(task.canceled||!rhythmTabIsVisible()||!connected())throw Error("Bluetooth connection or Rhythms view changed");
   $("tapTempo").textContent="APPLYING · "+bpm+" BPM"+(attempt?" ↻":"");
   try{
    await write(packet(message(0x12,addresses.tempo,encode("tempo",bpm))));
    await sleep(190);
    for(let readAttempt=0;readAttempt<2;readAttempt++){
     if(task.canceled||!connected())throw Error("Tap tempo canceled or Bluetooth disconnected");
     try{
      const verified=await readParameter("tempo");
      if(verified===bpm){
       current.tempo=bpm;
       applyRead({...current});
       status("actionStatus","Tap tempo "+bpm+" BPM · confirmed on RD-2000.",true);
       return true;
      }
      errors.push("Readback "+verified+" BPM instead of "+bpm);
     }catch(error){errors.push(error.message)}
     if(readAttempt===0)await sleep(240);
    }
   }catch(error){errors.push(error.message)}
   if(attempt===0)await sleep(300);
  }
  throw Error(errors.slice(-2).join("; ")||"Readback did not confirm the tempo");
 }catch(error){
  hasRead=false;
  $("readFlag").textContent="Tempo unverified";
  status("actionStatus","Tap Tempo "+bpm+" BPM not confirmed: "+error.message+". Reopen Rhythms to reread the instrument.",false);
  return false;
 }finally{
  if(leased){bridge.release();setBusy(false)}
 }
}
async function commitTapTempo(session){
 feedbackTarget="tap";
 if(tapSession!==session)return;
 if(session.timer!==null)clearTimeout(session.timer);
 if(session.times.length<3){resetTapTempo("Tap at least 3 beats to set tempo.");return}
 const {bpm}=estimateTapTempo(session.times);
 tapSession=null;
 if(!rhythmTabIsVisible()||!connected()||!hasRead){
  resetTapTempo("Tap Tempo not sent: check Bluetooth and reopen Rhythms.");
  return;
 }
 const task={canceled:false};
 tapApplying=task;
 $("tapTempo").textContent="SENDING "+bpm+" BPM…";
 status("tap","",true);
 updateControls();
 const verified=await applyTapTempoBpm(bpm,task);
 if(tapApplying===task)tapApplying=null;
 $("tapTempo").textContent="TAP TEMPO";
 if(verified)status("tap","",true);
 else status("tap","Tempo not confirmed. Reopen Rhythms to reread the keyboard.",false);
 updateControls();
}
function tapAt(time){
 feedbackTarget="tap";
 if(tapApplying){
  status("tap","Finish the previous tempo update before tapping again.",false);
  return;
 }
 if(!hasRead||!connected()||tempoHold||!rhythmTabIsVisible())return;
 if(!Number.isFinite(time))return;
 if(!tapSession)status("tap","",true);
 let session=tapSession,previous=session?.times[session.times.length-1];
 const interval=previous===undefined?null:time-previous;
 if(interval!==null&&interval<TAP_MIN_INTERVAL_MS){
  // Ignore duplicate touch/click events without cancelling the commit timer.
  return;
 }
 if(session?.timer!==null&&session?.timer!==undefined)clearTimeout(session.timer);
 if(!session||interval>TAP_MAX_GAP_MS){
  session={times:[],timer:null};
  tapSession=session;
 }
 session.times.push(time);
 if(session.times.length>7)session.times.shift();
 if(session.times.length===1){
  $("tapTempo").textContent="TAP AGAIN";
  $("tapTempo").textContent="TAP 2 MORE";
  session.timer=setTimeout(()=>{
   if(tapSession===session)resetTapTempo("Tap 3 or more steady beats to set tempo.");
  },4200);
  return;
 }
 const {bpm,interval:beatInterval}=estimateTapTempo(session.times);
 $("tapTempo").textContent="TAP TEMPO · "+bpm+" BPM";
 if(session.times.length<3){
  $("tapTempo").textContent="TAP ONCE MORE · "+bpm;
  session.timer=setTimeout(()=>{
   if(tapSession===session)resetTapTempo("Tap 3 or more steady beats to set tempo.");
  },4200);
  return;
 }

 // Wait long enough for one more beat at the measured tempo before deciding
 // that tapping stopped. A minimum pause keeps fast tapping comfortable.
 const timeout=Math.max(1200,Math.min(3800,Math.round(beatInterval*1.85)));
 session.timer=setTimeout(()=>commitTapTempo(session),timeout);
}
const tapButton=$("tapTempo");
tapButton.addEventListener("pointerdown",event=>{
 if(event.isPrimary===false||event.button>0)return;
 if(event.cancelable)event.preventDefault();
 try{tapButton.setPointerCapture?.(event.pointerId)}catch(e){}
 tapAt(performance.now());
});
tapButton.addEventListener("pointerup",event=>{
 if(event.cancelable)event.preventDefault();
 try{if(tapButton.hasPointerCapture?.(event.pointerId))
  tapButton.releasePointerCapture(event.pointerId)}catch(e){}
});
tapButton.addEventListener("pointermove",event=>{
 if(event.cancelable)event.preventDefault();
});
tapButton.addEventListener("touchmove",event=>{
 if(event.cancelable)event.preventDefault();
},{passive:false});
tapButton.addEventListener("contextmenu",event=>event.preventDefault());
tapButton.addEventListener("gesturestart",event=>event.preventDefault());
tapButton.addEventListener("click",event=>{
 // Keyboard Enter/Space generates detail=0. Do not count the touch/mouse
 // click again after pointerdown.
 if(event.detail===0)tapAt(performance.now());
});
if(typeof window.PointerEvent==="undefined"){
 let lastTouch=-Infinity;
 tapButton.addEventListener("touchstart",event=>{
  if(event.cancelable)event.preventDefault();
  lastTouch=performance.now();tapAt(lastTouch);
 },{passive:false});
 tapButton.addEventListener("touchend",event=>{
  if(event.cancelable)event.preventDefault();
 },{passive:false});
 tapButton.addEventListener("mousedown",event=>{
  const time=performance.now();
  if(event.button===0&&time-lastTouch>700)tapAt(time);
 });
}
$("tempo").onchange=()=>{if(!busy)applyTempoValue(Number($("tempo").value))};
$("tempo").onkeydown=event=>{
 if(event.key==="Enter"){event.preventDefault();$("tempo").blur()}
};
$("volume").oninput=()=>{$("volumeValue").textContent=$("volume").value+"…"};
$("volume").onchange=()=>{
 if(busy||!hasRead)return;
 const value=Number($("volume").value);
 if(value!==current.volume)change("volume",value,"Rhythm volume");
 else $("volumeValue").textContent=String(current.volume);
};
function getFavorites(){try{let v=JSON.parse(localStorage.getItem(FAV_KEY)||"[]");return Array.isArray(v)?new Set(v.filter(n=>Number.isInteger(n)&&n>=0&&n<=200)):new Set()}catch(e){return new Set()}}
function saveFavorites(){feedbackTarget="library";try{localStorage.setItem(FAV_KEY,JSON.stringify([...favorites].sort((a,b)=>a-b)));status("library","",true)}catch(e){status("library","Could not save rhythm favorites in Bluefy.",false)}}
const styles=[...new Set(catalog.map(r=>r.group))];
const expanded=new Set();
function patternRow(r,showStyle){
  let item=document.createElement("div");item.className="rt-rhythm"+(hasRead&&current.pattern===r.number?" selected":"");
  let button=document.createElement("button");button.type="button";button.className="rt-pick";button.disabled=busy||!hasRead||!connected()||!!tapApplying;
  button.setAttribute("aria-label","Select rhythm "+r.number+" "+r.name);
  let num=document.createElement("span");num.className="rt-number";num.textContent=String(r.number).padStart(3,"0");
  let inf=document.createElement("span");inf.className="rt-info";
  let name=document.createElement("span");name.className="rt-name";name.textContent=r.name;
  let kit=document.createElement("span");kit.className="rt-kit";kit.textContent=showStyle?r.kit+" · "+r.group:r.kit;
  inf.appendChild(name);inf.appendChild(kit);button.appendChild(num);button.appendChild(inf);
  if(hasRead&&current.pattern===r.number){let mark=document.createElement("span");mark.textContent="✓";mark.className="rt-selected";button.appendChild(mark)}
  button.onclick=()=>change("pattern",r.number,"Pattern");
  let star=document.createElement("button");star.className="rt-star";star.type="button";star.textContent=favorites.has(r.number)?"★":"☆";
  star.setAttribute("aria-pressed",String(favorites.has(r.number)));
  star.setAttribute("aria-label","Favorite "+r.name);star.onclick=()=>{
   if(favorites.has(r.number))favorites.delete(r.number);else favorites.add(r.number);
   saveFavorites();render();
  };
  item.appendChild(button);item.appendChild(star);return item;
}
function patternList(items,showStyle){
 const list=document.createElement("div");
 list.className="so-list";
 for(const item of items)list.appendChild(patternRow(item,showStyle));
 return list;
}
function render(){
 const search=$("search").value.trim().toLowerCase(),cat=$("category").value,kit=$("kit").value;
 const fav=$("favoritesOnly").getAttribute("aria-pressed")==="true";
 const items=catalog.filter(r=>(!fav||favorites.has(r.number))&&(!cat||r.group===cat)&&(!kit||r.kit===kit)&&
  (!search||[r.name,r.kit,r.group,String(r.number).padStart(3,"0")].some(s=>s.toLowerCase().includes(search))));
 $("count").textContent=items.length+" of "+catalog.length+" patterns";
 const container=$("results");
 container.textContent="";
 if(!items.length){
  const p=document.createElement("p");p.className="sub";
  p.textContent=fav&&!favorites.size?"Tap a star beside a rhythm to save a favorite.":"No rhythms match these filters.";
  container.appendChild(p);return;
 }
 if(search){container.appendChild(patternList(items,true));return}
 for(const style of styles){
  const matches=items.filter(r=>r.group===style);
  if(!matches.length)continue;
  const group=document.createElement("details"),title=document.createElement("summary");
  group.className="so-category";
  title.textContent=style;
  const count=document.createElement("span");count.textContent=matches.length;
  title.appendChild(count);group.appendChild(title);
  group.open=expanded.has(style);
  if(group.open)group.appendChild(patternList(matches,false));
  group.ontoggle=()=>{
   if(!group.isConnected)return;
   if(group.open){
    expanded.add(style);
    if(group.childElementCount===1)group.appendChild(patternList(matches,false));
   }else expanded.delete(style);
  };
  container.appendChild(group);
 }
}
$("search").oninput=render;
$("favoritesOnly").onclick=()=>{
 const button=$("favoritesOnly"),active=button.getAttribute("aria-pressed")!=="true";
 button.setAttribute("aria-pressed",String(active));button.textContent=active?"★":"☆";render();
};
$("category").onchange=()=>{
 if($("category").value)expanded.add($("category").value);
 render();
};
$("kit").onchange=render;
$("clear").onclick=()=>{$("search").value="";render();$("search").focus()};
for(const style of styles)$("category").add(new Option(style,style));
for(const kit of [...new Set(catalog.map(r=>r.kit))].sort())$("kit").add(new Option(kit,kit));
favorites=getFavorites();render();updateControls();
if(!catalog.length)status("library","The rhythm catalog failed to load. Reload the Controller.",false);
try{wantsReconnect=localStorage.getItem(BT_AUTO_KEY)!=="false"}catch(e){}
let activationSerial=0,retryTimer=null,wasConnected=connected();
function activate(){
 feedbackTarget="pattern";
 if(tapSession)resetTapTempo();
 activationSerial++;
 const generation=activationSerial;
 if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null}
 if(!rhythmTabIsVisible())return;
 if(!connected()){
  hasRead=false;$("readFlag").textContent="Offline";
  if(window.RDNative)status("actionStatus","",true);
  else status("actionStatus","",false);
  updateControls();return;
 }
 if(busy)return;
 $("readFlag").textContent="Reading…";
 readCurrentSettings().then(()=>{
  if(hasRead||generation!==activationSerial||!rhythmTabIsVisible()||!connected())return;
  // Retry only once after a transient Bluetooth read timeout.
  retryTimer=setTimeout(()=>{
   retryTimer=null;
   if(generation===activationSerial&&!busy&&connected()&&rhythmTabIsVisible())readCurrentSettings();
  },700);
 });
}
if(bridge){
 bridge.subscribe(notify);
 bridge.subscribeConnection(on=>{
  const recovered=on&&!wasConnected;wasConnected=on;
  if(!on){
   if(tapSession)resetTapTempo("Bluetooth disconnected; tap tempo was not sent.");
    if(tapApplying)tapApplying.canceled=true;
   hasRead=false;$("readFlag").textContent="Offline";updateControls()
  }
  if(recovered&&rhythmTabIsVisible())activate();
 });
}else status("actionStatus","Shared Bluetooth transport unavailable; reload Controller.",false);
window.RD2000RhythmsAPI=Object.freeze({
 activate,
 async preparePattern(number,bpm){
  if(!catalog.some(r=>r.number===number)||!Number.isInteger(bpm)||bpm<5||bpm>300)return false;
  if(!await readCurrentSettings())return false;
  if(!await change("pattern",number,"Pattern"))return false;
  return await change("tempo",bpm,"Tempo");
 },
 deactivate:function(){
  if(tapSession)resetTapTempo("Tap sequence canceled on leaving Rhythms.");
  if(tapApplying)tapApplying.canceled=true;
 }
});
})();
