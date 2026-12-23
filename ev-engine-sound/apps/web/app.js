import {make,step,shift,profiles,pedalLevel,setPedal,switchProfile} from './model.js';
const $=id=>document.getElementById(id);
let b=make(),ctx=null,node=null,starting=false,epoch=0,last=performance.now();
const held=new Map(),keys=['throttle','brake'];
function send(){if(node)node.port.postMessage({rpm:b.rpm,load:b.load,gain:b.running?Number($('volume').value)/100*.18:0,overrun:b.overrun,profile:b.profile});}
function paint(){
 const running=b.running;
 $('status').classList.toggle('running',running);$('status').lastElementChild.textContent=running?'Engine running':starting?'Starting…':'Engine off';
 $('power').classList.toggle('on',running);$('power').innerHTML=running?'<span class="power-icon">⏻</span> Stop engine':'<span class="power-icon">⏻</span> Start engine';
 $('power').disabled=starting;$('profile').disabled=starting;
 $('rpm').textContent=Math.round(b.rpm).toLocaleString('en-US');$('dial').style.setProperty('--sweep',Math.min(270,b.rpm/7000*270)+'deg');$('dial').style.setProperty('--accent',b.rpm>6300?'#ff8277':'#baf566');
 $('speed').textContent=Math.round(b.speed*2.236936);$('gear').textContent=b.neutral?'N':b.gear;$('gear-mode').textContent=b.neutral?'Sound test':b.automatic?'Automatic':'Manual';
 $('load').textContent=Math.round(b.load*100)+'%';$('loadbar').style.width=Math.round(b.load*100)+'%';
 for(const k of keys){const v=Math.round(b[k]*100);$(k).value=v;$(k+'-val').textContent=v+'%';$(k).disabled=!running;$(k+'-surface').style.setProperty('--amount',v+'%');$(k+'-surface').classList.toggle('active',running&&v>0);}
 $('drive').setAttribute('aria-pressed',!b.neutral);$('neutral').setAttribute('aria-pressed',b.neutral);$('auto').setAttribute('aria-pressed',b.automatic);$('manual').setAttribute('aria-pressed',!b.automatic);
 $('auto').disabled=$('manual').disabled=b.neutral;
 $('up').disabled=!running||b.neutral||b.automatic||b.gear>=profiles[b.profile].ratios.length||b.shiftTimer>0;
 $('down').disabled=!running||b.neutral||b.automatic||b.gear<=1||b.shiftTimer>0;
 $('release').disabled=!running;
 $('mode-note').textContent=b.neutral?'Sound test: fixed pedal position settles at a steady RPM. Brake reduces the simulated load.':'Drive: RPM responds to speed, gear and pedal pressure. Steady throttle can accelerate the car.';
}
function release(){held.clear();b.throttle=b.brake=0;paint();send();}
function stop(){epoch++;starting=false;held.clear();b=make(b.profile,b.automatic,b.neutral);send();paint();$('audio-status').textContent='Engine off. Start again to hear the preview.';const old=ctx;ctx=null;node=null;if(old)setTimeout(()=>old.close().catch(()=>{}),120);}
async function start(){
 if(starting||b.running)return;const token=++epoch;starting=true;paint();let next;
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio is not available');next=new C({latencyHint:'interactive'});await next.resume();await next.audioWorklet.addModule('./engine-worklet.js');if(token!==epoch){await next.close();return;}const worklet=new AudioWorkletNode(next,'engine-preview',{outputChannelCount:[1]});worklet.connect(next.destination);ctx=next;node=worklet;b=make(b.profile,b.automatic,b.neutral);b.running=true;last=performance.now();starting=false;$('audio-status').textContent='Live synthetic V8 · audio follows RPM and load.';next.onstatechange=()=>{if(ctx===next&&next.state!=='running')stop();};paint();send();}
 catch(e){if(next)await next.close().catch(()=>{});if(token!==epoch)return;starting=false;paint();$('audio-status').textContent='Audio could not start. Open this page in a current browser and try again.';console.warn(e);}
}
$('power').onclick=()=>b.running?stop():start();
$('profile').onchange=()=>{const next=Number($('profile').value);if(starting||next===b.profile)return;held.clear();b=switchProfile(b,next);paint();send();};
function changeMode(neutral){if(b.neutral===neutral)return;release();b.neutral=neutral;b.speed=0;b.gear=1;b.shiftTimer=0;paint();}
$('drive').onclick=()=>changeMode(false);$('neutral').onclick=()=>changeMode(true);
$('auto').onclick=()=>{b.automatic=true;paint();};$('manual').onclick=()=>{b.automatic=false;paint();};$('up').onclick=()=>{shift(b,1);paint();};$('down').onclick=()=>{shift(b,-1);paint();};
$('release').onclick=release;$('latch').onchange=release;
$('volume').oninput=()=>{$('volume-val').textContent=$('volume').value+'%';send();};
function apply(k,level){setPedal(b,k,level);paint();send();}
function finish(k,source,force=false){if(held.get(k)!==source)return;held.delete(k);if(force||!$('latch').checked)apply(k,0);}
for(const k of keys){
 const el=$(k);
 function point(e){const r=el.getBoundingClientRect();apply(k,pedalLevel(e.clientY,r.top,r.height));}
 el.addEventListener('pointerdown',e=>{if(!b.running||e.button!==0||held.has(k))return;e.preventDefault();el.focus({preventScroll:true});held.set(k,e.pointerId);el.setPointerCapture(e.pointerId);point(e);});
 el.addEventListener('pointermove',e=>{if(held.get(k)===e.pointerId)point(e);});
 el.addEventListener('pointerup',e=>{if(held.get(k)===e.pointerId){point(e);finish(k,e.pointerId);}});
 for(const event of ['pointercancel','lostpointercapture'])el.addEventListener(event,e=>finish(k,e.pointerId,true));
 // Keyboard/assistive technology uses the real native range in 1% steps.
 el.oninput=()=>{if(b.running)apply(k,Number(el.value)/100);};
 el.addEventListener('keyup',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.key)&&!$('latch').checked)apply(k,0);});
}
const keyMap={w:'throttle',s:'brake'};
window.addEventListener('keydown',e=>{if(!b.running||['SELECT','TEXTAREA'].includes(e.target.tagName)||(e.target.tagName==='INPUT'&&!['range','checkbox'].includes(e.target.type)))return;const k=e.key.toLowerCase(),pedal=keyMap[k];if(pedal){e.preventDefault();if(!held.has(pedal)){held.set(pedal,k);apply(pedal,1);}}else if(!e.repeat&&!b.automatic&&['q','e'].includes(k)){shift(b,k==='q'?-1:1);paint();}});
window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();if(keyMap[k])finish(keyMap[k],k,true);});
window.addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',stop);
function tick(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(b.running){step(b,dt);paint();send();}requestAnimationFrame(tick);}paint();requestAnimationFrame(tick);
