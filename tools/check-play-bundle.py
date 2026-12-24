"""Inspect the actual compiled Play manifest and bundle, not only source."""
from pathlib import Path
import re, sys, zipfile, xml.etree.ElementTree as ET
NS = "{http://schemas.android.com/apk/res/android}"
root = ET.parse(sys.argv[2]).getroot()
assert root.attrib["package"] == "rs.monetra.personal", "wrong Full package"
assert int(root.find("uses-sdk").get(NS+"targetSdkVersion")) >= 36, "target API"
assert not any(i.tag.startswith("uses-permission") for i in root), "Play build requires no direct permission grants"
app = root.find("application")
assert app is not None
for key in ("debuggable", "allowBackup", "usesCleartextTraffic"):
    assert app.get(NS+key) == "false", key
components = {i.get(NS+"name").rsplit(".",1)[-1]: i for i in app if i.tag in {"activity","receiver","provider","service","activity-alias"}}
assert set(components) == {"MainActivity","BankListener"}, components.keys()
assert components["MainActivity"].get(NS+"exported") == "true"
assert components["BankListener"].get(NS+"exported") == "false"
assert components["BankListener"].get(NS+"permission") == "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
with zipfile.ZipFile(sys.argv[1]) as z:
    names = z.namelist()
    assert "base/manifest/AndroidManifest.xml" in names
    for name in ("policy-en.txt","policy-sr.txt","privacy.html","index.html"):
        assert "base/assets/"+name in names, name
    assert "base/assets/release.der" not in names
    dex = [z.read(n) for n in names if re.fullmatch(r"base/dex/classes\d*\.dex",n)]
    assert dex, "DEX missing"
    for blob in dex:
        for forbidden in (b"Lrs/monetra/personal/Updates;",b"Lrs/monetra/personal/Release;",b"REQUEST_INSTALL_PACKAGES"):
            assert forbidden not in blob, forbidden
    assert any(b"Lrs/monetra/personal/BankListener;" in d for d in dex)
    html = z.read("base/assets/index.html").decode()
    assert "connect-src 'none'" in html, "Play CSP must block network"
print("Play bundle package, API, minimal components, listener, privacy assets and updater exclusion verified")
