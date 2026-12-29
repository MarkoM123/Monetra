"""Single-host household relay. Bind only to loopback behind a TLS terminator."""
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
import uuid
from contextlib import closing
from http.server import BaseHTTPRequestHandler, HTTPServer


class Rejected(Exception):
    pass


def require(condition, reason="invalid"):
    if not condition:
        raise Rejected(reason)


def digest(value):
    require(isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value))
    return hashlib.sha256(value.encode("ascii")).hexdigest()


def identifier(value):
    require(isinstance(value, str) and re.fullmatch(
        "[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", value))
    return value


def fresh():
    return str(uuid.uuid4())


SCHEMA = """
CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY, book TEXT NOT NULL, role TEXT NOT NULL, removed INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS book_members ON members(book);
CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY, member TEXT REFERENCES members(id), auth TEXT UNIQUE,
    revoked INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS member_devices ON devices(member);
CREATE TABLE IF NOT EXISTS invites (
    auth TEXT PRIMARY KEY, issuer TEXT REFERENCES devices(id), target TEXT,
    role TEXT NOT NULL, expiry INTEGER NOT NULL, spent INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS changes (
    book TEXT, seq INTEGER, device TEXT, op TEXT, record TEXT, rev INTEGER, box TEXT,
    PRIMARY KEY(book, seq), UNIQUE(book, op), UNIQUE(book, record, rev));
"""


