from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, xml.etree.ElementTree as ET
with TemporaryDirectory() as tmp:
    dest = Path(tmp)/'play'
    subprocess.run(['python3','tools/play-source.py',dest],check=True)
    root = ET.parse(dest/'AndroidManifest.xml')
    name = '{http://schemas.android.com/apk/res/android}name'
    assert [n.get(name) for n in root.findall('uses-permission')] == []
    assert root.find('application/service').get(name)=='.BankListener'
    assert root.find('application/receiver') is None
    assert not (dest/'Updates.java').exists()
    activity = (dest/'MainActivity.java').read_text()
    assert 'MonetraUpdates' not in activity and 'BankInbox' in activity
    assert 'REQUEST_INSTALL_PACKAGES' in Path('android/AndroidManifest.xml').read_text()
    lite = Path(tmp)/'lite'
    subprocess.run(['python3','tools/play-source.py',lite,'lite'],check=True)
    root = ET.parse(lite/'AndroidManifest.xml')
    assert [x.get(name) for x in root.findall('uses-permission')]==['android.permission.INTERNET']
    assert not root.findall('application/service')
    assert not root.findall('application/receiver')
    assert not root.findall('queries')
    assert not (lite/'BankListener.java').exists()
    assert not (lite/'BankBridge.java').exists()
    activity = (lite/'MainActivity.java').read_text()
    assert 'BankInbox' not in activity and 'MonetraUpdates' not in activity
    assert 'MonetraRates' in activity and (lite/'ExchangeRates.java').exists()
    assert 'LedgerVault' in activity and 'MonetraNative' in activity
    assert (lite/'Vault.java').exists()
    assert 'BIND_NOTIFICATION_LISTENER_SERVICE' in Path('android/AndroidManifest.xml').read_text()
