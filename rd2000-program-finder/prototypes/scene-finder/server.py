#!/usr/bin/env python3
"""Local Wi-Fi web-to-MIDI bridge for Roland RD-2000 Program selection.

The RD-2000 does not document direct external Scene recall. Convert each Scene
into a Program first. This bridge sends official MIDI CC0, CC32, Program Change.
"""
import argparse
import json
import os
from pathlib import Path
import re
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
CATALOG = ROOT / 'scene_catalog.json'
MAX_BYTES = 200_000
LOCK = threading.Lock()
MIDI_OUT = None
MIDI_NAME = None
MIDI_ERROR = 'Not initialized'


def midi_ports():
    try:
        import mido
        return mido.get_output_names()
    except Exception:
        return []


def connect_midi(port_query='RD-2000'):
    global MIDI_OUT, MIDI_NAME, MIDI_ERROR
    with LOCK:
        if MIDI_OUT:
            try:
                MIDI_OUT.close()
            except Exception:
                pass
            MIDI_OUT = None
        try:
            import mido
            ports = mido.get_output_names()
            selected = next((p for p in ports if port_query.lower() in p.lower()), None)
            if selected is None:
                MIDI_NAME = None
                MIDI_ERROR = f'No matching MIDI output for {port_query!r}. Found: {ports}'
                return
            MIDI_OUT = mido.open_output(selected)
            MIDI_NAME = selected
            MIDI_ERROR = ''
        except Exception as exc:
            MIDI_NAME = None
            MIDI_ERROR = f'{type(exc).__name__}: {exc}'


def midi_bytes_for_program(slot):
    """Map A-01 .. O-20 to Roland's Sound List (MSB 84, LSB 64..66)."""
    match = re.fullmatch(r'([A-O])-(0[1-9]|1[0-9]|20)', slot.upper())
    if not match:
        raise ValueError('Program must be A-01 through O-20')
    global_idx = (ord(match.group(1)) - ord('A')) * 20 + int(match.group(2)) - 1
    msb = 84
    lsb = 64 + global_idx // 128
    pc_zero_based = global_idx % 128
    return msb, lsb, pc_zero_based


def read_catalog():
    if not CATALOG.exists():
        return []
    value = json.loads(CATALOG.read_text(encoding='utf-8'))
    return value if isinstance(value, list) else []


def write_catalog(items):
    if not isinstance(items, list) or len(items) > 500:
        raise ValueError('Expected a list with 500 or fewer entries')
    cleaned = []
    for item in items:
        if not isinstance(item, dict):
            raise ValueError('Each entry must be an object')
        entry = {k: str(item.get(k, '')).strip()[:400]
                 for k in ('id', 'name', 'memo', 'program', 'keywords', 'originalScene')}
        if not entry['id'] or not entry['name']:
            raise ValueError('Every entry needs an ID and name')
        if entry['program']:
            midi_bytes_for_program(entry['program'])
        entry['favorite'] = bool(item.get('favorite', False))
        cleaned.append(entry)
    temporary = CATALOG.with_suffix('.tmp')
    temporary.write_text(json.dumps(cleaned, ensure_ascii=False, indent=2), encoding='utf-8')
    temporary.replace(CATALOG)
    return cleaned


class Handler(BaseHTTPRequestHandler):
    server_version = 'RD2000SceneFinder/0.1'

    def respond(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path in ('/', '/index.html'):
            data = (ROOT / 'index.html').read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        elif path == '/api/status':
            self.respond(200, {'connected': MIDI_OUT is not None,
                               'port': MIDI_NAME, 'error': MIDI_ERROR,
                               'availablePorts': midi_ports()})
        elif path == '/api/scenes':
            self.respond(200, {'scenes': read_catalog()})
        else:
            self.respond(404, {'error': 'Not found'})

    def do_POST(self):
        path = urlparse(self.path).path
        # A custom header prevents ordinary cross-origin HTML form requests.
        if self.headers.get('X-RD2000-Client') != 'scene-finder':
            return self.respond(403, {'error': 'Client header required'})
        try:
            n = int(self.headers.get('Content-Length', '0'))
            if n < 1 or n > MAX_BYTES:
                return self.respond(413, {'error': 'Invalid payload size'})
            data = json.loads(self.rfile.read(n))
            if path == '/api/scenes':
                result = write_catalog(data.get('scenes'))
                return self.respond(200, {'saved': len(result)})
            if path == '/api/reconnect':
                connect_midi(self.server.midi_port_query)
                return self.respond(200, {'connected': MIDI_OUT is not None, 'error': MIDI_ERROR})
            if path == '/api/activate':
                slot = str(data.get('program', '')).upper()
                msb, lsb, pc = midi_bytes_for_program(slot)
                if MIDI_OUT is None:
                    return self.respond(503, {'error': 'MIDI output is not connected', 'detail': MIDI_ERROR})
                import mido
                channel_zero_based = self.server.midi_channel - 1
                with LOCK:
                    MIDI_OUT.send(mido.Message('control_change', channel=channel_zero_based, control=0, value=msb))
                    MIDI_OUT.send(mido.Message('control_change', channel=channel_zero_based, control=32, value=lsb))
                    MIDI_OUT.send(mido.Message('program_change', channel=channel_zero_based, program=pc))
                return self.respond(200, {'sent': True, 'program': slot,
                                          'midi': {'channel': self.server.midi_channel,
                                                   'msb': msb, 'lsb': lsb,
                                                   'programChange0Based': pc},
                                          'note': 'Sent to MIDI interface; not independently confirmed by keyboard'})
            return self.respond(404, {'error': 'Unknown endpoint'})
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
            return self.respond(400, {'error': str(exc)})
        except Exception as exc:
            return self.respond(500, {'error': f'{type(exc).__name__}: {exc}'})


def guess_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1', 80))  # Route selection only; sends no packets.
            return s.getsockname()[0]
    except Exception:
        return 'YOUR-COMPUTER-IP'


def main():
    parser = argparse.ArgumentParser(description='RD-2000 searchable program selector')
    parser.add_argument('--host', default='0.0.0.0')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--midi-port', default=os.environ.get('RD2000_MIDI_PORT', 'RD-2000'))
    parser.add_argument('--channel', type=int, default=16, help='Must match RD-2000 Program Control Channel (default: 16 here)')
    args = parser.parse_args()
    if not 1 <= args.channel <= 16:
        parser.error('channel must be between 1 and 16')
    connect_midi(args.midi_port)
    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    httpd.midi_channel = args.channel
    httpd.midi_port_query = args.midi_port
    print(f'Scene Finder on computer: http://127.0.0.1:{args.port}')
    print(f'On your iPhone (same Wi-Fi): http://{guess_ip()}:{args.port}')
    print(f'RD-2000 Program Control Channel: {args.channel}')
    print('MIDI connected:', MIDI_NAME or ('NO: ' + MIDI_ERROR))
    print('For trusted local networks only. Do not port-forward this service.')
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nStopping.')
    finally:
        httpd.server_close()
        if MIDI_OUT is not None:
            MIDI_OUT.close()

if __name__ == '__main__':
    main()
