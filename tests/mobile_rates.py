import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME") or None,args=["--no-sandbox"])
    t=browser.new_page(viewport={"width":360,"height":800})
    t.set_default_timeout(6000)
    t.clock.set_fixed_time("2026-12-23T12:00:00Z")
    errors=[]
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.on("dialog",lambda d:d.accept())
    t.add_init_script("""window.MonetraRates={start:date=>{window.requested=date;return true},read:()=>JSON.stringify(Object.entries({RSD:117,USD:1.1,GBP:0.85,CHF:0.97}).map(([quote,rate])=>({quote,rate,date:window.requested,base:'EUR'})))}""")
    t.goto(os.environ["TEST_URL"])
    t.get_by_text("Preskoči",exact=True).click()
    t.click('.fab')
    t.select_option('dialog [name=currency]',"RSD")
    t.fill('dialog [name=amount]',"1170")
    t.click('footer .primary')
    expect(t.locator('.daychart strong')).to_contain_text("1.170")
    t.click('nav button:nth-child(3)')
    expect(t.locator('.daychart strong')).to_contain_text("1.170")
    t.click('nav button:last-child')
    t.select_option('[name=provider]',"frankfurter")
    t.click('form:has([name=provider]) .primary')
    expect(t.locator('#rates .line').first).to_contain_text('117')
    t.click('nav button:first-child')
    expect(t.locator('.daychart strong')).to_contain_text('10,00')
    expect(t.locator('.hero h1')).to_contain_text('10,00')
    assert not errors,errors
    browser.close()
