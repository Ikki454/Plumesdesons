"""Serveur local de prévisualisation (non déployé, voir .vercelignore).

Sert le dossier du projet comme Vercel : applique les en-têtes globaux de
vercel.json (dont la CSP) pour vérifier qu'aucune ressource n'est bloquée,
et désactive le cache pour toujours voir la dernière version.

Usage, depuis la racine du projet :
    python tools/serve.py            (http://127.0.0.1:8765)
    python tools/serve.py 9000
"""

import http.server
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765

config = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
GLOBAL_HEADERS = [
    (h["key"], h["value"])
    for rule in config.get("headers", [])
    if rule.get("source") == "/(.*)"
    for h in rule["headers"]
    # upgrade-insecure-requests casserait le http local : retiré ici seulement.
]


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        for key, value in GLOBAL_HEADERS:
            if key == "Content-Security-Policy":
                value = value.replace("; upgrade-insecure-requests", "")
            self.send_header(key, value)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"http://127.0.0.1:{PORT}/")
    server.serve_forever()
