"""Run only on the disposable QA emulator. No real credentials, accounts or permissions."""
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

package = "rs.monetra.personal"
assert os.environ["GITHUB_EVENT_NAME"] == "pull_request"
assert os.environ["RUNNER_ENVIRONMENT"] == "github-hosted"
assert os.environ["ANDROID_SERIAL"] == "emulator-5554"
root = Path(os.environ["RUNNER_TEMP"])

def adb(*args):
    return subprocess.check_output(["adb","-s","emulator-5554",*args], timeout=60).decode().strip()

def shell(*args):
    return adb("shell",*args)

assert shell("getprop","ro.kernel.qemu") == "1"
def open_app():
    assert "Status: ok" in shell("am","start","-W","-n",package+"/.MainActivity")

def nodes():
    time.sleep(0.65)
    shell("uiautomator","dump","/sdcard/window.xml")
    tree = ET.fromstring(adb("exec-out","cat","/sdcard/window.xml"))
    return [e.attrib for e in tree.iter("node") if e.get("package")==package]

def locate(pattern, scroll=False, role=None):
    for run in range(10):
        view = nodes()
        for a in view:
            if role and not a.get("class","").endswith(role):
                continue
            if any(re.search(pattern,a.get(k,"").strip(),re.I) for k in ("text","content-desc")):
                x,y,r,b = map(int, re.findall(r"\d+",a["bounds"]))
                if r>x and b>y:
                    return (str((x+r)//2),str((y+b)//2),a.get("enabled"))
        if scroll and run>=1:
            shell("input","swipe","520","1520","520","510","380")
    # Only synthetic UI labels from the new emulator. Do not dump user data.
    raise AssertionError((pattern,[(a.get("text","")[:34],a.get("class","").split(".")[-1]) for a in view if a.get("text")][:16]))

def tap(pattern, scroll=False, role=None):
    x,y,enabled = locate(pattern,scroll,role)
    assert enabled=="true", pattern
    shell("input","tap",x,y)

def verify_version(code):
    assert "versionCode="+str(code)+" " in shell("dumpsys","package",package)

shell("settings","put","system","font_scale","1.0")
assert "Success" in adb("install","-r",str(root/"base-10013.apk"))
assert "Success" in shell("pm","clear",package)
verify_version(10013)
open_app()
locate("Dobro došli|Welcome")
for i in range(3):
    tap("^(Dalje|Next)$",True)
tap("^(Preskoči|Skip)$",True)
tap("^(Nastavi ili preskoči|Continue or skip)$",True)
tap("^(Završi|Finish)$",True)
locate("^Profil(e)?$")
shell("am","force-stop",package)
assert "Success" in adb("install","-r",str(root/"next-10014.apk"))
verify_version(10014)
open_app()
tap("^Profil(e)?$")
print("PASS installed over 10013 without removal and preserved completed onboarding",flush=True)
reset = "^(Počni od nule|Start over)"
tap(reset,True)
assert locate("^(Obriši podatke|Erase data)$")[2] == "false"
tap("^(Otkaži|Cancel)$")
tap(reset, True)
tap(".*",role="EditText")
shell("input","text","RESET")
if "mInputShown=true" in shell("dumpsys","input_method"):
    shell("input","keyevent","KEYCODE_BACK")
tap("^(Obriši podatke|Erase data)$")
time.sleep(4)
open_app()
verify_version(10014)
locate("Dobro došli|Welcome")
print("PASS native reset requires confirmation, cancel preserves state, confirmed reset starts at step one on 10014")
