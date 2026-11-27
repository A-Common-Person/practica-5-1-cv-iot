"""Serve this lab on loopback and open it in the user's default browser."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import webbrowser

parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=0)
parser.add_argument("--sin-navegador", action="store_true")
options = parser.parse_args()
class LabHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript",
                      ".mjs": "text/javascript", ".wasm": "application/wasm"}

handler = partial(LabHandler, directory=str(Path(__file__).resolve().parent))
with ThreadingHTTPServer(("127.0.0.1", options.port), handler) as server:
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"Laboratorio de gestos: {url}\nMantén esta ventana abierta mientras uses la cámara.", flush=True)
    if not options.sin_navegador:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
