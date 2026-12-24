"""F1 & F2: hashing SHA-256 berantai dan tanda tangan digital ECDSA P-256."""
import base64
import hashlib
import json
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec

GENESIS_HASH = "0" * 64
_KG = Decimal("0.001")


# ---------------------------------------------------------------- utilitas
def to_weight(value) -> Decimal | None:
    """Normalisasi berat ke Decimal 3 desimal (sama persis dengan DECIMAL(12,3) MySQL)."""
    if value is None:
        return None
    return Decimal(str(value)).quantize(_KG, rounding=ROUND_HALF_UP)


def fmt_weight(value) -> str | None:
    w = to_weight(value)
    return None if w is None else format(w, "f")


def fmt_ts(value: datetime | str | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, str):
        return value
    return value.isoformat(timespec="microseconds")


def _json_default(obj):
    if isinstance(obj, Decimal):
        return format(obj, "f")
    if isinstance(obj, datetime):
        return fmt_ts(obj)
    raise TypeError(f"Tipe tidak didukung untuk JSON kanonik: {type(obj)!r}")


def canonical_json(obj) -> str:
    """JSON deterministik (key terurut, tanpa spasi) sebagai pesan yang di-hash/ditandatangani."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=_json_default)


def sha256_hex(data: str | bytes) -> str:
    if isinstance(data, str):
        data = data.encode("utf-8")
    return hashlib.sha256(data).hexdigest()


# ---------------------------------------------------------------- F2: ECDSA P-256
def generate_keypair() -> tuple[str, str]:
    """Return (private_key_pem, public_key_pem)."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    private_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    public_pem = private_key.public_key().public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()
    return private_pem, public_pem


def sign_payload(private_key_pem: str, payload: dict) -> str:
    key = serialization.load_pem_private_key(private_key_pem.encode(), password=None)
    signature = key.sign(canonical_json(payload).encode("utf-8"), ec.ECDSA(hashes.SHA256()))
    return base64.b64encode(signature).decode()


def verify_signature(public_key_pem: str, payload: dict, signature_b64: str) -> bool:
    try:
        key = serialization.load_pem_public_key(public_key_pem.encode())
        key.verify(
            base64.b64decode(signature_b64),
            canonical_json(payload).encode("utf-8"),
            ec.ECDSA(hashes.SHA256()),
        )
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


# ---------------------------------------------------------------- F1: hash berantai
def compute_event_hash(event: dict) -> str:
    """event_hash = SHA-256(JSON kanonik seluruh isi event + prev_hash)."""
    material = {
        "id": event["id"],
        "batch_id": event.get("batch_id"),
        "event_type": event["event_type"],
        "from_party_id": event.get("from_party_id"),
        "to_party_id": event.get("to_party_id"),
        "weight_in_kg": fmt_weight(event.get("weight_in_kg")),
        "weight_out_kg": fmt_weight(event.get("weight_out_kg")),
        "payload": event["payload"],
        "signature_b64": event["signature_b64"],
        "prev_hash": event["prev_hash"],
        "created_at": fmt_ts(event["created_at"]),
    }
    return sha256_hex(canonical_json(material))


def verify_chain(events: list[dict]) -> dict:
    """Validasi rantai: tiap prev_hash = event_hash sebelumnya & event_hash dapat dihitung ulang."""
    expected_prev = GENESIS_HASH
    errors = []
    for e in events:
        if e["prev_hash"] != expected_prev:
            errors.append({
                "seq": e["seq"], "event_id": e["id"], "error": "BROKEN_LINK",
                "expected_prev_hash": expected_prev, "actual_prev_hash": e["prev_hash"],
            })
        recomputed = compute_event_hash(e)
        if recomputed != e["event_hash"]:
            errors.append({
                "seq": e["seq"], "event_id": e["id"], "error": "HASH_MISMATCH",
                "stored_hash": e["event_hash"], "recomputed_hash": recomputed,
            })
        expected_prev = e["event_hash"]
    return {
        "valid": not errors,
        "total_events": len(events),
        "head_hash": events[-1]["event_hash"] if events else GENESIS_HASH,
        "errors": errors,
    }
