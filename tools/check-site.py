"""Public header check for the configured static origin, no credentials or user data."""
import http.client,sys
host="markom123.github.io"
path="/Monetra/"
def head(connection):
    c=connection(host,timeout=15)
    c.request("HEAD",path)
    r=c.getresponse()
    return r.status,{k.lower():v for k,v in r.getheaders()}
a,h=head(http.client.HTTPConnection)
b,s=head(http.client.HTTPSConnection)
checks={"redirect":a in [301,308] and h.get("location")=="https://"+host+path,
        "https":b==200,"hsts":"max-age=" in s.get("strict-transport-security",""),
        "nosniff":s.get("x-content-type-options")=="nosniff",
        "referrer":s.get("referrer-policy")=="no-referrer",
        "permissions":"camera=()" in s.get("permissions-policy",""),
        "cache":"no-cache" in s.get("cache-control",""),
        "csp":"frame-ancestors 'none'" in s.get("content-security-policy","")}
for control,ok in checks.items():print(control,"PASS" if ok else "MISSING")
sys.exit(0 if all(checks.values()) else 1)
