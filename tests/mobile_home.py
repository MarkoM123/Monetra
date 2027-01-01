"""Home preferences on local synthetic data, optionally upgrading a prior build."""
import os
from datetime import date,timedelta
from playwright.sync_api import sync_playwright,expect

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME") or None,args=["--no-sandbox"])
    t=browser.new_page(viewport={"width":360,"height":800},is_mobile=True,has_touch=True)
    errors=[]
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.on("dialog",lambda x:(errors.append(x.message),x.dismiss()))
    t.add_init_script("window.MonetraNative={isPlay:()=>true}")
    t.goto(os.environ["TEST_URL"]+"#accounts")
    t.get_by_text("Novi račun",exact=False).click()
    t.fill("input[name=name]","Test EUR")
    t.fill("input[name=opened]","2020-01-01")
    t.fill("input[name=opening]","1000")
    t.locator("form:has(input[name=opening]) button.primary").click()
    expect(t.locator("input[name=opened]")).to_have_count(0)
    now=date.today()
    def debit(name,amount,day):
        t.evaluate("location.hash='home'")
        t.locator(".fab").click()
        t.locator("[data-add=out]").click()
        t.fill("dialog [name=amount]",amount)
        t.fill("dialog [name=date]",day.isoformat())
        t.fill("dialog [name=description]",name)
        t.locator("dialog footer .primary").click()
        expect(t.locator("dialog")).to_have_count(0)
    debit("Home test","25",now)
    expect(t.locator(".hero h1")).to_contain_text("975")
    if os.getenv("UPGRADE_SITE"):
        os.replace("fresh","site")
        t.route("**/*",lambda route:route.continue_())
        t.reload()
    def blocks():
        return t.locator("[data-home]").evaluate_all("nodes=>nodes.map(n=>n.dataset.home)")
    def edit():
        t.locator(".arrange summary").click()
    def toggle(key):
        box=t.locator(f"[data-block={key}] input")
        box.click()
        expect(box).to_be_enabled()
    expect(t.locator("[data-home=recent] .item")).to_have_count(1)
    original=blocks()
    assert original==["alerts","balance","budget","accounts","recent","daily"],original
    edit()
    toggle("recent")
    toggle("alerts")
    toggle("quick")
    toggle("portfolio")
    expect(t.locator(".portfolioWidget")).to_have_count(1)
    for _ in range(4):
        t.locator("[data-block=accounts] button").first.click()
        expect(t.locator("[data-block=accounts] input")).to_be_enabled()
    assert blocks()[0]=="accounts"
    toggle("balance")
    expect(t.locator(".hero h1")).to_have_count(0)
    expect(t.locator("[data-flow=out]")).to_contain_text("25")
    toggle("balance")
    toggle("flow")
    expect(t.locator("[data-flow=out]")).to_have_count(0)
    toggle("flow")
    for width in (320,390):
        t.set_viewport_size({"width":width,"height":800})
        assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
    t.reload()
    expect(t.locator(".hero h1")).to_contain_text("975")
    assert blocks()==["accounts","balance","quick","budget","daily","portfolio"],blocks()
    expect(t.locator("[data-home=quick] button")).to_have_count(3)
    t.get_by_role("button",name="Obaveštenja",exact=True).click()
    expect(t).to_have_url(os.environ["TEST_URL"]+"#alerts")
    t.locator("nav button").first.click()
    edit()
    t.get_by_text("Vrati početni raspored",exact=True).click()
    expect(t.locator("[data-home=recent]")).to_contain_text("Home test")
    t.reload()
    expect(t.locator(".hero h1")).to_contain_text("975")
    expect(t.locator("[data-home=recent] .item")).to_have_count(1)
    assert blocks()==original
    assert not errors,errors
    print("PASS visibility, order, flow, alerts, reload, reset, 975 EUR, one debit")
