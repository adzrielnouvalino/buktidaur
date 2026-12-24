"""F8: Simulator demo penipuan S1-S9 (memicu skenario kecurangan secara real-time)."""
import hashlib
import random
from datetime import timedelta

import pymysql
from fastapi import APIRouter, Depends, HTTPException

from auth import get_current_user
from config import DEMO_PASSWORD, ENABLE_SIMULATOR
from core.crypto import canonical_json, generate_keypair, verify_chain
from core.merkle import build_merkle_tree, get_merkle_proof, verify_merkle_proof
from db import append_only_triggers_status, get_db
from services import (
    SignatureError, alert_view, append_event, create_batch, create_party, detect_anomalies, get_party_by_email,
    insert_alert, ledger_lock, load_batches, load_events, new_id, run_audit, utcnow,
)

def _ensure_simulator_enabled():
    if not ENABLE_SIMULATOR:
        raise HTTPException(status_code=403, detail="Simulator dinonaktifkan di lingkungan ini (ENABLE_SIMULATOR=false)")


router = APIRouter(
    prefix="/simulator",
    tags=["F8 - Simulator Demo Penipuan"],
    dependencies=[Depends(_ensure_simulator_enabled)],
)

ACTORS = {
    "tps3r": ("tps3r@buktidaur.id", "TPS3R Sukolilo Bersih", "TPS3R", "Surabaya"),
    "pengepul": ("pengepul@buktidaur.id", "Pengepul Maju Jaya", "PENGEPUL", "Surabaya"),
    "pengepul2": ("pengepul2@buktidaur.id", "Pengepul Sidoarjo Makmur", "PENGEPUL", "Sidoarjo"),
    "daurulang": ("daurulang@buktidaur.id", "PT Daur Ulang Nusantara", "DAUR_ULANG", "Gresik"),
    "spike": ("sim.spike@buktidaur.id", "TPS3R Simulasi Lonjakan Berat", "TPS3R", "Mojokerto"),
    "freq": ("sim.freq@buktidaur.id", "TPS3R Simulasi Lonjakan Frekuensi", "TPS3R", "Lamongan"),
}


def actor(conn, key: str) -> str:
    email, name, role, region = ACTORS[key]
    p = get_party_by_email(conn, email)
    if not p:
        p = create_party(conn, name=name, role=role, region=region, email=email, password=DEMO_PASSWORD)
    return p["id"]


def _sim_batch(conn, scenario: str, origin: str, ptype: str, kg, created_at=None):
    code = f"SIM-{scenario}-{new_id()[:8].upper()}"
    batch, _ = create_batch(conn, code=code, plastic_type=ptype, origin_party_id=origin, weight_kg=kg,
                            created_at=created_at)
    return batch


def _transfer(conn, batch_id, sender, receiver, out_kg, in_kg=None, created_at=None):
    t = append_event(conn, batch_id=batch_id, event_type="TRANSFER", from_party_id=sender, to_party_id=receiver,
                     weight_out=out_kg, signer_party_id=sender, created_at=created_at)
    r = None
    if in_kg is not None:
        r = append_event(conn, batch_id=batch_id, event_type="RECEIVE", from_party_id=sender, to_party_id=receiver,
                         weight_in=in_kg, signer_party_id=receiver, extra={"transfer_event_id": t["id"]},
                         created_at=created_at)
    return t, r


