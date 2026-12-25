"""Local, offline Tesla dashcam inspection. Print aggregate motion data only.
Reference: https://github.com/teslamotors/dashcam (dashcam.proto, SEI format).
"""
import argparse
import json
import math
import os
import struct
from google.protobuf import descriptor_pb2 as pb, descriptor_pool, message_factory
from google.protobuf.message import DecodeError


def motion_type():
    # Only decode motion fields. Never print a full message or preserve unknowns.
    schema = pb.FileDescriptorProto(name="motion.proto", syntax="proto3")
    msg = schema.message_type.add(name="Motion")
    for number, name, kind in [(1,"version","UINT32"), (2,"gear","UINT32"),
                               (3,"seq","UINT64"), (4,"speed","FLOAT"),
                               (5,"pedal","FLOAT"), (9,"brake","BOOL"),
                               (14,"ax","DOUBLE"), (15,"ay","DOUBLE"), (16,"az","DOUBLE")]:
        msg.field.add(number=number, name=name, type=getattr(pb.FieldDescriptorProto,"TYPE_"+kind))
    return message_factory.GetMessageClass(descriptor_pool.DescriptorPool().Add(schema).message_types_by_name["Motion"])


Motion = motion_type()


def messages(fp):
    end = fp.seek(0, os.SEEK_END)
    fp.seek(0)
    while fp.tell()+8 <= end:
        start = fp.tell()
        size, tag = struct.unpack(">I4s", fp.read(8))
        if size == 1:
            size, = struct.unpack(">Q", fp.read(8))
        limit = start+size if size else end
        if not fp.tell() <= limit <= end:
            raise ValueError("Invalid MP4 box length")
        if tag == b"mdat":
            while fp.tell()+4 <= limit:
                n, = struct.unpack(">I", fp.read(4))
                if n > limit-fp.tell():
                    break
                if not 5 <= n <= 65536:
                    fp.seek(n, 1)
                    continue
                nal = fp.read(n)
                if nal[0] & 31 != 6 or nal[1] != 5:
                    continue
                payload = nal[3:-1].lstrip(b"B")
                if not payload.startswith(b"i"):
                    continue
                try:
                    m = Motion.FromString(payload[1:].replace(b"\x00\x00\x03",b"\x00\x00"))
                except DecodeError:
                    continue
                m.DiscardUnknownFields()
                if (m.version or m.seq or m.speed or m.pedal or m.brake) and m.gear <= 3 and all(map(math.isfinite,(m.speed,m.pedal,m.ax,m.ay,m.az))):
                    yield m
        fp.seek(limit)


def summarize(fp):
    count = brakes = gaps = 0
    last = None
    top = pedal = 0.
    gears = set()
    for m in messages(fp):
        count += 1
        if last is not None and m.seq != last+1:
            gaps += 1
        last = m.seq
        gears.add("PDRN"[m.gear])
        top = max(top,abs(m.speed))
        pedal = max(pedal,m.pedal)
        brakes += int(m.brake)
    if not count:
        raise ValueError("No supported SEI found. Try an original driving clip (HW3+, 2025.44.25+).")
    return dict(frames=count, sequence_discontinuities=gaps, peak_speed_mps=round(top,3),
                peak_accelerator_raw=round(pedal,4), brake_applied_frames=brakes,
                gears=sorted(gears), offline_only=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("clip")
    args = cli.parse_args()
    try:
        with open(args.clip,"rb") as fp:
            print(json.dumps(summarize(fp)))
    except (OSError,struct.error):
        cli.error("Cannot read MP4. Check file and permissions.")
    except ValueError as error:
        cli.error(str(error))
