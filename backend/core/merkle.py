"""F6: Merkle Tree untuk verifikasi parsial (audit selektif tanpa membuka seluruh data).

Leaf  = SHA-256(0x00 || event_hash)
Node  = SHA-256(0x01 || left || right)   (domain separation, node ganjil diduplikasi)
"""
import hashlib


def leaf_hash(event_hash_hex: str) -> str:
    return hashlib.sha256(b"\x00" + bytes.fromhex(event_hash_hex)).hexdigest()


def _node_hash(left: str, right: str) -> str:
    return hashlib.sha256(b"\x01" + bytes.fromhex(left) + bytes.fromhex(right)).hexdigest()


def build_merkle_tree(event_hashes: list[str]) -> tuple[str, list[list[str]]]:
    if not event_hashes:
        raise ValueError("Tidak ada leaf untuk Merkle Tree")
    level = [leaf_hash(h) for h in event_hashes]
    levels = [level]
    while len(level) > 1:
        if len(level) % 2 == 1:
            level = level + [level[-1]]
        level = [_node_hash(level[i], level[i + 1]) for i in range(0, len(level), 2)]
        levels.append(level)
    return levels[-1][0], levels


def get_merkle_proof(levels: list[list[str]], index: int) -> list[dict]:
    proof = []
    for level in levels[:-1]:
        nodes = level + [level[-1]] if len(level) % 2 == 1 else level
        if index % 2 == 0:
            proof.append({"position": "right", "hash": nodes[index + 1]})
        else:
            proof.append({"position": "left", "hash": nodes[index - 1]})
        index //= 2
    return proof


def verify_merkle_proof(event_hash_hex: str, proof: list[dict], root: str) -> bool:
    try:
        current = leaf_hash(event_hash_hex)
        for step in proof:
            if step["position"] == "left":
                current = _node_hash(step["hash"], current)
            elif step["position"] == "right":
                current = _node_hash(current, step["hash"])
            else:
                return False
        return current == root
    except (ValueError, KeyError, TypeError):
        return False
