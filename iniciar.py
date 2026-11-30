"""Serve this lab on loopback and open it in the user's default browser."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import argparse
import webbrowser
import json
from urllib.request import urlopen

parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int)
parser.add_argument("--sin-navegador", action="store_true")
options = parser.parse_args()
class LabHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/diagnostico-aws":
            return super().do_GET()
        try:
            with urlopen("https://vehiculo-iot-erik.duckdns.org/health", timeout=6) as response:
                data = json.load(response)
            body = json.dumps({key: data.get(key) for key in ("api", "database")}).encode()
        except (OSError, ValueError, AttributeError):
            self.send_error(502, "AWS no respondio al diagnostico")
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript",
                      ".mjs": "text/javascript", ".wasm": "application/wasm"}

handler = partial(LabHandler, directory=str(Path(__file__).resolve().parent))
def bind_server():
    if options.port is not None:
        return ThreadingHTTPServer(("127.0.0.1", options.port), handler)
    try:
        return ThreadingHTTPServer(("127.0.0.1", 15733), handler)
    except OSError:
        return ThreadingHTTPServer(("127.0.0.1", 0), handler)

with bind_server() as server:
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"Laboratorio de gestos: {url}\nMantén esta ventana abierta mientras uses la cámara.", flush=True)
    if not options.sin_navegador:
        Thread(target=webbrowser.open, args=(url,), daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
