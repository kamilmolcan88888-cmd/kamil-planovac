#!/usr/bin/env python3
"""Prenos súborov iPhone <-> Windows PC cez domácu Wi-Fi.

Spusti na PC (SPUSTIT.bat), na iPhone naskenuj QR kód. Žiadna appka v mobile,
žiadny cloud - súbory idú priamo cez lokálnu sieť do priečinka "Prenos".
Potrebuje len Python 3.8+ (knižnica qrcode je voliteľná - kvôli QR kódu).
"""
import json
import mimetypes
import os
import re
import secrets
import socket
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

PORT = 8765
BASE = Path(__file__).resolve().parent
FOLDER = BASE / "Prenos"
CONFIG = BASE / "prenos_config.json"
CHUNK = 1024 * 1024


def load_token():
    """Token ostáva rovnaký medzi spusteniami, aby fungovala záložka v iPhone."""
    try:
        return json.loads(CONFIG.read_text(encoding="utf-8"))["token"]
    except Exception:
        token = secrets.token_urlsafe(9)
        CONFIG.write_text(json.dumps({"token": token}), encoding="utf-8")
        return token


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # nič sa neposiela, len zistí rozhranie
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def safe_name(raw):
    """Očistí názov súboru (žiadne cesty, žiadne znaky zakázané vo Windows)."""
    name = os.path.basename(raw.replace("\\", "/"))
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")
    return name[:180] or "subor"


def unique_path(name):
    path = FOLDER / name
    stem, suffix = path.stem, path.suffix
    n = 1
    while path.exists():
        path = FOLDER / f"{stem} ({n}){suffix}"
        n += 1
    return path


def qr_svg(text):
    try:
        import qrcode
    except ImportError:
        return None
    qr = qrcode.QRCode(border=2)
    qr.add_data(text)
    qr.make(fit=True)
    m = qr.get_matrix()
    rects = "".join(
        f'<rect x="{x}" y="{y}" width="1" height="1"/>'
        for y, row in enumerate(m) for x, on in enumerate(row) if on
    )
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {len(m)} {len(m)}" '
            f'shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/>'
            f'{rects}</svg>')


TOKEN = load_token()
IP = lan_ip()
PHONE_URL = f"http://{IP}:{PORT}/?t={TOKEN}"


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    # ---------- pomocné ----------
    def is_local(self):
        return self.client_address[0] in ("127.0.0.1", "::1")

    def authorized(self, query):
        if self.is_local():
            return True
        return secrets.compare_digest(query.get("t", [""])[0], TOKEN)

    def send_body(self, code, body, ctype="application/json; charset=utf-8"):
        if isinstance(body, (dict, list)):
            body = json.dumps(body)
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def file_from_query(self, query):
        path = FOLDER / safe_name(query.get("name", [""])[0])
        return path if path.is_file() else None

    # ---------- GET ----------
    def do_GET(self):
        url = urlparse(self.path)
        query = parse_qs(url.query)
        if not self.authorized(query):
            return self.send_body(403, "Neplatný odkaz. Naskenuj QR kód z PC znova.",
                                  "text/plain; charset=utf-8")
        if url.path == "/":
            return self.send_body(200, PAGE, "text/html; charset=utf-8")
        if url.path == "/api/info":
            return self.send_body(200, {
                "local": self.is_local(), "url": PHONE_URL,
                "folder": str(FOLDER), "qr": qr_svg(PHONE_URL) is not None})
        if url.path == "/api/list":
            files = []
            for p in FOLDER.iterdir():
                if p.is_file() and not p.name.endswith(".part"):
                    st = p.stat()
                    files.append({"name": p.name, "size": st.st_size, "mtime": st.st_mtime})
            files.sort(key=lambda f: f["mtime"], reverse=True)
            return self.send_body(200, files)
        if url.path == "/qr.svg" and self.is_local():
            svg = qr_svg(PHONE_URL)
            return self.send_body(200 if svg else 404, svg or "", "image/svg+xml")
        if url.path == "/api/open" and self.is_local():
            if hasattr(os, "startfile"):
                os.startfile(FOLDER)  # noqa: S606 - otvorí Prieskumníka
            return self.send_body(200, {"ok": True})
        if url.path == "/file":
            return self.send_file(query)
        self.send_body(404, {"error": "not found"})

    def send_file(self, query):
        path = self.file_from_query(query)
        if not path:
            return self.send_body(404, {"error": "Súbor neexistuje"})
        size = path.stat().st_size
        start, end, code = 0, size - 1, 200
        m = re.match(r"bytes=(\d*)-(\d*)$", self.headers.get("Range", ""))
        if m and size and (m.group(1) or m.group(2)):
            if m.group(1):
                start = int(m.group(1))
                end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
            else:
                start = max(size - int(m.group(2)), 0)
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            code = 206
        length = end - start + 1 if size else 0
        ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        disp = "attachment" if query.get("dl") else "inline"
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Disposition", f"{disp}; filename*=UTF-8''{quote(path.name)}")
        if code == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        with open(path, "rb") as f:
            f.seek(start)
            left = length
            while left > 0:
                data = f.read(min(CHUNK, left))
                if not data:
                    break
                try:
                    self.wfile.write(data)
                except (BrokenPipeError, ConnectionError):
                    return
                left -= len(data)

    # ---------- POST ----------
    def do_POST(self):
        url = urlparse(self.path)
        query = parse_qs(url.query)
        if not self.authorized(query):
            self.close_connection = True
            return self.send_body(403, {"error": "Neplatný odkaz"})
        if url.path == "/api/upload":
            return self.upload(query)
        if url.path == "/api/delete":
            path = self.file_from_query(query)
            if not path:
                return self.send_body(404, {"error": "Súbor neexistuje"})
            path.unlink()
            return self.send_body(200, {"ok": True})
        self.send_body(404, {"error": "not found"})

    def upload(self, query):
        try:
            left = int(self.headers["Content-Length"])
        except (TypeError, ValueError):
            self.close_connection = True
            return self.send_body(411, {"error": "Chýba veľkosť súboru"})
        target = unique_path(safe_name(unquote(query.get("name", ["subor"])[0])))
        part = target.with_name(target.name + ".part")
        try:
            with open(part, "wb") as f:
                while left > 0:
                    data = self.rfile.read(min(CHUNK, left))
                    if not data:
                        raise ConnectionError("prerušené")
                    f.write(data)
                    left -= len(data)
            part.replace(target)
        except (OSError, ConnectionError) as e:
            part.unlink(missing_ok=True)
            self.close_connection = True
            return self.send_body(500, {"error": str(e)})
        print(f"  + prijaté: {target.name}")
        self.send_body(200, {"ok": True, "name": target.name})


