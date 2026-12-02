"""Lokaler Entwicklungs-Server ohne Browser-Cache.

Start:  py dev_server.py        ->  http://localhost:5500
Nur zum Testen auf dem eigenen Computer – fuer GitHub Pages nicht noetig.
"""
import functools
import http.server
import os

PORT = 5500


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    root = os.path.dirname(os.path.abspath(__file__))
    handler = functools.partial(NoCacheHandler, directory=root)
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as httpd:
        print(f"IronPace laeuft auf http://localhost:{PORT}")
        httpd.serve_forever()
