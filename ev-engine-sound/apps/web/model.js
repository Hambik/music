// Browser-only simulation. Live CAN input must remain independent of this model.
export const profiles=[{idle:740,ratios:[3.08,2.19,1.63,1.29,1.03,.84,.69],final:3.88,radius:.352,shift:.15},{idle:670,ratios:[5.35,3.24,2.25,1.64,1.21,1,.87,.72,.60],final:3.1,radius:.357,shift:.24}];
export const clamp=(n,a,b)=>Number.isFinite(n)?Math.max(a,Math.min(n,b)):a;
// The exact pressed level is spatial, not dependent on duration.
export function pedalLevel(y,top,height){return height>0?Math.round(100*clamp((y-top)/height,0,1))/100:0;}
export function make(profile=0,automatic=true,neutral=true){return {profile:profile===1?1:0,automatic,running:false,neutral,gear:1,rpm:0,speed:0,throttle:0,brake:0,load:0,overrun:0,shiftTimer:0};}
// Switching a virtual engine resets controls, speed, gear and audio target,
 // while retaining the running state and selected driving/transmission mode.
export function switchProfile(b,profile){const next=profile===1?1:0;if(next===b.profile)return b;const result=make(next,b.automatic,b.neutral);result.running=b.running;return result;}
export function setPedal(b,key,level){if(key!=='throttle'&&key!=='brake')return;b[key]=b.running?clamp(level,0,1):0;}
const coupled=(b,g)=>{const p=profiles[b.profile];return b.speed*60/(2*Math.PI*p.radius)*p.ratios[g-1]*p.final;};
export function shift(b,d){const p=profiles[b.profile],n=b.gear+d;if(!b.running||b.neutral||b.shiftTimer>0||![-1,1].includes(d)||n<1||n>p.ratios.length||coupled(b,n)>6900)return false;b.gear=n;b.shiftTimer=p.shift;return true;}
export function step(b,dt){
 if(!b.running)return;dt=clamp(dt,0,.05);if(!dt)return;
 const p=profiles[b.profile];b.throttle=clamp(b.throttle,0,1);b.brake=clamp(b.brake,0,1);b.shiftTimer=Math.max(0,b.shiftTimer-dt);
 // Continuous virtual brake priority; no digital brake threshold.
 const effective=b.throttle*(1-b.brake);
 if(b.neutral){
  // Stationary sound calibration, not a physical neutral/brake coupling.
  b.speed=0;b.shiftTimer=0;
  const target=p.idle+(6800-p.idle)*effective;
  b.rpm+=(target-b.rpm)*(1-Math.exp(-dt/.18));
  b.load+=(effective-b.load)*(1-Math.exp(-dt/.09));
  b.overrun+=(0-b.overrun)*(1-Math.exp(-dt/.18));return;
 }
 let load=effective;if(b.shiftTimer>0)load*=.18;
 let force=6.4*effective*p.ratios[b.gear-1]/p.ratios[0];if(b.shiftTimer>0)force*=.15;
 b.speed=clamp(b.speed+(force-.15-.004*b.speed*b.speed-9*b.brake)*dt,0,80);
 let linked=coupled(b,b.gear);
 if(b.automatic&&b.shiftTimer===0){if(linked>2500+4000*effective&&b.gear<p.ratios.length)shift(b,1);else if(b.gear>1&&linked<1300+500*effective&&coupled(b,b.gear-1)<2400+1800*effective)shift(b,-1);}
 linked=coupled(b,b.gear);
 const target=clamp(Math.max(p.idle+900*effective,linked),p.idle,7000);
 b.rpm+=(target-b.rpm)*(1-Math.exp(-dt/(b.shiftTimer>0?.07:.14)));b.load+=(load-b.load)*(1-Math.exp(-dt/.09));
 const over=effective<.04&&b.speed>3&&b.rpm>1600?1:0;b.overrun+=(over-b.overrun)*(1-Math.exp(-dt/.18));
}
