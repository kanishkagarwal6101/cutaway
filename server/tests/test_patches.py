from agent.patches import PatchError, validate_diff


def test_validate_diff_accepts_app_change() -> None:
    diff = """diff --git a/app/models.py b/app/models.py
--- a/app/models.py
+++ b/app/models.py
@@ -1,1 +1,1 @@
-old
+new
"""
    assert validate_diff(diff) == ["app/models.py"]


def test_validate_diff_rejects_tests() -> None:
    diff = """diff --git a/tests/test_health.py b/tests/test_health.py
--- a/tests/test_health.py
+++ b/tests/test_health.py
@@ -1,1 +1,1 @@
-a
+b
"""
    try:
        validate_diff(diff)
    except PatchError as exc:
        assert "tests" in str(exc)
    else:
        raise AssertionError("test patches must be rejected")


def test_validate_diff_rejects_env() -> None:
    diff = """diff --git a/.env b/.env
--- a/.env
+++ b/.env
@@ -1,1 +1,1 @@
-a
+b
"""
    try:
        validate_diff(diff)
    except PatchError as exc:
        assert "environment" in str(exc)
    else:
        raise AssertionError("env patches must be rejected")
