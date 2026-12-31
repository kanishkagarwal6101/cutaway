# Cutaway tracer

Install into the target app:

```sh
/path/to/target/.venv/bin/pip install -e /path/to/cutaway/tracer
```

`@traced("app/main.py::ask")` starts a span and attaches the graph node id. Finished spans go to `http://127.0.0.1:8002/ingest/spans`. If Cutaway is down, they are dropped.
