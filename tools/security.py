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
for p in Path("android").glob("*.java"):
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
check(not any(i.tag.startswith("uses-permission") for i in play.getroot()),"Play manifest permissions")
play_app=play.find("application")
check(play_app.find("receiver") is None,"Play installer receiver")
check(play_app.find("service").get(ns+"permission")=="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE","Play listener")
check("Updates." not in Path("android/play/Distribution.java").read_text(),"Play updater")
print("Manifest, source, bundle and secret-pattern policies passed")
