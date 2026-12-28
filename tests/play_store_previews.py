"""Actual Play web UI screens using a generated synthetic backup.
Preview materials only; do not submit as Android device screenshots without verification.
No production data, Android permission simulation, or sideload.
"""
import base64, os, pathlib, shutil
from playwright.sync_api import sync_playwright, expect

out = pathlib.Path(os.environ["PREVIEW_DIR"])
out.mkdir(parents=True, exist_ok=True)
root = pathlib.Path(__file__).resolve().parents[1]
shutil.copyfile(root/"public/512.png", out/"app-icon-512.png")
(out/"README.txt").write_text(
    "MONETRA — listing preview pack, not an approved release.\n"
    "App UI images captured from the exact Play web build in Chromium, at 1080 x 2400, "
    "with fictional user-entered records imported through the app. SMS review preview, if present, uses a synthetic bridge, not Android permissions. No native Android permission "
    "or device behavior is represented. Feature graphic uses the existing Monetra icon. "
    "Review all images and replace/verify on the final Android build before upload.\n",
    encoding="utf-8")
with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    t = browser.new_page(viewport={"width":360,"height":800},device_scale_factor=3,
                         is_mobile=True,has_touch=True)
    t.set_default_timeout(12000)
    errors=[]
    t.on("pageerror",lambda err:errors.append(str(err)))
    alerts=[]
    def on_dialog(d):
        if d.type=="confirm":
            d.accept()
        else:
            alerts.append(d.message)
            d.dismiss()
    t.on("dialog",on_dialog)
    t.add_init_script("""window.MonetraNative={isPlay:()=>true,privacy:()=>{},print:()=>{},save:()=>{}};""")
    t.goto(os.environ["TEST_URL"]+"#settings")
    t.locator('input[type=file][accept=".json"]').set_input_files(os.environ["DEMO_BACKUP"])
    expect(t.locator("html")).to_have_attribute("lang","en")
    screens=[
        ("home","01-home.png",".hero"),
        ("analytics","02-analysis.png",".dayplot"),
        ("history","03-transactions.png","input[placeholder='Search transactions']"),
        ("budgets","04-budgets.png","main .track"),
        ("accounts","05-accounts.png","main h2"),
    ]
    for route,filename,selector in screens:
        t.evaluate("(r)=>location.hash=r",route)
        expect(t.locator(selector).first).to_be_visible()
        if route=="analytics":
            expect(t.get_by_role("heading",name="Analytics",exact=True)).to_be_visible()
        if route=="accounts":
            expect(t.get_by_role("heading",name="Everyday · EUR")).to_be_visible()
        t.evaluate("window.scrollTo(0,0)")
        t.screenshot(path=str(out/filename),animations="disabled")
        if route=="analytics":
            t.get_by_text("Total balance trend",exact=True).click()
            n=t.evaluate("new Date().getDate()")
            if n>1:
                expect(t.locator(".cashTrend circle")).to_have_count(n)
                expect(t.locator(".cashTrend line")).to_have_count(n-1)
            else:
                expect(t.get_by_text("A trend will appear",exact=False)).to_be_visible()
            t.screenshot(path=str(out/"17-household-cash.png"),animations="disabled")
    assert not alerts,alerts
    assert not errors,errors
    t.close()
    # Render a restrained brand graphic; text and original app icon, no advertising claims.
    f=browser.new_page(viewport={"width":1024,"height":500},device_scale_factor=1)
    logo=base64.b64encode((root/"public/512.png").read_bytes()).decode()
    f.set_content(f"""<!doctype html><html lang="en"><meta charset="UTF-8">
      <style>
      *{{box-sizing:border-box}} body{{margin:0;color:#f3f6f6;background:#101516;font-family:system-ui,sans-serif}}
      main{{height:500px;display:flex;align-items:center;gap:58px;padding:0 75px;border-bottom:12px solid #76edc4;
      background:radial-gradient(ellipse at 85% 40%,#22433b 0%,#101516 65%)}}
      img{{display:block;width:196px;height:196px;border-radius:44px;box-shadow:0 16px 35px #0006}}
      h1{{font-size:83px;letter-spacing:-4px;line-height:1.05;margin:0 0 18px;font-weight:730}}
      p{{font-size:27px;color:#a8edd8;margin:0;line-height:1.3;letter-spacing:.1px}}
      </style><main><img alt="Monetra icon" src="data:image/png;base64,{logo}"><div>
      <h1>Monetra</h1><p>Accounts. Spending. Budgets.</p></div></main></html>""")
    expect(f.locator("img")).to_be_visible()
    f.screenshot(path=str(out/"feature-graphic-1024x500.png"))
    f.close()
    browser.close()
print("Synthetic listing preview pack generated")
