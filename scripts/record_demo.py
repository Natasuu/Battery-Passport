"""Record a captioned demo video of the web app on a phone-sized screen.

    pip install -r requirements-dev.txt && python -m playwright install chromium
    python scripts/record_demo.py

Walks the board's demo story: scope check -> draft -> document upload with prefill -> review -> publish
-> buyer catalogue -> passport page and data request -> recycler view with live data -> compare -> provider
answers the request. Starts its own server on a temporary database, so passport.db is not touched.

Writes out/demo/battery-passport-demo.webm, .mp4 (if imageio-ffmpeg is installed) and screenshots.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "out" / "demo"
PORT = 8799
BASE = f"http://127.0.0.1:{PORT}"
W, H = 400, 860

CAPTION_JS = """(t) => {
  let c = document.getElementById('__cap');
  if (!c) {
    c = document.createElement('div'); c.id = '__cap';
    Object.assign(c.style, {position: 'fixed', left: '10px', right: '10px', bottom: '14px', zIndex: 9999,
      background: 'rgba(6,34,46,.93)', color: '#fff', padding: '12px 14px', borderRadius: '12px',
      font: '600 16px/1.35 system-ui, sans-serif', boxShadow: '0 6px 20px rgba(0,0,0,.3)', transition: 'opacity .3s'});
    document.body.appendChild(c);
  }
  c.style.opacity = t ? 1 : 0; c.textContent = t || '';
}"""


def wait_for_server():
    for _ in range(60):
        try:
            urllib.request.urlopen(f"{BASE}/health", timeout=1)
            return
        except OSError:
            time.sleep(0.5)
    raise RuntimeError("server did not start")


def record():
    OUT.mkdir(parents=True, exist_ok=True)
    shots = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=2,
                                  record_video_dir=str(OUT / "raw"), record_video_size={"width": W * 2, "height": H * 2})
        page = ctx.new_page()
        page.set_default_timeout(15000)
        problems = []
        page.on("pageerror", lambda e: problems.append(f"page error: {e}"))
        page.on("console", lambda m: m.type == "error" and problems.append(f"console: {m.text}"))
        try:
            steps(page, shots)
        except Exception:
            page.screenshot(path=str(OUT / "FAILED.png"))
            print("\n".join(problems) or "no browser errors", file=sys.stderr)
            raise
        video = page.video.path()
        ctx.close()
        browser.close()
    finish(video, shots)


def steps(page, shots):
    if True:

        def cap(text, secs=2.5):
            page.evaluate(CAPTION_JS, text)
            page.wait_for_timeout(int(secs * 1000))

        def shot(name):
            page.evaluate("document.getElementById('__cap')?.remove()")
            path = OUT / f"{len(shots) + 1:02d}-{name}.png"
            page.screenshot(path=str(path))
            shots.append(path)

        def scroll(px, steps=12):
            for _ in range(steps):
                page.mouse.wheel(0, px / steps)
                page.wait_for_timeout(45)

        def reveal(locator):
            locator.scroll_into_view_if_needed()
            page.wait_for_timeout(500)

        # 1 Home
        page.goto(BASE + "/")
        page.evaluate("localStorage.setItem('role','public')")
        page.reload()
        cap("EU battery passports are due on 18 Feb 2027. This demo shows both sides.", 3.5)
        shot("home")

        # 2 Provider: scope check
        page.get_by_text("I make or import batteries").click()
        cap("Provider: an EU e-bike brand adds a new battery model")
        page.get_by_role("link", name="+ Add a battery model").click()
        page.wait_for_selector("#scope")
        cap("Scope check: four questions")
        page.locator("label.chip", has_text="E-bike, scooter").click()
        page.locator("input[name=energy_kwh]").type("0.5", delay=120)
        page.locator("input[name=mass_kg]").type("2.7", delay=120)
        page.locator("select[name=chemistry]").select_option("NMC")
        page.locator("input[name=mass_kg]").dispatch_event("change")
        page.wait_for_selector("#result .notice")
        reveal(page.locator("#result .notice"))
        cap("Result: it needs a passport, and 60 fields apply from Feb 2027", 3.5)
        shot("scope-check")

        # 3 Draft
        page.locator("input[name=model_id]").type("EB-500", delay=90)
        page.locator("input[name=nominal_voltage]").type("36", delay=90)
        page.locator("input[name=manufacturer]").type("Example E-Bikes GmbH (fictional), Munich", delay=25)
        page.get_by_role("button", name="Create draft passport").click()
        page.wait_for_selector(".kpis")
        cap("Draft created. The gap list shows what is missing and who owns it.", 3.5)
        shot("draft-gaps")
        scroll(500)
        page.wait_for_timeout(800)

        # 4 Upload + prefill
        page.get_by_role("tab", name="Upload documents").click()
        cap("Upload the safety data sheet instead of typing 60 fields")
        page.set_input_files("input[type=file]", str(ROOT / "docs" / "safety-data-sheet.pdf"))
        page.get_by_role("button", name="Upload and prefill").click()
        page.wait_for_selector("#upres .notice")
        reveal(page.locator("#upres .notice"))
        cap("Fields are prefilled, each linked to the document it came from", 3.5)
        shot("upload-prefill")
        scroll(400)

        # 5 Review
        page.get_by_role("button", name="Review prefilled values →").click()
        page.wait_for_selector("[data-approve]")
        cap("An expert checks each value against its source quote")
        page.locator("[data-approve]").first.click()
        page.wait_for_timeout(1200)
        cap("Approved: every change is versioned in the history", 2.5)
        shot("review")

        # 6 Publish
        page.get_by_role("tab", name="Publish").click()
        page.wait_for_selector("#pub")
        cap("The QR code for the label is ready")
        page.locator("#pub").click()
        cap("Publishing waits until every required field is filled and checked", 3.5)
        shot("publish")

        # 7 Buyer: catalogue
        page.get_by_role("link", name="Catalogue").click()
        page.wait_for_selector(".bat")
        cap("Buyer: find batteries and check how passport-ready they are", 3)
        page.get_by_role("button", name="LMT", exact=True).click()
        page.wait_for_timeout(700)
        cap("Filter: light means of transport (e-bikes, scooters, mopeds)")
        shot("catalogue-lmt")

        # 8 Passport page + request
        page.locator(".bat", has_text="E-bike battery").get_by_role("link", name="Open passport").click()
        page.wait_for_selector(".meter")
        cap("The passport page: the same page the QR code opens", 3)
        shot("passport-public")
        req = page.locator("[data-request]").first
        reveal(req)
        cap("A field is missing: request it with one click")
        req.click()
        page.locator(".gap input[name=requester]").type("Velo Fleet GmbH (fictional)", delay=30)
        page.locator(".gap input[name=message]").type("Needed for our tender", delay=30)
        page.get_by_role("button", name="Send request").click()
        page.wait_for_selector("text=Requested ✓")
        cap("Sent: it lands in the provider's gap list", 3)
        shot("request-sent")

        # 9 Recycler view with live data (B01)
        page.goto(BASE + "/p/EBW-P77-26110042")
        page.wait_for_selector(".meter")
        cap("Scanning battery B01: anyone sees the public view", 3)
        page.get_by_role("button", name="Sign in as recycler (demo)").click()
        page.wait_for_selector(".notice")
        cap("Signed in as a recycler: restricted data appears (Art. 77, Annex XIII)", 3)
        reveal(page.locator(".lbl", has_text="Dismantling information").first)
        cap("Dismantling and composition: for repairers and recyclers only", 3)
        shot("recycler-restricted")
        reveal(page.locator(".hist").first)
        cap("Live data from the battery's BMS: state of health, cycles, histograms", 3.5)
        shot("live-bms-data")

        # 10 Compare
        page.select_option("#role", "public")
        page.get_by_role("link", name="Catalogue").click()
        page.wait_for_selector(".bat")
        for cid in ("B01", "B02", "B03"):
            box = page.locator(f"[data-cmp={cid}]")
            reveal(box)
            box.check()
        page.get_by_role("link", name="Compare", exact=True).click()
        page.wait_for_selector("table.cmp")
        cap("Compare up to three batteries side by side (public data only)", 3.5)
        shot("compare")
        scroll(500)
        page.wait_for_timeout(800)

        # 11 Provider answers the request
        page.goto(BASE + "/app/provider/DEMO-B05?tab=requests")
        page.wait_for_selector("[data-answer]")
        cap("Back at the provider: the buyer's request has arrived", 3)
        f = page.locator("[data-answer]").first
        f.locator("input[name=value]").type("Example value from supplier", delay=30)
        f.get_by_role("button", name="Answer").click()
        page.wait_for_timeout(800)
        cap("Answered: the value goes into review, then into the passport", 3)
        shot("request-answered")
        page.goto(BASE + "/")
        cap("Open data: BatteryPass-Ready Longlist v3.0 · FastAPI + SQLite · fictional demo batteries", 4)


def finish(video, shots):
    webm = OUT / "battery-passport-demo.webm"
    shutil.move(video, webm)
    shutil.rmtree(OUT / "raw", ignore_errors=True)
    print(f"video: {webm}")
    try:
        import imageio_ffmpeg
        mp4 = webm.with_suffix(".mp4")
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-i", str(webm), "-c:v", "libx264",
                        "-pix_fmt", "yuv420p", "-crf", "23", "-movflags", "+faststart", str(mp4)], check=True)
        print(f"video: {mp4}")
    except ImportError:
        print("install imageio-ffmpeg for an MP4 copy")
    print(f"screenshots: {len(shots)} in {OUT}")


def main():
    tmp = Path(tempfile.mkdtemp())
    env = {**os.environ, "PASSPORT_DB": str(tmp / "demo.db"), "PUBLIC_BASE_URL": BASE}
    server = subprocess.Popen([sys.executable, "-m", "uvicorn", "api.main:app", "--port", str(PORT)], cwd=ROOT,
                              env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        wait_for_server()
        subprocess.run([sys.executable, "scripts/simulate_bms.py", "--url", BASE], cwd=ROOT, check=True,
                       stdout=subprocess.DEVNULL)
        record()
    finally:
        server.terminate()
        server.wait(timeout=10)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
