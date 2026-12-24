"""Layanan domain: keystore, ledger append-only, state batch, alert & mesin audit F1-F7."""
import json
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal

import bcrypt
import pymysql

from config import KEYSTORE_DIR, MAD_MIN_SAMPLES, MAD_THRESHOLD, WEIGHT_TOLERANCE_PCT
from core.crypto import (
    GENESIS_HASH, canonical_json, compute_event_hash, fmt_ts, fmt_weight, generate_keypair,
    sign_payload, to_weight, verify_chain, verify_signature,
)
from core.graph import check_mass_balance, detect_fake_cycles
from core.stats import detect_outliers

ROLES = ("TPS3R", "PENGEPUL", "DAUR_ULANG", "BRAND", "REGULATOR")
SUPPLIER_ROLES = ("TPS3R", "PENGEPUL")
BUYER_ROLES = ("DAUR_ULANG", "BRAND")
PLASTIC_TYPES = ("PET", "HDPE", "PVC", "LDPE", "PP", "PS", "OTHER")


class LedgerError(Exception):
    """Kesalahan bisnis saat menulis ledger."""


class SignatureError(LedgerError):
    """Tanda tangan ECDSA tidak valid (F2)."""


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def new_id() -> str:
    return str(uuid.uuid4())


# ------------------------------------------------------------------ keystore (custodial demo)
def save_private_key(party_id: str, private_pem: str) -> None:
    KEYSTORE_DIR.mkdir(parents=True, exist_ok=True)
    (KEYSTORE_DIR / f"{party_id}.pem").write_text(private_pem, encoding="utf-8")


def load_private_key(party_id: str) -> str | None:
    path = KEYSTORE_DIR / f"{party_id}.pem"
    return path.read_text(encoding="utf-8") if path.exists() else None


# ------------------------------------------------------------------ parties
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode()


def check_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_party(conn, *, name: str, role: str, region: str, email: str, password: str) -> dict:
    """Mendaftarkan aktor: hash bcrypt + generate kunci ECDSA P-256 (publik ke DB, privat ke keystore)."""
    party_id = new_id()
    private_pem, public_pem = generate_keypair()
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO parties (id, name, role, region, email, password_hash, public_key_pem, created_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (party_id, name, role, region, email.lower(), hash_password(password), public_pem, utcnow()),
        )
    save_private_key(party_id, private_pem)
    return get_party(conn, party_id)


def get_party(conn, party_id: str) -> dict | None:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM parties WHERE id = %s", (party_id,))
        return cur.fetchone()


def get_party_by_email(conn, email: str) -> dict | None:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM parties WHERE email = %s", (email.lower(),))
        return cur.fetchone()


def public_party(p: dict | None) -> dict | None:
    if not p:
        return None
    return {k: p[k] for k in ("id", "name", "role", "region", "email", "public_key_pem", "created_at") if k in p}


def load_parties(conn) -> dict:
    with conn.cursor() as cur:
        cur.execute("SELECT id, name, role, region, email, public_key_pem, created_at FROM parties")
        return {r["id"]: r for r in cur.fetchall()}


# ------------------------------------------------------------------ ledger
def _normalize_event(row: dict) -> dict:
    payload = row["payload_json"]
    row["payload"] = json.loads(payload) if isinstance(payload, (str, bytes)) else payload
    return row


def load_events(conn, batch_id: str | None = None) -> list[dict]:
    with conn.cursor() as cur:
        if batch_id:
            cur.execute("SELECT * FROM ledger_events WHERE batch_id = %s ORDER BY seq", (batch_id,))
        else:
            cur.execute("SELECT * FROM ledger_events ORDER BY seq")
        return [_normalize_event(r) for r in cur.fetchall()]


def get_event(conn, event_id: str) -> dict | None:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM ledger_events WHERE id = %s", (event_id,))
        row = cur.fetchone()
    return _normalize_event(row) if row else None


