"""Inspect the actual compiled Play manifest and bundle, not only source."""
from pathlib import Path
import re, sys, zipfile, xml.etree.ElementTree as ET
NS = "{http://schemas.android.com/apk/res/android}"
root = ET.parse(sys.argv[2]).getroot()
assert root.attrib["package"] == "rs.monetra.personal", "wrong Full package"
assert int(root.find("uses-sdk").get(NS+"targetSdkVersion")) >= 36, "target API"
assert {i.get(NS+"name") for i in root if i.tag.startswith("uses-permission")} == {"android.permission.RECEIVE_SMS","android.permission.POST_NOTIFICATIONS","android.permission.USE_BIOMETRIC","android.permission.RECEIVE_BOOT_COMPLETED","android.permission.INTERNET"}, "unexpected permissions"
app = root.find("application")
assert app is not None
for key in ("debuggable", "allowBackup", "usesCleartextTraffic"):
    assert app.get(NS+key) == "false", key
components = {i.get(NS+"name").rsplit(".",1)[-1]: i for i in app if i.tag in {"activity","receiver","provider","service","activity-alias"}}
assert set(components) == {"MainActivity","BankListener","BankSmsReceiver","PostingJob"}, components.keys()
assert components["MainActivity"].get(NS+"exported") == "true"
assert components["BankListener"].get(NS+"exported") == "false"
assert components["BankListener"].get(NS+"permission") == "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
assert components["PostingJob"].get(NS+"exported") == "false"
assert components["PostingJob"].get(NS+"permission") == "android.permission.BIND_JOB_SERVICE"
assert components["BankSmsReceiver"].get(NS+"exported") == "true"
assert components["BankSmsReceiver"].get(NS+"permission") == "android.permission.BROADCAST_SMS"
assert components["BankSmsReceiver"].find("intent-filter/action").get(NS+"name") == "android.provider.Telephony.SMS_RECEIVED"
assert {i.get(NS+"name") for i in root.findall("queries/package")} == {"rs.yettelbank.app","rs.asseco.android.ae.bps","hr.asseco.android.intesa.isbd.bib","rs.Raiffeisen.mobile","hr.asseco.android.jimba.mUCI.rs","eu.newfrontier.iBanking.mobile.AIK.Retail","hr.asseco.android.jimba.KomBank","eu.newfrontier.iBanking.mobile.SOG.Retail"}
with zipfile.ZipFile(sys.argv[1]) as z:
    names = z.namelist()
    assert "base/res/drawable/monetra_notice.xml" in names, "missing Monetra notification icon"
    assert "base/manifest/AndroidManifest.xml" in names
    for name in ("policy-en.txt","policy-sr.txt","privacy.html","index.html"):
        assert "base/assets/"+name in names, name
    assert "base/assets/release.der" not in names
    dex = [z.read(n) for n in names if re.fullmatch(r"base/dex/classes\d*\.dex",n)]
    assert dex, "DEX missing"
    for blob in dex:
        for forbidden in (b"Lrs/monetra/personal/Updates;",b"Lrs/monetra/personal/Release;",b"REQUEST_INSTALL_PACKAGES",b"android.permission.READ_SMS",b"android.permission.SEND_SMS",b"getMessagesFromBundleArray"):
            assert forbidden not in blob, forbidden
    assert any(b"Lrs/monetra/personal/BankListener;" in d for d in dex)
    assert any(b"Lrs/monetra/personal/BankSmsReceiver;" in d for d in dex)
    html = z.read("base/assets/index.html").decode()
    assert "connect-src 'none'" in html, "Play CSP must block network"
print("Play bundle package, API, system-only SMS receiver, bank-only listener, privacy assets and updater exclusion verified")
