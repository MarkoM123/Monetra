#!/usr/bin/env bash
set -euo pipefail
# Disposable signing only. No release environment or persistent key access.
test "$GITHUB_EVENT_NAME" = pull_request
tools="$ANDROID_HOME/build-tools/36.0.0"
target="$PWD/core-qa"
mkdir -p "$target"
cp "$RUNNER_TEMP/qa.apk" "$target/Full.apk"
cp out-play/Monetra.aab "$target/Full.aab"
cp out-play/manifest.xml "$target/Full.xml"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R android dist public tools docs "$work/"
(
cd "$work"
python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET
root=Path('android/play')
name='{http://schemas.android.com/apk/res/android}'
ET.register_namespace('android',name[1:-1])
p=root/'AndroidManifest.xml'
doc=ET.parse(p)
m=doc.getroot()
m.set('package','rs.monetra.personal.lite.stable')
app=m.find('application')
app.set(name+'label','Monetra Lite')
app.find('activity').set(name+'name','rs.monetra.personal.MainActivity')
for node in list(m):
    if node.tag not in ['application','uses-sdk']:m.remove(node)
for node in list(app):
    if node.tag!='activity':app.remove(node)
doc.write(p,encoding='UTF-8',xml_declaration=True)
for java in root.glob('*.java'):
    if java.name!='Distribution.java':java.unlink()
p=root/'Distribution.java'
p.write_text(''.join(line for line in p.read_text().splitlines(True) if 'web.addJavascriptInterface(' not in line))
p=Path('android/MainActivity.java')
p.write_text(''.join(line for line in p.read_text().splitlines(True) if 'new BankBridge(' not in line))
p=Path('android/build-play.sh')
p.write_text(p.read_text().replace('echo "Full ·','echo "Lite ·').replace('python3 tools/check-play-bundle.py out-play/Monetra.aab out-play/manifest.xml','python3 tools/check-lite-qa.py'))
PY
VERSION_CODE=10002 VERSION_NAME=1.4-qa bash android/build-play.sh
java -jar "$BUNDLETOOL_JAR" build-apks --bundle=out-play/Monetra.aab --output=lite.apks --mode=universal --ks="$KEYSTORE" --ks-key-alias=monetra-play --ks-pass="file:$1" --key-pass="file:$1"
unzip -p lite.apks universal.apk > "$target/Lite.apk"
cp out-play/manifest.xml "$target/Lite.xml"
)
for variant in Full Lite; do
  apk="$target/$variant.apk"
  "$tools/apksigner" verify --print-certs "$apk" > "$target/$variant.cert.txt"
  "$tools/aapt" dump badging "$apk" > "$target/$variant.badging.txt"
  "$tools/aapt" dump permissions "$apk" > "$target/$variant.permissions.txt"
done
python3 - <<'PY'
import os,zipfile,pathlib
P=pathlib.Path
for variant,suffix in [('Full',''),('Lite','.lite.stable')]:
    root='core-qa/'+variant
    assert "package: name='rs.monetra.personal"+suffix+"' versionCode='10002' versionName='1.4-qa'" in P(root+'.badging.txt').read_text()
    perms=P(root+'.permissions.txt').read_text()
    assert ('RECEIVE_SMS' in perms)==(variant=='Full')
    assert ('POST_NOTIFICATIONS' in perms)==(variant=='Full')
    with zipfile.ZipFile(root+'.apk') as apk:
        dex=b''.join(apk.read(n) for n in apk.namelist() if n.endswith('.dex'))
        for cls in ('BankBridge','BankListener','BankSmsReceiver','PlayCapture','LocalAlerts','PostingJob','HouseholdBridge','RateBridge'):
            assert (('Lrs/monetra/personal/'+cls+';').encode() in dex)==(variant=='Full')
        for p in [P('dist/index.html'),*P('dist/assets').glob('*')]:
            if p.is_file():assert apk.read('assets/'+str(p.relative_to('dist')))==p.read_bytes(),p
        info=apk.read('assets/build.txt').decode()
        assert variant in info and os.environ['GITHUB_SHA'] in info
        P(root+'.build.txt').write_text(info)
PY
(cd "$target" && sha256sum *.apk *.aab | tee SHA256SUMS)
