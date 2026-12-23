import runpy, tempfile
from pathlib import Path
from unittest.mock import patch
import json,base64
mod=runpy.run_path("tools/setup-lite.py")
vars={};secrets={}
def fake(*args,data=None):
    if args[:2]==("secret","list"): return json.dumps([{"name":n} for n in secrets])
    if args[:2]==("variable","list"): return json.dumps([{"name":k,"value":v} for k,v in vars.items()])
    if args[:2]==("secret","set"):secrets[args[2]]=data;return ""
    if args[:2]==("variable","set"):vars[args[2]]=args[-1];return ""
    if args[:2]==("run","list"):return "[]"
    raise AssertionError(args)
mod["main"].__globals__["gh"]=fake
with tempfile.TemporaryDirectory() as t,patch('pathlib.Path.home',return_value=Path(t)),patch("getpass.getpass",return_value="synthetic-test-fixture-123"):
    mod["main"]()
    key=Path(t)/".monetra-lite/lite.p12"
    assert key.read_bytes()==base64.b64decode(secrets[mod["KEY"]])
    mod["main"]()
    key.unlink()
    try:mod["main"]()
    except SystemExit:print("refused replacement as expected")
    else:raise AssertionError()
