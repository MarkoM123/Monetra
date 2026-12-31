"""Browser integration with a synthetic, non-networking Android rate bridge."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME") or None, args=["--no-sandbox"])
    t = browser.new_page(viewport={"width": 360, "height": 780}, is_mobile=True, has_touch=True)
    errors = []
    t.on("pageerror", lambda err: errors.append(str(err)))
    t.on("dialog", lambda dialog: dialog.accept())
    t.add_init_script("""{
      window.MonetraNative = {isPlay: () => true};
      window.calls = [];
      window.RateBridge = {request(day, nonce) {
        window.calls.push(day);
        const rows = Object.entries({RSD:117, USD:1.08, GBP:0.85, CHF:0.96})
          .map(([quote,rate]) => ({date:day,base:"EUR",quote,rate}));
        setTimeout(() => window.monetraRate(nonce, btoa(JSON.stringify(rows))), 10);
        return true;
      }};
    }""")
    t.goto(os.environ["TEST_URL"] + "#accounts")
    t.get_by_text("Novi račun", exact=False).click()
    t.fill("input[name=name]", "Test EUR")
    t.fill("input[name=opened]", "2023-01-01")
    t.locator("form:has(input[name=opening]) button.primary").click()
    expect(t.locator("input[name=opened]")).to_have_count(0)
    t.locator("nav button").first.click()

    def add(kind, amount, date, description):
        t.locator(".fab").click()
        t.locator("[data-add=" + kind + "]").click()
        t.fill("dialog [name=amount]", amount)
        t.fill("dialog [name=date]", date)
        t.fill("dialog [name=description]", description)
        t.locator("dialog footer .primary").click()
        expect(t.locator("dialog")).to_have_count(0)

    add("in", "1000", "2024-02-29", "Income test")
    add("out", "600", "2024-02-29", "Purchase test")
    add("out", "50", "2024-03-01", "Outside")
    if os.getenv("UPGRADE_SITE"):
        os.replace("fresh", "site")
        t.route("**/*", lambda route: route.continue_())
        t.reload()
    t.locator("nav button").nth(3).click()
    selector = t.locator("[name=analysisPeriod]")
    expect(selector).to_have_count(1)
    expect(t.locator(".month")).to_have_count(0)
    selector.select_option("day")
    t.fill("[name=analysisAnchor]", "2024-02-29")
    expect(t.locator(".hero h1")).to_contain_text("400")
    t.locator("[data-net] summary").click()
    expect(t.locator("[data-net] .item")).to_have_count(2)
    expect(t.locator("[data-net]")).not_to_contain_text("Outside")
    t.locator("[data-net] summary").click()
    expect(t.locator("[data-summary] summary").first).to_contain_text("600")
    expect(t.locator(".dayplot button")).to_have_count(1)
    t.locator(".dayplot button").click()
    detail = t.locator("section").filter(has=t.locator(".dayplot")).last
    expect(detail.locator(".item")).to_have_count(2)
    expect(detail).not_to_contain_text("Outside")
    t.locator(".bars button").click()
    expect(t.locator(".chartEntries")).to_contain_text("Income test")
    selector.select_option("week")
    expect(t.locator(".dayplot button")).to_have_count(7)
    for kind in ("1", "3", "6", "12"):
        selector.select_option(kind)
        expect(t.locator(".hero h1")).to_contain_text("400")
        expect(t.locator(".bars button")).to_have_count(1)
    selector.select_option("custom")
    t.fill("[name=from]", "2024-02-29")
    t.fill("[name=to]", "2024-03-01")
    expect(t.locator(".hero h1")).to_contain_text("350")
    average = t.locator("[data-summary] summary").first
    expect(average).to_contain_text("325")
    average.click()
    expect(t.locator("[data-summary] .chartEntries .item")).to_have_count(2)
    expect(t.locator(".bars button")).to_have_count(2)
    t.fill("[name=from]", "2024-03-02")
    expect(t.locator(".hero")).to_have_count(0)
    expect(t.locator(".periodPicker [role=status]")).to_contain_text("važeći")
    assert not t.evaluate("window.calls")

    t.evaluate("location.hash='settings'")
    t.select_option("#notice-settings [name=currency]", "RSD")
    t.select_option("#notice-settings [name=lang]", "en")
    t.select_option("#notice-settings [name=theme]", "system")
    t.fill("#notice-settings [name=pay]", "31")
    t.check("#notice-settings [name=autoRates]")
    t.locator("#notice-settings .primary").click()
    expect(t.locator("html")).to_have_attribute("lang", "en")
    expect(t.locator("#notice-rates .route")).to_have_count(3, timeout=18000)
    today = t.locator("[name=rateDate]").input_value()
    assert sorted(t.evaluate("window.calls")) == ["2024-02-29", "2024-03-01", today]
    t.locator("nav button").nth(3).click()
    selector.select_option("cycle")
    t.fill("[name=analysisAnchor]", "2024-04-01")
    expect(t.locator(".hero h1")).to_contain_text("40.950")
    selector.select_option("pay")
    t.fill("[name=analysisAnchor]", "2024-02-29")
    expect(t.locator(".hero h1")).to_contain_text("46.800")
    for theme in ("light", "dark"):
        t.emulate_media(color_scheme=theme)
        t.evaluate("document.documentElement.style.fontSize='23px'")
        for width in (320, 390, 768):
            t.set_viewport_size({"width": width, "height": 800})
            assert t.evaluate("""() => {
              const b = document.querySelector("nav .fab").getBoundingClientRect();
              const amounts = document.querySelectorAll(".hero h1, .hero strong, .item strong");
              return Math.abs(b.left + b.width / 2 - innerWidth / 2) <= 1 &&
                document.documentElement.scrollWidth <= innerWidth &&
                [...amounts].every(e => e.scrollWidth <= e.clientWidth + 1);
            }"""), (theme, width)
    t.reload()
    selector.select_option("day")
    t.fill("[name=analysisAnchor]", "2024-02-29")
    expect(t.locator(".hero h1")).to_contain_text("46.800")
    assert not t.evaluate("window.calls")
    assert not errors, errors
    browser.close()
    print("PASS income, analytics ranges and drill-down, Android FX opt-in, cache, large text and centered navigation")
