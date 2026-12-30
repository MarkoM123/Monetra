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
def lock_probe(phase):
    output = shell("am","instrument","-w","-e","phase",phase,package+".postingtest/.LockProbe")
    print(output,flush=True)
    assert "PASS lock "+phase in output

def open_app():
    assert "Status: ok" in shell("am","start","-W","-n",package+"/.MainActivity")

def nodes():
    time.sleep(0.65)
    for _ in range(3):
        if "dumped to" in shell("uiautomator","dump","/sdcard/window.xml"):
            break
        time.sleep(1)
    else:
        raise AssertionError("UI not idle")
    tree = ET.fromstring(adb("exec-out","cat","/sdcard/window.xml"))
    return [e.attrib for e in tree.iter("node") if e.get("package")==package]

def bounds(a):
    return [int(i) for i in re.findall(r"-?\d+",a["bounds"])]

def locate(pattern, scroll=False, role=None, inside_menu=False):
    for run in range(10):
        view = nodes()
        for a in view:
            if role and not a.get("class","").endswith(role):
                continue
            if any(re.search(pattern,a.get(k,"").strip(),re.I) for k in ("text","content-desc")):
                x,y,r,b = bounds(a)
                # The fixed navigation covers the last part of the scroll area.
                if inside_menu and (y+b)//2 > 1950:
                    continue
                if r>x and b>y:
                    return (str((x+r)//2),str((y+b)//2),a.get("enabled"))
        if scroll and run>=1:
            shell("input","swipe","520","1500","520","710","580")
    # Only synthetic UI labels from the new emulator. Do not dump user data.
    raise AssertionError((pattern,[(a.get("text","")[:32],a["bounds"]) for a in view if a.get("text")][-35:]))

def tap(pattern, scroll=False, role=None, inside_menu=False):
    x,y,enabled = locate(pattern,scroll,role,inside_menu)
    assert enabled=="true", pattern
    shell("input","tap",x,y)

def verify_version(code):
    assert "versionCode="+str(code)+" " in shell("dumpsys","package",package)

shell("settings","put","system","font_scale","1.0")
assert "Success" in adb("install","-r",str(root/"base-10016.apk"))
assert "Success" in shell("pm","clear",package)
verify_version(10016)
open_app()
locate("Dobro došli|Welcome")
for i in range(3):
    tap("^(Dalje|Next)$",True)
tap("^(Preskoči|Skip)$",True)
tap("^(Nastavi ili preskoči|Continue or skip)$",True)
tap("^(Završi|Finish)$",True)
dashboard = "Automatsko praćenje|Automatic monitoring"
locate(dashboard)
print("PASS setup complete on 10016",flush=True)
assert "Success" in adb("install","-t",str(root/"posting-test.apk"))
lock_probe("before")
shell("am","force-stop",package)
assert "Success" in adb("install","-r",str(root/"next-10017.apk"))
verify_version(10017)
lock_probe("after")
print("PASS preserved sealed PIN, delay and Keystore ciphertext across upgrade and rejected incorrect PIN",flush=True)
shell("am","force-stop",package)
open_app()
locate(dashboard)
# Pixel 5, portrait. Some WebViews omit fixed-position navigation nodes
# from the accessibility dump. In either case verify the actual destination.
view = nodes()
for a in view:
    if re.search(r"\bProfil(e)?\b",a.get("text","")+" "+a.get("content-desc",""),re.I):
        x,y,r,b = bounds(a)
        if r>x and b>y and y>1580:
            shell("input","tap",str((x+r)//2),str((y+b)//2))
            break
else:
    display = next(a for a in view if a["class"].endswith("WebView"))
    x,y,r,b = bounds(display)
    assert 1000 <= r-x <= 1100 and b-y>1800
    shell("input","tap",str(x+(r-x)*9//10),str(b-146))
locate("Moj profil|My profile|Moje finansije|My finances")
print("PASS installed over 10016 without removal and preserved completed onboarding",flush=True)
reset = "Počni od nule|Start over"
tap(reset,True,inside_menu=True)
assert locate("^(Obriši podatke|Erase data)$")[2] == "false"
tap("^(Otkaži|Cancel)$")
tap(reset,True,inside_menu=True)
print("PASS cancelled reset and reopened the confirmation",flush=True)
tap(".*",role="EditText")
shell("input","text","RESET")
# Let adjustResize lay out the positive button above the keyboard.
assert locate("^(Obriši podatke|Erase data)$")[2] == "true"
tap("^(Obriši podatke|Erase data)$")
time.sleep(4)
open_app()
verify_version(10017)
locate("Dobro došli|Welcome")
print("PASS native reset requires confirmation, cancel preserves state, confirmed reset starts at step one on 10017")

# Only this fresh disposable emulator receives a synthetic screen credential.
assert "set" in shell("locksettings","set-pin","683927").lower()
try:
    lock_probe("recover")
    print("PASS missing biometric, cancelled prompt and real Android device credential",flush=True)
finally:
    shell("locksettings","clear","--old","683927")
    adb("uninstall",package+".postingtest")
    assert "Success" in shell("pm","clear",package)
    open_app()
