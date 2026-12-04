#!/usr/bin/env python3
# CEC volume bridge for the TubeHaus kiosk.
# Listens to the TV remote's keys over HDMI-CEC (the Pi advertises as an Audio
# System, logical address 5) and exposes software volume at
# http://127.0.0.1:PORT/volume for the autoplay extension to apply to the <video>.
#
# Universal remote support:
#  - CEC_KEY_MAP (JSON) maps a CEC operand (hex) to an action:
#      volume_up, volume_down, mute_toggle, track_next, track_prev
#  - Defaults cover the most common User Control Pressed codes (0x41/0x42/0x43
#    volume, 0x46/0x47 next/prev track). Remotes that differ can be mapped via
#    CEC_KEY_MAP without editing code.
#  - CEC_DEBUG=1 logs every received TRAFFIC line so a user can read their
#    remote's codes off the journal/log and add them to CEC_KEY_MAP.
#  - track_next/track_prev are returned by /volume until the extension reads
#    them (cleared after each read), letting any remote skip between videos.
import json, os, signal, socket, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, HTTPServer

STATE_FILE = os.environ.get("CEC_STATE_FILE", "/home/user/.kiosk_volume")
PORT = int(os.environ.get("CEC_PORT", "8765"))
DEFAULT_VOL = int(os.environ.get("CEC_DEFAULT_VOL", "80"))
STEP = int(os.environ.get("CEC_STEP", "5"))
CEC_NAME = os.environ.get("CEC_NAME", "TubeHaus")
LOG_FILE = os.environ.get("CEC_LOG_FILE", "/home/user/cec_volume.log")
HANDLE_POWER = os.environ.get("CEC_HANDLE_POWER", "0") == "1"
CEC_DEBUG = os.environ.get("CEC_DEBUG", "0") == "1"

_KEY_MAP_ENV = os.environ.get("CEC_KEY_MAP", "")
DEFAULT_KEY_MAP = {
    "0x41": "volume_up",
    "0x42": "volume_down",
    "0x43": "mute_toggle",
    "0x46": "track_next",
    "0x47": "track_prev",
}
try:
    KEY_MAP = {int(k, 0): v for k, v in json.loads(_KEY_MAP_ENV).items()} if _KEY_MAP_ENV else {}
except (ValueError, TypeError):
    KEY_MAP = {}
KEY_MAP.update({int(k, 0): v for k, v in DEFAULT_KEY_MAP.items() if int(k, 0) not in KEY_MAP})

vol = DEFAULT_VOL
mute = False
track = None          # "next" | "prev" | None, returned once by /volume then cleared
lock = threading.Lock()
stop = threading.Event()


def log(msg):
    line = "[cec_volume] %s" % msg
    print(line, flush=True)
    if LOG_FILE:
        try:
            with open(LOG_FILE, "a") as f:
                f.write(line + "\n")
                f.flush()
        except Exception:
            pass


def debug(msg):
    if CEC_DEBUG:
        log(msg)


def load():
    global vol, mute
    try:
        with open(STATE_FILE) as f:
            d = json.load(f)
            vol = int(d.get("vol", DEFAULT_VOL))
            mute = bool(d.get("mute", False))
    except Exception:
        pass


def save():
    try:
        with open(STATE_FILE, "w") as f:
            json.dump({"vol": vol, "mute": mute}, f)
    except Exception:
        pass


def set_vol(v):
    global vol
    with lock:
        vol = max(0, min(100, v))
        if vol > 0:
            mute = False
        save()


def toggle_mute():
    global mute
    with lock:
        mute = not mute
        save()


def set_track(t):
    global track
    with lock:
        track = t


def pop_track():
    global track
    with lock:
        t = track
        track = None
        return t


