#!/usr/bin/env python3
"""Retrieve two original GT R WAVs from the official Sonniss GDC 2019 mirror.

Run locally, outside the source repository, after personally reviewing and
accepting the current GDC license and confirming intended project use. This
script never uploads, redistributes, or trains models using the recordings.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
from urllib.parse import quote
from urllib.request import Request, urlopen

BASE = "https://ftpmirror.your.org/pub/misc/sonniss2019/individual/" + quote("Pole Position - Mercedes AMG GT R 2018/")
LICENSE = "https://sonniss.com/gdc-bundle-license/"
# Sizes and hashes observed from official mirror on 2026-12-22 (PST).
FILES = (
    ("mercedes_amg_gtr_t13_onbrd_start_fast_drive_stop_off_interior_DPA4021.wav", "3b837d9b394d6db98272925541942acfbebe016f801a4fc5637a7a58e6219c74", 46_553_958, "gtr_t13_cabin", "onboard cabin DPA4021"),
    ("mercedes_amg_gtr_t13_ext_start_fast_away_by_up_stop_off_wide_AB_MKH8060.wav", "f14bc6f7af838b77671fca4a369d358d907d7e6451fe5aa6b98c0ba1085d79ad", 46_554_402, "gtr_t13_exterior", "external wide AB MKH8060"),
)


def download(url: str, output: Path, expected_sha256: str, expected_size: int) -> None:
    digest = hashlib.sha256()
    length = 0
    request = Request(url, headers={"User-Agent": "EVEngineSound-local-sample-acquisition/1"})
    with urlopen(request, timeout=45) as response, output.open("xb") as stream:
        for chunk in iter(lambda: response.read(1024 * 1024), b""):
            length += len(chunk)
            if length > expected_size:
                raise ValueError("unexpected download size")
            digest.update(chunk)
            stream.write(chunk)
    if length != expected_size or digest.hexdigest() != expected_sha256:
        raise ValueError("download did not match the reviewed 2019 mirror WAV; do not use")


def acquire(output: Path, accepted: bool) -> None:
    if not accepted:
        raise ValueError(f"review and accept the current GDC license first: {LICENSE}")
    if output.exists():
        raise ValueError("choose a new private directory")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".gtr-download-", dir=output.parent) as work:
        stage = Path(work)
        assets = []
        for filename, digest, size, id_, perspective in FILES:
            print(f"Downloading {filename}", flush=True)
            download(BASE + quote(filename), stage / filename, digest, size)
            assets.append({
                "id": id_, "group": "gtr_t13_sync", "path": filename,
                "vehicle": "amg-gt-r-c190-m178", "source_kind": "licensed-recording",
                "source": "Pole Position Production; Sonniss GDC 2019 official giveaway mirror: https://sonniss.com/gameaudiogdc/",
                "rights": f"Current Sonniss GDC license reviewed/accepted by local operator: {LICENSE}. No redistribution or AI training; confirm playback-device/app scope with licensor before shipment.",
                "local_normalization_allowed": True, "perspective": perspective,
                "load": "transient", "rpm_min": None, "rpm_max": None,
            })
        (stage / "manifest.json").write_text(json.dumps({"schema": 1, "assets": assets}, indent=2) + "\n", encoding="utf-8")
        output.mkdir(mode=0o700)
        try:
            for entry in stage.iterdir():
                shutil.move(str(entry), output / entry.name)
        except Exception:
            shutil.rmtree(output)
            raise


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path, help="New, private directory outside Git repositories")
    p.add_argument("--accept-gdc-license", action="store_true", help="I have read and accept the current license for this intended use")
    args = p.parse_args()
    try:
        acquire(args.output, args.accept_gdc_license)
    except (ValueError, OSError) as error:
        p.exit(1, f"Acquisition failed: {error}\n")
    print(f"Verified both original SHA-256 hashes. Local manifest: {args.output / 'manifest.json'}")


if __name__ == "__main__":
    main()
