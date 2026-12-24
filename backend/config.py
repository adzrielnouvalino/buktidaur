"""Konfigurasi terpusat aplikasi BuktiDaur (seluruh secret & parameter dibaca dari .env)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

# .env di root repo diutamakan; backend/.env (jika ada) hanya mengisi yang belum ada.
load_dotenv(ROOT_DIR / ".env")
load_dotenv(BASE_DIR / ".env")


def _env_required(name: str) -> str:
    val = (os.getenv(name) or "").strip()
    if not val:
        raise RuntimeError(f"Environment variable wajib '{name}' belum diisi di file .env")
    return val


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_list(name: str, default: str = "") -> list[str]:
    raw = os.getenv(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


# ------------------------------------------------------------------ Lingkungan & Server
APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
IS_PROD = APP_ENV in ("prod", "production")

API_HOST = os.getenv("API_HOST", "127.0.0.1")
API_PORT = int(os.getenv("API_PORT", "8000"))

# ------------------------------------------------------------------ Database (MySQL)
DATABASE_URL = _env_required("DATABASE_URL")
DB_CONNECT_TIMEOUT = int(os.getenv("DB_CONNECT_TIMEOUT", "5"))

# ------------------------------------------------------------------ Auth & JWT
JWT_SECRET = _env_required("JWT_SECRET")
if len(JWT_SECRET.encode("utf-8")) < 32:
    raise RuntimeError("JWT_SECRET di .env minimal 32 karakter/byte (gunakan: python -c \"import secrets; print(secrets.token_hex(32))\")")

JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256").strip().upper()
if JWT_ALGORITHM not in ("HS256", "HS384", "HS512"):
    raise RuntimeError(f"JWT_ALGORITHM tidak diizinkan: {JWT_ALGORITHM}")

JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))

# ------------------------------------------------------------------ CORS & Frontend
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000").strip().rstrip("/")
CORS_ORIGINS = sorted({FRONTEND_URL, *_env_list("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")})
CORS_ALLOW_LOCALHOST_REGEX = _env_bool("CORS_ALLOW_LOCALHOST_REGEX", not IS_PROD)
CORS_ALLOW_NULL_ORIGIN = _env_bool("CORS_ALLOW_NULL_ORIGIN", False)
if CORS_ALLOW_NULL_ORIGIN and not IS_PROD:
    CORS_ORIGINS = sorted({*CORS_ORIGINS, "null"})

# ------------------------------------------------------------------ Keamanan & Mode Demo
ENABLE_SIMULATOR = _env_bool("ENABLE_SIMULATOR", not IS_PROD)
ALLOW_REGULATOR_SELF_REGISTER = _env_bool("ALLOW_REGULATOR_SELF_REGISTER", not IS_PROD)
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "password123")

# Penyimpanan kunci privat ECDSA (custodial, khusus lokal/demo). Jangan di-commit.
_keystore_env = (os.getenv("KEYSTORE_DIR") or "").strip()
KEYSTORE_DIR = Path(_keystore_env) if _keystore_env else (BASE_DIR / "keystore")

# ------------------------------------------------------------------ Parameter Audit (F3, F4, F7)
WEIGHT_TOLERANCE_PCT = float(os.getenv("WEIGHT_TOLERANCE_PCT", "5"))
MAD_THRESHOLD = float(os.getenv("MAD_THRESHOLD", "3.5"))
MAD_MIN_SAMPLES = int(os.getenv("MAD_MIN_SAMPLES", "5"))

SCHEMA_PATH = ROOT_DIR / "database" / "schema.sql"
