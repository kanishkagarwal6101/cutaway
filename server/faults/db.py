from __future__ import annotations

import subprocess

LIVE_DB = "gazette"
FAULT_DB = "gazette_faults"
CONTAINER = "gazette-db-1"
INDEX_NAME = "ix_claims_published_at"


def _psql(database: str, sql: str) -> str:
    result = subprocess.run(
        [
            "docker",
            "exec",
            CONTAINER,
            "psql",
            "-U",
            "gazette",
            "-d",
            database,
            "-v",
            "ON_ERROR_STOP=1",
            "-tAc",
            sql,
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return result.stdout.strip()


def clone_fault_database() -> None:
    exists = _psql("postgres", f"SELECT 1 FROM pg_database WHERE datname = '{FAULT_DB}'")
    if exists == "1":
        _psql("postgres", f"DROP DATABASE {FAULT_DB} WITH (FORCE)")
    _psql("postgres", f"CREATE DATABASE {FAULT_DB}")
    dump = subprocess.run(
        ["docker", "exec", CONTAINER, "pg_dump", "-U", "gazette", LIVE_DB],
        check=True,
        capture_output=True,
    )
    restore = subprocess.run(
        [
            "docker",
            "exec",
            "-i",
            CONTAINER,
            "psql",
            "-U",
            "gazette",
            "-d",
            FAULT_DB,
            "-v",
            "ON_ERROR_STOP=1",
        ],
        input=dump.stdout,
        check=True,
        capture_output=True,
    )
    if restore.returncode != 0:
        raise RuntimeError(restore.stderr.decode("utf-8", "replace"))


def drop_published_at_index() -> None:
    _psql(FAULT_DB, f"DROP INDEX IF EXISTS {INDEX_NAME}")


def create_published_at_index() -> None:
    _psql(
        FAULT_DB,
        f"CREATE INDEX IF NOT EXISTS {INDEX_NAME} ON claims (published_at)",
    )


def published_at_index_present() -> bool:
    found = _psql(
        FAULT_DB,
        f"SELECT 1 FROM pg_indexes WHERE tablename = 'claims' AND indexname = '{INDEX_NAME}'",
    )
    return found == "1"


def inflate_claims(target_rows: int = 80_000) -> int:
    current = int(_psql(FAULT_DB, "SELECT count(*) FROM claims"))
    if current >= target_rows:
        return current
    _psql(
        FAULT_DB,
        f"""
        INSERT INTO claims (
            article_id, player_id, from_club_id, to_club_id, player_name,
            from_club_name, to_club_name, fee_text, fee_eur, stage, claim_text,
            journalist_name, published_at, extraction_model, extraction_version
        )
        SELECT
            article_id, player_id, from_club_id, to_club_id,
            player_name || ' #' || g.n,
            from_club_name, to_club_name, fee_text, fee_eur, stage, claim_text,
            journalist_name,
            TIMESTAMPTZ '2027-06-01 00:00:00+00',
            extraction_model, extraction_version
        FROM claims
        CROSS JOIN generate_series(1, {max(1, (target_rows // max(current, 1)))}) AS g(n)
        WHERE claims.published_at < TIMESTAMPTZ '2027-01-01 00:00:00+00'
        """,
    )
    return int(_psql(FAULT_DB, "SELECT count(*) FROM claims"))


def analyze_claims() -> None:
    _psql(FAULT_DB, "ANALYZE claims")


def live_index_present() -> bool:
    found = _psql(
        LIVE_DB,
        f"SELECT 1 FROM pg_indexes WHERE tablename = 'claims' AND indexname = '{INDEX_NAME}'",
    )
    return found == "1"


def fault_database_url() -> str:
    return f"postgresql+psycopg://gazette:gazette@localhost:5433/{FAULT_DB}"
