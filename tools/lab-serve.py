#!/usr/bin/env python3
"""Runs the Team Lab on this computer:  python3 tools/lab-serve.py [--lan] [--port 8820]
Only this computer can open it, unless --lan is given (then a tablet on the same Wi-Fi can too)."""
import argparse, functools, socket
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')  # browsers must not keep a copy: after a change, an old one showed up in Safari
        super().end_headers()
    def log_message(self, *a):
        pass

ap = argparse.ArgumentParser(); ap.add_argument('--lan', action='store_true'); ap.add_argument('--port', type=int, default=8820); a = ap.parse_args()
site = Path(__file__).resolve().parent.parent / 'site'
srv = ThreadingHTTPServer(('0.0.0.0' if a.lan else '127.0.0.1', a.port), functools.partial(Handler, directory=str(site)))
print(f'Team Lab: http://localhost:{a.port}/#/turns', flush=True)
if a.lan:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try: s.connect(('10.255.255.255', 1)); print(f'On your Wi-Fi: http://{s.getsockname()[0]}:{a.port}/#/turns', flush=True)
    except OSError: pass
    finally: s.close()
try: srv.serve_forever()
except KeyboardInterrupt: pass
