#!/usr/bin/env python3
"""Local-only, lossless-master-preserving engine recording normalization.

The caller supplies rights and recording/RPM annotations; this tool never
acquires audio, guesses an engine model, infers RPM, or authorizes publishing.
Dependencies: Python 3.10+, NumPy, SciPy, ffmpeg and ffprobe (with soxr).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from scipy.signal import resample_poly

RATE = 48_000
MAX_SECONDS = 120.0
MAX_CHANNELS = 8
VEHICLES = {"amg-sl63-r232-m177", "amg-gt-r-c190-m178", "unknown"}
KINDS = {"owner-recorded", "licensed-recording", "open-recording", "synthetic"}
LOADS = {"idle", "no-load", "light", "medium", "heavy", "overrun", "transient", "unknown"}
SAFE_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,79}\Z")


def db(value: float) -> float | None:
    return 20 * math.log10(value) if value > 0 else None


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def validate_manifest(path: Path) -> list[dict]:
    doc = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(doc, dict) or doc.get("schema") != 1 or not isinstance(doc.get("assets"), list) or not doc["assets"]:
        raise ValueError("manifest requires schema=1 and a non-empty assets list")
    seen = set()
    entries = []
    for asset in doc["assets"]:
        if not isinstance(asset, dict):
            raise ValueError("asset must be an object")
        a = dict(asset)
        for key in ("id", "group"):
            if not isinstance(a.get(key), str) or not SAFE_NAME.fullmatch(a[key]):
                raise ValueError(f"invalid {key}: use letters, digits, underscore or hyphen")
        if a["id"] in seen:
            raise ValueError(f"duplicate asset id: {a['id']}")
        seen.add(a["id"])
        if a.get("vehicle") not in VEHICLES or a.get("source_kind") not in KINDS or a.get("load") not in LOADS:
            raise ValueError(f"{a['id']}: invalid vehicle, source_kind or load")
        for key in ("source", "rights", "perspective", "path"):
            if not isinstance(a.get(key), str) or not a[key].strip():
                raise ValueError(f"{a['id']}: {key} is required")
        if a.get("local_normalization_allowed") is not True:
            raise ValueError(f"{a['id']}: explicit local_normalization_allowed=true is required")
        for key in ("rpm_min", "rpm_max"):
            x = a.get(key)
            if x is not None and (isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or not 0 <= x <= 20_000):
                raise ValueError(f"{a['id']}: invalid {key}")
        lo, hi = a.get("rpm_min"), a.get("rpm_max")
        if (lo is None) != (hi is None) or (lo is not None and lo > hi):
            raise ValueError(f"{a['id']}: RPM bounds must be ordered or both null")
        for key in ("start_s", "duration_s"):
            x = a.get(key, 0 if key == "start_s" else None)
            if x is None and key == "duration_s":
                continue
            if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or x < 0 or (key == "duration_s" and not 0 < x <= MAX_SECONDS):
                raise ValueError(f"{a['id']}: invalid {key}")
        a["start_s"] = float(a.get("start_s", 0))
        a["file"] = (path.parent / a["path"]).resolve()
        if not a["file"].is_file():
            raise ValueError(f"{a['id']}: input file not found")
        entries.append(a)
    return entries


def probe(path: Path) -> dict:
    p = subprocess.run([
        "ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
        "stream=sample_rate,channels,codec_name,bits_per_raw_sample,bits_per_sample,duration:format=duration",
        "-of", "json", str(path),
    ], check=True, capture_output=True)
    obj = json.loads(p.stdout)
    streams = obj.get("streams", [])
    if not streams:
        raise ValueError("no audio stream")
    result = streams[0]
    result["duration_s"] = float(result.get("duration") or obj.get("format", {}).get("duration") or "nan")
    result["channels"] = int(result["channels"])
    result["sample_rate"] = int(result["sample_rate"])
    if not 1 <= result["channels"] <= MAX_CHANNELS:
        raise ValueError("select a mono, stereo or <=8-channel source; do not downmix microphone perspectives")
    return result


def decode(asset: dict, info: dict) -> np.ndarray:
    start = asset["start_s"]
    duration = asset.get("duration_s")
    total = info["duration_s"]
    if duration is None:
        duration = total - start
        if not math.isfinite(duration) or not 0 < duration <= MAX_SECONDS:
            raise ValueError(f"{asset['id']}: specify duration_s <= {MAX_SECONDS:g}")
    if math.isfinite(total) and start >= total:
        raise ValueError(f"{asset['id']}: start beyond input duration")
    p = subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-ss", str(start),
        "-i", str(asset["file"]), "-t", str(duration), "-map", "0:a:0", "-vn", "-sn", "-dn",
        "-af", f"aresample={RATE}:resampler=soxr:precision=28", "-c:a", "pcm_f32le", "-f", "f32le", "pipe:1",
    ], check=True, capture_output=True)
    data = np.frombuffer(p.stdout, dtype="<f4")
    if not data.size or data.size % info["channels"]:
        raise ValueError(f"{asset['id']}: zero or incomplete audio")
    audio = data.reshape(-1, info["channels"]).copy()
    if not np.isfinite(audio).all():
        raise ValueError(f"{asset['id']}: non-finite audio")
    return audio


def metrics(audio: np.ndarray) -> dict:
    peak = float(np.max(np.abs(audio)))
    # A 4x oversampled estimate, not a standards-certified true-peak meter.
    # Max over channels, keeping their relative levels and phase unchanged.
    estimated_true_peak = max(peak, *(float(np.max(np.abs(resample_poly(audio[:, i], 4, 1)))) for i in range(audio.shape[1])))
    rms = float(np.sqrt(np.mean(np.square(audio, dtype=np.float64))))
    return {
        "sample_peak": peak,
        "sample_peak_dbfs": db(peak),
        "estimated_true_peak": estimated_true_peak,
        "estimated_true_peak_dbfs": db(estimated_true_peak),
        "rms_dbfs": db(rms),
        "dc_offsets": np.mean(audio, axis=0, dtype=np.float64).tolist(),
        "samples_near_full_scale": int(np.count_nonzero(np.abs(audio) >= 0.999)),
        "crest_factor_db": db(peak / rms) if rms else None,
    }


def write_pcm24(path: Path, audio: np.ndarray) -> None:
    # Same fixed gain on every channel, no clipping, dither, compression or AGC.
    q = np.rint(audio.astype(np.float64) * (1 << 23)).astype(np.int32)
    if np.any(q >= (1 << 23)) or np.any(q < -(1 << 23)):
        raise ValueError("output would clip")
    flat = q.ravel()
    packed = np.empty((flat.size, 3), dtype=np.uint8)
    packed[:, 0] = flat & 0xff
    packed[:, 1] = (flat >> 8) & 0xff
    packed[:, 2] = (flat >> 16) & 0xff
    with wave.open(str(path), "wb") as w:
        w.setnchannels(audio.shape[1])
        w.setsampwidth(3)
        w.setframerate(RATE)
        w.writeframes(packed.tobytes())


def verify_output(path: Path, frames: int, channels: int, peak_target_dbfs: float) -> dict:
    with wave.open(str(path), "rb") as w:
        if (w.getnframes(), w.getnchannels(), w.getframerate(), w.getsampwidth()) != (frames, channels, RATE, 3):
            raise ValueError("output WAV metadata mismatch")
        raw = np.frombuffer(w.readframes(frames), dtype=np.uint8).reshape(-1, 3).astype(np.int32)
    q = raw[:, 0] | (raw[:, 1] << 8) | (raw[:, 2] << 16)
    q = np.where(q & 0x800000, q - 0x1000000, q)
    m = metrics((q.astype(np.float32) / (1 << 23)).reshape(-1, channels))
    if m["estimated_true_peak_dbfs"] is not None and m["estimated_true_peak_dbfs"] > peak_target_dbfs + 0.02:
        raise ValueError("output exceeds estimated true-peak target")
    if m["samples_near_full_scale"]:
        raise ValueError("output contains near-clipping samples")
    return m


def normalize(manifest: Path, output: Path, target_dbfs: float = -6.0, max_boost_db: float = 12.0) -> dict:
    if not math.isfinite(target_dbfs) or not -30 <= target_dbfs <= -1:
        raise ValueError("target peak must be -30 to -1 dBFS")
    if not math.isfinite(max_boost_db) or not 0 <= max_boost_db <= 24:
        raise ValueError("max boost must be 0 to 24 dB")
    assets = validate_manifest(manifest)
    if output.exists():
        raise ValueError("output must be a new directory; originals and prior runs are never overwritten")
    output.parent.mkdir(parents=True, exist_ok=True)
    group_peak: dict[str, float] = {}
    rows = []
    # Work in a temporary private sibling and only publish once all files verify.
    with tempfile.TemporaryDirectory(prefix=".engine-normalize-", dir=output.parent) as work:
        tmp = Path(work)
        staged = tmp / "normalized"
        staged.mkdir(mode=0o700)
        for a in assets:
            info = probe(a["file"])
            audio = decode(a, info)
            original_metrics = metrics(audio)
            # Deliberately retain DC and avoid high-pass/EQ that could remove bass.
            # Report large DC instead of silently changing the engine recording.
            np.save(tmp / f"{a['id']}.npy", audio, allow_pickle=False)
            group_peak[a["group"]] = max(group_peak.get(a["group"], 0.0), original_metrics["estimated_true_peak"])
            metadata = {k: v for k, v in a.items() if k not in {"file", "path"}}
            rows.append({
                **metadata, "source_filename": a["file"].name,
                "source_sha256": sha256(a["file"]), "source_format": {k: v for k, v in info.items() if not isinstance(v, float) or math.isfinite(v)},
                "source_metrics_after_decode": original_metrics,
                "frames": audio.shape[0], "duration_actual_s": audio.shape[0] / RATE,
            })
            del audio
        target = 10 ** (target_dbfs / 20)
        gain_limit = 10 ** (max_boost_db / 20)
        gains = {group: min(target / peak, gain_limit) if peak > 0 else 1.0 for group, peak in group_peak.items()}
        for row in rows:
            audio = np.load(tmp / f"{row['id']}.npy", allow_pickle=False)
            gain = gains[row["group"]]
            filename = f"{row['id']}.wav"
            dest = staged / filename
            write_pcm24(dest, audio * gain)
            warnings = []
            m = row["source_metrics_after_decode"]
            if m["samples_near_full_scale"]:
                warnings.append("near-full-scale source samples after decoding; inspect for irreversible clipping (not proof of clipping)")
            if max(abs(x) for x in m["dc_offsets"]) > 0.01:
                warnings.append("source DC offset > 1%; inspect recording")
            if m["sample_peak"] == 0:
                warnings.append("silence; not valid engine source")
            if m["rms_dbfs"] is not None and m["rms_dbfs"] < -45:
                warnings.append("quiet source; gain limit may prevent meeting nominal level")
            if row.get("rpm_min") is None:
                warnings.append("RPM not annotated; do not treat as an RPM-calibrated source")
            if row["source_kind"] == "synthetic":
                warnings.append("synthetic source; never label as measured engine recording")
            row.update({"gain_db": db(gain), "warnings": warnings, "output": filename,
                        "output_sha256": sha256(dest),
                        "output_metrics": verify_output(dest, row["frames"], audio.shape[1], target_dbfs)})
        report = {
            "schema": 1, "format": {"sample_rate_hz": RATE, "pcm_bits": 24},
            "target_estimated_true_peak_dbfs": target_dbfs, "maximum_boost_db": max_boost_db,
            "method": "grouped fixed scalar gain; no AGC, limiting, EQ, noise removal, pitch shift or downmix",
            "group_gain_db": {group: db(gain) for group, gain in gains.items()},
            "assets": rows,
            "notice": "Private local working files. Rights metadata is a declaration, not licensing verification or permission to distribute.",
        }
        (staged / "normalization_report.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8")
        # Recheck before moving; os.mkdir then move contents protects against overwriting a concurrent output.
        output.mkdir(mode=0o700)
        try:
            for file in staged.iterdir():
                shutil.move(str(file), output / file.name)
        except Exception:
            shutil.rmtree(output)
            raise
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="Local JSON manifest, schema 1")
    parser.add_argument("output", type=Path, help="New private output directory")
    parser.add_argument("--target-dbfs", type=float, default=-6.0)
    parser.add_argument("--max-boost-db", type=float, default=12.0)
    args = parser.parse_args()
    try:
        report = normalize(args.manifest, args.output, args.target_dbfs, args.max_boost_db)
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Normalization failed: {error}\n")
    print(f"Verified {len(report['assets'])} normalized asset(s); report: {args.output / 'normalization_report.json'}")


if __name__ == "__main__":
    main()
