"""Seeder dataset BuktiDaur (MySQL).

Pemakaian (dari folder backend/, venv aktif):
    python seed_dataset.py            # buat tabel (jika belum ada) + seed jika database kosong
    python seed_dataset.py --reset    # DROP semua tabel, jalankan ulang database/schema.sql, seed ulang

Akun demo (password: password123):
    tps3r@buktidaur.id, pengepul@buktidaur.id, daurulang@buktidaur.id,
    brand@buktidaur.id, regulator@buktidaur.id  (+ tps3r2, tps3r3, pengepul2, daurulang2)
"""
import argparse
import random
import sys
from datetime import timedelta

from config import DEMO_PASSWORD, KEYSTORE_DIR
from db import DB_CONFIG, append_only_triggers_status, apply_schema, connect, drop_all_tables
from services import append_event, create_batch, create_party, ledger_lock, run_audit, utcnow

PARTIES = [
    # key, email, name, role, region
    ("tps3r", "tps3r@buktidaur.id", "TPS3R Sukolilo Bersih", "TPS3R", "Surabaya"),
    ("tps3r2", "tps3r2@buktidaur.id", "TPS3R Candi Hijau", "TPS3R", "Sidoarjo"),
    ("tps3r3", "tps3r3@buktidaur.id", "TPS3R Gresik Lestari", "TPS3R", "Gresik"),
    ("pengepul", "pengepul@buktidaur.id", "Pengepul Maju Jaya", "PENGEPUL", "Surabaya"),
    ("pengepul2", "pengepul2@buktidaur.id", "Pengepul Sidoarjo Makmur", "PENGEPUL", "Sidoarjo"),
    ("daurulang", "daurulang@buktidaur.id", "PT Daur Ulang Nusantara", "DAUR_ULANG", "Gresik"),
    ("daurulang2", "daurulang2@buktidaur.id", "CV Plastik Kembali", "DAUR_ULANG", "Surabaya"),
    ("brand", "brand@buktidaur.id", "PT Minuman Segar Indonesia", "BRAND", "Surabaya"),
    ("regulator", "regulator@buktidaur.id", "DLH Provinsi Jawa Timur", "REGULATOR", "Jawa Timur"),
]

# Data contoh (placeholder) - ganti dengan angka resmi dari Satu Data Indonesia / SIPSN sebelum dipakai.
BASELINES = [
    ("Surabaya", 2025, 600000.00, 420000.00, 18.00),
    ("Sidoarjo", 2025, 380000.00, 230000.00, 17.00),
    ("Gresik", 2025, 250000.00, 150000.00, 16.50),
]
BASELINE_SOURCE = "CONTOH/placeholder - ganti dengan data resmi SIPSN KLHK / Satu Data Indonesia"
BASELINE_URL = "https://data.go.id"

PLASTICS = ["PET"] * 8 + ["HDPE"] * 5 + ["PP"] * 4 + ["LDPE"] * 3


def shrink(rng: random.Random, kg: float, max_pct: float = 2.0) -> float:
    return round(kg * (1 - rng.uniform(0, max_pct) / 100), 1)


