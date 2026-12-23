"""Run once on the owner's PC with Python 3, JDK 21 and authenticated GitHub CLI."""
import base64
import getpass
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

REPO = "MarkoM123/Monetra"
KEY = "MONETRA_LITE_KEYSTORE_BASE64"
PASSWORD = "MONETRA_LITE_STORE_PASSWORD"
PIN = "MONETRA_LITE_CERT_SHA256"
BRANCH = "monetra-lite"


def gh(*args, data=None):
    return subprocess.run(["gh", *args, "--repo", REPO], input=data,
                          stdout=subprocess.PIPE, check=True).stdout.decode().strip()


def main():
    for cmd in ("gh", "keytool"):
        if not shutil.which(cmd):
            sys.exit("Install GitHub CLI and JDK 21, then reopen the terminal. Missing: " + cmd)
    names = {x["name"] for x in json.loads(gh("secret", "list", "--json", "name"))}
    variables = {x["name"]: x["value"] for x in json.loads(gh("variable", "list", "--json", "name,value"))}
    directory = Path.home() / ".monetra-lite"
    path = directory / "lite.p12"
    if not path.exists() and (PIN in variables or names.intersection({KEY, PASSWORD})):
        sys.exit("Existing configuration found. Restore the original lite.p12 from your backup.")
    if names.intersection({KEY, PASSWORD}) and PIN not in variables:
        sys.exit("Existing secrets without a pinned certificate. Check the signing identity before continuing.")
    directory.mkdir(mode=0o700, exist_ok=True)
    os.umask(0o077)
    print("Local signing file:", path)
    password = getpass.getpass("Lite signing password (16+ printable ASCII characters, save in a password manager): ")
    if len(password) < 16 or not password.isascii() or not password.isprintable() or password != password.strip():
        sys.exit("Use 16+ printable ASCII characters without leading or trailing spaces.")
    env = dict(os.environ, LITE_LOCAL_PASSWORD=password)
    options = ["-storetype", "PKCS12", "-keystore", str(path), "-alias", "monetra",
               "-storepass:env", "LITE_LOCAL_PASSWORD"]
    if not path.exists():
        if getpass.getpass("Repeat password: ") != password:
            sys.exit("Passwords do not match.")
        subprocess.run(["keytool", "-genkeypair", *options, "-keyalg", "RSA", "-keysize", "3072",
                        "-validity", "15000", "-dname", "CN=Monetra Lite Stable"], check=True, env=env)
    cert = subprocess.check_output(["keytool", "-exportcert", *options], env=env)
    digest = hashlib.sha256(cert).hexdigest()
    if PIN in variables and variables[PIN] != digest:
        sys.exit("Certificate mismatch. The existing signing identity was not changed.")
    print("Certificate SHA-256:", digest)
    if PIN not in variables:
        gh("variable", "set", PIN, "--body", digest)
    if PASSWORD not in names:
        gh("secret", "set", PASSWORD, data=password.encode())
    if KEY not in names:
        gh("secret", "set", KEY, data=base64.b64encode(path.read_bytes()))
    print("Back up lite.p12 offline and keep the password separately.")
    runs = json.loads(gh("run", "list", "--branch", BRANCH, "--limit", "30",
                         "--json", "databaseId,conclusion,url,workflowName,headSha"))
    for run in runs:
        if run["workflowName"] != "Monetra Lite phone test":
            continue
        print(run["url"])
        if run["conclusion"] == "failure":
            head = subprocess.check_output(["gh","api","repos/"+REPO+"/branches/"+BRANCH,"--jq",".commit.sha"]).decode().strip()
            if run["headSha"] == head:
                gh("run", "rerun", str(run["databaseId"]))
                print("Restarted the latest Lite build.")
        break


if __name__ == "__main__":
    main()
