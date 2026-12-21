import os
from datetime import datetime
from typing import Optional
import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from core.crypto import compute_ledger_hash, verify_ledger_chain, verify_signature_ecdsa
from core.graph import build_flow_graph, check_mass_balance, detect_fake_cycles
from core.merkle import build_merkle_tree, get_merkle_proof, verify_merkle_proof
from core.stats import check_weight_anomaly

load_dotenv()

app = FastAPI(title="BuktiDaur API", version="1.0.0")

# Izinkan frontend Next.js mengakses API ini
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_URL", "http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    return psycopg2.connect(os.getenv("DATABASE_URL"), cursor_factory=RealDictCursor)


# --- Schema Request ---
class TransferCreate(BaseModel):
    pengirim_id: str
    penerima_id: str
    jenis_plastik: str  # PET | HDPE | PP
    berat_kirim_kg: float
    foto_hash: Optional[str] = None
    tanda_tangan_pengirim: str


class ConfirmationCreate(BaseModel):
    transfer_id: str
    berat_terima_kg: float
    tanda_tangan_penerima: str


# --- Endpoint Dasar ---
@app.get("/")
def health_check():
    return {"status": "ok", "service": "BuktiDaur API"}


# --- F1 & F2: Catat Pengiriman + Segel Ledger ---
@app.post("/transfers")
def create_transfer(data: TransferCreate):
    conn = get_db()
    cur = conn.cursor()
    try:
        # Ambil public key pengirim untuk cek tanda tangan (F2)
        cur.execute("SELECT public_key FROM parties WHERE id = %s", (data.pengirim_id,))
        sender = cur.fetchone()
        if not sender:
            raise HTTPException(status_code=404, detail="Pengirim tidak ditemukan")

        payload = {
            "pengirim_id": data.pengirim_id,
            "penerima_id": data.penerima_id,
            "jenis_plastik": data.jenis_plastik,
            "berat_kirim_kg": data.berat_kirim_kg,
            "foto_hash": data.foto_hash or "",
        }
        if not verify_signature_ecdsa(sender["public_key"], payload, data.tanda_tangan_pengirim):
            raise HTTPException(status_code=401, detail="Tanda tangan pengirim tidak valid (F2)")

        # Cek anomali berat terhadap riwayat pengirim (F7)
        cur.execute(
            "SELECT berat_kirim_kg FROM transfers WHERE pengirim_id = %s AND jenis_plastik = %s",
            (data.pengirim_id, data.jenis_plastik),
        )
        history = [float(r["berat_kirim_kg"]) for r in cur.fetchall()]
        anomaly = check_weight_anomaly(history, data.berat_kirim_kg)

        # Simpan transfer
        cur.execute(
            """
            INSERT INTO transfers (pengirim_id, penerima_id, jenis_plastik, berat_kirim_kg, foto_hash, tanda_tangan_pengirim)
            VALUES (%s, %s, %s, %s, %s, %s) RETURNING id, waktu
            """,
            (
                data.pengirim_id,
                data.penerima_id,
                data.jenis_plastik,
                data.berat_kirim_kg,
                data.foto_hash,
                data.tanda_tangan_pengirim,
            ),
        )
        new_tr = cur.fetchone()
        transfer_id = str(new_tr["id"])

        # Jika berat janggal, catat flag (F7)
        if anomaly["is_anomaly"]:
            cur.execute(
                "INSERT INTO flags (transfer_id, jenis_flag, detail) VALUES (%s, %s, %s)",
                (transfer_id, "ANOMALI_BERAT_F7", f"Modified Z-score: {anomaly['score']}"),
            )

        # Segel ke ledger berantai (F1)
        cur.execute("SELECT hash FROM ledger ORDER BY seq DESC LIMIT 1")
        last = cur.fetchone()
        prev_hash = last["hash"] if last else "GENESIS"
        payload_hash, entry_hash = compute_ledger_hash(prev_hash, payload)

        cur.execute(
            """
            INSERT INTO ledger (tipe, ref_id, payload_hash, prev_hash, hash)
            VALUES ('TRANSFER', %s, %s, %s, %s)
            """,
            (transfer_id, payload_hash, prev_hash, entry_hash),
        )

        conn.commit()
        return {"id": transfer_id, "ledger_hash": entry_hash, "anomaly": anomaly}
    finally:
        cur.close()
        conn.close()


