/* Original, synthetic test bench only. No vehicle commands or real CAN input. */
#include "bench.h"
#include <math.h>
#include <stdatomic.h>
#include <stdlib.h>

#define TAU 6.2831853071795864769
static double clamp(double x, double lo, double hi) {
    if (!isfinite(x)) return lo;
    return x < lo ? lo : x > hi ? hi : x;
}
static const double gt[] = {3.08,2.19,1.63,1.29,1.03,.84,.69};
static const double sl[] = {5.35,3.24,2.25,1.64,1.21,1,.87,.72,.60};
int ev_bench_gear_count(int profile) { return profile == 1 ? 9 : 7; }
static double idle(int profile) { return profile == 1 ? 670 : 740; }
static double ratio(int profile, int gear) {
    int count = ev_bench_gear_count(profile);
    if (gear < 1) gear = 1;
    if (gear > count) gear = count;
    return profile == 1 ? sl[gear-1] : gt[gear-1];
}
static double coupled(const ev_bench *b, int gear) {
    /* GT R final drive from MBUSA. SL 63 final drive is an explicitly
       provisional tuning parameter, not an asserted factory specification. */
    double final_drive = b->profile == 1 ? 3.1 : 3.88;
    double radius = b->profile == 1 ? .357 : .352;
    return b->speed_mps * 60.0 / (TAU * radius) * ratio(b->profile,gear) * final_drive;
}
ev_bench ev_bench_make(int profile) {
    ev_bench b = {0}; b.profile = profile == 1 ? 1 : 0; b.automatic = 1; b.gear = 1; return b;
}
void ev_bench_start(ev_bench *b) {
    int profile=b->profile, automatic=b->automatic;
    if (b->running) return;
    *b=ev_bench_make(profile); b->automatic=automatic; b->running=1;
}
void ev_bench_stop(ev_bench *b) {
    int profile=b->profile, automatic=b->automatic;
    *b=ev_bench_make(profile); b->automatic=automatic;
}
int ev_bench_shift(ev_bench *b, int direction) {
    if (!b->running || b->neutral || b->shift_timer>0 || (direction!=1 && direction!=-1)) return 0;
    int next=b->gear+direction;
    if (next<1 || next>ev_bench_gear_count(b->profile) || coupled(b,next)>6900) return 0;
    b->gear=next;
    b->shift_timer=b->profile==1 ? .24 : .15;
    return 1;
}
void ev_bench_step(ev_bench *b, double seconds) {
    if (!b->running) return;
    double dt=clamp(seconds,0,.05);
    if (dt==0) return;
    b->throttle=clamp(b->throttle,0,1);
    b->brake=clamp(b->brake,0,1);
    b->rev=clamp(b->rev,0,1);
    b->shift_timer=fmax(0,b->shift_timer-dt);
    int count=ev_bench_gear_count(b->profile);
    if (b->gear<1 || b->gear>count) b->gear=1;
    double effective=b->brake>.05 ? 0 : b->throttle;
    double desired_load=b->neutral ? b->rev : effective;
    if (b->shift_timer>0) desired_load*=.18;
    double coast=.15+.004*b->speed_mps*b->speed_mps;
    double force=b->neutral ? 0 : 6.4*effective*ratio(b->profile,b->gear)/ratio(b->profile,1);
    if (b->shift_timer>0) force*=.15;
    b->speed_mps=clamp(b->speed_mps+(force-coast-9*b->brake)*dt,0,80);
    double linked=coupled(b,b->gear);
    if (!b->neutral && b->automatic && b->shift_timer==0) {
        double up=2500+4000*effective;
        if (linked>up && b->gear<count) ev_bench_shift(b,1);
        else if (b->gear>1 && linked<1300+500*effective &&
                 coupled(b,b->gear-1)<2400+1800*effective) ev_bench_shift(b,-1);
    }
    linked=coupled(b,b->gear);
    double target=b->neutral ? idle(b->profile)+(6800-idle(b->profile))*b->rev :
        fmax(idle(b->profile)+900*effective,linked);
    target=clamp(target,idle(b->profile),7000);
    b->rpm+=(target-b->rpm)*(1-exp(-dt/(b->shift_timer>0?.07:.14)));
    b->load+=(desired_load-b->load)*(1-exp(-dt/.09));
    double desired_overrun=(!b->neutral && effective<.04 && b->speed_mps>3 && b->rpm>1600) ? 1 : 0;
    b->overrun+=(desired_overrun-b->overrun)*(1-exp(-dt/.18));
}

/* Constant peak-gain bandpass modes. Frequencies in Hz stay fixed across
   the rev range. The two end points are artistic tunings for each car. */
