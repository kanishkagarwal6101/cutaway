from pathlib import Path

from faults.inject import inject_missing_index, inject_nplus1, restore_index, restore_nplus1


MODELS = '''class Claim(Base):
    __table_args__ = (
        Index("ix_claims_published_at", "published_at"),
        Index("ix_claims_player_id", "player_id"),
        Index("ix_claims_to_club_id", "to_club_id"),
    )
'''

API = '''def list_claims():
    claims = []
    for row in rows:
        claims.append(
            {
                "id": row.id,
                "source": row.source_name,
            }
        )
    return claims
'''


def test_missing_index_round_trip(tmp_path: Path) -> None:
    app = tmp_path / "app"
    app.mkdir()
    (app / "models.py").write_text(MODELS, encoding="utf-8")
    inject_missing_index(tmp_path)
    text = (app / "models.py").read_text(encoding="utf-8")
    assert "ix_claims_published_at" not in text
    restore_index(tmp_path)
    restored = (app / "models.py").read_text(encoding="utf-8")
    assert 'Index("ix_claims_published_at", "published_at")' in restored


def test_nplus1_round_trip(tmp_path: Path) -> None:
    app = tmp_path / "app"
    app.mkdir()
    (app / "api_read.py").write_text(API, encoding="utf-8")
    inject_nplus1(tmp_path)
    text = (app / "api_read.py").read_text(encoding="utf-8")
    assert "CUTAWAY_FAULT_NPLUS1" in text
    assert text.index("CUTAWAY_FAULT_NPLUS1") < text.index("return claims")
    restore_nplus1(tmp_path)
    restored = (app / "api_read.py").read_text(encoding="utf-8")
    assert "CUTAWAY_FAULT_NPLUS1" not in restored
