// BLE MIDI timestamp-low bytes can themselves equal Start, Stop or Clock.
// Every real-time status has a preceding timestamp, even within SysEx.
(function(root){
"use strict";
function read(view,receive){
 if(view.byteLength<3||(view.getUint8(0)&192)!==128)return;
 for(let i=1;i+1<view.byteLength;i++){
  if(view.getUint8(i)<128)continue;
  const status=view.getUint8(++i);
  if([248,250,251,252].includes(status))receive(status);
 }
}
function follow({seq,bpm,loop,send,started,finish}){
 const step=60000/bpm/24,period=Math.round(seq.end/step);
 let pulse=-1,index=0,armed=true,done=false,timer,last;
 function cancel(){done=true;clearTimeout(timer)}
 function end(msg){if(!done){cancel();finish(msg)}}
 function watch(ms,msg){
  clearTimeout(timer);
  timer=setTimeout(()=>end(msg),ms);
 }
 watch(30000,"No MIDI Start. Check Rhythm sync test in Settings.");
 function receive(status){
  if(done)return;
  if(status===252)return end();
  if(status===251)return end("Use Stop/Reset on the piano, then follow from the beginning.");
  if(status===250){
   if(!armed)return end("Piano restarted. Tap Follow piano again.");
   armed=false;
   last=performance.now();
   watch(750,"No MIDI clock. Check Clock Out on the RD-2000.");
   return;
  }
  if(armed||status!==248)return;
  const now=performance.now();
  if(now-last>350)return end("MIDI clock interrupted. Playback stopped.");
  last=now;
  watch(350,"MIDI clock lost. Playback stopped.");
  if(++pulse===0)started();
  if(pulse===period){
   if(!loop())return end();
   // Release tails at the bar boundary before retriggering beat one.
   while(index<seq.events.length){
    const e=seq.events[index++];
    if(!e.on)send(e);
   }
   pulse=index=0;
  }
  while(index<seq.events.length&&Math.round(seq.events[index].at/step)<=pulse){
   send(seq.events[index++]);
  }
 }
 return {receive,cancel};
}
root.RDClock={read,follow};
})(typeof window==="undefined"?module.exports:window);
