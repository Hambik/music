const test=require('node:test');
const assert=require('node:assert/strict');
const {read,follow}=require('../../midi-clock.js').RDClock;
test('timestamps, active sensing and SysEx data never trigger transport',()=>{
 const seen=[];
 for(const bytes of [[128,250,144,60,99,252,254],[128,248,240,1,2,250,247],
 [128,248,250,252,248,248,248,130,252],[128,250],[255,128,250]]){
  read(new DataView(Uint8Array.from(bytes).buffer),v=>seen.push(v));
 }
 assert.deepEqual(seen,[250,248,248,252]);
});
function player(loop=false){
 const log=[];
 const p=follow({seq:{end:1000,events:[{at:0,on:true},{at:500,on:false}]},
  bpm:120,loop:()=>loop,started:()=>log.push("start"),
  send:e=>log.push(e.on?"on":"off"),finish:msg=>log.push(msg||"end")});
 return {...p,log,ticks(n){while(n--)p.receive(248)}};
}
test('free-running clock is ignored until Start, then beat 2 is exactly 24 pulses later',()=>{
 const p=player();
 p.ticks(100);p.receive(250);assert.deepEqual(p.log,[]);
 p.ticks(24);assert.deepEqual(p.log,['start','on']);
 p.ticks(1);assert.deepEqual(p.log,['start','on','off']);
 p.ticks(24);assert.equal(p.log.at(-1),'end');
});
test('wrap precisely on the loop boundary and disarm on stop',()=>{
 const p=player(true);
 p.receive(250);p.ticks(49);p.receive(252);p.receive(250);p.ticks(2);
 assert.deepEqual(p.log,['start','on','off','on','end']);
});
test('continue, duplicate start and cancel do not cause a restart',()=>{
 for(const status of [251,250]){
  const p=player();p.receive(250);p.receive(status);p.ticks(1);
  assert.equal(p.log.length,1);assert.match(p.log[0],/beginning|restarted/);
 }
 const p=player();p.cancel();p.receive(250);p.ticks(2);assert.deepEqual(p.log,[]);
});
test('clock loss disarms even if pulses resume',async()=>{
 const p=player();p.receive(250);p.ticks(1);
 await new Promise(resolve=>setTimeout(resolve,420));
 p.ticks(30);assert.equal(p.log.length,3);assert.match(p.log[2],/clock lost/);
});