typedef struct { double b, c, d, x1, x2, y1, y2; } mode;
static void tune(mode *m, double hz, double q, double sr) {
    double w=TAU*hz/sr, k=sin(w)/(2*q);
    m->b=k/(1+k); m->c=2*cos(w)/(1+k); m->d=(k-1)/(1+k);
}
static double ring(mode *m, double x) {
    double y=m->b*(x-m->x2)+m->c*m->y1+m->d*m->y2;
    m->x2=m->x1; m->x1=x; m->y2=m->y1; m->y1=y;
    return y;
}
struct ev_audio {
    _Atomic unsigned rpm100, load1000, gain1000, overrun1000, profile;
    double sr, phase, rpm, load, gain, overrun, prev, dc;
    double fast[2], slow[2], flame, pop, wobble, style;
    double rise, fall, flame_decay, pop_decay, dc_decay;
    mode modes[2][6];
    unsigned firing;
    uint32_t noise;
};
ev_audio *ev_audio_create(double sr) {
    if (!isfinite(sr) || sr<32000 || sr>192000) return NULL;
    ev_audio *a=calloc(1,sizeof *a);
    if (a) {
        atomic_init(&a->rpm100,0); atomic_init(&a->load1000,0); atomic_init(&a->gain1000,0);
        atomic_init(&a->overrun1000,0); atomic_init(&a->profile,0);
        a->sr=sr; a->noise=0x83D79BC1u;
        a->rise=exp(-1/(sr*.00017)); a->fall=exp(-1/(sr*.00145));
        a->flame_decay=exp(-1/(sr*.0019)); a->pop_decay=exp(-1/(sr*.012));
        a->dc_decay=exp(-TAU*27/sr);
        const double hz[2][6]={{92,181,385,805,1530,2760},{76,146,304,635,1210,2180}};
        const double q[6]={2.1,2.3,1.75,1.45,1.2,1.1};
        for(int j=0;j<2;j++) for(int k=0;k<6;k++) tune(&a->modes[j][k],hz[j][k],q[k],sr);
    }
    return a;
}
void ev_audio_destroy(ev_audio *a) { free(a); }
void ev_audio_publish(ev_audio *a,const ev_bench *b,double volume) {
    if (!a || !b) return;
    atomic_store(&a->rpm100,(unsigned)(clamp(b->rpm,0,7000)*100));
    atomic_store(&a->load1000,(unsigned)(clamp(b->load,0,1)*1000));
    atomic_store(&a->overrun1000,(unsigned)(clamp(b->overrun,0,1)*1000));
    atomic_store(&a->profile,b->profile==1?1:0);
    /* Conservative pre-DAC ceiling; still use low playback volume. */
    atomic_store(&a->gain1000,(unsigned)(b->running?clamp(volume,0,1)*180:0));
}
void ev_audio_render(ev_audio *a,float *out,size_t frames) {
    if (!a || !out) return;
    const double rpm=atomic_load(&a->rpm100)/100.0,load=atomic_load(&a->load1000)/1000.0,
        gain=atomic_load(&a->gain1000)/1000.0,overrun=atomic_load(&a->overrun1000)/1000.0;
    const int profile=atomic_load(&a->profile);
    const double smooth=1-exp(-1/(a->sr*.025));
    const double gain_smooth=1-exp(-1/(a->sr*.008));
    /* One firing every 90 crank degrees. The uneven bank sequence gives
       90/180/270-degree gaps per side. No octave switching or sample loops. */
    static const unsigned side[8]={0,1,0,0,1,0,1,1};
    static const double strength[8]={1,.96,.92,1.04,.98,.94,1.02,.91};
    for(size_t i=0;i<frames;i++) {
        a->rpm+=(rpm-a->rpm)*smooth; a->load+=(load-a->load)*smooth;
        a->gain+=(gain-a->gain)*gain_smooth; a->overrun+=(overrun-a->overrun)*smooth;
        a->style+=(profile-a->style)*smooth;
        a->noise=1664525u*a->noise+1013904223u;
        double n=((a->noise>>8)/8388608.0)-1;
        double r=a->rpm/7000, l=a->load;
        a->phase+=a->rpm*(1+a->wobble)/(15*a->sr);
        if(a->phase>=1) {
            a->phase-=1;
            unsigned j=a->firing, b=side[j]; a->firing=(j+1)&7;
            a->wobble=n*(.002+.017*(1-r)*(1-l));
            double hit=strength[j]*(1+.085*n)*(.48+.70*l)/(1+.73*r);
            a->fast[b]+=hit; a->slow[b]+=hit; a->flame=hit;
            if(a->overrun>.3 && n>.94) a->pop=.42*a->overrun;
        }
        /* Fixed-time pressure transients overlap naturally as RPM climbs. */
        for(int b=0;b<2;b++){a->fast[b]*=a->rise; a->slow[b]*=a->fall;}
        double left=a->slow[0]-a->fast[0], right=a->slow[1]-a->fast[1];
        a->flame*=a->flame_decay; a->pop*=a->pop_decay;
        double sum=left+right, diff=left-right;
        double texture=n*(.14+.66*l)*(.17+.88*a->flame)+a->pop*(.8+n);
        double pipe=sum+.46*diff+texture*.23;
        double voice[2];
        for(int j=0;j<2;j++){
            mode *m=a->modes[j];
            double body=ring(m,pipe+.38*diff)*1.12+ring(m+1,pipe)*.87;
            double bark=ring(m+2,pipe+.24*diff)+ring(m+3,pipe+texture*.46)*.77;
            double air=ring(m+4,texture+.48*sum)+ring(m+5,texture)*.49;
            voice[j]=body*(j?1.18:.96)+bark*(.42+.59*l+.36*r)*(j?.74:1.06)
                     +air*(.08+.40*l+.14*r)*(j?.59:.93);
        }
        double raw=voice[0]+(voice[1]-voice[0])*a->style+.23*pipe;
        a->dc=raw-a->prev+a->dc_decay*a->dc; a->prev=raw;
        out[i]=(float)(tanh(a->dc*1.24)*a->gain);
    }
}
