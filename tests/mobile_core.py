"""First-run Android UI with a synthetic bridge and local browser storage."""
import os,pathlib
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    t=b.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
    errors=[]
    t.on('pageerror',lambda x:errors.append(str(x)))
    t.on('dialog',lambda x:(errors.append(x.message),x.dismiss()))
    t.add_init_script("""{
      const s={play:true,sms:'direct',apps:[],days:7,on:false,connected:true,granted:false,notifications:true};
      window.MonetraNative={isPlay:()=>true,privacy:()=>{}};
      window.events=[];
      window.BankInbox={
        status:()=>JSON.stringify(s),
        apps:()=>JSON.stringify({'rs.yettelbank.app':'Yettel Bank'}),
        settingsChannel:(c)=>{s[c+'Granted']=true;s[c+'Consented']=true;s.granted=true},
        configurePlay:(sms,push,names)=>{s.apps=JSON.parse(names);s.smsOn=sms;s.pushOn=push;s.on=sms||push;return true},
        alerts:(enabled)=>{s.alerts=enabled},
        batch:()=>JSON.stringify(window.events),
        ack:(id)=>{window.events=window.events.filter(x=>x.id!==id)},
        mismatch:(id)=>{window.promptAccount=id},
        review:()=>{const result=window.tap;window.tap='';return result}
      }
    }""")
    t.goto(os.environ['TEST_URL'])
    def shot(name):
        t.screenshot(path=str(pathlib.Path(os.environ["PREVIEW_DIR"])/(name+".png")))
    def step():
        expect(t.locator('[data-next]')).to_have_css('background-color','rgb(8, 99, 79)')
        t.locator('[data-next]').click()
    shot('09-welcome')
    expect(t.locator('h1')).to_have_text('Dobro došli')
    for theme in ('light','dark'):
        t.emulate_media(color_scheme=theme)
        expect(t.locator('[data-next]')).to_have_css('color','rgb(255, 255, 255)')
        expect(t.locator('[data-next]')).to_have_css('background-color','rgb(8, 99, 79)')
    step()
    t.select_option('#personal [name=theme]','light')
    t.select_option('#personal [name=currency]','RSD')
    step()
    shot('10-accounts-light')
    for i,(name,kind,amount) in enumerate([('Prva','checking','180000'),('Druga','checking','155000'),('Novčanik','cash','50000')]):
        if i:t.get_by_text('Novi račun',exact=False).click()
        t.fill('input[name=name]',name)
        t.select_option('select[name=type]',kind)
        t.fill('[name=opening]',amount)
        t.locator('form button.primary').click()
        expect(t.locator('input[name=name]')).to_have_count(0)
    step()
    t.locator('summary').filter(has_text='Dodaj ili pregledaj kartice').click()
    t.fill('[name=cardName]','Moja Visa')
    t.fill('[name=bank]','Demo')
    t.fill('[name=last]','1234')
    t.select_option('[name=account]',label='Prva · checking')
    t.get_by_text('Dodaj karticu',exact=True).click()
    expect(t.get_by_text('Moja Visa',exact=False).first).to_be_visible()
    step()
    shot('11-automation-light')
    t.locator('[data-panel=sms]').click()
    expect(t.get_by_text('Saglasnost i SMS dozvola',exact=False)).to_be_visible()
    t.fill('[name=sender]','DemoBank')
    t.get_by_role('button',name='Dodaj SMS pošiljaoca',exact=True).click()
    t.get_by_role('button',name='Saglasnost i SMS dozvola').click()
    t.get_by_role('button',name='Uključi SMS',exact=True).click()
    t.locator('[data-panel=push]').click()
    t.locator("select").filter(has=t.locator("option[value='rs.yettelbank.app']")).first.select_option("rs.yettelbank.app")
    t.get_by_role('button',name='Saglasnost i pristup obaveštenjima').click()
    t.get_by_role('button',name='Uključi push',exact=True).click()
    t.locator('[data-panel=alerts]').click()
    t.get_by_text("Uključi ili ažuriraj upozorenja").click()
    t.locator('[data-panel=links]').click()
    config=t.locator('form:has(select[name=source])')
    for i,source in enumerate(['sms:direct:DemoBank','rs.yettelbank.app']):
        config.locator('[name=source]').select_option(source)
        config.locator('[name=last]').fill('1234')
        config.locator('[name=account]').select_option(label='Prva')
        config.locator('[name=auto]').check()
        config.locator('button').click()
        expect(t.locator('p').filter(has_text='1234 → Prva')).to_have_count(i+1)
    step()
    step()
    expect(t.locator('.balanceWheel')).to_contain_text('385.000')
    expect(t.locator('.portfolioWidget')).to_have_count(0)
    expect(t.locator('.acct')).to_have_count(3)
    expect(t.locator('.hero h1')).to_contain_text('385.000')
    expect(t.locator('.acct').filter(has_text='Prva')).to_contain_text('Moja Visa')
    t.screenshot(path=str(pathlib.Path(os.environ['PREVIEW_DIR'])/'07-setup-home.png'))
    t.locator('.acct').filter(has_text='Novčanik').locator('button').first.click()
    t.get_by_text('+ Trošak',exact=True).click()
    t.fill('dialog [name=amount]','500')
    t.locator('footer .primary').click()
    expect(t.locator('.hero h1')).to_contain_text('49.500')
    t.locator('nav button').first.click()
    expect(t.locator('.hero h1')).to_contain_text('384.500')
    t.get_by_text('⇄ Prenos',exact=True).click()
    t.fill('dialog [name=amount]','2000')
    t.locator('dialog [name=account]').select_option(label='Prva')
    t.locator('dialog select').filter(has=t.locator('option',has_text='Novčanik (RSD)')).select_option(label='Novčanik (RSD)')
    t.locator('footer .primary').click()
    expect(t.locator('.acct').filter(has_text='Novčanik')).to_contain_text('51.500')
    expect(t.locator('.hero h1')).to_contain_text('384.500')
    t.evaluate("""() => {const time=Date.now();const text='Karticom ****1234 iznos 3500 RSD Maxi trenutno raspolozivo 174500 RSD';
      window.events=[{id:'e1',key:'e1',source:'sms:direct:DemoBank',time,text},
      {id:'e2',key:'e2',source:'rs.yettelbank.app',time:time+1,text},
      {id:'e3',key:'e3',source:'sms:direct:DemoBank',time:time+2,text:'Kartica ****1234 raspolozivo stanje 172000 RSD'}]}""")
    expect(t.locator('.hero h1')).to_contain_text('381.000',timeout=12000)
    expect(t.locator('.notice').filter(has_text='Prva')).to_contain_text('2.500')
    t.wait_for_function('!!window.promptAccount',timeout=12000)
    t.evaluate("window.tap=window.promptAccount")
    expect(t.locator('.hero h1')).to_contain_text('174.500',timeout=12000)
    t.screenshot(path=str(pathlib.Path(os.environ['PREVIEW_DIR'])/'08-reconciliation.png'))
    t.get_by_text('+ Trošak',exact=True).click()
    t.fill('dialog [name=amount]','2500')
    t.locator('footer .primary').click()
    expect(t.locator('.hero h1')).to_contain_text('172.000')
    t.locator('nav button').first.click()
    expect(t.locator('.notice')).to_have_count(0)
    expect(t.locator('.hero h1')).to_contain_text('378.500')
    expect(t.locator('.dailySpend summary')).to_contain_text('6.500')
    shot('12-spending-light')
    t.locator('.dailySpend summary').click()
    expect(t.locator('.dailySpend .item')).to_have_count(3)
    t.locator('nav button').last.click()
    t.locator('[name=portfolioWidget]').check()
    t.locator('nav button').first.click()
    expect(t.locator('.portfolioWidget')).to_be_visible()
    t.locator('nav button').nth(2).click()
    expect(t.locator('.bars > div')).to_have_count(1)
    expect(t.get_by_text('Dnevni prosek do danas')).to_have_count(0)
    expect(t.locator('.hero h1')).to_contain_text('6.500')
    t.locator('summary').filter(has_text='Filteri analize').click()
    t.locator('select').filter(has=t.locator('option',has_text='Novčanik')).first.select_option(label='Novčanik')
    expect(t.locator('.hero h1')).to_contain_text("500 RSD")
    expect(t.locator(".hero h1")).not_to_contain_text("6.500")
    t.locator('nav button').first.click()
    expect(t.locator(".acct")).to_have_count(3)
    t.reload()
    expect(t.locator('.hero h1')).to_contain_text('378.500')
    assert not errors,errors
    b.close()