def seed(conn, rng: random.Random) -> dict:
    ids = {}
    for key, email, name, role, region in PARTIES:
        ids[key] = create_party(conn, name=name, role=role, region=region, email=email, password=DEMO_PASSWORD)["id"]

    with conn.cursor() as cur:
        for region, year, gen, managed, plastic in BASELINES:
            cur.execute(
                "INSERT INTO regional_baselines (region, year, waste_generation_ton_year, waste_managed_ton_year, "
                "plastic_share_pct, source, source_url) VALUES (%s, %s, %s, %s, %s, %s, %s)",
                (region, year, gen, managed, plastic, BASELINE_SOURCE, BASELINE_URL),
            )

    tps3rs = ["tps3r", "tps3r2", "tps3r3"]
    pengepuls = ["pengepul", "pengepul2"]
    recyclers = ["daurulang", "daurulang2"]
    t = utcnow() - timedelta(days=45)
    counter = {"batches": 0}

    def new_batch(origin_key, ptype, kg, when, tag="CLN"):
        counter["batches"] += 1
        code = f"BD-{tag}-{ptype}-{counter['batches']:04d}"
        batch, _ = create_batch(conn, code=code, plastic_type=ptype, origin_party_id=ids[origin_key],
                                weight_kg=kg, created_at=when)
        return batch["id"]

    def move(batch_id, a, b, out_kg, in_kg, when):
        tr = append_event(conn, batch_id=batch_id, event_type="TRANSFER", from_party_id=ids[a], to_party_id=ids[b],
                          weight_out=out_kg, signer_party_id=ids[a], created_at=when,
                          extra={"photo_hash": f"{rng.getrandbits(256):064x}"})
        if in_kg is not None:
            append_event(conn, batch_id=batch_id, event_type="RECEIVE", from_party_id=ids[a], to_party_id=ids[b],
                         weight_in=in_kg, signer_party_id=ids[b], created_at=when + timedelta(hours=3),
                         extra={"transfer_event_id": tr["id"]})
        return tr

    # Riwayat normal PET tps3r (6 transaksi) agar baseline MAD cukup untuk mendeteksi lonjakan F7 (1800 kg)
    for hist_kg in (112.0, 128.5, 119.0, 136.0, 124.5, 131.0):
        t += timedelta(hours=rng.randint(14, 22))
        hb = new_batch("tps3r", "PET", hist_kg, t)
        p = rng.choice(pengepuls)
        in_kg = shrink(rng, hist_kg)
        move(hb, "tps3r", p, hist_kg, in_kg, t + timedelta(hours=2))
        if rng.random() < 0.5:
            r = rng.choice(recyclers)
            move(hb, p, r, in_kg, shrink(rng, in_kg), t + timedelta(hours=8))

    fraud_slots = {12: "F3", 20: "F5", 28: "F7", 34: "F4"}
    for i in range(40):
        t += timedelta(hours=rng.randint(16, 26))
        if i in fraud_slots:
            kind = fraud_slots[i]
            if kind == "F3":  # susut berat 22% di pengepul2
                b = new_batch("tps3r2", "PET", 210, t, "FRD")
                move(b, "tps3r2", "pengepul2", 210, 164, t + timedelta(hours=2))
            elif kind == "F5":  # putaran fiktif
                b = new_batch("tps3r3", "PP", 150, t, "FRD")
                move(b, "tps3r3", "pengepul", 150, 149.5, t + timedelta(hours=1))
                move(b, "pengepul", "pengepul2", 149.5, 149, t + timedelta(hours=6))
                move(b, "pengepul2", "tps3r3", 149, 148.5, t + timedelta(hours=11))
            elif kind == "F7":  # lonjakan berat PET tps3r
                b = new_batch("tps3r", "PET", 1800, t, "FRD")
                move(b, "tps3r", "pengepul", 1800, 1795, t + timedelta(hours=2))
            elif kind == "F4":  # klaim ganda
                b = new_batch("tps3r2", "HDPE", 125, t, "FRD")
                move(b, "tps3r2", "pengepul", 125, 124.5, t + timedelta(hours=1))
                move(b, "tps3r2", "pengepul2", 125, 124.0, t + timedelta(hours=5))
            continue

        origin = rng.choice(tps3rs)
        ptype = rng.choice(PLASTICS)
        kg = round(rng.uniform(110, 165), 1)
        b = new_batch(origin, ptype, kg, t)
        pattern = rng.random()
        if pattern < 0.40:  # rantai lengkap TPS3R -> PENGEPUL -> DAUR_ULANG
            p, r = rng.choice(pengepuls), rng.choice(recyclers)
            in1 = shrink(rng, kg)
            move(b, origin, p, kg, in1, t + timedelta(hours=2))
            move(b, p, r, in1, shrink(rng, in1), t + timedelta(hours=8))
        elif pattern < 0.65:  # dipegang PENGEPUL (tersedia untuk matching)
            p = rng.choice(pengepuls)
            move(b, origin, p, kg, shrink(rng, kg), t + timedelta(hours=2))
        elif pattern < 0.85:  # masih di TPS3R (tersedia untuk matching)
            pass
        else:  # langsung TPS3R -> DAUR_ULANG
            r = rng.choice(recyclers)
            move(b, origin, r, kg, shrink(rng, kg), t + timedelta(hours=4))

    audit = run_audit(conn)
    return {"parties": len(ids), "batches": counter["batches"], "audit": audit}


def main() -> int:
    parser = argparse.ArgumentParser(description="Seeder dataset BuktiDaur (MySQL)")
    parser.add_argument("--reset", action="store_true", help="DROP semua tabel lalu buat ulang dari schema.sql")
    parser.add_argument("--seed", type=int, default=2026, help="random seed (reproducible)")
    args = parser.parse_args()

    print(f"MySQL: {DB_CONFIG['user']}@{DB_CONFIG['host']}:{DB_CONFIG['port']}/{DB_CONFIG['database']}")
    conn = connect()
    try:
        if args.reset:
            print("Reset: menghapus seluruh tabel ...")
            drop_all_tables(conn)
            if KEYSTORE_DIR.exists():
                for f in KEYSTORE_DIR.glob("*.pem"):
                    f.unlink()
        result = apply_schema(conn)
        print(f"Schema diterapkan ({result['executed']} statement).")
        for w in result["warnings"]:
            print(f"  PERINGATAN: {w}")
        with conn.cursor() as cur:
            triggers = append_only_triggers_status(cur)
            cur.execute("SELECT COUNT(*) AS n FROM parties")
            existing = cur.fetchone()["n"]
        if not triggers["installed"]:
            print("  PERINGATAN: trigger append-only belum terpasang. Jalankan database/schema.sql di MySQL "
                  "Workbench sebagai root, atau (root) SET GLOBAL log_bin_trust_function_creators = 1; "
                  "lalu ulangi seeder.")
        if existing:
            print(f"Database sudah berisi {existing} party. Gunakan --reset untuk seed ulang.")
            return 0

        with ledger_lock(conn):
            summary = seed(conn, random.Random(args.seed))
            conn.commit()

        audit = summary["audit"]
        print(f"Seed selesai: {summary['parties']} party, {summary['batches']} batch, "
              f"{audit['f1_chain']['total_events']} event ledger, {audit['new_alerts']} alert.")
        print(f"  Rantai F1 valid: {audit['f1_chain']['valid']} | F3: {len(audit['f3_reconciliation']['flagged'])} "
              f"| F4: {len(audit['f4_mass_balance']['violations'])} | F5: {len(audit['f5_cycles']['cycles'])} "
              f"| F7: {len(audit['f7_anomalies']['weight']) + len(audit['f7_anomalies']['frequency'])}")
        print(f"Akun demo (password sesuai DEMO_PASSWORD di .env):")
        for _, email, name, role, region in PARTIES:
            print(f"  {role:<11} {email:<26} {name} ({region})")
        return 0
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    sys.exit(main())