def event_view(e: dict) -> dict:
    """Representasi event untuk response API."""
    return {
        "seq": e["seq"], "id": e["id"], "batch_id": e["batch_id"], "event_type": e["event_type"],
        "from_party_id": e["from_party_id"], "to_party_id": e["to_party_id"],
        "weight_in_kg": float(e["weight_in_kg"]) if e["weight_in_kg"] is not None else None,
        "weight_out_kg": float(e["weight_out_kg"]) if e["weight_out_kg"] is not None else None,
        "payload": e["payload"], "signature_b64": e["signature_b64"],
        "prev_hash": e["prev_hash"], "event_hash": e["event_hash"], "created_at": e["created_at"],
    }


@contextmanager
def ledger_lock(conn, timeout: int = 10):
    """Kunci global penulisan ledger agar prev_hash tidak bercabang. Commit DI DALAM blok ini."""
    with conn.cursor() as cur:
        cur.execute("SELECT GET_LOCK('buktidaur_ledger', %s) AS ok", (timeout,))
        if not cur.fetchone()["ok"]:
            raise LedgerError("Ledger sedang sibuk, coba lagi")
    try:
        yield
    finally:
        with conn.cursor() as cur:
            cur.execute("SELECT RELEASE_LOCK('buktidaur_ledger')")


def build_payload(*, batch_id, event_type, from_party_id, to_party_id, weight_in, weight_out,
                  signer_party_id, created_at, extra=None) -> dict:
    """Payload yang ditandatangani (hanya string/int agar kanonik setelah round-trip JSON MySQL)."""
    payload = {
        "batch_id": batch_id,
        "event_type": event_type,
        "from_party_id": from_party_id,
        "to_party_id": to_party_id,
        "weight_in_kg": fmt_weight(weight_in),
        "weight_out_kg": fmt_weight(weight_out),
        "signer_party_id": signer_party_id,
        "nonce": uuid.uuid4().hex,
        "timestamp": fmt_ts(created_at),
    }
    for k, v in (extra or {}).items():
        payload[k] = fmt_weight(v) if isinstance(v, (float, Decimal)) else v
    return payload


def append_event(conn, *, batch_id, event_type, from_party_id=None, to_party_id=None,
                 weight_in=None, weight_out=None, signer_party_id, extra=None,
                 signature_b64=None, private_key_pem=None, created_at=None) -> dict:
    """Menambah event ke ledger (F1) setelah tanda tangan ECDSA diverifikasi (F2).

    Harus dipanggil di dalam `ledger_lock(conn)`; pemanggil yang melakukan commit.
    """
    created_at = created_at or utcnow()
    weight_in, weight_out = to_weight(weight_in), to_weight(weight_out)
    payload = build_payload(
        batch_id=batch_id, event_type=event_type, from_party_id=from_party_id, to_party_id=to_party_id,
        weight_in=weight_in, weight_out=weight_out, signer_party_id=signer_party_id,
        created_at=created_at, extra=extra,
    )
    signer = get_party(conn, signer_party_id)
    if not signer:
        raise LedgerError("Penandatangan tidak ditemukan")
    if signature_b64 is None:
        key = private_key_pem or load_private_key(signer_party_id)
        if not key:
            raise SignatureError("Kunci privat penandatangan tidak tersedia di keystore")
        signature_b64 = sign_payload(key, payload)
    if not verify_signature(signer["public_key_pem"], payload, signature_b64):
        raise SignatureError("Tanda tangan ECDSA tidak cocok dengan public_key_pem penandatangan (F2)")

    with conn.cursor() as cur:
        cur.execute("SELECT event_hash FROM ledger_events ORDER BY seq DESC LIMIT 1")
        last = cur.fetchone()
        event = {
            "id": new_id(), "batch_id": batch_id, "event_type": event_type,
            "from_party_id": from_party_id, "to_party_id": to_party_id,
            "weight_in_kg": weight_in, "weight_out_kg": weight_out,
            "payload": payload, "signature_b64": signature_b64,
            "prev_hash": last["event_hash"] if last else GENESIS_HASH,
            "created_at": created_at,
        }
        event["event_hash"] = compute_event_hash(event)
        cur.execute(
            "INSERT INTO ledger_events (id, batch_id, event_type, from_party_id, to_party_id, weight_in_kg, "
            "weight_out_kg, payload_json, signature_b64, prev_hash, event_hash, created_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (event["id"], batch_id, event_type, from_party_id, to_party_id, weight_in, weight_out,
             canonical_json(payload), signature_b64, event["prev_hash"], event["event_hash"], created_at),
        )
        event["seq"] = cur.lastrowid
    return event


