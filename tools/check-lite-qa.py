import xml.etree.ElementTree as ET
m=ET.parse('out-play/manifest.xml').getroot()
assert m.get("package")=="rs.monetra.personal.lite.stable"
assert not any(x.tag.startswith("uses-permission") for x in m)
app=m.find("application")
assert not app.findall('service') and not app.findall('receiver') and not app.findall('provider')
assert app.find('activity').get('{http://schemas.android.com/apk/res/android}name')=='rs.monetra.personal.MainActivity'
