"""Synthetic Android callbacks drive the real lock UI, never a production bridge."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME") or None,args=["--no-sandbox"])
    t=browser.new_page(viewport={"width":360,"height":800},has_touch=True,is_mobile=True)
    errors=[]
    t.on("pageerror",lambda e: errors.append(str(e)))
    t.add_init_script("""{
      window.calls=[];
      window.MonetraNative={isPlay:()=>true,
        available:()=>!sessionStorage.unavailable,
        canPrompt:()=>true,
        authenticate:(id,enroll,device)=>calls.push({id,enroll,device}),
        cancelAuthentication:id=>window.cancelled=id};
      window.LedgerVault={seal:(k,v)=>k+'|'+v,open:(k,v)=>v.startsWith(k+'|')?v.slice(k.length+1):null};
      window.key='finance:screen:'+location.pathname;
      window.signal=n=>window.dispatchEvent(new Event('monetra-'+n));
    }""")
    t.goto(os.environ["TEST_URL"]+"#settings")
    panel=t.locator("#notice-protection")
    gate=t.locator(".lockPanel")
    bio=panel.locator("[value=bio]")
    def mode(value):
        expect(panel).to_have_attribute("data-mode",value)
        expect(bio).to_be_enabled()
    def answer(ok=True, enroll=False, device=False):
        t.wait_for_function("typeof window.monetraAuth==='function'")
        call=t.evaluate("calls.at(-1)")
        assert (call["enroll"],call["device"])==(enroll,device),call
        t.evaluate("ok=>monetraAuth(calls.at(-1).id,ok)",ok)
    def pin(value):
        panel.locator('[name=pin]').fill(value)
    def button(label):
        panel.get_by_role("button",name=label,exact=True).click()
    mode("off")
    bio.click()
    answer(False,enroll=True)
    mode("off")
    bio.click()
    t.evaluate("()=>{signal('background');signal('resume')}")
    mode("off")
    assert t.evaluate("cancelled===calls.at(-1).id && !localStorage[key+':bio']")
    bio.click()
    answer(enroll=True)
    mode("bio")
    assert t.evaluate("!localStorage[key] && localStorage[key+':bio']==='1'")
    t.reload()
    expect(gate).to_be_visible()
    answer(False)
    expect(gate.locator("input")).to_have_count(0)
    expect(t.locator("[data-ledger]")).to_have_count(0)
    t.evaluate("()=>{signal('resume');signal('ready')}")
    assert t.evaluate("calls.length===1")
    gate.locator(".unlockBio").click()
    t.evaluate("monetraAuth(calls[0].id,true)")
    expect(gate).to_be_visible()
    answer()
    mode("bio")
    print("PASS standalone enrollment, interruption, cold prompt, cancel, stale result and retry",flush=True)
    for delay in (0,30,60,300):
        panel.locator("select").select_option(str(delay))
        if delay: answer()
        expect(panel.locator("select")).to_have_value(str(delay))
        assert t.evaluate("localStorage[key+':delay']") == str(delay)
        # Simulate Android suspending timers while the Activity is stopped.
        for elapsed in ([delay*1000-50, delay*1000] if delay else [0]):
            t.evaluate("""elapsed=>{
              const real=Date.now, start=real();
              Date.now=()=>start;
              signal('background');
              Date.now=()=>start+elapsed;
              signal('resume');signal('ready');
              Date.now=real;
            }""",elapsed)
            if elapsed < delay*1000:
                expect(gate).to_have_count(0)
                assert t.evaluate("!window.monetraAuth")
            else:
                expect(t.locator("[data-ledger][inert][hidden]")).to_have_count(1)
                answer()
                expect(panel).to_be_visible()
    print("PASS background deadlines at 0, 30, 60 and 300 seconds",flush=True)
    bio.click()
    answer(False)
    mode("bio")
    pin("614285")
    panel.locator("[name=again]").fill("614285")
    button("Uključi PIN")
    answer()
    mode("both")
    assert t.evaluate("localStorage[key].startsWith('sealed:')")
    pin("111111")
    button("Isključi PIN")
    expect(panel.locator("[role=status]")).to_contain_text("Pogrešan")
    mode("both")
    pin("614285")
    button("Isključi PIN")
    mode("bio")
    t.evaluate("sessionStorage.unavailable='1'")
    t.reload()
    expect(gate.locator("[role=status]")).to_contain_text("nije dostupna")
    gate.locator(".unlockDevice").click()
    answer(False,device=True)
    expect(gate).to_be_visible()
    gate.locator(".unlockDevice").click()
    answer(device=True)
    mode("bio")
    bio.click()
    answer(False,device=True)
    mode("bio")
    bio.click()
    answer(device=True)
    expect(panel).to_have_attribute("data-mode","off")
    pin("821356")
    panel.locator("[name=again]").fill("821356")
    button("Uključi PIN")
    expect(panel).to_have_attribute("data-mode","pin")
    t.reload()
    expect(gate.locator("input")).to_be_visible()
    expect(gate.locator(".unlockDevice,.unlockBio")).to_have_count(0)
    gate.locator("input").fill("821356")
    gate.locator("button").click()
    pin("821356")
    button("Isključi PIN")
    expect(panel).to_have_attribute("data-mode","off")
    t.reload()
    expect(panel).to_be_visible()
    assert t.evaluate("!localStorage[key] && !localStorage[key+':bio'] && !calls.length")
    assert not errors,errors
    print("PASS protected mode changes, sealed PIN, Android recovery, PIN only and off",flush=True)
    browser.close()
