"""BuktiDaur API - FastAPI + MySQL (pymysql).

Jalankan dari folder backend/:
    venv\\Scripts\\activate
    uvicorn main:app --reload --port 8000
Swagger UI: http://localhost:8000/docs
"""
import pymysql
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import auth
from config import API_HOST, API_PORT, CORS_ALLOW_LOCALHOST_REGEX, CORS_ORIGINS, IS_PROD
from db import DB_CONFIG, append_only_triggers_status, connect
from routers import audit, dashboard, ledger, matching, merkle, simulator

TAGS = [
    {"name": "Auth", "description": "Sign up, login (JWT), profil. Klik **Authorize** lalu tempel `access_token`."},
    {"name": "Master Data", "description": "Aktor & batch plastik."},
    {"name": "Transaksi (F1-F3)", "description": "TRANSFER & RECEIVE bertanda tangan ECDSA, disegel ke ledger."},
    {"name": "F1 - Ledger Anti-Ubah", "description": "Rantai SHA-256 + trigger MySQL append-only."},
    {"name": "F2 - Tanda Tangan Digital", "description": "Verifikasi ECDSA P-256 dengan `public_key_pem`."},
    {"name": "F3 - Rekonsiliasi Selisih Berat", "description": "weight_out_kg vs weight_in_kg -> `F3_WEIGHT`."},
    {"name": "F4 - Graf Neraca Massa", "description": "NetworkX: output <= input -> `F4_MASS_BALANCE`."},
    {"name": "F5 - Deteksi Putaran Fiktif", "description": "DFS siklus A -> B -> C -> A -> `F5_CYCLE`."},
    {"name": "F6 - Verifikasi Parsial (Merkle Tree)", "description": "Merkle root & proof."},
    {"name": "F7 - Deteksi Anomali Statistik", "description": "Median & MAD -> `F7_MAD`."},
    {"name": "F8 - Simulator Demo Penipuan", "description": "Skenario S1-S9."},
    {"name": "F9 - Verified Supplier-Buyer Matching", "description": "Batch terverifikasi bersih untuk pembeli."},
    {"name": "Audit & Alerts", "description": "Audit penuh & daftar alert."},
    {"name": "Dashboard", "description": "Data ringkasan untuk frontend."},
]

app = FastAPI(
    title="BuktiDaur API",
    version="1.0.0",
    description="Verification layer & matching rantai pasok limbah plastik (Track 3 - Digital Circular Economy).",
    openapi_tags=TAGS,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$" if CORS_ALLOW_LOCALHOST_REGEX else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(pymysql.err.OperationalError)
async def mysql_unavailable(request: Request, exc: pymysql.err.OperationalError):
    detail = "Database sementara tidak tersedia" if IS_PROD else f"Database MySQL error: {exc.args[-1]}"
    return JSONResponse(status_code=503, content={"detail": detail})


@app.get("/", tags=["Dashboard"], summary="Health check (API + koneksi MySQL)")
def health_check():
    info = {"status": "ok", "service": "BuktiDaur API", "docs": "/docs"}
    if not IS_PROD:
        info["database"] = {"host": DB_CONFIG["host"], "port": DB_CONFIG["port"], "name": DB_CONFIG["database"]}
    try:
        conn = connect()
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT VERSION() AS v")
                version = cur.fetchone()["v"]
                triggers = append_only_triggers_status(cur)
            if IS_PROD:
                info["database"] = {"connected": True}
            else:
                info["database"]["mysql_version"] = version
                info["database"]["append_only_triggers"] = triggers
                info["database"]["connected"] = True
        finally:
            conn.close()
    except pymysql.err.MySQLError as exc:
        info["status"] = "degraded"
        info["database"] = {"connected": False} if IS_PROD else {**info["database"], "connected": False, "error": str(exc)}
    return info


app.include_router(auth.router)
app.include_router(ledger.router)
app.include_router(audit.router)
app.include_router(merkle.router)
app.include_router(simulator.router)
app.include_router(matching.router)
app.include_router(dashboard.router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=API_HOST, port=API_PORT, reload=not IS_PROD)
