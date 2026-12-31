# Cutaway server

Python 3.12 analyzer, trace backend, and agent.

Analyse a target repo:

```sh
cd server
../.venv/bin/python -m analyzer /path/to/your/python/repo -o ../web/public/graph.json
../.venv/bin/pytest
```

The analyzer takes a repo path. Gazette was the first target, not a hard-coded one.

The Gazette hand-check is in `evals/analyzer.md`.

Cutaway backend:

```sh
../.venv/bin/uvicorn app:app --host 127.0.0.1 --port 8002
```

`POST /ingest/spans` receives finished spans. The backend groups them by trace, fills in self time, and streams finished requests on `WS /live`. Completed traces with graph nodes are saved to `recordings/latest.json`. `POST /replay` plays that file back.

Self-time is hand-written in `traces/self_time.py`.
