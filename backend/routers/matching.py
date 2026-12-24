"""F9: Verified Supplier-Buyer Matching (tanpa tabel baru)."""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query

from auth import require_roles
from core.crypto import verify_chain
from db import get_db
from services import (
    SUPPLIER_ROLES, batch_state, flagged_batch_ids, load_batches, load_events, load_parties, verify_event_signature,
)

router = APIRouter(prefix="/matching", tags=["F9 - Verified Supplier-Buyer Matching"])

PlasticType = Literal["PET", "HDPE", "PVC", "LDPE", "PP", "PS", "OTHER"]


@router.get(
    "/offers",
    summary="Batch tersedia dari TPS3R/PENGEPUL yang terverifikasi bersih untuk DAUR_ULANG/BRAND",
    description=(
        "Hanya menampilkan batch yang: dipegang TPS3R/PENGEPUL, tidak sedang dalam transfer, belum diolah, "
        "seluruh tanda tangan event valid (F2), rantai ledger utuh (F1), dan **tidak memiliki alert** "
        "(F1-F8). Diurutkan berdasarkan kecocokan wilayah dengan pembeli lalu berat tersedia."
    ),
)
def matching_offers(
    plastic_type: Optional[PlasticType] = None,
    region: Optional[str] = Query(None, description="Filter wilayah pemasok (cocok sebagian, case-insensitive)"),
    min_weight_kg: Optional[float] = Query(None, ge=0),
    limit: int = Query(50, ge=1, le=500),
    user=Depends(require_roles("DAUR_ULANG", "BRAND", "REGULATOR")),
    conn=Depends(get_db),
):
    parties = load_parties(conn)
    batches = load_batches(conn)
    all_events = load_events(conn)
    chain = verify_chain(all_events)
    broken_events = {e["event_id"] for e in chain["errors"]}
    flagged = flagged_batch_ids(conn)

    by_batch: dict[str, list] = {}
    for e in all_events:
        if e["batch_id"]:
            by_batch.setdefault(e["batch_id"], []).append(e)

    excluded = {"flagged_alerts": 0, "in_transit": 0, "not_supplier": 0, "signature_or_chain": 0}
    offers = []
    for batch_id, events in by_batch.items():
        batch = batches.get(batch_id)
        if not batch:
            continue
        if plastic_type and batch["plastic_type"] != plastic_type:
            continue
        st = batch_state(events)
        holder = parties.get(st["holder_id"])
        if not holder or holder["role"] not in SUPPLIER_ROLES or st["processed"]:
            excluded["not_supplier"] += 1
            continue
        available = float(st["available_weight_kg"] or 0)
        if min_weight_kg is not None and available < min_weight_kg:
            continue
        if region and region.lower() not in holder["region"].lower():
            continue
        if st["pending_transfer"]:
            excluded["in_transit"] += 1
            continue
        if batch_id in flagged:
            excluded["flagged_alerts"] += 1
            continue
        sig_ok = all(verify_event_signature(conn, e, parties)["verified"] for e in events)
        if not sig_ok or any(e["id"] in broken_events for e in events):
            excluded["signature_or_chain"] += 1
            continue

        origin = parties.get(batch["origin_party_id"]) or {}
        same_region = holder["region"].lower() == (user.get("region") or "").lower()
        offers.append({
            "batch_id": batch_id,
            "batch_code": batch["code"],
            "plastic_type": batch["plastic_type"],
            "available_weight_kg": available,
            "initial_weight_kg": float(batch["initial_weight_kg"]),
            "supplier": {"id": holder["id"], "name": holder["name"], "role": holder["role"],
                         "region": holder["region"], "email": holder["email"]},
            "origin": {"id": origin.get("id"), "name": origin.get("name"), "region": origin.get("region")},
            "same_region_as_buyer": same_region,
            "match_score": round((50 if same_region else 0) + min(available, 5000) / 100, 2),
            "verification": {
                "status": "VERIFIED_CLEAN",
                "events_count": len(events),
                "signatures_valid": True,
                "chain_intact": True,
                "active_alerts": 0,
                "last_event_hash": st["last_event_hash"],
            },
            "batch_created_at": batch["created_at"],
        })

    offers.sort(key=lambda o: (-o["match_score"], o["batch_code"]))
    return {
        "buyer": {"id": user["id"], "name": user["name"], "role": user["role"], "region": user["region"]},
        "filters": {"plastic_type": plastic_type, "region": region, "min_weight_kg": min_weight_kg},
        "ledger_chain_valid": chain["valid"],
        "total": len(offers),
        "excluded": excluded,
        "offers": offers[:limit],
    }
