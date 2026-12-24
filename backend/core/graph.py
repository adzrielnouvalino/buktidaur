"""F4 (neraca massa) & F5 (deteksi putaran fiktif via DFS) berbasis NetworkX."""
from collections import defaultdict
from decimal import Decimal

import networkx as nx


def build_flow_graph(events: list[dict], parties: dict | None = None) -> nx.DiGraph:
    """Graf aliran antar aktor dari event TRANSFER (bobot = total kg dikirim) & RECEIVE (kg diterima)."""
    G = nx.DiGraph()
    parties = parties or {}
    for pid, p in parties.items():
        G.add_node(pid, name=p.get("name"), role=p.get("role"), region=p.get("region"))
    for e in events:
        if e["event_type"] not in ("TRANSFER", "RECEIVE"):
            continue
        u, v = e["from_party_id"], e["to_party_id"]
        if not u or not v:
            continue
        if not G.has_edge(u, v):
            G.add_edge(u, v, sent_kg=Decimal("0"), received_kg=Decimal("0"), transfers=0, batches=set())
        data = G[u][v]
        if e["event_type"] == "TRANSFER":
            data["sent_kg"] += e["weight_out_kg"] or Decimal("0")
            data["transfers"] += 1
            if e.get("batch_id"):
                data["batches"].add(e["batch_id"])
        else:
            data["received_kg"] += e["weight_in_kg"] or Decimal("0")
    return G


def graph_to_json(G: nx.DiGraph) -> dict:
    return {
        "nodes": [{"id": n, **{k: v for k, v in d.items()}} for n, d in G.nodes(data=True)],
        "edges": [
            {
                "source": u,
                "target": v,
                "sent_kg": float(d["sent_kg"]),
                "received_kg": float(d["received_kg"]),
                "transfers": d["transfers"],
                "batch_count": len(d["batches"]),
            }
            for u, v, d in G.edges(data=True)
        ],
    }


def _party_flows(events: list[dict]) -> dict:
    """inflow = CREATE + RECEIVE (weight_in), outflow = TRANSFER (weight_out), per aktor."""
    flows = defaultdict(lambda: {"inflow_kg": Decimal("0"), "outflow_kg": Decimal("0"), "transfers_out": 0})
    for e in events:
        t = e["event_type"]
        if t in ("CREATE", "RECEIVE") and e["to_party_id"]:
            flows[e["to_party_id"]]["inflow_kg"] += e["weight_in_kg"] or Decimal("0")
        elif t == "TRANSFER" and e["from_party_id"]:
            flows[e["from_party_id"]]["outflow_kg"] += e["weight_out_kg"] or Decimal("0")
            flows[e["from_party_id"]]["transfers_out"] += 1
    return flows


def check_mass_balance(events: list[dict], tolerance_pct: float) -> list[dict]:
    """F4: per batch per aktor, total output tidak boleh melebihi total input (+ toleransi)."""
    by_batch = defaultdict(list)
    for e in events:
        if e.get("batch_id"):
            by_batch[e["batch_id"]].append(e)

    factor = Decimal(1) + Decimal(str(tolerance_pct)) / Decimal(100)
    violations = []
    for batch_id, evs in by_batch.items():
        for party_id, f in _party_flows(evs).items():
            if f["outflow_kg"] > f["inflow_kg"] * factor + Decimal("0.001"):
                excess = f["outflow_kg"] - f["inflow_kg"]
                violations.append({
                    "batch_id": batch_id,
                    "party_id": party_id,
                    "inflow_kg": float(f["inflow_kg"]),
                    "outflow_kg": float(f["outflow_kg"]),
                    "excess_kg": float(excess),
                    "transfers_out": f["transfers_out"],
                    "double_claim_suspected": f["transfers_out"] > 1,
                })
    return violations


def party_mass_summary(events: list[dict]) -> list[dict]:
    return [
        {"party_id": pid, "inflow_kg": float(f["inflow_kg"]), "outflow_kg": float(f["outflow_kg"]),
         "balance_kg": float(f["inflow_kg"] - f["outflow_kg"])}
        for pid, f in _party_flows(events).items()
    ]


def dfs_find_cycles(G: nx.DiGraph) -> list[list[str]]:
    """F5: DFS iteratif dengan pewarnaan (putih/abu/hitam); back-edge ke node abu = siklus."""
    WHITE, GRAY, BLACK = 0, 1, 2
    color = {n: WHITE for n in G.nodes}
    cycles, seen = [], set()

    for root in G.nodes:
        if color[root] != WHITE:
            continue
        path = [root]
        color[root] = GRAY
        stack = [(root, iter(G.successors(root)))]
        while stack:
            node, it = stack[-1]
            nxt = next(it, None)
            if nxt is None:
                color[node] = BLACK
                stack.pop()
                path.pop()
                continue
            if color[nxt] == GRAY:  # back-edge -> siklus tertutup
                cycle = path[path.index(nxt):]
                i = cycle.index(min(cycle))  # normalisasi rotasi agar tidak duplikat
                key = tuple(cycle[i:] + cycle[:i])
                if key not in seen:
                    seen.add(key)
                    cycles.append(list(key))
            elif color[nxt] == WHITE:
                color[nxt] = GRAY
                path.append(nxt)
                stack.append((nxt, iter(G.successors(nxt))))
    return cycles


def detect_fake_cycles(events: list[dict]) -> list[dict]:
    """F5 per batch: batch yang kembali ke aktor sebelumnya (A -> B -> C -> A)."""
    by_batch = defaultdict(list)
    for e in events:
        if e["event_type"] == "TRANSFER" and e.get("batch_id") and e["from_party_id"] and e["to_party_id"]:
            by_batch[e["batch_id"]].append(e)
    results = []
    for batch_id, evs in by_batch.items():
        G = nx.DiGraph()
        G.add_edges_from((e["from_party_id"], e["to_party_id"]) for e in evs)
        for cycle in dfs_find_cycles(G):
            results.append({"batch_id": batch_id, "cycle": cycle, "length": len(cycle)})
    return results
