#!/usr/bin/env python3
# TubeHaus kiosk control dashboard server.
# Serves deploy/config/control-dashboard.html on :8766.
# Run: python3 control-server.py  (then open http://<pi-ip>:8766)
import http.server, os, socketserver

PORT = int(os.environ.get("CONTROL_PORT", "8766"))
HERE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(HERE, "control-dashboard.html")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=HERE, **k)

    def do_GET(self):
        if self.path == "/health":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok": true}')
            return
        if self.path in ("/", "/index.html", "/control"):
            self.path = "/control-dashboard.html"
        return super().do_GET()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
        print("control dashboard on http://0.0.0.0:%d" % PORT)
        httpd.serve_forever()
