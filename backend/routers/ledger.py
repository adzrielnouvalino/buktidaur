"""Master data, transaksi (CREATE/TRANSFER/RECEIVE), F1 ledger & F2 tanda tangan."""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from auth import get_current_user, require_roles
from core.crypto import verify_chain
from core.stats import check_weight_anomaly
from db import append_only_triggers_status, get_db
from services import (
    LedgerError, SignatureError, _normalize_event, alert_view, append_event, batch_state, create_batch, event_view,
    get_batch, get_event, get_party, ledger_lock, load_events, load_parties, run_audit,
    verify_event_signature,
)
from config import MAD_MIN_SAMPLES, MAD_THRESHOLD

router = APIRouter()

PlasticType = Literal["PET", "HDPE", "PVC", "LDPE", "PP", "PS", "OTHER"]


# ============================================================ master data
@router.get("/parties", tags=["Master Data"], summary="Daftar aktor (filter role/region)")
def list_parties(role: Optional[str] = None, region: Optional[str] = None,
                 user=Depends(get_current_user), conn=Depends(get_db)):
    sql, args = "SELECT id, name, role, region, email, created_at FROM parties WHERE 1=1", []
    if role:
        sql += " AND role = %s"
        args.append(role.upper())
    if region:
        sql += " AND region LIKE %s"
        args.append(f"%{region}%")
    with conn.cursor() as cur:
        cur.execute(sql + " ORDER BY role, name", args)
        return cur.fetchall()


class BatchCreate(BaseModel):
    plastic_type: PlasticType = "PET"
    weight_kg: float = Field(gt=0, le=1_000_000, examples=[250])
    code: Optional[str] = Field(default=None, max_length=50, description="Opsional, auto-generate jika kosong")


def _batch_summary(conn, batch: dict, parties: dict, events=None) -> dict:
    events = events if events is not None else load_events(conn, batch["id"])
    st = batch_state(events)
    holder = parties.get(st["holder_id"]) or {}
    return {
        **batch,
        "initial_weight_kg": float(batch["initial_weight_kg"]),
        "holder": {"id": holder.get("id"), "name": holder.get("name"), "role": holder.get("role"),
                   "region": holder.get("region")},
        "available_weight_kg": float(st["available_weight_kg"]) if st["available_weight_kg"] is not None else None,
        "pending_transfer_event_id": st["pending_transfer"]["id"] if st["pending_transfer"] else None,
        "events_count": st["events_count"],
        "last_event_hash": st["last_event_hash"],
    }


@router.post("/batches", tags=["Master Data"], status_code=201,
             summary="Buat batch baru (event CREATE bertanda tangan) - TPS3R/PENGEPUL")
def create_batch_endpoint(data: BatchCreate, user=Depends(require_roles("TPS3R", "PENGEPUL")),
                          conn=Depends(get_db)):
    try:
        with ledger_lock(conn):
            batch, event = create_batch(conn, code=data.code, plastic_type=data.plastic_type,
                                        origin_party_id=user["id"], weight_kg=data.weight_kg)
            conn.commit()
    except LedgerError as exc:
        conn.rollback()
        raise HTTPException(status_code=400, detail=str(exc))
    return {"batch": _batch_summary(conn, batch, load_parties(conn)), "event": event_view(event)}


@router.get("/batches", tags=["Master Data"], summary="Daftar batch + pemegang & berat tersedia")
def list_batches(plastic_type: Optional[str] = None, holder_id: Optional[str] = None,
                 limit: int = Query(100, ge=1, le=1000), user=Depends(get_current_user), conn=Depends(get_db)):
    sql, args = "SELECT * FROM batches WHERE 1=1", []
    if plastic_type:
        sql += " AND plastic_type = %s"
        args.append(plastic_type.upper())
    with conn.cursor() as cur:
        cur.execute(sql + " ORDER BY created_at DESC LIMIT %s", (*args, limit))
        batches = cur.fetchall()
    parties = load_parties(conn)
    all_events = load_events(conn)
    by_batch = {}
    for e in all_events:
        by_batch.setdefault(e["batch_id"], []).append(e)
    items = [_batch_summary(conn, b, parties, by_batch.get(b["id"], [])) for b in batches]
    if holder_id:
        items = [i for i in items if i["holder"]["id"] == holder_id]
    return {"total": len(items), "items": items}


