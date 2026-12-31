from __future__ import annotations

from pathlib import Path

from faults.local_copy import COPY_ROOT

NPLUS1_MARK = "CUTAWAY_FAULT_NPLUS1"
INDEX_LINE = '        Index("ix_claims_published_at", "published_at"),\n'
NPLUS1_BLOCK = '''
    # CUTAWAY_FAULT_NPLUS1: one extra query per claim.
    for claim in claims:
        session.execute(
            text(
                "SELECT s.name FROM claims c "
                "JOIN articles a ON a.id = c.article_id "
                "JOIN sources s ON s.id = a.source_id "
                "WHERE c.id = :id"
            ),
            {"id": claim["id"]},
        ).first()

'''


def inject_missing_index(root: Path = COPY_ROOT) -> None:
    models = root / "app" / "models.py"
    text = models.read_text(encoding="utf-8")
    if INDEX_LINE not in text:
        raise RuntimeError("claims published_at index is already missing in the copy.")
    models.write_text(text.replace(INDEX_LINE, "", 1), encoding="utf-8")


def inject_nplus1(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    if NPLUS1_MARK in text:
        return
    anchor = "            }\n        )\n    return claims\n"
    if text.count(anchor) != 1:
        raise RuntimeError("Could not find a unique list_claims return site.")
    path.write_text(
        text.replace(anchor, "            }\n        )\n" + NPLUS1_BLOCK + "    return claims\n", 1),
        encoding="utf-8",
    )


def restore_index(root: Path = COPY_ROOT) -> None:
    models = root / "app" / "models.py"
    text = models.read_text(encoding="utf-8")
    if INDEX_LINE in text:
        return
    needle = '        Index("ix_claims_player_id", "player_id"),\n'
    if needle not in text:
        raise RuntimeError("Could not restore the published_at index declaration.")
    models.write_text(text.replace(needle, INDEX_LINE + needle, 1), encoding="utf-8")


def restore_nplus1(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    if NPLUS1_MARK not in text:
        return
    if NPLUS1_BLOCK not in text:
        raise RuntimeError("N+1 fault block does not match the expected injection.")
    path.write_text(text.replace(NPLUS1_BLOCK, "", 1), encoding="utf-8")


EMPTY_MARK = "CUTAWAY_FAULT_EMPTY"
SLOW_MARK = "CUTAWAY_FAULT_SLOW_EXTERNAL"
POOL_MARK = "CUTAWAY_FAULT_POOL"
EMPTY_OLD = '                "from_club": row.from_club_name,\n'
EMPTY_NEW = '                "from_club": row.from_club_name.upper(),  # CUTAWAY_FAULT_EMPTY\n'
SLOW_BLOCK = '''
    # CUTAWAY_FAULT_SLOW_EXTERNAL: outbound call with no timeout.
    import urllib.request
    urllib.request.urlopen("http://127.0.0.1:8010/slow")

'''
POOL_BLOCK = '''
    # CUTAWAY_FAULT_POOL: borrow a connection and never return it.
    from app.db import engine
    _CUTAWAY_HELD = getattr(list_claims, "_held", [])
    _CUTAWAY_HELD.append(engine.connect())
    list_claims._held = _CUTAWAY_HELD

'''


def inject_empty_value(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    if EMPTY_MARK in text:
        return
    if EMPTY_OLD not in text:
        raise RuntimeError("Could not find from_club assignment.")
    path.write_text(text.replace(EMPTY_OLD, EMPTY_NEW, 1), encoding="utf-8")


def restore_empty_value(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    path.write_text(text.replace(EMPTY_NEW, EMPTY_OLD, 1), encoding="utf-8")


def inject_slow_external(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    if SLOW_MARK in text:
        return
    anchor = "            }\n        )\n    return claims\n"
    if text.count(anchor) != 1:
        raise RuntimeError("Could not find a unique list_claims return site.")
    path.write_text(
        text.replace(anchor, "            }\n        )\n" + SLOW_BLOCK + "    return claims\n", 1),
        encoding="utf-8",
    )


def restore_slow_external(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    path.write_text(text.replace(SLOW_BLOCK, "", 1), encoding="utf-8")


def inject_pool(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    if POOL_MARK in text:
        return
    anchor = "            }\n        )\n    return claims\n"
    if text.count(anchor) != 1:
        raise RuntimeError("Could not find a unique list_claims return site.")
    path.write_text(
        text.replace(anchor, "            }\n        )\n" + POOL_BLOCK + "    return claims\n", 1),
        encoding="utf-8",
    )


def restore_pool(root: Path = COPY_ROOT) -> None:
    path = root / "app" / "api_read.py"
    text = path.read_text(encoding="utf-8")
    path.write_text(text.replace(POOL_BLOCK, "", 1), encoding="utf-8")

