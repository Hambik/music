#include "../core/powertrain/bench.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
int main(void) {
    for(int p=0;p<2;p++) {
        ev_bench b=ev_bench_make(p); assert(!b.running);
        ev_bench_start(&b);
        for(int i=0;i<100;i++)ev_bench_step(&b,.02);
        assert(b.rpm>600 && b.rpm<800);
        b.neutral=1;b.rev=1;
        for(int i=0;i<100;i++)ev_bench_step(&b,.02);
        assert(b.rpm>6500 && b.rpm<=7000 && b.speed_mps==0);
        b.neutral=0;b.rev=0;b.throttle=1;
        for(int i=0;i<1500;i++)ev_bench_step(&b,.02);
        assert(b.speed_mps>10 && b.gear>1 && b.gear<=ev_bench_gear_count(p));
        double speed=b.speed_mps;b.brake=1;
        for(int i=0;i<100;i++)ev_bench_step(&b,.02);
        assert(b.speed_mps<speed);
        b.automatic=0;b.gear=1;b.shift_timer=0;b.speed_mps=0;
        assert(ev_bench_shift(&b,1)==1);assert(ev_bench_shift(&b,1)==0);
        b.shift_timer=0;assert(ev_bench_shift(&b,-1)==1);
        b.shift_timer=0;assert(ev_bench_shift(&b,-1)==0);
        b.gear=2;b.speed_mps=80;assert(ev_bench_shift(&b,-1)==0);
        b.rpm=3500;b.load=.8;
        ev_audio *a=ev_audio_create(48000);
        assert(a); ev_audio_publish(a,&b,1);
        float samples[4800];double peak=0;
        for(int i=0;i<10;i++){ev_audio_render(a,samples,4800);for(int j=0;j<4800;j++){
            assert(isfinite(samples[j]));if(fabs(samples[j])>peak)peak=fabs(samples[j]);
        }}
        assert(peak>0.001 && peak<=.181);
        ev_bench_stop(&b);ev_audio_publish(a,&b,1);ev_audio_render(a,samples,4800);
        ev_audio_render(a,samples,4800);for(int j=0;j<4800;j++)assert(fabs(samples[j])<.001);
        ev_audio_destroy(a);assert(!b.running && b.rpm==0 && b.speed_mps==0);
    }
    puts("Both profiles: start/stop, free rev, auto/manual, braking, overrev guard, DSP finite/limited, fade-out passed.");
}