# ------------------------------------------------------------------ skenario
def s1_tamper_hash(conn):
    events = load_events(conn)
    if not events:
        _sim_batch(conn, "S1", actor(conn, "tps3r"), "PET", 100)
        events = load_events(conn)
    target = events[-1]
    with conn.cursor() as cur:
        triggers = append_only_triggers_status(cur)
        attempts = {}
        for name, sql in (
            ("update", "UPDATE ledger_events SET weight_in_kg = COALESCE(weight_in_kg, 0) + 500 WHERE id = %s"),
            ("delete", "DELETE FROM ledger_events WHERE id = %s"),
        ):
            cur.execute("SAVEPOINT sim_s1")
            try:
                cur.execute(sql, (target["id"],))
                attempts[name] = {"blocked_by_trigger": False, "rows_affected": cur.rowcount}
                if name == "update":
                    tampered = verify_chain(load_events(conn))
                    attempts[name]["detected_by_verify_chain"] = not tampered["valid"]
                    attempts[name]["chain_errors"] = tampered["errors"][:3]
            except pymysql.err.MySQLError as exc:
                attempts[name] = {"blocked_by_trigger": exc.args[0] == 1644, "mysql_error": exc.args[0],
                                  "message": exc.args[1]}
            finally:
                cur.execute("ROLLBACK TO SAVEPOINT sim_s1")  # simulasi tidak pernah meninggalkan kerusakan

    # Manipulasi "offline" (mis. edit dump/backup): ubah berat di salinan memori lalu verifikasi ulang.
    copy = [dict(e) for e in events]
    copy[-1]["weight_in_kg"] = (copy[-1]["weight_in_kg"] or 0) + 500
    offline = verify_chain(copy)
    insert_alert(conn, rule_code="F1_CHAIN", severity="HIGH", event_id=target["id"],
                 description=f"[SIM S1] Percobaan manipulasi event seq {target['seq']} di ledger",
                 details={"attempts": attempts, "triggers": triggers}, fingerprint=f"SIM-S1:{new_id()}")
    return {
        "target_event": {"id": target["id"], "seq": target["seq"]},
        "append_only_triggers": triggers,
        "db_attempts": attempts,
        "offline_tamper_detected": not offline["valid"],
        "offline_tamper_errors": offline["errors"],
    }


def s2_forged_signature(conn):
    tps3r, pengepul = actor(conn, "tps3r"), actor(conn, "pengepul")
    batch = _sim_batch(conn, "S2", tps3r, "PET", 200)
    rogue_private, _ = generate_keypair()
    try:
        append_event(conn, batch_id=batch["id"], event_type="TRANSFER", from_party_id=tps3r,
                     to_party_id=pengepul, weight_out=200, signer_party_id=tps3r, private_key_pem=rogue_private)
        rejected, reason = False, None
    except SignatureError as exc:
        rejected, reason = True, str(exc)
    insert_alert(conn, rule_code="F2_SIGNATURE", severity="CRITICAL", batch_id=batch["id"],
                 description="[SIM S2] Transaksi dengan tanda tangan palsu ditolak sebelum masuk ledger",
                 details={"rejected": rejected, "reason": reason}, fingerprint=f"SIM-S2:{batch['id']}")
    return {"batch_code": batch["code"], "forged_transfer_rejected": rejected, "reason": reason}


def s3_weight_shrink(conn):
    tps3r, pengepul = actor(conn, "tps3r"), actor(conn, "pengepul")
    batch = _sim_batch(conn, "S3", tps3r, "PET", 1000)
    t, r = _transfer(conn, batch["id"], tps3r, pengepul, 1000, 640)
    return {"batch_code": batch["code"], "weight_out_kg": 1000, "weight_in_kg": 640, "shrink_pct": 36.0,
            "transfer_event_id": t["id"], "receive_event_id": r["id"]}


def s4_fake_cycle(conn):
    a, b, c = actor(conn, "tps3r"), actor(conn, "pengepul"), actor(conn, "pengepul2")
    batch = _sim_batch(conn, "S4", a, "PP", 500)
    _transfer(conn, batch["id"], a, b, 500, 499)
    _transfer(conn, batch["id"], b, c, 499, 498)
    _transfer(conn, batch["id"], c, a, 498, 497)
    return {"batch_code": batch["code"], "route": ["TPS3R", "PENGEPUL", "PENGEPUL-2", "TPS3R (kembali)"]}


