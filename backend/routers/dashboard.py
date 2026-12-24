"""Ringkasan dashboard + baseline wilayah (untuk tim frontend)."""
from fastapi import APIRouter, Depends

from auth import get_current_user
from core.crypto import verify_chain
from core.merkle import build_merkle_tree
from db import append_only_triggers_status, get_db
from services import load_events

router = APIRouter(tags=["Dashboard"])


@router.get("/dashboard/summary", summary="Ringkasan ledger, alert, aktor, dan status integritas")
def dashboard_summary(user=Depends(get_current_user), conn=Depends(get_db)):
    events = load_events(conn)
    chain = verify_chain(events)
    with conn.cursor() as cur:
        cur.execute("SELECT role, COUNT(*) AS n FROM parties GROUP BY role")
        parties_by_role = {r["role"]: r["n"] for r in cur.fetchall()}
        cur.execute("SELECT plastic_type, COUNT(*) AS n, SUM(initial_weight_kg) AS kg FROM batches GROUP BY plastic_type")
        batches_by_type = {r["plastic_type"]: {"count": r["n"], "initial_weight_kg": float(r["kg"] or 0)}
                           for r in cur.fetchall()}
        cur.execute("SELECT event_type, COUNT(*) AS n FROM ledger_events GROUP BY event_type")
        events_by_type = {r["event_type"]: r["n"] for r in cur.fetchall()}
        cur.execute("SELECT rule_code, severity, COUNT(*) AS n FROM alerts GROUP BY rule_code, severity")
        alerts = cur.fetchall()
        cur.execute("SELECT COUNT(DISTINCT batch_id) AS n FROM alerts WHERE batch_id IS NOT NULL")
        flagged_batches = cur.fetchone()["n"]
        cur.execute("SELECT COALESCE(SUM(weight_in_kg), 0) AS kg FROM ledger_events WHERE event_type = 'RECEIVE'")
        received_kg = float(cur.fetchone()["kg"])
        triggers = append_only_triggers_status(cur)

    alerts_by_rule: dict = {}
    for a in alerts:
        alerts_by_rule.setdefault(a["rule_code"], {})[a["severity"]] = a["n"]
    return {
        "parties_by_role": parties_by_role,
        "batches_by_plastic_type": batches_by_type,
        "total_batches": sum(v["count"] for v in batches_by_type.values()),
        "flagged_batches": flagged_batches,
        "ledger": {
            "events_by_type": events_by_type,
            "total_events": len(events),
            "chain_valid": chain["valid"],
            "head_hash": chain["head_hash"],
            "merkle_root": build_merkle_tree([e["event_hash"] for e in events])[0] if events else None,
            "append_only_triggers": triggers,
        },
        "total_received_kg": received_kg,
        "alerts_by_rule": alerts_by_rule,
        "total_alerts": sum(a["n"] for a in alerts),
    }


@router.get("/baselines", summary="Baseline wilayah (regional_baselines, opsional)")
def regional_baselines(user=Depends(get_current_user), conn=Depends(get_db)):
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM regional_baselines ORDER BY region, year")
        return cur.fetchall()
