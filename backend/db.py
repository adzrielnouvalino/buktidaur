"""Koneksi MySQL (pymysql) + utilitas eksekusi database/schema.sql."""
from urllib.parse import unquote, urlparse

import pymysql
from pymysql.cursors import DictCursor

from config import DATABASE_URL, DB_CONNECT_TIMEOUT, SCHEMA_PATH


def parse_database_url(url: str) -> dict:
    """Mendukung format `mysql+pymysql://user:pass@host:port/dbname`."""
    u = urlparse(url)
    if not u.scheme.startswith("mysql"):
        raise RuntimeError(f"DATABASE_URL harus MySQL (mysql+pymysql://...), didapat: {u.scheme}")
    return {
        "host": u.hostname or "localhost",
        "port": u.port or 3306,
        "user": unquote(u.username or "root"),
        "password": unquote(u.password or ""),
        "database": (u.path or "/").lstrip("/") or "buktidaur",
    }


DB_CONFIG = parse_database_url(DATABASE_URL)


def connect(with_database: bool = True) -> pymysql.connections.Connection:
    cfg = dict(DB_CONFIG)
    if not with_database:
        cfg.pop("database")
    return pymysql.connect(
        **cfg,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=False,
        connect_timeout=DB_CONNECT_TIMEOUT,
        # READ COMMITTED: setiap SELECT melihat data commit terbaru (penting untuk prev_hash ledger).
        init_command="SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED",
    )


def get_db():
    """Dependency FastAPI: satu koneksi per request, rollback otomatis jika error."""
    conn = connect()
    try:
        yield conn
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def split_sql_script(script: str) -> list[str]:
    """Memecah skrip SQL (mendukung `DELIMITER` ala MySQL Workbench) menjadi statement."""
    statements: list[str] = []
    buf: list[str] = []
    delimiter = ";"
    for line in script.splitlines():
        stripped = line.strip()
        if stripped.upper().startswith("DELIMITER "):
            delimiter = stripped.split(None, 1)[1]
            continue
        if not buf and (not stripped or stripped.startswith("--") or stripped.startswith("#")):
            continue
        buf.append(line)
        if stripped.endswith(delimiter):
            stmt = "\n".join(buf).rstrip()[: -len(delimiter)].strip()
            if stmt:
                statements.append(stmt)
            buf = []
    tail = "\n".join(buf).strip()
    if tail:
        statements.append(tail)
    return statements


TRIGGER_NAMES = ("trg_ledger_events_no_update", "trg_ledger_events_no_delete")


def apply_schema(conn, schema_path=SCHEMA_PATH) -> dict:
    """Menjalankan schema.sql pada database dari DATABASE_URL (CREATE DATABASE/USE dilewati).

    Jika user aplikasi tidak boleh membuat trigger (error 1419: binary logging aktif tanpa SUPER),
    tabel tetap dibuat dan peringatan dikembalikan agar trigger dibuat oleh root.
    """
    script = open(schema_path, encoding="utf-8").read()
    executed, warnings = 0, []
    with conn.cursor() as cur:
        for stmt in split_sql_script(script):
            head = stmt.lstrip().upper()
            if head.startswith("CREATE DATABASE") or head.startswith("USE "):
                continue
            try:
                cur.execute(stmt)
                executed += 1
            except pymysql.err.OperationalError as exc:
                if head.startswith("CREATE TRIGGER") and exc.args[0] in (1419, 1142, 1227):
                    warnings.append(f"Trigger gagal dibuat ({exc.args[0]}): {exc.args[1]}")
                    continue
                raise
    conn.commit()
    return {"executed": executed, "warnings": warnings}


def append_only_triggers_status(cur) -> dict:
    """Cek apakah trigger anti-UPDATE/anti-DELETE ledger_events terpasang (F1)."""
    cur.execute(
        "SELECT TRIGGER_NAME FROM information_schema.TRIGGERS "
        "WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE = 'ledger_events'"
    )
    found = {r["TRIGGER_NAME"] for r in cur.fetchall()}
    status = {name: name in found for name in TRIGGER_NAMES}
    return {"installed": all(status.values()), "triggers": status}


def drop_all_tables(conn) -> None:
    """Reset total (trigger ikut terhapus bersama tabel ledger_events)."""
    with conn.cursor() as cur:
        cur.execute("SET FOREIGN_KEY_CHECKS = 0")
        for table in ("alerts", "ledger_events", "batches", "regional_baselines", "parties"):
            cur.execute(f"DROP TABLE IF EXISTS {table}")
        cur.execute("SET FOREIGN_KEY_CHECKS = 1")
    conn.commit()
