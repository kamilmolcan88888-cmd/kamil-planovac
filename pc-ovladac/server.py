#!/usr/bin/env python3
"""PC Ovládač – Metro (Windows Phone 8) štýl.

Spusti na PC:  python server.py
Na mobile otvor URL, ktorú server vypíše (rovnaká Wi-Fi).
Žiadne externé knižnice – len štandardná knižnica Pythonu 3.8+.
Voliteľne: `pip install pycaw comtypes` → presná hlasitosť (slider) na Windows.
"""
import ctypes
import json
import os
import platform
import secrets
import socket
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("OVLADAC_PORT", "8765"))
BASE = Path(__file__).resolve().parent
PIN_FILE = BASE / "pin.txt"
IS_WIN = platform.system() == "Windows"


def load_pin() -> str:
    env = os.environ.get("OVLADAC_PIN")
    if env:
        return env
    if PIN_FILE.exists():
        return PIN_FILE.read_text().strip()
    pin = f"{secrets.randbelow(10**4):04d}"
    PIN_FILE.write_text(pin)
    return pin


PIN = load_pin()


# ---------------------------------------------------------------- Windows ---
if IS_WIN:
    user32 = ctypes.windll.user32
    VK = {"vol_up": 0xAF, "vol_down": 0xAE, "mute": 0xAD,
          "play": 0xB3, "next": 0xB0, "prev": 0xB1}

    def press(vk: int, times: int = 1):
        for _ in range(times):
            user32.keybd_event(vk, 0, 0, 0)
            user32.keybd_event(vk, 0, 2, 0)  # KEYEVENTF_KEYUP

    def _endpoint():
        try:
            from comtypes import CLSCTX_ALL, CoInitialize
            from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
            CoInitialize()
            dev = AudioUtilities.GetSpeakers()
            iface = dev.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
            return ctypes.cast(iface, ctypes.POINTER(IAudioEndpointVolume))
        except Exception:
            return None

    def get_volume():
        ep = _endpoint()
        if not ep:
            return None
        return {"level": round(ep.GetMasterVolumeLevelScalar() * 100),
                "muted": bool(ep.GetMute())}

    def set_volume(level: int):
        ep = _endpoint()
        if not ep:
            return False
        ep.SetMasterVolumeLevelScalar(max(0, min(100, level)) / 100, None)
        return True

    def run(cmd):
        subprocess.Popen(cmd, shell=False, creationflags=0x08000000)  # no window

    ACTIONS = {
        "shutdown": lambda: run(["shutdown", "/s", "/t", "15"]),
        "restart": lambda: run(["shutdown", "/r", "/t", "15"]),
        "cancel": lambda: run(["shutdown", "/a"]),
        "sleep": lambda: run(["rundll32.exe", "powrprof.dll,SetSuspendState", "0,1,0"]),
        "lock": lambda: user32.LockWorkStation(),
        "monitor_off": lambda: user32.SendMessageW(0xFFFF, 0x0112, 0xF170, 2),
        "vol_up": lambda: press(VK["vol_up"], 2),      # ~+4 %
        "vol_down": lambda: press(VK["vol_down"], 2),  # ~-4 %
        "mute": lambda: press(VK["mute"]),
        "play": lambda: press(VK["play"]),
        "next": lambda: press(VK["next"]),
        "prev": lambda: press(VK["prev"]),
    }

# ------------------------------------------------------------------ Linux ---
else:
    def sh(*cmd):
        try:
            return subprocess.run(cmd, capture_output=True, text=True, timeout=5).stdout
        except Exception:
            return ""

    def get_volume():
        out = sh("pactl", "get-sink-volume", "@DEFAULT_SINK@")
        if "%" not in out:
            return None
        level = int(out.split("%")[0].split()[-1])
        muted = "yes" in sh("pactl", "get-sink-mute", "@DEFAULT_SINK@")
        return {"level": level, "muted": muted}

    def set_volume(level: int):
        sh("pactl", "set-sink-volume", "@DEFAULT_SINK@", f"{max(0, min(100, level))}%")
        return True

    ACTIONS = {
        "shutdown": lambda: sh("shutdown", "-h", "+1"),
        "restart": lambda: sh("shutdown", "-r", "+1"),
        "cancel": lambda: sh("shutdown", "-c"),
        "sleep": lambda: sh("systemctl", "suspend"),
        "lock": lambda: sh("loginctl", "lock-session"),
        "monitor_off": lambda: sh("xset", "dpms", "force", "off"),
        "vol_up": lambda: sh("pactl", "set-sink-volume", "@DEFAULT_SINK@", "+5%"),
        "vol_down": lambda: sh("pactl", "set-sink-volume", "@DEFAULT_SINK@", "-5%"),
        "mute": lambda: sh("pactl", "set-sink-mute", "@DEFAULT_SINK@", "toggle"),
        "play": lambda: sh("playerctl", "play-pause"),
        "next": lambda: sh("playerctl", "next"),
        "prev": lambda: sh("playerctl", "previous"),
    }


# ----------------------------------------------------------------- server ---
class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stdout.write("  %s  %s\n" % (self.client_address[0], fmt % args))

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _authed(self) -> bool:
        return secrets.compare_digest(self.headers.get("X-Pin", ""), PIN)

    def do_GET(self):
        path = urlparse(self.path).path
        if path in ("/", "/index.html"):
            return self._send(200, (BASE / "index.html").read_bytes(), "text/html; charset=utf-8")
        if path == "/api/status":
            if not self._authed():
                return self._send(401, {"error": "pin"})
            return self._send(200, {"host": socket.gethostname(),
                                    "os": platform.system(),
                                    "volume": get_volume()})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        url = urlparse(self.path)
        if not self._authed():
            return self._send(401, {"error": "pin"})
        if url.path == "/api/volume":
            q = parse_qs(url.query)
            try:
                ok = set_volume(int(q.get("level", ["-1"])[0]))
            except ValueError:
                return self._send(400, {"error": "level"})
            return self._send(200, {"ok": ok, "volume": get_volume()})
        if url.path.startswith("/api/action/"):
            name = url.path.rsplit("/", 1)[-1]
            fn = ACTIONS.get(name)
            if not fn:
                return self._send(404, {"error": "unknown action"})
            try:
                fn()
            except Exception as e:  # noqa: BLE001
                return self._send(500, {"error": str(e)})
            return self._send(200, {"ok": True, "volume": get_volume()})
        self._send(404, {"error": "not found"})


def lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


if __name__ == "__main__":
    print("\n  PC OVLÁDAČ")
    print(f"  Otvor na mobile:  http://{lan_ip()}:{PORT}")
    print(f"  PIN:              {PIN}   (zmeníš v pin.txt)\n")
    try:
        ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
