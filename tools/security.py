"""Repository policy gates. Do not print matched data."""
from pathlib import Path
import subprocess,re,xml.etree.ElementTree as ET
def check(value,policy):
    if not value: raise SystemExit("Security policy failed: "+policy)
files=subprocess.check_output(["git","ls-files","-z"]).decode().split("\0")
for name in filter(None,files):
    p=Path(name)
    check(p.suffix.lower() not in {".jks",".keystore",".p12",".key",".pem",".pfx"},"private key file")
    data=p.read_bytes()
    check(not re.search(rb"-----BEGIN (?:\w+ )*PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{36}|AKIA[A-Z0-9]{16}",data),"secret pattern in "+name)
    if name.startswith("src/"):
        check(not re.search(rb"dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(|document\.write\(",data),"unsafe sink "+name)
for p in Path("android").rglob("*.java"):
    check(not re.search(r"\bLog\.[diwev]\(|Runtime\.getRuntime|setWebContentsDebuggingEnabled\(true",p.read_text()),"Android policy "+str(p))
ns="{http://schemas.android.com/apk/res/android}"
root=ET.parse("android/AndroidManifest.xml")
check({x.get(ns+"name") for x in root.findall("uses-permission")}=={"android.permission.INTERNET","android.permission.REQUEST_INSTALL_PACKAGES"},"permissions")
app=root.find("application")
for attr in ["debuggable","allowBackup","usesCleartextTraffic"]:
    check(app.get(ns+attr)=="false",attr)
for item in app:
    if item.tag in {"activity","receiver","provider","service","activity-alias"}:
        check(item.get(ns+"exported")==("true" if item.get(ns+"name")==".MainActivity" else "false"),"component")
check(app.find("service").get(ns+"permission")=="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE","listener")
html=Path("dist/index.html").read_text()
check(all(x in html for x in ["script-src 'self'","frame-src 'none'","object-src 'none'","no-referrer"]) and "unsafe-eval" not in html,"CSP")
check(not list(Path("dist").rglob("*.map")),"source maps")
play=ET.parse("android/play/AndroidManifest.xml")
check(play.getroot().get("package")=="rs.monetra.personal","Full Play package")
check(int(play.find("uses-sdk").get(ns+"targetSdkVersion"))>=36,"Play SDK")
check({i.get(ns+"name") for i in play.getroot() if i.tag.startswith("uses-permission")}=={"android.permission.RECEIVE_SMS","android.permission.POST_NOTIFICATIONS","android.permission.USE_BIOMETRIC","android.permission.RECEIVE_BOOT_COMPLETED","android.permission.INTERNET"},"Play permissions: receive and notify")
play_app=play.find("application")
receivers=play_app.findall("receiver")
check(len(receivers)==1 and receivers[0].get(ns+"name")==".BankSmsReceiver" and receivers[0].get(ns+"exported")=="true" and receivers[0].get(ns+"permission")=="android.permission.BROADCAST_SMS" and receivers[0].find("intent-filter/action").get(ns+"name")=="android.provider.Telephony.SMS_RECEIVED","Play receiver restricted to system SMS")
check({i.get(ns+"name") for i in play.findall("queries/package")}=={"rs.yettelbank.app","rs.asseco.android.ae.bps","hr.asseco.android.intesa.isbd.bib","rs.Raiffeisen.mobile","hr.asseco.android.jimba.mUCI.rs","eu.newfrontier.iBanking.mobile.AIK.Retail","hr.asseco.android.jimba.KomBank","eu.newfrontier.iBanking.mobile.SOG.Retail"} and len(play.findall("queries/*"))==8,"Play limited bank visibility")
play_src="\n".join(p.read_text() for p in Path("android/play").glob("*.java"))
check(not re.search(r"getContentResolver\(\)\s*\.query|Telephony\.Sms\.CONTENT_URI|READ_SMS|SEND_SMS|SMS_DELIVER|SMS_RECIPIENT",play_src),"no SMS history/default/SMS sender API")
check("Sms.getDefaultSmsPackage" not in Path("android/play/BankListener.java").read_text() and "getMessagesFromBundleArray" not in Path("android/play/BankListener.java").read_text(),"no notification SMS fallback")
check(play_app.find("service").get(ns+"permission")=="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE","Play listener")
check("Updates." not in Path("android/play/Distribution.java").read_text(),"Play updater")
print("Manifest, source, bundle and secret-pattern policies passed")
