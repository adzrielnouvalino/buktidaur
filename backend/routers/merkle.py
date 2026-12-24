"""F6: Merkle root, Merkle proof, dan verifikasi bukti parsial."""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import get_current_user
from core.merkle import build_merkle_tree, get_merkle_proof, leaf_hash, verify_merkle_proof
from db import get_db
from services import get_batch, load_events

router = APIRouter(prefix="/merkle", tags=["F6 - Verifikasi Parsial (Merkle Tree)"])


def _scope_events(conn, batch_id: Optional[str]):
    if batch_id:
        batch = get_batch(conn, batch_id)
        if not batch:
            raise HTTPException(status_code=404, detail="Batch tidak ditemukan")
        return load_events(conn, batch["id"]), batch["id"]
    return load_events(conn), None


@router.get("/root", summary="Merkle root dari event_hash (seluruh ledger atau satu batch)")
def merkle_root(batch_id: Optional[str] = None, user=Depends(get_current_user), conn=Depends(get_db)):
    events, scope = _scope_events(conn, batch_id)
    if not events:
        raise HTTPException(status_code=404, detail="Ledger masih kosong")
    root, levels = build_merkle_tree([e["event_hash"] for e in events])
    return {"scope_batch_id": scope, "leaf_count": len(events), "tree_height": len(levels) - 1,
            "merkle_root": root, "first_seq": events[0]["seq"], "last_seq": events[-1]["seq"]}


@router.get("/proof/{event_id}", summary="Merkle proof untuk satu event (audit selektif)")
def merkle_proof(event_id: str, batch_id: Optional[str] = None, user=Depends(get_current_user),
                 conn=Depends(get_db)):
    events, scope = _scope_events(conn, batch_id)
    ids = [e["id"] for e in events]
    if event_id not in ids:
        raise HTTPException(status_code=404, detail="Event tidak ada dalam cakupan Merkle Tree ini")
    idx = ids.index(event_id)
    hashes = [e["event_hash"] for e in events]
    root, levels = build_merkle_tree(hashes)
    proof = get_merkle_proof(levels, idx)
    return {"scope_batch_id": scope, "event_id": event_id, "index": idx, "event_hash": hashes[idx],
            "leaf_hash": leaf_hash(hashes[idx]), "proof": proof, "merkle_root": root,
            "verified": verify_merkle_proof(hashes[idx], proof, root)}


class ProofStep(BaseModel):
    position: Literal["left", "right"]
    hash: str


class MerkleVerifyIn(BaseModel):
    event_hash: str
    proof: list[ProofStep]
    merkle_root: str


@router.post("/verify", summary="Verifikasi Merkle proof tanpa membuka seluruh data")
def merkle_verify(data: MerkleVerifyIn, user=Depends(get_current_user)):
    valid = verify_merkle_proof(data.event_hash, [s.model_dump() for s in data.proof], data.merkle_root)
    return {"verified": valid, "event_hash": data.event_hash, "merkle_root": data.merkle_root}
