"""Stage Play native sources without the direct distribution installer."""
from pathlib import Path
import sys, xml.etree.ElementTree as ET
dest = Path(sys.argv[1])
variant = sys.argv[2] if len(sys.argv) > 2 else 'full'
if variant not in ('full', 'lite'):
    raise ValueError(variant)
lite = variant == 'lite'
dest.mkdir()
ns = 'http://schemas.android.com/apk/res/android'
ET.register_namespace('android', ns)
name = '{'+ns+'}name'
tree = ET.parse('android/AndroidManifest.xml')
root = tree.getroot()
app = root.find('application')
for parent, tag, value in [(root,'uses-permission','android.permission.INTERNET'),(root,'uses-permission','android.permission.REQUEST_INSTALL_PACKAGES'),(app,'receiver','.Updates')]:
    if lite and value == 'android.permission.INTERNET': continue
    matches = [n for n in parent.findall(tag) if n.get(name)==value]
    if len(matches)!=1: raise ValueError(value)
    parent.remove(matches[0])
if lite:
    listeners = [service for service in app.findall('service')
                 if service.get(name) in ('.BankListener', 'rs.monetra.personal.BankListener')]
    if len(listeners) != 1:
        raise ValueError('Expected exactly one BankListener')
    app.remove(listeners[0])
    for queries in root.findall('queries'):
        root.remove(queries)
tree.write(dest/'AndroidManifest.xml', encoding='utf-8')
for path in Path('android').glob('*.java'):
    if (not lite and path.stem == 'ExchangeRates') or path.stem in ('Updates','Release') or (lite and path.stem in ('BankListener', 'BankBridge')): continue
    source = path.read_text()
    if path.stem == 'MainActivity':
        source = source.replace('web.addJavascriptInterface(new Updates.Menu(this),"MonetraUpdates");','').replace('Updates.resume(this);','')
        if lite:
            source = source.replace('web.addJavascriptInterface(new BankBridge(this), "BankInbox");', 'web.addJavascriptInterface(new ExchangeRates(), "MonetraRates");')
    if lite and any(symbol in source for symbol in ('BankInbox', 'BankListener', 'BankBridge')):
        raise ValueError(path)
    if 'Updates.' in source or 'MonetraUpdates' in source: raise ValueError(path)
    (dest/path.name).write_text(source)
