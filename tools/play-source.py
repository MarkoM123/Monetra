"""Stage Play native sources without the direct distribution installer."""
from pathlib import Path
import sys, xml.etree.ElementTree as ET
dest = Path(sys.argv[1])
dest.mkdir()
ns = 'http://schemas.android.com/apk/res/android'
ET.register_namespace('android', ns)
name = '{'+ns+'}name'
tree = ET.parse('android/AndroidManifest.xml')
root = tree.getroot()
app = root.find('application')
for parent, tag, value in [(root,'uses-permission','android.permission.INTERNET'),(root,'uses-permission','android.permission.REQUEST_INSTALL_PACKAGES'),(app,'receiver','.Updates')]:
    matches = [n for n in parent.findall(tag) if n.get(name)==value]
    if len(matches)!=1: raise ValueError(value)
    parent.remove(matches[0])
tree.write(dest/'AndroidManifest.xml', encoding='utf-8')
for path in Path('android').glob('*.java'):
    if path.stem in ('Updates','Release'): continue
    source = path.read_text()
    if path.stem == 'MainActivity':
        source = source.replace('web.addJavascriptInterface(new Updates.Menu(this),"MonetraUpdates");','').replace('Updates.resume(this);','')
    if 'Updates.' in source or 'MonetraUpdates' in source: raise ValueError(path)
    (dest/path.name).write_text(source)
