"""Only synthetic data. Emulates delivery through the JS interface."""
import os,io,zipfile
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME") or None,args=["--no-sandbox"])
    t=browser.new_page(viewport={"width":360,"height":800})
    t.set_default_timeout(6000)
    errors=[]
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.on("dialog",lambda d:d.accept())
    t.add_init_script("""window.BankInbox={
    status:()=>JSON.stringify({apps:['demo','sms:messages:ExampleBank'],sms:'messages',on:true,connected:true,granted:true,days:7}),
    apps:()=> '{"demo":"Demo"}',ack:id=>{window.ack=id;document.documentElement.dataset.ack=id},
    batch:()=>JSON.stringify(window.ack?[]:[{id:'demo1',source:'demo',key:'key',time:Date.now(),text:'Purchase approved: EUR 20.00. Merchant: MAXI 045.'}])}""")
    t.goto(os.environ["TEST_URL"]+"#inbox")
    expect(t.locator("html")).to_have_attribute("data-ack","demo1")
    t.evaluate("location.hash='accounts'")
    t.get_by_text("Novi račun",exact=False).click()
    t.locator('input[name=name]').fill('Bank')
    t.locator('input[name=opened]').fill('2020-01-01')
    t.locator('form:has(input[name=opening]) button.primary').click()
    expect(t.get_by_role("heading",name="Bank · EUR")).to_be_visible()
    t.evaluate("location.hash='inbox'")
    expect(t.locator("html")).to_have_attribute("data-ack","demo1")
    expect(t.locator('summary').filter(has_text='Maxi')).to_have_count(1)
    t.reload()
    expect(t.locator("html")).to_have_attribute("data-ack","demo1")
    expect(t.locator('summary').filter(has_text='Maxi')).to_have_count(1)
    expect(t.locator('input[name=sender]')).to_be_visible()
    expect(t.locator('input[name=sample]')).to_have_count(0)
    t.get_by_text("Izvod · CSV / XLSX").click()
    form=t.locator('form:has(input[type=file])')
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
        rows=[['date','description','amount','currency'],['2026-01-01','Lidl','-12.50','EUR']]
        xml='<worksheet><sheetData>'+''.join('<row>'+''.join(f'<c r="{chr(65+i)}{n}" t="inlineStr"><is><t>{s}</t></is></c>' for i,s in enumerate(row))+'</row>' for n,row in enumerate(rows,1))+'</sheetData></worksheet>'
        z.writestr('xl/worksheets/sheet1.xml',xml)
    form.locator("select").select_option(index=1)
    form.locator("input").set_input_files({"name":"demo.xlsx","mimeType":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","buffer":buf.getvalue()})
    form.locator("button").click()
    expect(t.locator('summary').filter(has_text='Lidl')).to_have_count(1)
    config=t.locator('form:has(select[name=source])')
    config.locator('select[name=source]').select_option('sms:messages:ExampleBank')
    config.locator('input[name=last]').fill('1234')
    config.locator('select[name=account]').select_option(index=1)
    config.locator('input[name=auto]').check()
    config.locator('button').click()
    expect(t.locator("p").filter(has_text="1234 →")).to_have_count(1)
    t.evaluate("""() => {window.BankInbox.batch=()=>JSON.stringify(window.ack==='bank1'?[]:[{
      id:'bank1',source:'sms:messages:ExampleBank',key:'thread',time:Date.now(),
      text:'Karticom ****1234 iznos 10 EUR Maxi trenutno raspolozivo 40 EUR'
    }])}""")
    expect(t.get_by_text("Banka prikazuje više za",exact=False)).to_be_visible(timeout=12000)
    t.get_by_text("Proveri promet do poruke").click()
    t.get_by_text("Pregledano · bez izmene stanja").click()
    expect(t.get_by_text("Pregledano",exact=True)).to_be_visible()
    expect(t.get_by_text("Proveri stanje",exact=False)).to_have_count(0)
    rules=t.locator(".merchantRules")
    rules.locator(":scope > summary").click()
    rules.get_by_text("Dodaj pravilo",exact=True).click()
    add=rules.locator("details").last
    add.locator("input[name=alias]").fill("Макси Земун")
    add.locator("input[name=merchant]").fill("Prodavnica")
    add.locator("select[name=category]").select_option(index=1)
    add.locator("button[type=submit]").click()
    expect(rules.get_by_text("Макси Земун → Prodavnica",exact=True)).to_be_visible()
    rules.get_by_text("Dodaj pravilo",exact=True).click()
    add.locator("input[name=alias]").fill("Maxi Zemun")
    add.locator("input[name=merchant]").fill("Duplikat")
    add.locator("select[name=category]").select_option(index=1)
    add.locator("button[type=submit]").click()
    expect(rules.locator("[role=status]")).to_contain_text("postojeća pravila")
    t.reload()
    rules.locator(":scope > summary").click()
    rules.get_by_text("Макси Земун → Prodavnica",exact=True).click()
    first=rules.locator("details").first
    first.locator("input[name=merchant]").fill("Моја продавница")
    first.locator("button[type=submit]").click()
    expect(rules.get_by_text("Макси Земун → Моја продавница",exact=True)).to_be_visible()
    print("PASS persisted merchant rule edits and cross-script duplicate rejection")
    assert not errors,errors
    print("Synthetic inbox replay and XLSX review OK")
    browser.close()
