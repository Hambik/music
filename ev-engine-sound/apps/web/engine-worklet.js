// Original cross-plane V8 model. Keep synchronized with core/powertrain/bench.c.
class Mode {
  constructor(hz,q) {
    const w=2*Math.PI*hz/sampleRate, k=Math.sin(w)/(2*q);
    this.b=k/(1+k); this.c=2*Math.cos(w)/(1+k); this.d=(k-1)/(1+k);
    this.x1=this.x2=this.y1=this.y2=0;
  }
  ring(x) {
    const y=this.b*(x-this.x2)+this.c*this.y1+this.d*this.y2;
    this.x2=this.x1; this.x1=x; this.y2=this.y1; this.y1=y;
    return y;
  }
}
const sides=[0,1,0,0,1,0,1,1], strengths=[1,.96,.92,1.04,.98,.94,1.02,.91];
class EnginePreview extends AudioWorkletProcessor {
  constructor() {
    super();
    this.t={rpm:0,load:0,gain:0,overrun:0,profile:0};
    this.rpm=this.load=this.gain=this.overrun=this.phase=this.prev=this.dc=0;
    this.firing=this.style=this.flame=this.pop=this.wobble=0;
    this.noise=0x83d79bc1;
    this.fast=[0,0]; this.slow=[0,0];
    const decay=t=>Math.exp(-1/(sampleRate*t));
    this.rise=decay(.00017); this.fall=decay(.00145);
    this.flameDecay=decay(.0019); this.popDecay=decay(.012);
    this.dcDecay=Math.exp(-2*Math.PI*27/sampleRate);
    this.s=1-decay(.025); this.gs=1-decay(.008);
    const q=[2.1,2.3,1.75,1.45,1.2,1.1];
    this.modes=[[92,181,385,805,1530,2760],[76,146,304,635,1210,2180]]
      .map(row=>row.map((hz,k)=>new Mode(hz,q[k])));
    this.port.onmessage=e=>{
      const d=e.data;
      if(d&&['rpm','load','gain','overrun','profile'].every(k=>Number.isFinite(d[k]))) {
        const limit=(x,max)=>Math.max(0,Math.min(max,x));
        this.t={rpm:limit(d.rpm,7000),load:limit(d.load,1),gain:limit(d.gain,.18),
          overrun:limit(d.overrun,1),profile:d.profile===1?1:0};
      }
    };
  }
  voice(j,pipe,diff,sum,texture,l,r) {
    const m=this.modes[j];
    const body=m[0].ring(pipe+.38*diff)*1.12+m[1].ring(pipe)*.87;
    const bark=m[2].ring(pipe+.24*diff)+m[3].ring(pipe+texture*.46)*.77;
    const air=m[4].ring(texture+.48*sum)+m[5].ring(texture)*.49;
    return body*(j?1.18:.96)+bark*(.42+.59*l+.36*r)*(j?.74:1.06)
      +air*(.08+.40*l+.14*r)*(j?.59:.93);
  }
  process(inputs,outputs) {
    const out=outputs[0][0],t=this.t,s=this.s;
    if(!out)return true;
    for(let i=0;i<out.length;i++) {
      this.rpm+=(t.rpm-this.rpm)*s; this.load+=(t.load-this.load)*s;
      this.gain+=(t.gain-this.gain)*this.gs; this.overrun+=(t.overrun-this.overrun)*s;
      this.style+=(t.profile-this.style)*s;
      this.noise=(Math.imul(1664525,this.noise)+1013904223)>>>0;
      const n=(this.noise>>>8)/8388608-1, r=this.rpm/7000, l=this.load;
      this.phase+=this.rpm*(1+this.wobble)/(15*sampleRate);
      if(this.phase>=1) {
        this.phase-=1;
        const j=this.firing,b=sides[j]; this.firing=(j+1)&7;
        this.wobble=n*(.002+.017*(1-r)*(1-l));
        const hit=strengths[j]*(1+.085*n)*(.48+.70*l)/(1+.73*r);
        this.fast[b]+=hit; this.slow[b]+=hit; this.flame=hit;
        if(this.overrun>.3&&n>.94)this.pop=.42*this.overrun;
      }
      // Combustion, turbulence and exhaust modes decay in real time, independent of RPM.
      for(let b=0;b<2;b++){this.fast[b]*=this.rise; this.slow[b]*=this.fall;}
      const left=this.slow[0]-this.fast[0],right=this.slow[1]-this.fast[1];
      this.flame*=this.flameDecay; this.pop*=this.popDecay;
      const sum=left+right,diff=left-right;
      const texture=n*(.14+.66*l)*(.17+.88*this.flame)+this.pop*(.8+n);
      const pipe=sum+.46*diff+texture*.23;
      const gt=this.voice(0,pipe,diff,sum,texture,l,r),sl=this.voice(1,pipe,diff,sum,texture,l,r);
      const raw=gt+(sl-gt)*this.style+.23*pipe;
      this.dc=raw-this.prev+this.dcDecay*this.dc; this.prev=raw;
      out[i]=Math.tanh(this.dc*1.24)*this.gain;
    }
    return true;
  }
}
registerProcessor('engine-preview',EnginePreview);
