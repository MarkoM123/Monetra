"""Play web regression with a synthetic native bridge; does not simulate Android grants."""
import os,pathlib
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME") or None,args=["--no-sandbox"])
    t=browser.new_page(viewport={"width":360,"height":800},device_scale_factor=3)
    t.set_default_timeout(6000)
    errors=[]
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.add_init_script("""{
      const s={smsAccepted:2,smsFiltered:1,smsErrors:0,play:true,sms:'direct',apps:[],days:7,on:false,connected:true,granted:false,smsGranted:false,pushGranted:false,smsConsented:false,pushConsented:false,smsOn:false,pushOn:false};
      const refresh=()=>{s.granted=s.smsGranted||s.pushGranted;s.on=s.smsOn||s.pushOn;};
      window.MonetraNative={isPlay:()=>true,privacy:()=>{},print:()=>{},save:()=>{}};
      window.BankInbox={
        status:()=>{refresh();return JSON.stringify(s)},
        apps:()=>JSON.stringify({'rs.yettelbank.app':'Yettel Bank','rs.asseco.android.ae.bps':'BPŠ mBank'}),
        settings:()=>{throw Error('legacy settings called')},
        configure:()=>{throw Error('legacy configure called')},
        settingsChannel:(c)=>{s[c+'Granted']=true;s[c+'Consented']=true;refresh()},
        configurePlay:(sms,push,names,days)=>{
          if(sms&&(!s.smsGranted||!s.smsConsented)||push&&(!s.pushGranted||!s.pushConsented))return false;
          s.apps=JSON.parse(names);s.days=days;s.smsOn=sms&&s.apps.some(x=>x.startsWith('sms:direct:'));
          s.pushOn=push&&s.apps.some(x=>!x.startsWith('sms:'));refresh();return true;
        },
        withdrawChannel:(c)=>{s[c+'On']=false;s[c+'Consented']=false;refresh()},
        debitAlerts:(enabled)=>{s.notifyDebit=enabled;s.debitAllowed=true},
        alerts:(enabled)=>{s.alerts=enabled;s.notifications=true},
        enableReviewAlerts:()=>{s.alerts=true;s.notifications=true;s.notifyDebit=true;s.debitAllowed=true},
        testNotification:()=>{s.noticeState=s.debitAllowed?'sent':'blocked';s.lastNotice=Date.now()},
        review:()=>{if(window.openDebit){window.openDebit=false;return ':sms-review'}return ''},
        batch:()=>JSON.stringify(window.yettelDeposit&&s.smsOn&&s.apps.includes('sms:direct:YettelBank')&&window.testAck!=='ydeposit'?[{id:'ydeposit',key:'ydeposit',source:'sms:direct:YettelBank',time:Date.now(),text:'Na tvoj tekuci racun je uplaceno 2,500.00 RSD. Trenutno raspolozivo stanje je: 10,000.00 RSD.'}]:window.yettelCard&&s.smsOn&&s.apps.includes('sms:direct:YettelBank')&&window.testAck!=='ycard'?[{id:'ycard',key:'ycard',source:'sms:direct:YettelBank',time:Date.now(),text:'Karticom ****9876, iznos: 1,234.56 RSD, '+new Date().toLocaleDateString('en-GB').replaceAll('/','.')+', 214 - TEMPO 001 BEOGRAD . Trenutno raspolozivo: 8.765,44 RSD 0,00 EUR .'}]:window.postedCard&&s.smsOn&&s.apps.includes('sms:direct:POSTED')&&window.testAck!=='bps2'?[{id:'bps2',key:'bps2',source:'sms:direct:POSTED',time:Date.now(),text:'Placeno kart.br. ****0000 / 213 - MAXI 641 / NOVI BEOGRAD RS / RSD 329.96 / Raspolozivo: RSD 12,345.67'}]:window.debit&&s.smsOn&&s.apps.includes('sms:direct:POSTED')&&window.testAck!=='bps1'?[{id:'bps1',key:'bps1',source:'sms:direct:POSTED',time:Date.now(),text:'Evidentiran je odliv sa racuna ............ u iznosu od 700 dinara'}]:window.testSms&&s.smsOn&&!window.testAck?[{id:'synthetic1',source:'sms:direct:YettelBank',key:'test',time:Date.now(),text:'Karticom ****1234 iznos 338 RSD Maxi trenutno raspolozivo 7400 RSD'}]:[]),
        ack:(id)=>{window.testAck=id;document.documentElement.dataset.ack=id}
      };
    }""")
    t.goto(os.environ["TEST_URL"]+"#inbox")
    t.locator('[data-panel=sms]').click()
    start_sms=t.get_by_role("button",name="Uključi SMS",exact=True)
    start_push=t.get_by_role("button",name="Uključi push",exact=True)
    expect(start_sms).to_be_disabled()
    t.get_by_role("button",name="Yettel Bank",exact=False).click()
    expect(start_sms).to_be_disabled()
    t.get_by_role("button",name="Saglasnost i SMS dozvola",exact=False).click()
    for name in ["NLB Komercijalna","Raiffeisen banka"]:
        preset=t.get_by_role("button",name=name,exact=False)
        expect(preset).to_have_attribute("aria-pressed","false")
        preset.click()
        expect(preset).to_have_attribute("aria-pressed","true")
        preset.click()
        expect(preset).to_have_attribute("aria-pressed","false")
    t.get_by_role("button",name="Poštanska štedionica",exact=False).click()
    expect(start_sms).to_be_enabled()
    start_sms.click()
    expect(t.get_by_role("button",name="Zaustavi SMS",exact=True)).to_be_visible()
    t.locator('[data-panel=push]').click()
    expect(start_push).to_be_disabled()
    # Independent push selection and permission.
    t.get_by_role("button",name="Yettel Bank",exact=True).click()
    t.get_by_role("button",name="Saglasnost i pristup obaveštenjima",exact=False).click()
    expect(start_push).to_be_enabled()
    start_push.click()
    expect(t.get_by_role("button",name="Zaustavi push",exact=True)).to_be_visible()
    t.evaluate("window.testSms=true")
    expect(t.locator("html")).to_have_attribute("data-ack","synthetic1",timeout=12000)
    expect(t.locator("summary").filter(has_text="Maxi")).to_have_count(1)
    if os.getenv("PREVIEW_DIR"):
        folder=pathlib.Path(os.environ["PREVIEW_DIR"]);folder.mkdir(parents=True,exist_ok=True)
        t.locator("summary").filter(has_text="Maxi").scroll_into_view_if_needed()
        t.screenshot(path=str(folder/"06-sms-review-synthetic.png"),animations="disabled")
    t.locator('[data-panel=alerts]').click()
    t.get_by_role("button",name="Uključi oba upozorenja i proveri Android dozvolu").click()
    t.get_by_role("button",name="Pošalji probno obaveštenje").click()
    expect(t.get_by_text("Poslednja isporuka: Poslato Androidu",exact=False)).to_be_visible()
    t.get_by_label("Obavesti me o transakcijama za proveru").check()
    expect(t.get_by_label("Obavesti me o transakcijama za proveru")).to_be_checked()
    t.evaluate("location.hash='home'")
    expect(t.locator(".hero")).to_be_visible()
    t.evaluate("window.debit=true;window.openDebit=true")
    expect(t.locator("html")).to_have_attribute("data-ack","bps1",timeout=14000)
    debit=t.locator("summary").filter(has_text="Odliv")
    expect(t.get_by_role("button",name="Trošak ili prenos",exact=True).first).to_be_visible()
    t.get_by_role("button",name="Trošak ili prenos",exact=True).first.click()
    expect(t.locator('[id="receipt-bps1"] input[name=amount]')).to_have_value("700")
    expect(debit).to_contain_text("700")
    expect(debit).to_contain_text("RSD")
    expect(debit).to_contain_text("Za proveru")
    t.evaluate("window.debit=false;window.postedCard=true")
    expect(t.locator("html")).to_have_attribute("data-ack","bps2",timeout=14000)
    expect(t.locator("summary").filter(has_text="Maxi")).to_have_count(2)
    expect(t.locator("summary").filter(has_text="Maxi").first).to_contain_text("Za proveru")
    t.evaluate("window.postedCard=false;window.yettelDeposit=true")
    expect(t.locator("html")).to_have_attribute("data-ack","ydeposit",timeout=14000)
    expect(t.locator("summary").filter(has_text="Uplata")).to_contain_text("Za proveru")
    expect(t.get_by_text("Saldo banke za povezivanje sa računom",exact=False).first).to_be_visible()
    t.evaluate("window.yettelDeposit=false;window.yettelCard=true")
    expect(t.locator("html")).to_have_attribute("data-ack","ycard",timeout=14000)
    expect(t.locator("summary").filter(has_text="Tempo")).to_contain_text("Za proveru")
    t.locator('[data-panel=sms]').click()
    expect(t.get_by_text("Lokalna dijagnostika od nadogradnje",exact=False)).to_be_visible()
    t.get_by_role("button",name="Zaustavi SMS",exact=True).click()
    expect(start_sms).to_be_disabled()
    t.locator('[data-panel=push]').click()
    expect(t.get_by_role("button",name="Zaustavi push",exact=True)).to_be_visible()
    t.get_by_role("button",name="Zaustavi push",exact=True).click()
    expect(start_push).to_be_disabled()
    t.locator("nav button").nth(1).click()
    filters=t.get_by_role("button",name="Filteri i sortiranje",exact=False)
    filters.click()
    t.locator("dialog select[aria-label=Status]").select_option("review")
    t.get_by_placeholder("Trgovac",exact=True).fill("tempo")
    t.get_by_role("button",name="Primeni",exact=True).click()
    expect(t.locator("summary").filter(has_text="Tempo")).to_have_count(1)
    expect(t.locator("summary").filter(has_text="Maxi")).to_have_count(0)
    expect(t.locator("details[id^=receipt-]")).to_have_count(1)
    filters.click()
    t.get_by_role("button",name="Obriši filtere").click()
    t.keyboard.press("Escape")
    expect(t.locator("details[id^=receipt-]")).to_have_count(1)
    t.locator('[aria-label="Obaveštenja"]').click()
    t.locator(".news button").filter(has_text="Potrebna potvrda").first.click()
    expect(t.locator("details[open][id^=receipt-]")).to_have_count(1)
    assert not errors,errors
    print("Play synthetic bridge: independent consent/activation, SMS ingestion and withdrawal OK")
    browser.close()
