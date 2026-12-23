#ifndef EV_ENGINE_BENCH_H
#define EV_ENGINE_BENCH_H
#include <stddef.h>
#include <stdint.h>

typedef struct {
    int profile; /* 0: GT R, 1: SL 63 */
    int running, automatic, neutral, gear;
    double rpm, speed_mps, throttle, brake, rev, shift_timer, load, overrun;
} ev_bench;

ev_bench ev_bench_make(int profile);
void ev_bench_start(ev_bench *b);
void ev_bench_stop(ev_bench *b);
void ev_bench_step(ev_bench *b, double seconds);
int ev_bench_shift(ev_bench *b, int direction);
int ev_bench_gear_count(int profile);

typedef struct ev_audio ev_audio;
ev_audio *ev_audio_create(double sample_rate);
void ev_audio_destroy(ev_audio *a);
void ev_audio_publish(ev_audio *a, const ev_bench *b, double volume);
void ev_audio_render(ev_audio *a, float *out, size_t frames);
#endif
