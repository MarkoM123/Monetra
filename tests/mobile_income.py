"""Manual deposit lifecycle in a fresh, local Play profile."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME") or None, args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width":360,"height":800},is_mobile=True,has_touch=True)
    ctx.add_init_script("""{
      window.MonetraNative={isPlay:()=>true};
      window.LedgerVault={seal:(k,v)=>k+"|"+v,open:(k,v)=>v.startsWith(k+"|")?v.slice(k.length+1):null};
    }""")
    alerts = []
    def launch():
        page = ctx.new_page()
        page.on("pageerror",lambda e: alerts.append(str(e)))
        page.on("dialog",lambda d: (alerts.append(d.message) if d.type=="alert" else None,d.accept()))
        page.goto(os.environ["TEST_URL"])
        return page

    t = launch()
    def step():
        t.locator("[data-next]").click()
    step()
    t.select_option("#personal [name=currency]","RSD")
    step()
    for name in ["Drugi","Glavni"]:
        if name=="Glavni":
            t.get_by_text("Novi račun",exact=False).click()
        t.fill("input[name=name]",name)
        t.fill("[name=opening]","10000" if name=="Glavni" else "0")
        t.locator("form button.primary").click()
        expect(t.locator("input[name=name]")).to_have_count(0)
    for _ in range(4):
        step()
    def balance(value):
        expect(t.locator(".hero h1")).to_contain_text(value)
        expect(t.locator(".acct").filter(has_text="Glavni")).to_contain_text(value)
        expect(t.locator(".acct").filter(has_text="Drugi")).to_contain_text("0 RSD")
        assert not alerts,alerts
    balance("10.000")
    t.locator(".fab").click()
    t.locator("[data-add=in]").click()
    t.select_option("dialog [name=account]",label="Glavni")
    expect(t.locator("dialog [name=currency]")).to_have_value("RSD")
    t.select_option("dialog [name=category]",index=1)
    date=t.input_value("dialog [name=date]")
    t.fill("dialog [name=description]","Test uplata")
    t.fill("dialog [name=amount]","5.00.0")
    t.locator("dialog footer .primary").click()
    assert len(alerts)==1 and "pozitivan iznos" in alerts.pop()
    def save(amount):
        t.fill("dialog [name=amount]",amount)
        t.locator("dialog footer .primary").evaluate("b=>{b.click();b.click();b.click()}")
        expect(t.locator("dialog")).to_have_count(0)
    save("5.000")
    for total,amount in [("15.000","5.000"),("13.000","3.000"),("10.000",None)]:
        t.close()
        t=launch()
        balance(total)
        if amount:
            t.locator("nav button").nth(3).click()
            expect(t.locator(".hero h1")).to_contain_text(amount)
            t.locator(".bars button").first.click()
            expect(t.locator(".chartEntries")).to_contain_text("Test uplata")
        t.locator("nav button").nth(1).click()
        rows=t.locator("main .item").filter(has_text="Test uplata")
        expect(rows).to_have_count(1 if amount else 0)
        if amount:
            expect(rows).to_contain_text("Bonus")
            rows.click()
            expect(t.locator("dialog [name=date]")).to_have_value(date)
            if total=="15.000":
                save("3.000,00")
            else:
                t.locator("dialog footer .out").click()
                expect(t.locator("dialog")).to_have_count(0)
        assert not alerts,alerts
        print("PASS manual income after reopening",total,flush=True)
    browser.close()