def s5_mass_balance(conn):
    tps3r, pengepul, recycler = actor(conn, "tps3r"), actor(conn, "pengepul"), actor(conn, "daurulang")
    batch = _sim_batch(conn, "S5", tps3r, "PET", 400)
    _transfer(conn, batch["id"], tps3r, pengepul, 400, 398)
    _transfer(conn, batch["id"], pengepul, recycler, 900, 900)
    return {"batch_code": batch["code"], "received_by_pengepul_kg": 398, "claimed_sent_kg": 900}


def s6_double_counting(conn):
    tps3r, p1, p2 = actor(conn, "tps3r"), actor(conn, "pengepul"), actor(conn, "pengepul2")
    batch = _sim_batch(conn, "S6", tps3r, "HDPE", 300)
    _transfer(conn, batch["id"], tps3r, p1, 300, 300)
    _transfer(conn, batch["id"], tps3r, p2, 300, 300)  # batch yang sama "dijual" dua kali
    return {"batch_code": batch["code"], "claims": [{"to": "PENGEPUL", "kg": 300}, {"to": "PENGEPUL-2", "kg": 300}]}


def s7_weight_spike(conn):
    sender, receiver = actor(conn, "spike"), actor(conn, "pengepul")
    history = [e for e in load_events(conn) if e["event_type"] == "TRANSFER" and e["from_party_id"] == sender]
    rng = random.Random()
    for _ in range(max(0, 8 - len(history))):
        kg = rng.randint(90, 130)
        b = _sim_batch(conn, "S7H", sender, "HDPE", kg)
        _transfer(conn, b["id"], sender, receiver, kg)
    spike_kg = 2500
    batch = _sim_batch(conn, "S7", sender, "HDPE", spike_kg)
    t, _ = _transfer(conn, batch["id"], sender, receiver, spike_kg)
    return {"batch_code": batch["code"], "spike_kg": spike_kg, "typical_kg": "90-130", "event_id": t["id"]}


def s8_frequency_spike(conn):
    sender, receiver = actor(conn, "freq"), actor(conn, "pengepul2")
    now = utcnow()
    existing_days = {e["created_at"].date() for e in load_events(conn)
                     if e["event_type"] == "TRANSFER" and e["from_party_id"] == sender and e["created_at"].date() < now.date()}
    for d in range(1, 8):  # riwayat normal: 1 transaksi/hari selama 7 hari terakhir
        ts = now - timedelta(days=d)
        if ts.date() in existing_days:
            continue
        b = _sim_batch(conn, "S8H", sender, "PET", 100, created_at=ts)
        _transfer(conn, b["id"], sender, receiver, 100, created_at=ts)
    burst = 12
    for i in range(burst):
        ts = now + timedelta(seconds=i)
        b = _sim_batch(conn, "S8", sender, "PET", 100, created_at=ts)
        _transfer(conn, b["id"], sender, receiver, 100, created_at=ts)
    hits = [h for h in detect_anomalies(load_events(conn), load_batches(conn))["frequency"] if h["party_id"] == sender]
    return {"burst_transactions_today": burst, "normal_rate": "1/hari", "frequency_hits": hits}


def s9_merkle_forgery(conn):
    events = load_events(conn)
    if not events:
        _sim_batch(conn, "S9", actor(conn, "tps3r"), "PET", 100)
        events = load_events(conn)
    hashes = [e["event_hash"] for e in events]
    root, levels = build_merkle_tree(hashes)
    idx = random.randrange(len(hashes))
    proof = get_merkle_proof(levels, idx)
    genuine = verify_merkle_proof(hashes[idx], proof, root)
    forged_leaf = hashlib.sha256(canonical_json({"forged": True, "of": hashes[idx]}).encode()).hexdigest()
    forged_leaf_ok = verify_merkle_proof(forged_leaf, proof, root)
    bad_proof = [dict(s) for s in proof]
    if bad_proof:
        bad_proof[0]["hash"] = "f" * 64
    forged_proof_ok = verify_merkle_proof(hashes[idx], bad_proof, root) if bad_proof else False
    insert_alert(conn, rule_code="F6_MERKLE", severity="HIGH", event_id=events[idx]["id"],
                 description="[SIM S9] Bukti Merkle palsu (leaf/proof dimanipulasi) ditolak",
                 details={"merkle_root": root, "forged_leaf_verified": forged_leaf_ok,
                          "forged_proof_verified": forged_proof_ok}, fingerprint=f"SIM-S9:{new_id()}")
    return {"merkle_root": root, "event_index": idx, "genuine_proof_valid": genuine,
            "forged_leaf_valid": forged_leaf_ok, "forged_proof_valid": forged_proof_ok}


