import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {make,step,shift,pedalLevel,setPedal,profiles,switchProfile} from './model.js';
assert.equal(pedalLevel(25,0,100),.25);assert.equal(pedalLevel(75,0,100),.75);assert.equal(pedalLevel(-10,0,100),0);assert.equal(pedalLevel(150,0,100),1);
for(const profile of [0,1]){
 const test=make(profile);test.running=true;
 for(const throttle of [.15,.25,.5,.75,1]){
  setPedal(test,'throttle',throttle);setPedal(test,'brake',0);
  for(let i=0;i<200;i++)step(test,.02);
  const expected=profiles[profile].idle+(6800-profiles[profile].idle)*throttle;
  assert(Math.abs(test.rpm-expected)<1);
  const rpm=test.rpm;for(let i=0;i<200;i++)step(test,.02);
  assert(Math.abs(test.rpm-rpm)<1&&test.throttle===throttle);
 }
 setPedal(test,'throttle',.8);let previous=Infinity;
 for(const brake of [0,.25,.5,.75,1]){
  setPedal(test,'brake',brake);for(let i=0;i<200;i++)step(test,.02);
  assert(test.rpm<previous);previous=test.rpm;
 }
 setPedal(test,'throttle',0);setPedal(test,'brake',0);
 for(let i=0;i<200;i++)step(test,.02);assert(Math.abs(test.rpm-profiles[profile].idle)<1);

 const b=make(profile);b.running=true;b.neutral=true;b.throttle=.8;
 for(let i=0;i<100;i++)step(b,.02);
 assert(b.rpm>5000&&b.rpm<6000);assert.equal(b.speed,0);
 b.neutral=false;b.throttle=1;
 for(let i=0;i<800;i++)step(b,.02);
 assert(b.speed>15);assert(b.gear>1);
 b.automatic=false;b.shiftTimer=0;const before=b.gear;assert(shift(b,1)||b.gear===before);
 b.brake=1;const speed=b.speed;for(let i=0;i<80;i++)step(b,.02);
 assert(b.speed<speed&&b.load<.01);
}
const beforeSwitch=make(0,false,false);beforeSwitch.running=true;beforeSwitch.throttle=.75;beforeSwitch.brake=.25;beforeSwitch.speed=16;beforeSwitch.gear=4;beforeSwitch.rpm=4000;
const afterSwitch=switchProfile(beforeSwitch,1);
assert.equal(afterSwitch.profile,1);assert.equal(afterSwitch.running,true);assert.equal(afterSwitch.neutral,false);assert.equal(afterSwitch.automatic,false);
assert.equal(afterSwitch.throttle,0);assert.equal(afterSwitch.brake,0);assert.equal(afterSwitch.speed,0);assert.equal(afterSwitch.gear,1);assert.equal(afterSwitch.rpm,0);
assert.equal(switchProfile(afterSwitch,1),afterSwitch);
assert.equal(switchProfile(make(0),1).running,false);
let Processor;
vm.runInNewContext(readFileSync(new URL('./engine-worklet.js',import.meta.url),'utf8'),{AudioWorkletProcessor:class{constructor(){this.port={};}},sampleRate:48000,registerProcessor:(_,p)=>Processor=p});
const dsp=new Processor();dsp.port.onmessage({data:{rpm:3200,load:.8,gain:.18,overrun:0,profile:0}});
const samples=new Float32Array(48000);assert(dsp.process([],[[samples]]));
assert(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=.181));assert(samples.some(x=>Math.abs(x)>.01));
dsp.port.onmessage({data:{rpm:0,load:0,gain:0,overrun:0,profile:0}});dsp.process([],[[samples]]);assert(Math.abs(samples.at(-1))<.00001);
console.log('Both profiles, neutral rev, acceleration, braking, shifting, audio and fade passed');
// Continuous sweep, different render rates, split blocks and mid-sweep profile changes.
for(const sr of [32000,44100,48000,96000,192000]){
 let Sound;
 vm.runInNewContext(readFileSync(new URL('./engine-worklet.js',import.meta.url),'utf8'),
  {AudioWorkletProcessor:class{constructor(){this.port={};}},sampleRate:sr,registerProcessor:(_,p)=>Sound=p});
 const a=new Sound(),b=new Sound(),large=new Float32Array(256);
 for(let block=0;block<180;block++){
   const data={rpm:700+block*35,load:.9,gain:.18,profile:block>=90?1:0,overrun:0};
   for(const d of [a,b])d.port.onmessage({data});
   a.process([],[[large]]);
   const split=new Float32Array(256);
   for(let i=0;i<256;i+=128)b.process([],[[split.subarray(i,i+128)]]);
   assert.deepEqual(large,split);
   assert(large.every(x=>Number.isFinite(x)&&Math.abs(x)<=.181));
   assert(a.phase>=0&&a.phase<1);
 }
}
console.log('Continuous DSP and render-block invariance passed at 5 sample rates');