def handle_power(pressed):
    if not HANDLE_POWER:
        return
    try:
        if pressed:
            subprocess.Popen(["cec-client", "-s", "-o", "TubeHaus"], stdout=subprocess.DEVNULL)
            time.sleep(0.3)
            subprocess.Popen(["echo", "on 0"], stdin=subprocess.PIPE)
    except Exception:
        pass


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            with lock:
                body = json.dumps({"ok": True, "vol": vol, "mute": mute}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self._cors()
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
            return
        if path != "/volume":
            self.send_response(404)
            self.end_headers()
            return
        global track
        with lock:
            t = track
            track = None
            body = json.dumps({"vol": vol, "mute": mute, "track": t}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self._cors()
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def serve():
    for attempt in range(10):
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("127.0.0.1", PORT))
            sock.listen(5)
            server = HTTPServer(("127.0.0.1", PORT), Handler, bind_and_activate=False)
            server.socket = sock
            server.server_activate()
            log("cec volume bridge on :%d vol=%d mute=%s" % (PORT, vol, mute))
            while not stop.is_set():
                server.handle_request()
            server.server_close()
            return
        except OSError as e:
            if e.errno == 98 and attempt < 9:
                time.sleep(0.5)
                continue
            raise


def parse_traffic(line):
    # Received frame: "TRAFFIC: [..] >> 05:44:41"  (addr:opcode:operand...)
    debug("traffic: " + line.strip())
    if ">>" not in line:
        return
    payload = line.split(">>", 1)[1].strip()
    parts = payload.split(":")
    if len(parts) < 2:
        return
    try:
        addr = int(parts[0], 16)
        opcode = int(parts[1], 16)
        operand = int(parts[2], 16) if len(parts) > 2 and parts[2] else None
    except ValueError:
        return
    dest = addr & 0x0F
    if dest not in (0x05, 0x0F):  # audio system or broadcast
        return
    if opcode != 0x44:  # User Control Pressed
        debug("ignored opcode 0x%x operand 0x%s" % (opcode, hex(operand) if operand is not None else None))
        return
    if operand is None:
        return
    action = KEY_MAP.get(operand)
    if action is None:
        debug("unmapped user-control operand 0x%x" % operand)
        return
    if action == "volume_up":
        set_vol(vol + STEP)
    elif action == "volume_down":
        set_vol(vol - STEP)
    elif action == "mute_toggle":
        toggle_mute()
    elif action == "track_next":
        set_track("next")
    elif action == "track_prev":
        set_track("prev")
    elif HANDLE_POWER and action == "power_off":
        handle_power(False)


def cec_client_cmd():
    return ["cec-client", "-t", "a", "-o", CEC_NAME]


def listen():
    backoff = 1.0
    while not stop.is_set():
        log("starting cec-client (%s)" % " ".join(cec_client_cmd()))
        try:
            p = subprocess.Popen(cec_client_cmd(), stdout=subprocess.PIPE,
                                 stderr=subprocess.STDOUT, text=True, bufsize=1)
        except FileNotFoundError:
            log("cec-client not installed; retrying in %ds" % backoff)
            if stop.wait(backoff):
                return
            backoff = min(backoff * 2, 30)
            continue
        except Exception as e:
            log("cec-client start failed: %s; retrying in %ds" % (e, backoff))
            if stop.wait(backoff):
                return
            backoff = min(backoff * 2, 30)
            continue
        backoff = 1.0
        for line in p.stdout:
            if stop.is_set():
                break
            if "TRAFFIC" in line:
                parse_traffic(line)
        p.stdout.close()
        try:
            p.terminate()
            p.wait(timeout=3)
        except Exception:
            try:
                p.kill()
            except Exception:
                pass
        if stop.is_set():
            break
        log("cec-client exited; reconnecting in %ds" % backoff)
        if stop.wait(backoff):
            return
        backoff = min(backoff * 2, 30)


def _signal(signum, frame):
    stop.set()


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, _signal)
    signal.signal(signal.SIGINT, _signal)
    load()
    save()
    threading.Thread(target=listen, daemon=True).start()
    serve()
    stop.set()
