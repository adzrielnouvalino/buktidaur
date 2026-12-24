"""F3 rekonsiliasi, F4 neraca massa, F5 putaran fiktif, F7 anomali, daftar alert & audit penuh."""
from typing import Optional

from fastapi import APIRouter, Depends, Query

from auth import get_current_user, require_roles
from config import MAD_MIN_SAMPLES, MAD_THRESHOLD, WEIGHT_TOLERANCE_PCT
from core.graph import (
    build_flow_graph, check_mass_balance, detect_fake_cycles, dfs_find_cycles, graph_to_json, party_mass_summary,
)
from db import get_db
from services import (
    alert_view, detect_anomalies, load_batches, load_events, load_parties, reconcile_weights, run_audit,
)

router = APIRouter()


def _names(parties: dict, ids) -> list:
    return [(parties.get(i) or {}).get("name", i) for i in ids]


@router.get("/audit/reconciliation", tags=["F3 - Rekonsiliasi Selisih Berat"],
            summary="Bandingkan weight_out_kg pengirim vs weight_in_kg penerima")
def reconciliation(only_flagged: bool = False, tolerance_pct: float = Query(WEIGHT_TOLERANCE_PCT, ge=0, le=100),
                   user=Depends(get_current_user), conn=Depends(get_db)):
    rows = reconcile_weights(load_events(conn), tolerance_pct)
    parties = load_parties(conn)
    for r in rows:
        r["from_party_name"], r["to_party_name"] = _names(parties, [r["from_party_id"], r["to_party_id"]])
    flagged = [r for r in rows if r["flagged"]]
    return {"tolerance_pct": tolerance_pct, "total_pairs": len(rows), "flagged_count": len(flagged),
            "items": flagged if only_flagged else rows}


@router.get("/audit/mass-balance", tags=["F4 - Graf Neraca Massa"],
            summary="Neraca massa per aktor & pelanggaran output > input per batch (NetworkX)")
def mass_balance(user=Depends(get_current_user), conn=Depends(get_db)):
    events, parties = load_events(conn), load_parties(conn)
    violations = check_mass_balance(events, WEIGHT_TOLERANCE_PCT)
    for v in violations:
        v["party_name"] = _names(parties, [v["party_id"]])[0]
    summary = party_mass_summary(events)
    for s in summary:
        s["party_name"] = _names(parties, [s["party_id"]])[0]
    return {"tolerance_pct": WEIGHT_TOLERANCE_PCT, "violations_count": len(violations),
            "violations": violations, "party_summary": summary}


@router.get("/audit/cycles", tags=["F5 - Deteksi Putaran Fiktif"],
            summary="Deteksi siklus tertutup A -> B -> C -> A dengan DFS")
def cycles(user=Depends(get_current_user), conn=Depends(get_db)):
    events, parties = load_events(conn), load_parties(conn)
    per_batch = detect_fake_cycles(events)
    for c in per_batch:
        c["cycle_names"] = _names(parties, c["cycle"])
    global_cycles = dfs_find_cycles(build_flow_graph(events))
    return {
        "batch_cycles_count": len(per_batch),
        "batch_cycles": per_batch,
        "global_party_cycles": [{"cycle": c, "cycle_names": _names(parties, c)} for c in global_cycles],
    }


@router.get("/audit/graph", tags=["F4 - Graf Neraca Massa", "F5 - Deteksi Putaran Fiktif"],
            summary="Graf aliran massa (nodes/edges) + ringkasan F4 & F5 untuk dashboard")
def audit_graph(user=Depends(get_current_user), conn=Depends(get_db)):
    events, parties = load_events(conn), load_parties(conn)
    G = build_flow_graph(events, {k: v for k, v in parties.items()})
    graph = graph_to_json(G)
    for n in graph["nodes"]:
        n.pop("public_key_pem", None)
    return {
        "total_nodes": G.number_of_nodes(),
        "total_edges": G.number_of_edges(),
        "graph": graph,
        "mass_balance_violations_f4": check_mass_balance(events, WEIGHT_TOLERANCE_PCT),
        "fake_cycles_f5": detect_fake_cycles(events),
    }


@router.get("/audit/anomalies", tags=["F7 - Deteksi Anomali Statistik"],
            summary="Lonjakan berat & frekuensi transaksi (Median + MAD / modified z-score)")
def anomalies(user=Depends(get_current_user), conn=Depends(get_db)):
    parties = load_parties(conn)
    result = detect_anomalies(load_events(conn), load_batches(conn))
    for group in result.values():
        for a in group:
            a["party_name"] = _names(parties, [a["party_id"]])[0]
    return {"method": "modified z-score = 0.6745 * (x - median) / MAD", "threshold": MAD_THRESHOLD,
            "min_samples": MAD_MIN_SAMPLES, **result}


@router.post("/audit/run", tags=["Audit & Alerts"],
             summary="Jalankan audit penuh F1-F7 dan simpan alert baru (REGULATOR/BRAND/DAUR_ULANG)")
def audit_run(user=Depends(require_roles("REGULATOR", "BRAND", "DAUR_ULANG")), conn=Depends(get_db)):
    result = run_audit(conn)
    conn.commit()
    return result


@router.get("/alerts", tags=["Audit & Alerts"], summary="Daftar alert fraud/anomali")
def list_alerts(rule_code: Optional[str] = None, severity: Optional[str] = None, batch_id: Optional[str] = None,
                limit: int = Query(200, ge=1, le=2000), user=Depends(get_current_user), conn=Depends(get_db)):
    sql = ("SELECT a.*, b.code AS batch_code FROM alerts a LEFT JOIN batches b ON b.id = a.batch_id WHERE 1=1")
    args = []
    if rule_code:
        sql += " AND a.rule_code = %s"
        args.append(rule_code.upper())
    if severity:
        sql += " AND a.severity = %s"
        args.append(severity.upper())
    if batch_id:
        sql += " AND (a.batch_id = %s OR b.code = %s)"
        args += [batch_id, batch_id]
    with conn.cursor() as cur:
        cur.execute(sql + " ORDER BY a.created_at DESC LIMIT %s", (*args, limit))
        rows = [alert_view(r) for r in cur.fetchall()]
    return {"total": len(rows), "items": rows}
