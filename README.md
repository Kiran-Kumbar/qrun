# QRun: a quantum job runner

Submit a quantum circuit, watch it run live, see the result.
A small full-stack system that shows how a quantum cloud platform runs jobs:
an API takes the job, a queue holds it, a worker runs it on a quantum simulator,
and the status streams back to the browser in real time.

**Stack:** Next.js · NestJS · PostgreSQL · Redis · Socket.IO · Python · Qiskit

## How it works

```
 Browser (Next.js) ──HTTP──> API (NestJS) ──LPUSH──> Redis queue ──BRPOP──> Worker (Python + Qiskit)
       ^                         │                                               │
       │                         └──── job row ────> PostgreSQL <──── result ────┘
       │                                                                         │
       └──── Socket.IO "job-event" <── API gateway <── Redis pub/sub <───────────┘
```

1. The browser sends `POST /jobs` with a circuit and a number of shots.
2. The API checks the workspace, validates the input, saves the job as `queued`, pushes its id to Redis and answers `202 Accepted`.
3. A worker pops the id, claims the job atomically and runs the circuit on a simulator.
4. Every log line and status change is published to Redis and forwarded by Socket.IO to that workspace only.
5. The result is written to PostgreSQL before the `done` event is sent, so a page refresh always shows the truth.

## Design decisions

- **Queue, not a direct call.** The API never runs quantum code, so it stays fast under load. To go faster, start more workers.
- **Atomic claim.** `UPDATE jobs SET status='running' WHERE id=$1 AND status='queued' RETURNING ...` means two workers can never run the same job.
- **PostgreSQL is the source of truth, Redis is the messenger.** Live events are nice to have; the database is always right.
- **Workspace isolation.** Every query is filtered by `workspace_id`, and every socket joins only its workspace room.
- **Status only moves forward** (`queued → running → done/failed`), so a late HTTP reply cannot overwrite a newer live update.
- **Resilient worker.** If Redis stops answering, the worker retries instead of crashing. No job is lost.

## Circuits

| Circuit | Qubits | Gates | Expected result |
|---|---|---|---|
| Quantum coin | 1 | H | about 50% `0`, 50% `1` |
| Bell pair | 2 | H, CNOT | only `00` and `11` (entanglement) |
| GHZ state | 3 | H, CNOT, CNOT | only `000` and `111` |

## Run it locally

Needs Docker, Node.js 22+ and Python 3.12.

```bash
# 1. PostgreSQL (port 55432) and Redis (port 6379)
docker compose up -d

# 2. API on http://localhost:4100
cd api && npm install && npm run build && node dist/main.js

# 3. Worker (new terminal)
cd worker && python -m venv .venv
.venv/Scripts/pip install -r requirements.txt      # macOS/Linux: .venv/bin/pip
.venv/Scripts/python worker.py                       # macOS/Linux: .venv/bin/python

# 4. Web UI on http://localhost:3000 (new terminal)
cd web && npm install && npm run dev
```

Two demo workspaces exist: `team-a` and `team-b`. Switch between them in the top bar.

### API

All routes need the header `x-workspace: team-a` (or `team-b`).

| Method | Route | What it does |
|---|---|---|
| `POST` | `/jobs` | `{ "circuit": "bell", "shots": 1000 }` → `202` with the job and its queue position |
| `GET` | `/jobs` | Latest 50 jobs of the workspace |
| `GET` | `/jobs/:id` | One job with its result |
| `GET` | `/health` | Liveness check |

### End-to-end test

With everything running:

```bash
cd api && node scripts/live-test.js
```

It submits a job as `team-a`, checks that `team-a` receives every live event up to `done`,
that `team-b` receives none, and that an unknown workspace is disconnected.

## Project layout

```
api/      NestJS API: guard, validation, jobs, Socket.IO gateway
worker/   Python worker and the Qiskit circuits
web/      Next.js UI (light, dark and auto theme)
db/       Database schema
```