PAGE = r"""<!doctype html>
<html lang="sk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Prenos">
<title>Prenos súborov</title>
<style>
:root{--bg:#f3f4f6;--card:#fff;--tx:#111827;--mut:#6b7280;--acc:#2563eb;--line:#e5e7eb;--bad:#dc2626}
@media(prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#1a1d24;--tx:#f3f4f6;--mut:#9ca3af;--acc:#3b82f6;--line:#2a2e38}}
*{box-sizing:border-box}
body{margin:0;font:16px/1.4 -apple-system,"Segoe UI",sans-serif;background:var(--bg);color:var(--tx);
padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom))}
main{max-width:720px;margin:0 auto}
h1{font-size:22px;margin:4px 0 14px}
.card{background:var(--card);border-radius:14px;padding:16px;margin-bottom:14px}
#drop{border:2px dashed var(--line);text-align:center;transition:.15s}
#drop.over{border-color:var(--acc)}
button,.btn{font:inherit;border:0;border-radius:10px;padding:12px 16px;cursor:pointer;
background:var(--acc);color:#fff;font-weight:600;text-decoration:none;display:inline-block}
.big{width:100%;padding:16px;font-size:18px}
.sec{background:transparent;color:var(--acc);border:1px solid var(--line);padding:8px 12px;font-weight:500}
.del{color:var(--bad)}
.mut{color:var(--mut);font-size:14px}
progress{width:100%;height:10px;margin-top:10px}
.row{display:flex;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.row:first-child{border-top:0}
.thumb{width:52px;height:52px;border-radius:8px;object-fit:cover;background:var(--bg);flex:none;
display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:var(--mut)}
.info{flex:1;min-width:0}
.name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
#pc{display:none;gap:16px;align-items:center;flex-wrap:wrap}
#pc img{width:170px;height:170px;border-radius:8px}
code{word-break:break-all;font-size:14px}
</style></head><body><main>
<h1>Prenos súborov</h1>

<div class="card" id="pc">
  <img id="qr" alt="QR kód">
  <div style="flex:1;min-width:220px">
    <b>Pripojenie iPhonu</b>
    <p class="mut" style="margin:6px 0">Naskenuj QR kód fotoaparátom (iPhone musí byť na rovnakej Wi-Fi)
    alebo otvor v Safari:</p>
    <code id="url"></code>
    <p><button class="sec" id="open">Otvoriť priečinok Prenos</button></p>
  </div>
</div>

<div class="card" id="drop">
  <input type="file" id="pick" multiple hidden>
  <button class="big" id="send">Poslať fotky / súbory</button>
  <p class="mut" id="hint" style="margin:10px 0 0"></p>
  <progress id="bar" max="1" value="0" hidden></progress>
</div>

<div class="card">
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
    <b>Súbory v priečinku</b><button class="sec" id="refresh">Obnoviť</button>
  </div>
  <div id="list"></div>
</div>
</main>
<script>
const T = new URLSearchParams(location.search).get('t') || '';
const api = (p, q = '') => p + '?t=' + encodeURIComponent(T) + q;
const $ = id => document.getElementById(id);
const IMG = /\.(jpe?g|png|gif|webp|bmp|svg)$/i;
const fmt = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' kB'
  : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e;
};
let busy = false;

async function load() {
  let files;
  try { files = await (await fetch(api('/api/list'))).json(); }
  catch { $('list').replaceChildren(el('p', {className: 'mut', textContent: 'PC neodpovedá – beží na ňom program?'})); return; }
  if (!files.length) { $('list').replaceChildren(el('p', {className: 'mut', textContent: 'Zatiaľ žiadne súbory.'})); return; }
  $('list').replaceChildren(...files.map(f => {
    const q = '&name=' + encodeURIComponent(f.name);
    const thumb = IMG.test(f.name)
      ? el('img', {className: 'thumb', loading: 'lazy', src: api('/file', q)})
      : el('div', {className: 'thumb', textContent: (f.name.split('.').pop() || '?').slice(0, 5).toUpperCase()});
    const del = el('button', {className: 'sec del', textContent: 'Zmazať'});
    del.onclick = async () => {
      if (!confirm('Zmazať ' + f.name + '?')) return;
      await fetch(api('/api/delete', q), {method: 'POST'}); load();
    };
    return el('div', {className: 'row'}, thumb, el('div', {className: 'info'},
      el('div', {className: 'name', textContent: f.name}),
      el('div', {className: 'mut', textContent: fmt(f.size) + ' · ' + new Date(f.mtime * 1000).toLocaleString('sk-SK')}),
      el('div', {className: 'acts'},
        el('a', {className: 'btn sec', textContent: 'Otvoriť', href: api('/file', q), target: '_blank'}),
        el('a', {className: 'btn sec', textContent: 'Stiahnuť', href: api('/file', q + '&dl=1')}),
        del)));
  }));
}

function sendOne(file, done, total) {
  return new Promise((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open('POST', api('/api/upload', '&name=' + encodeURIComponent(file.name)));
    x.upload.onprogress = e => { $('bar').value = (done + e.loaded) / total; };
    x.onload = () => x.status === 200 ? ok() : fail(new Error(x.responseText));
    x.onerror = () => fail(new Error('spojenie zlyhalo'));
    x.send(file);
  });
}

async function sendAll(list) {
  const files = [...list];
  if (!files.length || busy) return;
  busy = true; $('send').disabled = true; $('bar').hidden = false; $('bar').value = 0;
  const total = files.reduce((s, f) => s + f.size, 0) || 1;
  let done = 0, n = 0;
  try {
    for (const f of files) {
      $('hint').textContent = 'Posielam ' + (++n) + ' / ' + files.length + ': ' + f.name;
      await sendOne(f, done, total); done += f.size;
    }
    $('hint').textContent = 'Hotovo – odoslané: ' + files.length;
  } catch (e) { $('hint').textContent = 'Chyba: ' + e.message; }
  busy = false; $('send').disabled = false; $('bar').hidden = true; $('pick').value = ''; load();
}

$('send').onclick = () => $('pick').click();
$('pick').onchange = e => sendAll(e.target.files);
$('refresh').onclick = load;
const drop = $('drop');
['dragenter', 'dragover'].forEach(n => addEventListener(n, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(n => addEventListener(n, e => { e.preventDefault(); drop.classList.remove('over'); }));
addEventListener('drop', e => sendAll(e.dataTransfer.files));

fetch(api('/api/info')).then(r => r.json()).then(i => {
  if (i.local) {
    $('pc').style.display = 'flex'; $('url').textContent = i.url;
    if (i.qr) $('qr').src = '/qr.svg'; else $('qr').remove();
    $('open').onclick = () => fetch('/api/open');
    $('hint').textContent = 'Alebo sem súbory pretiahni myšou. Ukladajú sa do: ' + i.folder;
  } else {
    $('hint').textContent = 'Tip: Zdieľať → Pridať na plochu a máš to ako appku.';
  }
});
load(); setInterval(() => { if (!busy && !document.hidden) load(); }, 5000);
</script></body></html>
"""


def main():
    FOLDER.mkdir(exist_ok=True)
    try:
        server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    except OSError:
        print(f"Port {PORT} je obsadený - program už asi beží. Otvor http://localhost:{PORT}")
        webbrowser.open(f"http://localhost:{PORT}")
        return
    server.daemon_threads = True
    print("=" * 56)
    print("  PRENOS SÚBOROV  iPhone <-> PC")
    print("=" * 56)
    print(f"  Priečinok:  {FOLDER}")
    print(f"  Na PC:      http://localhost:{PORT}")
    print(f"  Na iPhone:  {PHONE_URL}")
    print("  (QR kód je na stránke, ktorá sa práve otvorila v prehliadači)")
    print("  Ukončenie: zavri toto okno alebo Ctrl+C")
    print("=" * 56)
    threading.Timer(0.8, webbrowser.open, [f"http://localhost:{PORT}"]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nUkončené.")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()
