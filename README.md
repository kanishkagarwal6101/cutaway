<img src="web/public/logo.svg" alt="" width="72" height="72">

# Cutaway

Cutaway turns a running Python codebase into a 3D scene. Folders and files sit in space as blocks. Live requests move through them. You can open a file, see which functions are slow, and ask an agent to investigate.

Mouse controls always work. A webcam is optional.

## Why I built this

I wanted to scratch the Iron Man itch: look at a system in the air, pull it apart, and see what is happening inside. Playing with the blocks using my hands feels quite fun. The rest of the project is there so that play still helps someone understand or fix the code.

## What it does

- Draws a Python repo as folders, then files, then functions
- Lights up dependents by distance when you pick a block
- Streams real requests from an instrumented app, coloured by that function's own recent speed
- Lets an agent search the graph, read source, and propose a fix
- Applies a proposed fix only after you approve it, and only in a separate git worktree

The first target used for the measurements below is Gazette, a FastAPI app. The analyzer is not hard-coded to Gazette. Gaffer was used as a second repo.

## Controls

**Mouse**

- Drag the background or use the arrow keys to spin the carousel
- Click a folder to bring it to the centre
- Double-click a folder to open it
- Drag a file, or double-click it to see its functions
- Scroll to zoom
- Close the current level with Escape, a click on empty space, or the close button

**Hands**

- Point to highlight
- Pinch a file to grab it
- Pinch empty space to spin
- Pull a block apart with two hands to open it
- Spread two pinches on empty space to zoom

Webcam frames stay in the browser.

## Architecture

```
 target repo ──> analyzer (ast) ──> graph.json ──┐
                                                 v
 running app ──> OpenTelemetry spans ──> Cutaway backend ──WebSocket──> 3D frontend
                                                 ^                           ^
                                                 |                           |
                              agent (tools, sandbox, tests)        webcam ──> hand tracking
                                                                   (stays in the browser)
```

| Layer | Choice |
|---|---|
| Frontend | React, TypeScript, Vite |
| 3D | Three.js through React Three Fiber and drei |
| Hand tracking | MediaPipe Hand Landmarker, running in the browser |
| Backend | Python 3.12, FastAPI, WebSockets |
| Code analysis | Python `ast` |
| Tracing | OpenTelemetry |
| Agent | LangGraph and LiteLLM |
| Sandbox | Docker, plus a git worktree for each fix |

## Requirements

- Python 3.12
- Node.js and npm
- Docker, if you want the agent to run tests
- A Python repo to analyse

## Setup

```sh
git clone <this-repo-url>
cd cutaway

python3.12 -m venv .venv
.venv/bin/pip install fastapi uvicorn websockets pytest \
  opentelemetry-api opentelemetry-sdk \
  opentelemetry-instrumentation-fastapi \
  opentelemetry-instrumentation-sqlalchemy \
  langgraph litellm
.venv/bin/pip install -e ./tracer

cd web
npm install
cd ..
```

Analyse a Python repo and write the graph the UI reads:

```sh
cd server
../.venv/bin/python -m analyzer /path/to/your/python/repo -o ../web/public/graph.json
```

Start Cutaway:

```sh
# backend
cd server
../.venv/bin/uvicorn app:app --host 127.0.0.1 --port 8002

# frontend, in another terminal
cd web
npm run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

## Live requests

Install the tracer into the target app:

```sh
/path/to/target/.venv/bin/pip install -e /path/to/cutaway/tracer
```

Mark the functions you want on the graph with `@traced("app/main.py::handler")`. Finished spans go to `http://127.0.0.1:8002/ingest/spans`. If Cutaway is down, the target app drops them and keeps running.

A moving dot is one request. Green is normal for that block. Amber and red mean slower than that block's own recent speed. Speed stays unmarked until a function has 20 samples.

## Agent

The agent needs a model key in the Cutaway backend environment. Supported names: `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `LITELLM_API_KEY`, or `AZURE_API_KEY`.

With only `OPENROUTER_API_KEY`, the default model is `openrouter/openai/gpt-4o-mini`. Override with `CUTAWAY_MODEL`.

Each investigation is capped at 12 tool steps, 10 model calls, 80,000 tokens, and 800 output tokens per call. Without a key, Investigate says the key is missing and does not invent an answer.

A proposed patch is applied only after approval, and only under `.local/worktrees`. Tests run in Docker with no network, a time limit, and a memory limit. The target working copy is not edited.

## Measured results

Only numbers from actual runs are listed here.

### Local repairs

These runs used a stored repair patch on a local Gazette copy, then approval, Docker tests, and replay. They are not agent-answer scores.

Missing index, fault database inflated to 501760 claim rows, replay `GET /claims`:

- Before: claims query 45.301 ms, sequential scan on `claims`, `ix_claims_published_at` unused
- After: claims query 8.102 ms, index scan using `ix_claims_published_at`
- Docker tests: 95 passed, 16 skipped
- Gazette working copy unchanged; live `gazette` database still had the index

N+1 queries, replay `GET /claims`:

- Before: 1379 queries, median HTTP 293.58 ms over 3 requests
- After three separate replays: 3 queries; HTTP 84.78 ms, 61.18 ms, 59.72 ms
- Docker tests: 95 passed, 16 skipped
- Gazette working copy unchanged

Details: `evals/week5_last_run.json`.

### Restart baseline

Restart was the only fix. Agent fix rates were not measured.

- Unhandled empty `from_club_name`: `GET /claims` returned 500 before restart and 500 after restart
- Slow external call with no timeout: 1332.91 ms before restart, 1324.35 ms after restart
- Connections not returned to the pool: first 14 requests succeeded, later requests timed out; after restart the first 14 succeeded again and later requests timed out again

Details: `evals/week6_restart_baseline.json`.

### Agent answers eval

One run on `openrouter/openai/gpt-4o-mini`:

- Accuracy: 23/25
- Unsupported claims: 0
- Tokens: 78406

Details: `evals/agent_answers_last_run.json`.

### Not measured

- Usefulness test: setup is in `evals/usefulness.md`; no participant times
- Public demo URL: the static build is `web/dist`; no host was provided
- Demo video: not recorded

## Static demo build

The hosted version is meant to run from a saved recording, with live ingestion, the agent, and the sandbox switched off.

```sh
cd server
../.venv/bin/python prepare_demo.py
cd ../web
npm run build
```

That produces `web/dist`. Serving it still needs a host. Webcam access needs HTTPS.

## Repo layout

```
cutaway/
  web/            React app: scene, hands, panels
  server/         analyzer, traces, agent, fault replay
  tracer/         package installed in the target app
  evals/          measured runs and eval scripts
  recordings/     saved traces
```

## Tests

```sh
cd server
../.venv/bin/pytest

cd ../web
npm test
```
