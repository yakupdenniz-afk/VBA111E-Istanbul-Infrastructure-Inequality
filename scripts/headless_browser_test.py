import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import time
import urllib.parse
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME_CANDIDATES = [
    os.environ.get("CHROME_BIN", ""),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]
CHROME = next((p for p in CHROME_CANDIDATES if p and os.path.isfile(p)), CHROME_CANDIDATES[1])
PROFILE_DIR = os.path.join(ROOT, "cache", "_headless_profile")
SHOT_DIR = os.path.join(ROOT, "cache", "_qa_shots")


class SimpleCDP:
    def __init__(self, ws_url):
        u = urllib.parse.urlparse(ws_url)
        self.sock = socket.create_connection((u.hostname, u.port), timeout=20)
        key = base64.b64encode(os.urandom(16)).decode()
        path = u.path + ("?" + u.query if u.query else "")
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {u.hostname}:{u.port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        resp = b""
        while b"\r\n\r\n" not in resp:
            resp += self.sock.recv(4096)
        self.buf = resp.split(b"\r\n\r\n", 1)[1]
        self.msg_id = 0
        self.events = []

    def _recv_exact(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise ConnectionError("WebSocket closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send_text(self, text):
        data = text.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        length = len(data)
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def recv_frame(self):
        b1, b2 = self._recv_exact(2)
        opcode = b1 & 0x0F
        length = b2 & 0x7F
        if length == 126:
            length = struct.unpack("!H", self._recv_exact(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", self._recv_exact(8))[0]
        payload = self._recv_exact(length)
        if opcode == 9:
            self.sock.sendall(b"\x8a\x80\x00\x00\x00\x00")
            return self.recv_frame()
        if opcode == 8:
            raise ConnectionError("WS close")
        return payload.decode("utf-8", errors="replace")

    def call(self, method, params=None):
        self.msg_id += 1
        cid = self.msg_id
        self.send_text(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.recv_frame())
            if msg.get("id") == cid:
                return msg.get("result", {})
            self.events.append(msg)

    def eval_js(self, expr):
        res = self.call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        if "exceptionDetails" in res:
            print("JS_EVAL_EXCEPTION:", res["exceptionDetails"])
        return (res.get("result") or {}).get("value")

    def screenshot(self, filename):
        os.makedirs(SHOT_DIR, exist_ok=True)
        res = self.call("Page.captureScreenshot", {"format": "png"})
        data = base64.b64decode(res["data"])
        path = os.path.join(SHOT_DIR, filename)
        with open(path, "wb") as f:
            f.write(data)
        return path

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


def verify_info_btn(cdp, key):
    res = cdp.eval_js(f"""(async () => {{
        const btn = document.querySelector('.info-btn[data-info="{key}"]');
        if (!btn) return {{ ok: false, reason: 'missing_btn' }};
        btn.scrollIntoView({{ block: 'center', behavior: 'instant' }});
        await new Promise(r => setTimeout(r, 60));
        btn.click();
        await new Promise(r => setTimeout(r, 220));
        const pop = document.getElementById('infoPopover');
        const isOpen = pop.classList.contains('open');
        const lines = pop.querySelectorAll('.ip-line').length;
        const r = pop.getBoundingClientRect();
        const cs = getComputedStyle(pop);
        const inViewport = r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight && r.width > 220 && r.height > 80;
        const visible = cs.visibility === 'visible' && Number(cs.opacity) > 0.95;
        document.dispatchEvent(new KeyboardEvent('keydown', {{ key: 'Escape' }}));
        const closedAfterEsc = !pop.classList.contains('open');
        return {{ ok: isOpen && lines === 3 && inViewport && visible && closedAfterEsc, lines, inViewport, visible, closedAfterEsc, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }};
    }})()""")
    assert res and res.get("ok"), f"Info popover check failed for {key}: {res}"
    return res


def main():
    env = dict(os.environ)
    py_dir = os.path.dirname(sys.executable)
    lib_bin = os.path.join(py_dir, "Library", "bin")
    env["PATH"] = f"{py_dir};{lib_bin};" + env.get("PATH", "")
    env["QUIET_LOGS"] = "1"
    srv_proc = None
    try:
        requests.get("http://127.0.0.1:8050/api/health", timeout=1)
    except Exception:
        srv_proc = subprocess.Popen(
            [sys.executable, os.path.join(ROOT, "server.py")],
            cwd=ROOT,
            env=env,
        )
        time.sleep(2.0)

    if os.path.isdir(PROFILE_DIR):
        shutil.rmtree(PROFILE_DIR, ignore_errors=True)
    os.makedirs(PROFILE_DIR, exist_ok=True)

    debug_port = 9299
    proc = subprocess.Popen(
        [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--window-size=1480,960",
            f"--remote-debugging-port={debug_port}",
            f"--user-data-dir={PROFILE_DIR}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        live = requests.get("http://127.0.0.1:8050/api/live", timeout=30).json()
        news = live.get("news") or []
        print(f"=== /api/live TOPLAM HABER SAYISI: {len(news)} ===")
        for idx, item in enumerate(news, 1):
            print(f"  {idx:02d}. [{item['kategori']} | {item['tip']} | {item['ilceler']}] {item['baslik']} ({item['kaynak_medya']})")
        print("=== HABER LISTESI SONU ===\n")

        ws_url = None
        for _ in range(40):
            try:
                tabs = requests.get(f"http://127.0.0.1:{debug_port}/json", timeout=2).json()
                for t in tabs:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        ws_url = t["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                time.sleep(0.25)
        assert ws_url, "Chrome CDP bağlantısı kurulamadı!"

        cdp = SimpleCDP(ws_url)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Log.enable")
        cdp.call("Emulation.setDeviceMetricsOverride", {"width": 1480, "height": 960, "deviceScaleFactor": 1, "mobile": False})

        cdp.call("Page.navigate", {"url": "http://127.0.0.1:8050/"})
        tab1 = None
        for _ in range(50):
            time.sleep(0.4)
            tab1 = cdp.eval_js("""(() => {
                if (!document.body) return null;
                return {
                    theme: document.documentElement.getAttribute('data-theme'),
                    bodyBg: getComputedStyle(document.body).backgroundColor,
                    feats: (typeof GEOJSON_DATA !== 'undefined' && GEOJSON_DATA) ? GEOJSON_DATA.features.length : 0,
                    dists: (typeof APP_DATA !== 'undefined' && APP_DATA) ? APP_DATA.districts.length : 0,
                    labels: document.querySelectorAll('.district-label').length,
                    infoBtnTotal: document.querySelectorAll('.info-btn').length
                };
            })()""")
            if tab1 and tab1.get("labels") == 39:
                break
        print("TAB 1 (Light Theme & 39 Districts):", tab1)
        if not (tab1 and tab1.get("labels") == 39):
            print("EARLY EVENTS:", cdp.events)
        assert tab1["theme"] == "light" and tab1["feats"] == 39 and tab1["dists"] == 39 and tab1["labels"] == 39
        assert tab1["infoBtnTotal"] >= 19, f"Expected >=19 info buttons, got {tab1['infoBtnTotal']}"

        for k in ("map_layers", "el_weekly", "el_detail"):
            verify_info_btn(cdp, k)

        # Open el_weekly popover for visual screenshot check
        cdp.eval_js("document.querySelector('.info-btn[data-info=\"el_weekly\"]').click()")
        time.sleep(0.25)
        s1_light = cdp.screenshot("tab1_light_popover.png")
        cdp.eval_js("closeInfoPopover()")

        # Test Dark Mode Toggle & back to Light Mode
        cdp.eval_js("document.getElementById('themeToggle').click()")
        time.sleep(0.4)
        dark_chk = cdp.eval_js("""(() => ({
            theme: document.documentElement.getAttribute('data-theme'),
            saved: localStorage.getItem('IST_PORTAL_THEME'),
            bodyBg: getComputedStyle(document.body).backgroundColor
        }))()""")
        print("DARK MODE TOGGLE:", dark_chk)
        assert dark_chk["theme"] == "dark" and dark_chk["saved"] == "dark"
        s1_dark = cdp.screenshot("tab1_dark.png")

        cdp.eval_js("document.getElementById('themeToggle').click()")
        time.sleep(0.3)

        # Test Water Mode info buttons (su_monthly, su_detail) + Kadıköy mahalle polygons
        cdp.eval_js("""(async () => {
            document.getElementById('lyrSu100k').click();
            await new Promise(r => setTimeout(r, 350));
            selectDistrict('Kadıköy', true);
            await new Promise(r => setTimeout(r, 1200));
        })()""")
        time.sleep(1.8)
        for k in ("su_monthly", "su_detail"):
            verify_info_btn(cdp, k)
        cdp.eval_js("document.getElementById('lyrSes').click()")
        time.sleep(0.2)

        # 2. Tab 2: Plotly 4 Charts & 4 Info Popovers
        cdp.eval_js("document.getElementById('tabBtn2').click()")
        for _ in range(30):
            time.sleep(0.4)
            ready = cdp.eval_js("Boolean(typeof Plotly !== 'undefined' && (document.getElementById('fig4Plot').data || []).length >= 1)")
            if ready:
                break
        for k in ("fig1", "fig2", "fig3", "fig4"):
            verify_info_btn(cdp, k)
        cdp.eval_js("document.querySelector('.info-btn[data-info=\"fig1\"]').click()")
        time.sleep(0.25)
        s2_light = cdp.screenshot("tab2_light_popover.png")
        cdp.eval_js("closeInfoPopover()")

        # 3. Tab 3: Compare, 967 Mahalle, 23 Tests & 3 Info Popovers
        cdp.eval_js("document.getElementById('tabBtn3').click()")
        time.sleep(0.6)
        for k in ("cmp_districts", "mah_table", "stats_table"):
            verify_info_btn(cdp, k)
        s3_light = cdp.screenshot("tab3_light.png")

        # 4. Tab 4: Live Outage News & Bilingual Toggle
        cdp.eval_js("document.getElementById('tabBtn4').click()")
        time.sleep(0.8)
        tab4 = cdp.eval_js("""(() => ({
            srcCards: document.querySelectorAll('#liveSourceStrip .src-card').length,
            newsCards: document.querySelectorAll('#liveNewsList .news-card').length,
            ckanRows: document.querySelectorAll('#liveCkanTbody tr').length
        }))()""")
        print("TAB 4 (Live News):", tab4)
        s4_light = cdp.screenshot("tab4_light.png")

        # 5. Tab 5: Extra Analyses Tab
        cdp.eval_js("document.getElementById('tabBtn5').click()")
        time.sleep(1.0)
        tab5 = cdp.eval_js("""(() => {
            const view = document.getElementById('extraView');
            return {
                active: Boolean(view && view.classList.contains('active')),
                textLen: view ? view.textContent.trim().length : 0
            };
        })()""")
        print("TAB 5 (Extra Analyses):", tab5)
        assert tab5["active"] and tab5["textLen"] > 100

        # Verify EN/TR translation of open info popover (handles either 'en' or 'tr' default LANG)
        cdp.eval_js("document.getElementById('tabBtn3').click()")
        time.sleep(0.3)
        bilingual_pop = cdp.eval_js("""(() => {
            document.querySelector('.info-btn[data-info="cmp_districts"]').click();
            const firstText = document.getElementById('infoPopover').textContent;
            document.getElementById('langToggle').click();
            const secondText = document.getElementById('infoPopover').textContent;
            document.getElementById('langToggle').click();
            closeInfoPopover();
            const combined = firstText + ' ' + secondText;
            return { hasTr: combined.includes('Ne gösterir:'), hasEn: combined.includes('Shows:') };
        })()""")
        print("BILINGUAL POPOVER CHECK:", bilingual_pop)
        assert bilingual_pop["hasTr"] and bilingual_pop["hasEn"]

        errors = []
        for ev in cdp.events:
            m = ev.get("method", "")
            p = ev.get("params", {})
            if m == "Runtime.exceptionThrown":
                errors.append(f"EXCEPTION: {p.get('exceptionDetails', {}).get('text')}")
            elif m == "Runtime.consoleAPICalled" and p.get("type") == "error":
                errors.append(f"CONSOLE_ERROR: {p.get('args')}")
            elif m == "Log.entryAdded" and (p.get("entry") or {}).get("level") == "error":
                entry = p["entry"]
                errors.append(f"LOG_ERROR: {entry.get('text')} ({entry.get('url')})")
        print("CONSOLE/RUNTIME ERRORS:", len(errors), errors)
        print("ALL 12/12 INFO POPOVERS VERIFIED UNCLIPPED!")
        print("SCREENSHOTS:", s1_light, s1_dark, s2_light, s3_light, s4_light)

        cdp.close()
        assert len(errors) == 0, f"Console errors found: {errors}"
        print("\nHEADLESS CHROME E2E QA: 100% PASS (ZERO CONSOLE ERRORS)!")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        if srv_proc is not None:
            srv_proc.terminate()
            try:
                srv_proc.wait(timeout=5)
            except Exception:
                srv_proc.kill()
            print("Test server terminated cleanly.")
        shutil.rmtree(PROFILE_DIR, ignore_errors=True)


if __name__ == "__main__":
    main()