# --- F1, F2, F3: Konfirmasi Penerima + Cek Selisih Berat ---
@app.post("/confirmations")
def confirm_transfer(data: ConfirmationCreate):
    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute(
            """
            SELECT t.id, t.berat_kirim_kg, p.public_key
            FROM transfers t
            JOIN parties p ON p.id = t.penerima_id
            WHERE t.id = %s
            """,
            (data.transfer_id,),
        )
        tr = cur.fetchone()
        if not tr:
            raise HTTPException(status_code=404, detail="Transfer tidak ditemukan")

        payload = {
            "transfer_id": data.transfer_id,
            "berat_terima_kg": data.berat_terima_kg,
        }
        if not verify_signature_ecdsa(tr["public_key"], payload, data.tanda_tangan_penerima):
            raise HTTPException(status_code=401, detail="Tanda tangan penerima tidak valid (F2)")

        cur.execute(
            """
            INSERT INTO confirmations (transfer_id, berat_terima_kg, tanda_tangan_penerima)
            VALUES (%s, %s, %s)
            """,
            (data.transfer_id, data.berat_terima_kg, data.tanda_tangan_penerima),
        )

        # Ambil toleransi selisih dari tabel params (default 5%)
        cur.execute("SELECT toleransi_selisih FROM params WHERE id = 1")
        params = cur.fetchone()
        toleransi = float(params["toleransi_selisih"]) if params else 5.0

        berat_kirim = float(tr["berat_kirim_kg"])
        selisih_persen = abs(berat_kirim - data.berat_terima_kg) / berat_kirim * 100
        flagged = selisih_persen > toleransi
        if flagged:
            cur.execute(
                "INSERT INTO flags (transfer_id, jenis_flag, detail) VALUES (%s, %s, %s)",
                (
                    data.transfer_id,
                    "SELISIH_BERAT_F3",
                    f"Kirim {berat_kirim} kg vs Terima {data.berat_terima_kg} kg ({selisih_persen:.2f}%)",
                ),
            )

        # Segel konfirmasi ke ledger (F1)
        cur.execute("SELECT hash FROM ledger ORDER BY seq DESC LIMIT 1")
        last = cur.fetchone()
        prev_hash = last["hash"] if last else "GENESIS"
        payload_hash, entry_hash = compute_ledger_hash(prev_hash, payload)

        cur.execute(
            """
            INSERT INTO ledger (tipe, ref_id, payload_hash, prev_hash, hash)
            VALUES ('CONFIRMATION', %s, %s, %s, %s)
            """,
            (data.transfer_id, payload_hash, prev_hash, entry_hash),
        )

        conn.commit()
        return {"status": "confirmed", "selisih_persen": round(selisih_persen, 2), "flagged": flagged}
    finally:
        cur.close()
        conn.close()


# --- F1: Verifikasi Keutuhan Rantai Ledger ---
@app.get("/ledger/verify")
def verify_ledger():
    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute("SELECT seq, prev_hash, payload_hash, hash FROM ledger ORDER BY seq ASC")
        rows = cur.fetchall()
        return verify_ledger_chain(rows)
    finally:
        cur.close()
        conn.close()


# --- F4 & F5: Analisis Graf (Neraca Massa & Putaran Fiktif) ---
@app.get("/audit/graph")
def audit_graph():
    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute(
            """
            SELECT t.pengirim_id::text, t.penerima_id::text, c.berat_terima_kg
            FROM transfers t
            JOIN confirmations c ON c.transfer_id = t.id
            """
        )
        rows = cur.fetchall()
        G = build_flow_graph(rows)
        return {
            "total_nodes": G.number_of_nodes(),
            "total_edges": G.number_of_edges(),
            "mass_balance_violations_f4": check_mass_balance(G),
            "fake_cycles_f5": detect_fake_cycles(G),
        }
    finally:
        cur.close()
        conn.close()


# --- F6: Ringkasan Merkle Tree untuk Verifikasi Sebagian ---
@app.get("/reports/merkle/{transfer_id}")
def get_merkle_verification(transfer_id: str):
    conn = get_db()
    cur = conn.cursor()
    try:
        cur.execute("SELECT ref_id::text, hash FROM ledger WHERE tipe = 'TRANSFER' ORDER BY seq ASC")
        rows = cur.fetchall()
        if not rows:
            raise HTTPException(status_code=404, detail="Ledger masih kosong")

        leaves = [r["hash"] for r in rows]
        ids = [r["ref_id"] for r in rows]
        if transfer_id not in ids:
            raise HTTPException(status_code=404, detail="Batch tidak ditemukan di laporan")

        root, levels = build_merkle_tree(leaves)
        idx = ids.index(transfer_id)
        proof = get_merkle_proof(levels, idx)
        is_valid = verify_merkle_proof(leaves[idx], proof, root)

        return {
            "transfer_id": transfer_id,
            "merkle_root": root,
            "leaf_hash": leaves[idx],
            "proof": proof,
            "verified": is_valid,
        }
    finally:
        cur.close()
        conn.close()