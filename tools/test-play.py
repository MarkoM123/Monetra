from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, xml.etree.ElementTree as ET
with TemporaryDirectory() as tmp:
    dest = Path(tmp)/'play'
    subprocess.run(['python3','tools/play-source.py',dest],check=True)
    root = ET.parse(dest/'AndroidManifest.xml')
    name = '{http://schemas.android.com/apk/res/android}name'
    assert [n.get(name) for n in root.findall('uses-permission')] == ['android.permission.INTERNET']
    assert root.find('application/service').get(name)=='.BankListener'
    assert root.find('application/receiver') is None
    assert not (dest/'Updates.java').exists()
    activity = (dest/'MainActivity.java').read_text()
    assert 'MonetraUpdates' not in activity and 'BankInbox' in activity
    assert 'REQUEST_INSTALL_PACKAGES' in Path('android/AndroidManifest.xml').read_text()
