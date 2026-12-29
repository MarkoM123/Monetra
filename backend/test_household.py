import concurrent.futures
import http.client
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import threading
import unittest
from unittest.mock import patch

from household import Handler, LocalServer, Relay, Rejected, fresh


def token():
    return secrets.token_hex(32)


def edit(record=None, base=0):
    return dict(op=fresh(), id=record or fresh(), base=base, box=secrets.token_hex(100))


class Household(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = tmp.name + "/relay.db"
        self.key, self.owner = token(), token()
        self.relay = Relay(self.path, self.key)
        self.ask(self.owner, "create", proof=self.key)

    def ask(self, who, action, **data):
        return self.relay.request(dict(token=who, action=action, **data))

    def invite(self, role="editor", target=None):
        proof = token()
        self.ask(self.owner, "invite", proof=proof, role=role, target=target)
        return proof

    def pair(self, role="editor", target=None):
        who, proof = token(), self.invite(role, target)
        self.ask(who, "join", proof=proof)
        return who

    def sync(self, who, write=None, since=0):
        return self.ask(who, "sync", since=since, write=write)

    def test_isolation_and_enrollment(self):
        with self.assertRaises(Rejected):
            self.sync(token())
        with self.assertRaises(Rejected):
            self.ask(token(), "create", proof=token())
        self.sync(self.owner, edit())
        outsider = token()
        self.ask(outsider, "create", proof=self.key)
        self.assertEqual(self.sync(outsider)["changes"], [])
        with self.assertRaises(Rejected):
            self.ask(outsider, "revoke", target=self.sync(self.owner)["device"])
        with self.assertRaises(Rejected):
            self.ask(self.owner, "sync", since=0, write=None, sms="private")
        with open(self.path, "rb") as f:
            data = f.read()
            for secret in (self.key, self.owner, outsider, "private"):
                self.assertNotIn(secret.encode(), data)

    def test_invitation_lifetime(self):
        proof, who = self.invite(), token()
        for _ in range(2):
            self.ask(who, "join", proof=proof)
        with self.assertRaises(Rejected):
            self.ask(token(), "join", proof=proof)
        proof = self.invite()
        with patch("household.time.time", return_value=10**10):
            with self.assertRaises(Rejected):
                self.ask(token(), "join", proof=proof)
        self.ask(self.owner, "cancel")
        with self.assertRaises(Rejected):
            self.ask(token(), "join", proof=proof)
        with self.assertRaises(Rejected):
            self.invite("owner")

    def test_roles_and_revocation(self):
        viewer = self.pair("viewer")
        with self.assertRaises(Rejected):
            self.sync(viewer, edit())
        editor = self.pair()
        self.sync(editor, edit())
        member = next(x["member"] for x in self.sync(viewer)["members"] if x["role"] == "editor")
        extra = self.pair("editor", member)
        with self.assertRaises(Rejected):
            self.ask(editor, "remove", target=member)
        device = self.sync(editor)["device"]
        self.ask(self.owner, "revoke", target=device)
        with self.assertRaises(Rejected):
            self.sync(editor)
        self.assertEqual(len(self.sync(extra)["changes"]), 1)
        proof = self.invite("editor", member)
        self.ask(self.owner, "remove", target=member)
        with self.assertRaises(Rejected):
            self.sync(extra)
        with self.assertRaises(Rejected):
            self.ask(token(), "join", proof=proof)

    def test_recovery_after_owner_loss(self):
        original = self.sync(self.owner, edit())
        spare = self.pair("owner", original["members"][0]["member"])
        proof = self.invite()
        self.ask(spare, "revoke", target=original["device"])
        with self.assertRaises(Rejected):
            self.ask(self.owner, "create", proof=self.key)
        with self.assertRaises(Rejected):
            self.ask(token(), "join", proof=proof)
        self.assertEqual(self.sync(spare)["changes"], original["changes"])

    def test_lost_reply_race_replay_and_paging(self):
        editor, first = self.pair(), edit()
        self.sync(self.owner, first)
        self.relay = Relay(self.path, self.key)
        self.assertEqual(self.sync(self.owner, first)["head"], 1)
        with self.assertRaises(Rejected):
            self.sync(self.owner, {**first, "box": token()})
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            replies = list(pool.map(lambda who: self.sync(who, edit(first["id"], 1)),
                                    [self.owner, editor]))
        self.assertCountEqual([x["result"] for x in replies], ["accepted", "conflict"])
        self.assertEqual(self.sync(editor)["head"], 2)
        for _ in range(65):
            self.sync(editor, edit())
        self.assertEqual(len(self.sync(self.owner)["changes"]), 64)
        self.assertEqual([x["seq"] for x in self.sync(self.owner, since=64)["changes"]], [65, 66, 67])
        with self.assertRaises(Rejected):
            self.sync(editor, since=68)

    def test_two_real_typescript_clients(self):
        server = LocalServer(("127.0.0.1", 0), Handler)
        server.relay = self.relay
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        subprocess.run(["node", "--experimental-strip-types",
                        str(Path(__file__).with_name("client-tests.mjs"))],
                       env={**os.environ, "TEST_REGISTRATION": self.key,
                            "TEST_PORT": str(server.server_port)}, timeout=30, check=True)

    def test_loopback_http(self):
        server = LocalServer(("127.0.0.1", 0), Handler)
        server.relay = self.relay
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        for who in [self.owner, token()]:
            conn = http.client.HTTPConnection(*server.server_address)
            conn.request("POST", "/v1/household", json.dumps(dict(
                token=who, action="sync", since=0, write=None)), {"Content-Type": "application/json"})
            reply = conn.getresponse()
            self.assertEqual(reply.getheader("Cache-Control"), "no-store")
            self.assertEqual(json.load(reply)["ok"], who == self.owner)
            conn.close()