def verify_event_signature(conn, event: dict, parties: dict | None = None) -> dict:
    signer_id = event["payload"].get("signer_party_id")
    signer = (parties or {}).get(signer_id) or get_party(conn, signer_id)
    consistent = (
        event["payload"].get("batch_id") == event["batch_id"]
        and event["payload"].get("event_type") == event["event_type"]
        and event["payload"].get("from_party_id") == event["from_party_id"]
        and event["payload"].get("to_party_id") == event["to_party_id"]
        and event["payload"].get("weight_in_kg") == fmt_weight(event["weight_in_kg"])
        and event["payload"].get("weight_out_kg") == fmt_weight(event["weight_out_kg"])
    )
    valid = bool(signer) and verify_signature(signer["public_key_pem"], event["payload"], event["signature_b64"])
    return {
        "event_id": event["id"], "seq": event["seq"], "signer_party_id": signer_id,
        "signer_name": signer["name"] if signer else None,
        "signature_valid": valid, "payload_matches_columns": consistent,
        "verified": valid and consistent,
    }


# ------------------------------------------------------------------ batches
def create_batch(conn, *, code: str | None, plastic_type: str, origin_party_id: str, weight_kg,
                 created_at=None) -> tuple[dict, dict]:
    """Membuat batch + event CREATE bertanda tangan. Panggil di dalam ledger_lock."""
    created_at = created_at or utcnow()
    batch_id = new_id()
    code = code or f"BD-{plastic_type}-{created_at:%y%m%d}-{batch_id[:6].upper()}"
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO batches (id, code, plastic_type, origin_party_id, initial_weight_kg, created_at) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (batch_id, code, plastic_type, origin_party_id, to_weight(weight_kg), created_at),
        )
    event = append_event(
        conn, batch_id=batch_id, event_type="CREATE", to_party_id=origin_party_id, weight_in=weight_kg,
        signer_party_id=origin_party_id, extra={"batch_code": code, "plastic_type": plastic_type},
        created_at=created_at,
    )
    return get_batch(conn, batch_id), event


def get_batch(conn, batch_id: str) -> dict | None:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM batches WHERE id = %s OR code = %s", (batch_id, batch_id))
        return cur.fetchone()


def batch_state(events: list[dict]) -> dict:
    """Pemegang terkini, berat tersedia, dan transfer yang belum dikonfirmasi untuk satu batch."""
    state = {"holder_id": None, "available_weight_kg": None, "pending_transfer": None,
             "processed": False, "last_event_hash": None, "events_count": len(events)}
    for e in events:
        t = e["event_type"]
        if t == "CREATE":
            state["holder_id"], state["available_weight_kg"] = e["to_party_id"], e["weight_in_kg"]
        elif t == "TRANSFER":
            state["pending_transfer"] = e
        elif t == "RECEIVE":
            state["holder_id"], state["available_weight_kg"] = e["to_party_id"], e["weight_in_kg"]
            state["pending_transfer"] = None
        elif t == "PROCESS":
            state["processed"] = True
            state["available_weight_kg"] = e["weight_out_kg"]
        state["last_event_hash"] = e["event_hash"]
    return state


# ------------------------------------------------------------------ alerts
def insert_alert(conn, *, rule_code: str, severity: str, description: str, batch_id=None,
                 event_id=None, details: dict | None = None, fingerprint: str | None = None) -> dict | None:
    """Simpan alert; jika `fingerprint` sudah ada, dilewati (idempoten)."""
    details = dict(details or {})
    with conn.cursor() as cur:
        if fingerprint:
            details["fingerprint"] = fingerprint
            cur.execute("SELECT id FROM alerts WHERE details_json->>'$.fingerprint' = %s LIMIT 1", (fingerprint,))
            if cur.fetchone():
                return None
        alert = {"id": new_id(), "batch_id": batch_id, "event_id": event_id, "rule_code": rule_code,
                 "severity": severity, "description": description[:500], "details": details,
                 "created_at": utcnow()}
        cur.execute(
            "INSERT INTO alerts (id, batch_id, event_id, rule_code, severity, description, details_json, created_at) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (alert["id"], batch_id, event_id, rule_code, severity, alert["description"],
             canonical_json(details), alert["created_at"]),
        )
    return alert