SCENARIOS = {
    "S1": ("Manipulasi hash / ubah ledger", "F1", "UPDATE/DELETE ditolak trigger; manipulasi offline terdeteksi", s1_tamper_hash),
    "S2": ("Tanda tangan palsu", "F2", "Transaksi ditolak, alert F2_SIGNATURE", s2_forged_signature),
    "S3": ("Susut berat ekstrem (1000 -> 640 kg)", "F3", "Alert F3_WEIGHT (HIGH)", s3_weight_shrink),
    "S4": ("Putaran fiktif A -> B -> C -> A", "F5", "Alert F5_CYCLE (CRITICAL)", s4_fake_cycle),
    "S5": ("Output melebihi input (penggelembungan)", "F4", "Alert F4_MASS_BALANCE", s5_mass_balance),
    "S6": ("Klaim ganda / double counting", "F4", "Alert F4_MASS_BALANCE (klaim ganda)", s6_double_counting),
    "S7": ("Lonjakan berat tidak wajar", "F7", "Alert F7_MAD (berat)", s7_weight_spike),
    "S8": ("Lonjakan frekuensi transaksi", "F7", "Alert F7_MAD (frekuensi)", s8_frequency_spike),
    "S9": ("Bukti Merkle palsu", "F6", "Proof palsu gagal diverifikasi, alert F6_MERKLE", s9_merkle_forgery),
}


def run_scenario(conn, code: str) -> dict:
    title, feature, expected, fn = SCENARIOS[code]
    with ledger_lock(conn):
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM alerts")
            before_ids = {r["id"] for r in cur.fetchall()}
        result = fn(conn)
        audit = run_audit(conn)
        conn.commit()
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM alerts ORDER BY created_at")
            new_alerts = [alert_view(r) for r in cur.fetchall() if r["id"] not in before_ids]
    return {"scenario": code, "title": title, "feature": feature, "expected": expected, "result": result,
            "alerts_created": new_alerts, "alerts_created_by_audit": audit["new_alert_items"]}


@router.get("/scenarios", summary="Daftar skenario S1-S9")
def list_scenarios(user=Depends(get_current_user)):
    return [{"code": c, "title": t, "feature": f, "expected": e} for c, (t, f, e, _) in SCENARIOS.items()]


@router.post("/run/{code}", summary="Jalankan satu skenario penipuan (S1-S9)")
def run_one(code: str, user=Depends(get_current_user), conn=Depends(get_db)):
    code = code.upper()
    if code not in SCENARIOS:
        raise HTTPException(status_code=404, detail="Skenario tidak dikenal (S1-S9)")
    try:
        return run_scenario(conn, code)
    except SignatureError as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=f"Keystore demo tidak lengkap, jalankan ulang seeder: {exc}")


@router.post("/run-all", summary="Jalankan seluruh skenario S1-S9 berurutan")
def run_all(user=Depends(get_current_user), conn=Depends(get_db)):
    out = []
    for code in SCENARIOS:
        r = run_scenario(conn, code)
        out.append({"scenario": code, "title": r["title"], "feature": r["feature"],
                    "alerts_created": [a["rule_code"] for a in r["alerts_created"]]})
    return out
