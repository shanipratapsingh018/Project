"""v2.9.9: sample-picture labels, Hindi booking messages, contrast, lazy price table. All APIs are mocked."""
import functools, http.server, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

PUB = Path(__file__).resolve().parents[1] / "public"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(PUB)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}/"
failed = []
def check(ok, name):
    print(("✓ " if ok else "✗ ") + name)
    if not ok: failed.append(name)

UNLABELLED = """() => [...document.querySelectorAll('main img')].filter((i) => /samples\\/|workshop|assets\\/img\\/wash\\//.test(i.getAttribute('src')))
  .filter((i) => !i.parentElement.querySelector('.demo-tag') && !i.closest('.wash-steps')).map((i) => i.getAttribute('src'))"""
CONTRAST = """() => { const L = (c) => { const v = c.match(/[\\d.]+/g).slice(0, 3).map((x) => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  return [...document.querySelectorAll('.page-hero .eyebrow')].map((e) => { const a = L(getComputedStyle(e).color), b = L(getComputedStyle(e.closest('.page-hero')).backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }); }"""
with sync_playwright() as p:
    path = os.environ.get("CHROMIUM_PATH")
    browser = p.chromium.launch(**({"executable_path": path} if path else {}))
    def context(lang, width=390):
        c = browser.new_context(viewport={"width": width, "height": 844})
        c.route(lambda u: not u.startswith(BASE), lambda r: r.abort())
        c.add_init_script(f"localStorage.setItem('cmi-lang','{lang}')")
        return c
    for width in (360, 1366):
        page = context("en", width).new_page()
        missing, low, covered = [], [], []
        for f in sorted(PUB.glob("*.html")):
            page.goto(BASE + f.name)
            missing += [(f.name, x) for x in page.evaluate(UNLABELLED)]
            low += [(f.name, x) for x in page.evaluate(CONTRAST) if x < 4.5]
            covered += page.evaluate("""() => [...document.querySelectorAll('.ba-shot')].filter((s) => { const a = s.querySelector('.ba-label').getBoundingClientRect(), b = s.querySelector('.demo-tag').getBoundingClientRect(); return a.width && a.right > b.left && a.bottom > b.top && b.bottom > a.top; }).map((s) => s.innerText)""")
        check(not missing, f"{width}: every sample picture has the label {missing[:3]}")
        check(not low, f"{width}: page header labels have 4.5:1 contrast {low[:3]}")
        check(not covered, f"{width}: the label never touches Before/After {covered[:3]}")
    page = context("en").new_page()
    page.goto(BASE + "gallery.html")
    check(page.locator(".ba-shot .demo-tag").count() == 38 and page.locator('.ba-shot img[alt^="Demo visual. "]').count() == 38, "Gallery: 19 pairs labelled, alt text says so")
    page.add_init_script("""document.addEventListener('DOMContentLoaded', () => { const e = document.querySelector('[data-price-list]'); if (e) new MutationObserver((l) => { window.__built = (window.__built || 0) + l.filter((m) => m.target === e).length; }).observe(e, { childList: true }); })""")
    page.goto(BASE + "services.html"); page.wait_for_timeout(200)
    check(page.locator("[data-price-list] table, [data-price-list] *").count() > 50 and not page.evaluate("window.__built"), "Comparison table ships in the page and is not rebuilt on load")
    page.locator("[data-compare-prices] summary").focus(); page.keyboard.press("Enter")
    page.wait_for_selector("[data-price-list] table, [data-price-list] *")
    check(page.evaluate("window.__built") == 1, "Comparison table is refreshed once when opened")
    check(page.locator("[data-price-list]").inner_text().count("₹") > 50, "Keyboard opens the comparison table with prices")
    page.goto(BASE + "index.html")
    check(page.locator("[data-slide-count]").inner_text() == "1 / 20", "Slider starts at 1 / 20")
    page.locator("[data-slide-next]").click()
    check(page.locator("[data-slide-count]").inner_text() == "2 / 20", "Slider Next works")
    page.set_viewport_size({"width": 768, "height": 900}); page.wait_for_timeout(300)
    check(page.evaluate("() => { const t = document.querySelector('[data-slide-track]'); return Math.abs(t.scrollLeft / t.clientWidth - 1) < .02; }"), "Slider stays on slide 2 after a resize")

    page = context("hi").new_page()
    page.goto(BASE + "estimate.html"); page.wait_for_function("document.documentElement.lang === 'hi'")
    check(page.locator("h1").inner_text() == "कार सर्विस का खर्च जानें", "Hindi calculator heading")
    page.goto(BASE + "gallery.html"); page.wait_for_function("document.documentElement.lang === 'hi'")
    check(page.locator(".demo-tag").first.inner_text() == "डेमो विज़ुअल", "Hindi label")
    for offline in (False, True):
        c = context("hi"); page = c.new_page()
        page.goto(BASE + "booking.html"); page.wait_for_function("document.documentElement.lang === 'hi'")
        page.select_option("#b-brand", index=3); page.select_option("#b-model", index=1)
        page.locator('input[name=b-need]').first.check(force=True); page.click("[data-b-next]")
        page.fill("#b-name", "Test User"); page.fill("#b-mobile", "9876543210")
        page.locator("input[name=b-pickup][value=no]").check(force=True)
        page.locator("input[name=b-day][value=tomorrow]").check(force=True); page.locator("input[name=b-time]").first.check(force=True)
        c.set_offline(offline); page.click("[data-b-next]"); page.wait_for_selector(".status--bad")
        page.wait_for_function("/[\\u0900-\\u097f]/.test(document.querySelector('.status--bad').innerText)")
        text = page.locator(".status--bad").inner_text()
        check("बुकिंग अनुरोध भेजें" in text and "press" not in text and page.locator("[data-b-next]").inner_text().strip() in text, f"Hindi booking message, offline={offline}")
    browser.close()
if failed: raise SystemExit(f"{len(failed)} FAILED")
print("ALL PASSED")
