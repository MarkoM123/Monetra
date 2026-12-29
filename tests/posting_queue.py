"""Run the native queue's actual SQL on SQLite, starting with the 10014 schema."""
from pathlib import Path
import re
import sqlite3
import tempfile

source = Path("android/play/PostingQueue.java").read_text()
sql = dict(re.findall(r'static final String ([A-Z]+)="([^"]+)";', source))
with tempfile.TemporaryDirectory() as root:
    file = Path(root) / "queue.db"
    db = sqlite3.connect(file)
    db.execute("CREATE TABLE events(id TEXT PRIMARY KEY,ts INTEGER,channel TEXT,source_hash TEXT,iv BLOB,body BLOB)")
    db.execute("INSERT INTO events VALUES('old',0,'sms','sender',X'0011',X'00FF')")
    for clause in ("EVENTS", "COMPLETED", "RETRY", "CLEAN"):
        db.execute(sql[clause])

    def enqueue(uid, ts):
        db.execute(sql["INSERT"], (uid, ts, "sms", "sender", b"iv", b"cipher", uid))

    def batch(now):
        return [r[0] for r in db.execute(sql["SELECT"], ("sms", "", str(now)))]

    def ack(uid):
        db.execute(sql["DONE"], ("token-" + uid, uid))
        db.execute(sql["REMOVE"], (uid, uid))

    for i in range(525):
        enqueue(str(i), i + 1)
    enqueue("0", 1)
    db.commit()
    assert db.execute("SELECT count(*) FROM events").fetchone() == (526,)
    assert batch(10**12) == ["old", *map(str, range(24))]
    # Interrupted acknowledgement rolls back both operations. No lost receipt.
    ack("old")
    db.close()
    db = sqlite3.connect(file)
    assert batch(10**12)[0] == "old"
    assert db.execute("SELECT body FROM events WHERE id='old'").fetchone() == (b"\x00\xff",)
    db.execute(sql["DEFER"], (30100, "old", "old"))
    db.commit()
    assert batch(100)[0] == "0" and batch(30100)[0] == "old"
    ack("old")
    db.commit()
    assert not db.execute("SELECT * FROM retry").fetchall()
    enqueue("old", 39999)
    assert batch(40000)[0] == "0"
    while ids := batch(40000):
        for uid in ids:
            ack(uid)
            ack(uid)
    assert db.execute("SELECT count(*) FROM completed").fetchone() == (526,)
    assert db.execute("SELECT count(*) FROM events").fetchone() == (0,)
    # Withdrawal of one channel must preserve the other.
    db.execute("INSERT INTO events VALUES('push',1,'push','app',X'01',X'00')")
    enqueue("cancel", 2)
    db.execute(sql["DEFER"], (90000, "cancel", "cancel"))
    db.execute("DELETE FROM events WHERE channel=?", ("sms",))
    assert not db.execute("SELECT * FROM retry").fetchall()
    assert db.execute("SELECT id FROM events").fetchall() == [("push",)]
    db.close()
print("PASS SQLite legacy payload, 526 receipts, rollback, defer, replay, acknowledgement and withdrawal")