def alert_view(row: dict) -> dict:
    details = row.get("details_json")
    return {**{k: v for k, v in row.items() if k != "details_json"},
            "details": json.loads(details) if isinstance(details, (str, bytes)) else details}


# ------------------------------------------------------------------ mesin audit (F1-F7)
def reconcile_weights(events: list[dict], tolerance_pct: float = WEIGHT_TOLERANCE_PCT) -> list[dict]:
    """F3: bandingkan weight_out_kg TRANSFER dengan weight_in_kg RECEIVE pasangannya."""
    transfers = {e["id"]: e for e in events if e["event_type"] == "TRANSFER"}
    rows = []
    for r in events:
        if r["event_type"] != "RECEIVE":
            continue
        t = transfers.get(r["payload"].get("transfer_event_id"))
        if not t or not t["weight_out_kg"]:
            continue
        out_kg, in_kg = t["weight_out_kg"], r["weight_in_kg"] or Decimal("0")
        diff_pct = float((out_kg - in_kg) / out_kg * 100)
        rows.append({
            "batch_id": r["batch_id"], "transfer_event_id": t["id"], "receive_event_id": r["id"],
            "from_party_id": t["from_party_id"], "to_party_id": r["to_party_id"],
            "weight_out_kg": float(out_kg), "weight_in_kg": float(in_kg),
            "diff_kg": float(out_kg - in_kg), "diff_pct": round(diff_pct, 3),
            "tolerance_pct": tolerance_pct, "flagged": abs(diff_pct) > tolerance_pct,
        })
    return rows


def detect_anomalies(events: list[dict], batches: dict) -> dict:
    """F7: lonjakan berat (per pengirim + jenis plastik) & lonjakan frekuensi harian (per pengirim)."""
    weight_groups, daily = {}, {}
    for e in events:
        if e["event_type"] != "TRANSFER" or not e["from_party_id"]:
            continue
        ptype = (batches.get(e["batch_id"]) or {}).get("plastic_type", "OTHER")
        weight_groups.setdefault((e["from_party_id"], ptype), []).append(e)
        day = e["created_at"].date().isoformat()
        daily.setdefault(e["from_party_id"], {}).setdefault(day, 0)
        daily[e["from_party_id"]][day] += 1

    weight_hits = []
    for (party_id, ptype), evs in weight_groups.items():
        for hit in detect_outliers([float(e["weight_out_kg"] or 0) for e in evs], MAD_THRESHOLD, MAD_MIN_SAMPLES):
            # penjaga praktis: abaikan deviasi < 50% dari median agar tidak terlalu sensitif
            if abs(hit["value"] - hit["median"]) < 0.5 * hit["median"]:
                continue
            e = evs[hit["index"]]
            weight_hits.append({"kind": "WEIGHT", "party_id": party_id, "plastic_type": ptype,
                                "event_id": e["id"], "batch_id": e["batch_id"], **hit})
    freq_hits = []
    for party_id, per_day in daily.items():
        days = sorted(per_day)
        for hit in detect_outliers([per_day[d] for d in days], MAD_THRESHOLD, MAD_MIN_SAMPLES, high_only=True):
            # penjaga praktis: lonjakan minimal 5 transaksi/hari dan >= 3x median
            if hit["value"] < max(5, 3 * hit["median"]):
                continue
            freq_hits.append({"kind": "FREQUENCY", "party_id": party_id, "date": days[hit["index"]], **hit})
    return {"weight": weight_hits, "frequency": freq_hits}


def load_batches(conn) -> dict:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM batches")
        return {r["id"]: r for r in cur.fetchall()}


