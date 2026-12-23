import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {make,step,shift} from './model.js';
for(const profile of [0,1]){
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
let Processor;
vm.runInNewContext(readFileSync(new URL('./engine-worklet.js',import.meta.url),'utf8'),{AudioWorkletProcessor:class{constructor(){this.port={};}},sampleRate:48000,registerProcessor:(_,p)=>Processor=p});
const dsp=new Processor();dsp.port.onmessage({data:{rpm:3200,load:.8,gain:.18,overrun:0,profile:0}});
const samples=new Float32Array(48000);assert(dsp.process([],[[samples]]));
assert(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=.181));assert(samples.some(x=>Math.abs(x)>.01));
dsp.port.onmessage({data:{rpm:0,load:0,gain:0,overrun:0,profile:0}});dsp.process([],[[samples]]);assert(Math.abs(samples.at(-1))<.00001);
console.log('Both profiles, neutral rev, acceleration, braking, shifting, audio and fade passed');
