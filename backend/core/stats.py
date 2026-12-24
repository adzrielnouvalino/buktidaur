"""F7: deteksi anomali statistik dengan Median & MAD (modified z-score, Iglewicz-Hoaglin)."""
import numpy as np


def modified_z_scores(values) -> np.ndarray:
    x = np.asarray(values, dtype=float)
    if x.size == 0:
        return x
    median = np.median(x)
    mad = np.median(np.abs(x - median))
    if mad > 0:
        return 0.6745 * (x - median) / mad
    # MAD = 0 (mayoritas nilai identik): fallback ke mean absolute deviation
    mean_ad = np.mean(np.abs(x - median))
    if mean_ad > 0:
        return (x - median) / (1.253314 * mean_ad)
    return np.zeros_like(x)


def detect_outliers(values, threshold: float, min_samples: int, high_only: bool = False) -> list[dict]:
    """Return indeks + skor untuk nilai yang |z| (atau z jika high_only) > threshold."""
    x = np.asarray(values, dtype=float)
    if x.size < min_samples:
        return []
    z = modified_z_scores(x)
    median = float(np.median(x))
    mad = float(np.median(np.abs(x - median)))
    out = []
    for i, score in enumerate(z):
        hit = score > threshold if high_only else abs(score) > threshold
        if hit:
            out.append({"index": i, "value": float(x[i]), "score": round(float(score), 3),
                        "median": median, "mad": mad, "n": int(x.size)})
    return out


def check_weight_anomaly(history, value, threshold: float = 3.5, min_samples: int = 5) -> dict:
    """Bandingkan satu nilai baru terhadap riwayat (dipakai saat transaksi masuk)."""
    hist = np.asarray(history, dtype=float)
    if hist.size < min_samples:
        return {"is_anomaly": False, "score": 0.0, "reason": "riwayat belum cukup", "n": int(hist.size)}
    z = modified_z_scores(np.append(hist, value))[-1]
    return {"is_anomaly": bool(abs(z) > threshold), "score": round(float(z), 3),
            "median": float(np.median(hist)), "n": int(hist.size)}