def run_audit(conn, persist: bool = True) -> dict:
    """Menjalankan F1-F7 atas seluruh ledger. Alert baru disimpan (idempoten via fingerprint)."""
    events = load_events(conn)
    parties = load_parties(conn)
    batches = load_batches(conn)
    new_alerts = []

    def add(**kw):
        if persist:
            a = insert_alert(conn, **kw)
            if a:
                new_alerts.append(a)

    chain = verify_chain(events)
    for err in chain["errors"]:
        add(rule_code="F1_CHAIN", severity="CRITICAL", event_id=err["event_id"],
            description=f"Rantai hash rusak pada seq {err['seq']} ({err['error']})", details=err,
            fingerprint=f"F1:{err['event_id']}:{err['error']}")

    bad_sigs = []
    for e in events:
        v = verify_event_signature(conn, e, parties)
        if not v["verified"]:
            bad_sigs.append(v)
            add(rule_code="F2_SIGNATURE", severity="CRITICAL", event_id=e["id"], batch_id=e["batch_id"],
                description=f"Tanda tangan event seq {e['seq']} tidak valid", details=v,
                fingerprint=f"F2:{e['id']}")

    recon = reconcile_weights(events)
    for r in recon:
        if r["flagged"]:
            sev = "HIGH" if abs(r["diff_pct"]) > 20 else "MEDIUM"
            add(rule_code="F3_WEIGHT", severity=sev, batch_id=r["batch_id"], event_id=r["receive_event_id"],
                description=f"Selisih berat {r['diff_pct']:.2f}% (kirim {r['weight_out_kg']} kg, "
                            f"terima {r['weight_in_kg']} kg) melebihi toleransi {r['tolerance_pct']}%",
                details=r, fingerprint=f"F3:{r['receive_event_id']}")

    mass = check_mass_balance(events, WEIGHT_TOLERANCE_PCT)
    for m in mass:
        name = (parties.get(m["party_id"]) or {}).get("name", m["party_id"])
        kind = "klaim ganda (batch dikirim >1 kali)" if m["double_claim_suspected"] else "output melebihi input"
        add(rule_code="F4_MASS_BALANCE", severity="HIGH", batch_id=m["batch_id"],
            description=f"Neraca massa dilanggar oleh {name}: {kind}, output {m['outflow_kg']} kg > "
                        f"input {m['inflow_kg']} kg",
            details=m, fingerprint=f"F4:{m['batch_id']}:{m['party_id']}")

    cycles = detect_fake_cycles(events)
    for c in cycles:
        names = [(parties.get(p) or {}).get("name", p) for p in c["cycle"]]
        add(rule_code="F5_CYCLE", severity="CRITICAL", batch_id=c["batch_id"],
            description="Putaran fiktif terdeteksi: " + " -> ".join(names + names[:1]),
            details={**c, "cycle_names": names}, fingerprint=f"F5:{c['batch_id']}:{'>'.join(c['cycle'])}")

    anomalies = detect_anomalies(events, batches)
    for a in anomalies["weight"]:
        add(rule_code="F7_MAD", severity="MEDIUM", batch_id=a["batch_id"], event_id=a["event_id"],
            description=f"Lonjakan berat {a['value']} kg (median {a['median']} kg, skor-z modifikasi {a['score']})",
            details=a, fingerprint=f"F7W:{a['event_id']}")
    for a in anomalies["frequency"]:
        name = (parties.get(a["party_id"]) or {}).get("name", a["party_id"])
        add(rule_code="F7_MAD", severity="MEDIUM",
            description=f"Lonjakan frekuensi transaksi {name} pada {a['date']}: {int(a['value'])} transaksi "
                        f"(median {a['median']}/hari, skor-z modifikasi {a['score']})",
            details=a, fingerprint=f"F7F:{a['party_id']}:{a['date']}")

    return {
        "f1_chain": {"valid": chain["valid"], "total_events": chain["total_events"], "errors": chain["errors"]},
        "f2_signatures": {"checked": len(events), "invalid": bad_sigs},
        "f3_reconciliation": {"checked": len(recon), "flagged": [r for r in recon if r["flagged"]]},
        "f4_mass_balance": {"violations": mass},
        "f5_cycles": {"cycles": cycles},
        "f7_anomalies": anomalies,
        "new_alerts": len(new_alerts),
        "new_alert_items": new_alerts,
    }


def flagged_batch_ids(conn) -> set:
    with conn.cursor() as cur:
        cur.execute("SELECT DISTINCT batch_id FROM alerts WHERE batch_id IS NOT NULL")
        return {r["batch_id"] for r in cur.fetchall()}


def is_trigger_error(exc: Exception) -> bool:
    return isinstance(exc, pymysql.err.MySQLError) and exc.args and exc.args[0] == 1644
