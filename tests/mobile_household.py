"""Two isolated browser profiles using the real service and a synthetic Android bridge."""
import json
import os
from pathlib import Path
import secrets
import sys
import tempfile

from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from household import Relay, Rejected

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    registration = secrets.token_hex(32)
    relay = Relay(str(Path(tmp) / "test.sqlite"), registration)

    def exchange(body):
        try:
            return json.dumps(relay.request(json.loads(body)))
        except Rejected as error:
            return json.dumps({"ok": False, "error": str(error)})

    browser = p.chromium.launch(executable_path=os.getenv("CHROME") or None, args=["--no-sandbox"])
    errors = []

    def device(code, owner=False):
        tab = browser.new_page(viewport={"width": 360, "height": 800}, is_mobile=True, has_touch=True)
        tab.set_default_timeout(6000)
        tab.on("dialog", lambda dialog: dialog.accept())
        tab.on("pageerror", lambda error: errors.append(str(error)))
        tab.expose_function("exchange", exchange)
        tab.add_init_script("""{
            const replies = new Map();
            window.MonetraNative = {isPlay: () => true};
            window.HouseholdBridge = {
                read: () => localStorage.syntheticBook || "",
                authorize: (id, host) => {
                    replies.set(id, "yes");
                    return host === "https://fixture.invalid";
                },
                replace: (version, body) => {
                    const saved = JSON.parse(localStorage.syntheticBook || "{}");
                    if (version !== (saved.version || "")) return false;
                    localStorage.syntheticBook = body;
                    return true;
                },
                start: (id, host, body) => {
                    if (window.offline || host !== "https://fixture.invalid") return false;
                    window.exchange(body).then(data => replies.set(id, data));
                    return true;
                },
                poll: id => replies.get(id) || null,
            }
        }""")
        tab.goto(os.environ["TEST_URL"] + "#profile")
        tab.locator(".household > summary").click()
        tab.get_by_text("Domaćinstvo na više uređaja", exact=True).click()
        if owner:
            tab.locator(".household select").first.select_option("create")
        tab.fill(".household [name=host]", "https://fixture.invalid")
        tab.fill(".household [name=code]", code)
        tab.locator(".household input[type=checkbox]").first.check()
        tab.get_by_text("Poveži uređaj", exact=True).click()
        expect(tab.get_by_text("Članovi i uređaji", exact=True)).to_be_visible()
        return tab

    owner = device(registration, True)
    owner.get_by_text("Članovi i uređaji", exact=True).click()
    owner.get_by_text("Pozovi člana da uređuje", exact=True).click()
    invite = owner.locator(".household textarea")
    expect(invite).to_be_visible()
    other = device(invite.input_value())
    owner.get_by_text("Dodaj zajednički račun", exact=True).click()
    owner.fill(".household [name=label]", "Shared wallet")
    owner.locator(".household select[name=currency]").first.select_option("RSD")
    owner.get_by_text("Podeli novi račun", exact=True).click()
    expect(owner.locator(".household [name=amount]")).to_be_visible()
    expect(owner.get_by_text("Nepotvrđene izmene · 0", exact=True)).to_be_visible()
    owner.evaluate("window.offline = true")
    owner.fill(".household [name=amount]", "600")
    owner.get_by_text("Podeli stavku", exact=True).click()
    expect(owner.get_by_text("Nepotvrđene izmene · 1", exact=True)).to_be_visible()
    owner.evaluate("window.offline = false; window.dispatchEvent(new Event('online'))")
    expect(owner.get_by_text("Nepotvrđene izmene · 0", exact=True)).to_be_visible()
    other.get_by_text("Sinhronizuj sada", exact=True).click()
    expect(other.locator(".household")).to_contain_text("Rashodi · 600")
    for tab in [owner, other]:
        assert tab.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        assert tab.evaluate("Object.keys(JSON.parse(localStorage.syntheticBook).records).length") == 2
    assert not errors, errors
    browser.close()
    print("Two mobile profiles joined, synced one offline expense and fit 360px.")
