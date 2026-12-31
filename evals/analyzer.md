# Analyzer eval

Hand-check of Gazette import edges from `web/public/graph.json`.

Date: 29 December 2026  
Target: `/Volumes/BatArchive/personal code/Gazette`  
Graph: 96 files, 203 import edges, 0 parse errors  
Sample seed: `20261229`

## Method

**Precision.** Drew 50 edges from the 203 reported import edges. For each edge, opened the source file and checked that it imports the target module, either directly or as a child of a package (`from app.collectors import guardian`).

**Recall.** Drew 50 Gazette files and listed every Gazette import in each file, including the nested imports in `app/collectors/guardian.py`. Compared that list with the analyzer edges. Also checked a separate sample of 50 gold edges built by reading those imports.

Gazette currently has no relative imports. Its package `__init__.py` files are docstrings or empty, so this sample does not exercise re-exports. Those cases are covered by `server/tests/test_analyzer.py`, not by this Gazette check.

This is a small sample. Report it as one.

## Results

| Check | Result |
|---|---|
| Precision, 50 reported edges | 50 / 50 = 1.00 |
| Recall, 50 gold edges | 50 / 50 = 1.00 |
| Recall, 50 files | every Gazette import in the sample was present |

No false edge and no missed edge turned up in the samples.

## Precision sample

| # | From | To | Verdict |
|---|---|---|---|
| 1 | tests/test_guardian_collector.py | app/collectors/guardian.py | correct |
| 2 | tests/test_evals.py | app/synthesis/brief.py | correct |
| 3 | app/evals/retrieval.py | app/retrieval/claims.py | correct |
| 4 | app/journalists/load.py | app/models.py | correct |
| 5 | app/evals/__main__.py | app/evals/run.py | correct |
| 6 | tests/test_synthesis.py | app/synthesis/brief.py | correct |
| 7 | app/retrieval/chunks.py | app/retrieval/claims.py | correct |
| 8 | app/evals/__main__.py | app/config.py | correct |
| 9 | tests/test_synthesis.py | app/synthesis/probability.py | correct |
| 10 | tests/test_entities.py | app/entities/match.py | correct |
| 11 | app/synthesis/probability.py | app/reliability/beta.py | correct |
| 12 | app/collectors/rss.py | app/collectors/common.py | correct |
| 13 | tests/test_leakage.py | app/models.py | correct |
| 14 | app/backtest/__main__.py | app/backtest/score.py | correct |
| 15 | app/synthesis/brief.py | app/retrieval/claims.py | correct |
| 16 | app/retrieval/claims.py | app/index/vector.py | correct |
| 17 | app/evals/__main__.py | app/models.py | correct |
| 18 | app/synthesis/rerank.py | app/synthesis/probability.py | correct |
| 19 | app/backtest/replay.py | app/retrieval/as_of.py | correct |
| 20 | tests/test_extraction.py | app/extraction/extract.py | correct |
| 21 | app/chunk/__main__.py | app/chunk/run.py | correct |
| 22 | tests/test_chunk.py | app/retrieval/chunks.py | correct |
| 23 | app/main.py | app/db.py | correct |
| 24 | app/retrieval/__main__.py | app/config.py | correct |
| 25 | tests/test_leakage.py | app/retrieval/as_of.py | correct |
| 26 | app/evals/__main__.py | app/db.py | correct |
| 27 | tests/test_index.py | app/db.py | correct |
| 28 | app/main.py | app/synthesis/brief.py | correct |
| 29 | app/reliability/__main__.py | app/models.py | correct |
| 30 | app/extraction/__main__.py | app/config.py | correct |
| 31 | app/synthesis/brief.py | app/synthesis/rerank.py | correct |
| 32 | app/synthesis/rerank.py | app/reliability/beta.py | correct |
| 33 | app/collectors/__main__.py | app/db.py | correct |
| 34 | tests/test_evals.py | app/synthesis/abstain.py | correct |
| 35 | tests/test_leakage.py | app/db.py | correct |
| 36 | app/journalists/__main__.py | app/journalists/load.py | correct |
| 37 | tests/test_chunk.py | app/models.py | correct |
| 38 | app/retrieval/__main__.py | app/retrieval/chunks.py | correct |
| 39 | app/outcomes/__main__.py | app/outcomes/wikipedia.py | correct |
| 40 | app/synthesis/brief.py | app/synthesis/abstain.py | correct |
| 41 | app/resolve/__main__.py | app/resolve/claims.py | correct |
| 42 | app/chunk/__main__.py | app/db.py | correct |
| 43 | app/synthesis/llm.py | app/synthesis/brief.py | correct |
| 44 | app/resolve/claims.py | app/models.py | correct |
| 45 | tests/test_evals.py | app/evals/faithfulness.py | correct |
| 46 | app/evals/faithfulness.py | app/synthesis/brief.py | correct |
| 47 | tests/test_backtest.py | app/backtest/replay.py | correct |
| 48 | app/extraction/__main__.py | app/extraction/score.py | correct |
| 49 | app/collectors/guardian.py | app/db.py | correct |
| 50 | tests/test_health.py | app/main.py | correct |