class Relay:
    def __init__(self, path, registration):
        self.path = path
        self.registration = digest(registration)
        with closing(sqlite3.connect(path)) as db:
            db.executescript(SCHEMA)

    def request(self, data):
        require(type(data) is dict)
        with closing(sqlite3.connect(self.path)) as db, db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("BEGIN IMMEDIATE")
            return self._handle(db, data)

    def _handle(self, db, data):
        now = int(time.time())
        action = data.get("action")
        fields = {
            "create": {"proof"}, "join": {"proof"}, "sync": {"since", "write"},
            "invite": {"proof", "role", "target"}, "cancel": set(),
            "remove": {"target"}, "revoke": {"target"},
        }
        require(type(action) is str and action in fields)
        require(set(data) == {"action", "token"} | fields[action])
        auth = digest(data["token"])

        def one(sql, *args):
            return db.execute(sql, args).fetchone()

        def caller():
            return one("""SELECT d.id AS device, d.revoked, m.* FROM devices d
                          JOIN members m ON d.member=m.id WHERE d.auth=?""", auth)

        me = caller()
        if not me and action in ("create", "join"):
            proof = digest(data["proof"])
            if action == "create":
                require(hmac.compare_digest(proof, self.registration), "denied")
                member, book, role = None, fresh(), "owner"
            else:
                invite = one("""SELECT i.*, m.book FROM invites i
                    JOIN devices d ON d.id=i.issuer JOIN members m ON d.member=m.id
                    WHERE i.auth=? AND i.spent=0 AND i.expiry>? AND d.revoked=0
                    AND m.removed=0 AND m.role='owner'""", proof, now)
                require(invite, "denied")
                member, book, role = invite["target"], invite["book"], invite["role"]
                if member:
                    require(one("SELECT 1 FROM members WHERE id=? AND book=? AND removed=0",
                                member, book), "denied")
                db.execute("UPDATE invites SET spent=1 WHERE auth=?", (proof,))
            if not member:
                member = fresh()
                db.execute("INSERT INTO members(id,book,role) VALUES(?,?,?)", (member, book, role))
            db.execute("INSERT INTO devices(id,member,auth) VALUES(?,?,?)", (fresh(), member, auth))
            me = caller()

        # Includes retries after the response to an enrollment was lost.
        require(me and not me["revoked"] and not me["removed"], "denied")
        book, device, role = me["book"], me["device"], me["role"]
        if action in ("create", "join"):
            return {"ok": True}
        if action == "sync":
            return self._sync(db, me, data)
        require(role == "owner", "denied")
        if action == "invite":
            target, grant = data["target"], data["role"]
            if target is not None:
                target = identifier(target)
                match = one("SELECT role FROM members WHERE id=? AND book=? AND removed=0",
                            target, book)
                require(match and match["role"] == grant, "denied")
            else:
                require(grant in ("viewer", "editor"))
            proof = digest(data["proof"])
            prior = one("SELECT * FROM invites WHERE auth=?", proof)
            if prior:
                require(prior["issuer"] == device and prior["target"] == target
                        and prior["role"] == grant and not prior["spent"]
                        and prior["expiry"] > now, "denied")
            else:
                db.execute("INSERT INTO invites(auth,issuer,target,role,expiry) VALUES(?,?,?,?,?)",
                           (proof, device, target, grant, now + 900))
        elif action == "cancel":
            db.execute("""UPDATE invites SET spent=1 WHERE issuer IN
                (SELECT d.id FROM devices d JOIN members m ON m.id=d.member WHERE m.book=?)""",
                       (book,))
        elif action == "remove":
            target = identifier(data["target"])
            require(target != me["id"] and one("SELECT 1 FROM members WHERE id=? AND book=?",
                                               target, book), "denied")
            db.execute("UPDATE members SET removed=1 WHERE id=?", (target,))
        elif action == "revoke":
            target = identifier(data["target"])
            require(target != device and one("""SELECT 1 FROM devices d JOIN members m
                ON m.id=d.member WHERE d.id=? AND m.book=?""", target, book), "denied")
            db.execute("UPDATE devices SET revoked=1 WHERE id=?", (target,))
        return {"ok": True}

    @staticmethod
    def _sync(db, me, data):
        book, since, write = me["book"], data["since"], data["write"]
        head = db.execute("SELECT coalesce(max(seq),0) FROM changes WHERE book=?", (book,)).fetchone()[0]
        require(type(since) is int and 0 <= since <= head, "cursor")
        result = "read"
        if write is not None:
            require(me["role"] in ("editor", "owner"), "denied")
            require(type(write) is dict and set(write) == {"op", "id", "base", "box"})
            op, record = identifier(write["op"]), identifier(write["id"])
            base, box = write["base"], write["box"]
            require(type(base) is int and 0 <= base <= 2**53 - 2)
            require(type(box) is str and re.fullmatch("[0-9a-f]{58,4096}", box)
                    and len(box) % 2 == 0)
            old = db.execute("SELECT device,record,rev,box FROM changes WHERE book=? AND op=?",
                             (book, op)).fetchone()
            if old:
                require(tuple(old) == (me["device"], record, base + 1, box), "reused")
                result = "accepted"
            else:
                rev = db.execute("SELECT coalesce(max(rev),0) FROM changes WHERE book=? AND record=?",
                                 (book, record)).fetchone()[0]
                if rev != base:
                    result = "conflict"
                else:
                    head += 1
                    db.execute("INSERT INTO changes VALUES(?,?,?,?,?,?,?)",
                               (book, head, me["device"], op, record, base + 1, box))
                    result = "accepted"
        page = db.execute("""SELECT seq,record AS id,rev,box FROM changes
            WHERE book=? AND seq>? ORDER BY seq LIMIT 64""", (book, since))
        members = db.execute("""SELECT m.id AS member,m.role,d.id AS device FROM members m
            JOIN devices d ON m.id=d.member WHERE m.book=? AND m.removed=0 AND d.revoked=0
            ORDER BY m.id,d.id""", (book,))
        return {"ok": True, "result": result, "head": head, "device": me["device"],
                "members": list(map(dict, members)), "changes": list(map(dict, page))}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        try:
            require(self.path == "/v1/household" and self.headers.get_content_type() == "application/json")
            size = int(self.headers.get("Content-Length", "0"))
            require(0 < size <= 16384 and not self.headers.get("Transfer-Encoding"))
            reply = self.server.relay.request(json.loads(self.rfile.read(size)))
        except Rejected as exc:
            reply = {"ok": False, "error": str(exc)}
        except (ValueError, RecursionError):
            reply = {"ok": False, "error": "invalid"}
        except sqlite3.Error:
            reply = {"ok": False, "error": "unavailable"}
        body = json.dumps(reply, separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class LocalServer(HTTPServer):
    def get_request(self):
        conn, addr = super().get_request()
        conn.settimeout(10)
        return conn, addr

    def handle_error(self, request, client_address):
        # No request data, addresses or stack traces in service logs.
        pass


if __name__ == "__main__":
    os.umask(0o077)
    relay = Relay(os.environ["HOUSEHOLD_DB"], os.environ["HOUSEHOLD_REGISTRATION"])
    with LocalServer(("127.0.0.1", int(os.getenv("HOUSEHOLD_PORT", "8765"))), Handler) as server:
        server.relay = relay
        server.serve_forever()