@router.get("/batches/{batch_id}", tags=["Master Data"], summary="Detail batch: riwayat event + alert (id atau code)")
def batch_detail(batch_id: str, user=Depends(get_current_user), conn=Depends(get_db)):
    batch = get_batch(conn, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch tidak ditemukan")
    events = load_events(conn, batch["id"])
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM alerts WHERE batch_id = %s ORDER BY created_at", (batch["id"],))
        alerts = [alert_view(a) for a in cur.fetchall()]
    return {**_batch_summary(conn, batch, load_parties(conn), events),
            "events": [event_view(e) for e in events], "alerts": alerts}


# ============================================================ transaksi
class TransferCreate(BaseModel):
    batch_id: str = Field(description="ID atau code batch")
    to_party_id: str
    weight_out_kg: float = Field(gt=0, le=1_000_000, examples=[240])
    photo_hash: Optional[str] = Field(default=None, max_length=128, description="SHA-256 foto timbangan (opsional)")
    note: Optional[str] = Field(default=None, max_length=255)


class ReceiveCreate(BaseModel):
    weight_in_kg: float = Field(gt=0, le=1_000_000, examples=[238])
    note: Optional[str] = Field(default=None, max_length=255)


@router.post("/transfers", tags=["Transaksi (F1-F3)"], status_code=201,
             summary="Kirim batch: event TRANSFER ditandatangani ECDSA pengirim + disegel ke ledger")
def create_transfer(data: TransferCreate, user=Depends(require_roles("TPS3R", "PENGEPUL", "DAUR_ULANG")),
                    conn=Depends(get_db)):
    batch = get_batch(conn, data.batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch tidak ditemukan")
    receiver = get_party(conn, data.to_party_id)
    if not receiver:
        raise HTTPException(status_code=404, detail="Penerima tidak ditemukan")
    if receiver["role"] == "REGULATOR" or receiver["id"] == user["id"]:
        raise HTTPException(status_code=400, detail="Penerima tidak valid")

    try:
        with ledger_lock(conn):
            st = batch_state(load_events(conn, batch["id"]))
            if st["holder_id"] != user["id"]:
                raise HTTPException(status_code=403, detail="Anda bukan pemegang batch ini saat ini")
            if st["pending_transfer"]:
                raise HTTPException(status_code=409, detail="Batch masih punya transfer yang belum dikonfirmasi")

            # F7: cek berat terhadap riwayat pengirim untuk jenis plastik yang sama (informasi realtime)
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT e.weight_out_kg FROM ledger_events e JOIN batches b ON b.id = e.batch_id "
                    "WHERE e.event_type = 'TRANSFER' AND e.from_party_id = %s AND b.plastic_type = %s",
                    (user["id"], batch["plastic_type"]),
                )
                history = [float(r["weight_out_kg"]) for r in cur.fetchall()]
            anomaly = check_weight_anomaly(history, data.weight_out_kg, MAD_THRESHOLD, MAD_MIN_SAMPLES)

            event = append_event(
                conn, batch_id=batch["id"], event_type="TRANSFER", from_party_id=user["id"],
                to_party_id=receiver["id"], weight_out=data.weight_out_kg, signer_party_id=user["id"],
                extra={"photo_hash": data.photo_hash, "note": data.note},
            )
            audit = run_audit(conn)
            conn.commit()
    except SignatureError as exc:
        conn.rollback()
        raise HTTPException(status_code=401, detail=str(exc))
    except LedgerError as exc:
        conn.rollback()
        raise HTTPException(status_code=400, detail=str(exc))

    return {"event": event_view(event), "f7_realtime_check": anomaly,
            "alerts_created": audit["new_alert_items"]}


@router.post("/transfers/{transfer_event_id}/receive", tags=["Transaksi (F1-F3)"], status_code=201,
             summary="Konfirmasi terima: event RECEIVE ditandatangani penerima + rekonsiliasi berat (F3)")
def receive_transfer(transfer_event_id: str, data: ReceiveCreate, user=Depends(get_current_user),
                     conn=Depends(get_db)):
    if user["role"] == "REGULATOR":
        raise HTTPException(status_code=403, detail="REGULATOR tidak dapat menerima batch")
    try:
        with ledger_lock(conn):
            transfer = get_event(conn, transfer_event_id)
            if not transfer or transfer["event_type"] != "TRANSFER":
                raise HTTPException(status_code=404, detail="Event TRANSFER tidak ditemukan")
            if transfer["to_party_id"] != user["id"]:
                raise HTTPException(status_code=403, detail="Transfer ini bukan untuk Anda")
            st = batch_state(load_events(conn, transfer["batch_id"]))
            if not st["pending_transfer"] or st["pending_transfer"]["id"] != transfer["id"]:
                raise HTTPException(status_code=409, detail="Transfer sudah dikonfirmasi / bukan transfer aktif")

            event = append_event(
                conn, batch_id=transfer["batch_id"], event_type="RECEIVE", from_party_id=transfer["from_party_id"],
                to_party_id=user["id"], weight_in=data.weight_in_kg, signer_party_id=user["id"],
                extra={"transfer_event_id": transfer["id"], "note": data.note},
            )
            audit = run_audit(conn)
            conn.commit()
    except SignatureError as exc:
        conn.rollback()
        raise HTTPException(status_code=401, detail=str(exc))
    except LedgerError as exc:
        conn.rollback()
        raise HTTPException(status_code=400, detail=str(exc))

    out_kg = float(transfer["weight_out_kg"])
    diff_pct = (out_kg - data.weight_in_kg) / out_kg * 100
    return {
        "event": event_view(event),
        "f3_reconciliation": {"weight_out_kg": out_kg, "weight_in_kg": data.weight_in_kg,
                              "diff_pct": round(diff_pct, 3)},
        "alerts_created": audit["new_alert_items"],
    }


# ============================================================ F1
@router.get("/ledger/events", tags=["F1 - Ledger Anti-Ubah"], summary="Daftar event ledger (append-only)")
def list_ledger_events(batch_id: Optional[str] = None, event_type: Optional[str] = None,
                       limit: int = Query(200, ge=1, le=5000), offset: int = Query(0, ge=0),
                       user=Depends(get_current_user), conn=Depends(get_db)):
    sql, args = "SELECT * FROM ledger_events WHERE 1=1", []
    if batch_id:
        batch = get_batch(conn, batch_id)
        sql += " AND batch_id = %s"
        args.append(batch["id"] if batch else batch_id)
    if event_type:
        sql += " AND event_type = %s"
        args.append(event_type.upper())
    with conn.cursor() as cur:
        cur.execute(sql.replace("SELECT *", "SELECT COUNT(*) AS n"), args)
        total = cur.fetchone()["n"]
        cur.execute(sql + " ORDER BY seq LIMIT %s OFFSET %s", (*args, limit, offset))
        rows = cur.fetchall()
    return {"total": total, "items": [event_view(_normalize_event(r)) for r in rows]}


@router.get("/ledger/verify", tags=["F1 - Ledger Anti-Ubah"],
            summary="Verifikasi keutuhan rantai hash SHA-256 + status trigger append-only")
def verify_ledger(user=Depends(get_current_user), conn=Depends(get_db)):
    events = load_events(conn)
    result = verify_chain(events)
    with conn.cursor() as cur:
        result["append_only_triggers"] = append_only_triggers_status(cur)
    return result


# ============================================================ F2
@router.get("/signatures/verify/{event_id}", tags=["F2 - Tanda Tangan Digital"],
            summary="Verifikasi tanda tangan ECDSA P-256 satu event")
def verify_signature_endpoint(event_id: str, user=Depends(get_current_user), conn=Depends(get_db)):
    event = get_event(conn, event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event tidak ditemukan")
    signer = get_party(conn, event["payload"].get("signer_party_id"))
    return {**verify_event_signature(conn, event), "algorithm": "ECDSA P-256 / SHA-256",
            "signed_payload": event["payload"], "signature_b64": event["signature_b64"],
            "public_key_pem": signer["public_key_pem"] if signer else None}


@router.get("/signatures/verify", tags=["F2 - Tanda Tangan Digital"],
            summary="Verifikasi tanda tangan seluruh event di ledger")
def verify_all_signatures(user=Depends(get_current_user), conn=Depends(get_db)):
    parties = load_parties(conn)
    results = [verify_event_signature(conn, e, parties) for e in load_events(conn)]
    invalid = [r for r in results if not r["verified"]]
    return {"checked": len(results), "valid": len(results) - len(invalid), "invalid": invalid}
