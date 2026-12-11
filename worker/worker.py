"""worker.py — takes jobs from the Redis queue and runs them.

Loop forever:
  1. wait for a job id in Redis          (BRPOP)
  2. claim it in Postgres                (queued -> running)
  3. run the quantum circuit             (circuits.run)
  4. save the result                     (running -> done / failed)
  5. publish progress events to Redis    (the API forwards them live to the browser)

Run more copies of this file = more jobs in parallel (horizontal scaling).
"""
import json
import os
import signal
import socket
import time

import psycopg
import redis
from psycopg.types.json import Json

import circuits

QUEUE_KEY = "qrun:jobs"            # same name the API pushes to
EVENTS_CHANNEL = "qrun:events"     # pub/sub channel for live updates
WORKER_ID = f"{socket.gethostname()}-{os.getpid()}"

r = redis.Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379"), decode_responses=True)
db = psycopg.connect(
    os.getenv("DATABASE_URL", "postgresql://qrun:qrun@localhost:55432/qrun"),
    autocommit=True,  # each UPDATE is saved immediately
)

running = True


def stop(*_):
    """Ctrl+C / shutdown: finish the current job, then exit (graceful shutdown)."""
    global running
    running = False
    print("stopping after current job...")


signal.signal(signal.SIGINT, stop)
signal.signal(signal.SIGTERM, stop)


def publish(job_id: str, workspace_id: int, kind: str, **data):
    """Send one live event. Fire-and-forget: if nobody listens, it's simply dropped.
    That's fine, because the real state is always saved in Postgres."""
    event = {"jobId": job_id, "workspaceId": workspace_id, "type": kind, **data}
    r.publish(EVENTS_CHANNEL, json.dumps(event))


def log(job_id: str, workspace_id: int, message: str):
    print(f"[{job_id[:8]}] {message}")
    publish(job_id, workspace_id, "log", message=message)


def claim(job_id: str):
    """queued -> running, in ONE atomic SQL statement.
    "AND status = 'queued'" means: if two workers somehow get the same id,
    only one UPDATE matches; the other gets nothing and skips it. No double runs."""
    return db.execute(
        """UPDATE jobs SET status = 'running', started_at = now()
           WHERE id = %s AND status = 'queued'
           RETURNING workspace_id, circuit, shots""",
        (job_id,),
    ).fetchone()


def process(job_id: str):
    row = claim(job_id)
    if row is None:
        print(f"[{job_id[:8]}] skipped (not queued anymore)")
        return
    workspace_id, circuit, shots = row
    publish(job_id, workspace_id, "status", status="running")

    try:
        log(job_id, workspace_id, f"picked up by worker {WORKER_ID}")
        log(job_id, workspace_id, f"building '{circuit}' circuit")
        time.sleep(0.7)  # demo only: slows things down so you can SEE live updates
        log(job_id, workspace_id, f"simulating {shots} shots...")
        start = time.perf_counter()
        counts = circuits.run(circuit, shots)
        ms = round((time.perf_counter() - start) * 1000)
        time.sleep(0.7)  # demo only
        log(job_id, workspace_id, f"done in {ms} ms: {counts}")

        db.execute(
            """UPDATE jobs SET status = 'done', result = %s, finished_at = now()
               WHERE id = %s""",
            (Json(counts), job_id),
        )
        publish(job_id, workspace_id, "status", status="done", result=counts)

    except Exception as e:  # one bad job must never kill the worker
        db.execute(
            """UPDATE jobs SET status = 'failed', error = %s, finished_at = now()
               WHERE id = %s""",
            (str(e), job_id),
        )
        log(job_id, workspace_id, f"failed: {e}")
        publish(job_id, workspace_id, "status", status="failed", error=str(e))


def main():
    print(f"worker {WORKER_ID} waiting for jobs on '{QUEUE_KEY}'...")
    while running:
        # BRPOP = "Blocking Right POP": wait up to 2s for a job, then loop again.
        # Waiting inside Redis is cheap — no busy polling of the database.
        try:
            item = r.brpop(QUEUE_KEY, timeout=2)
        except (redis.ConnectionError, redis.TimeoutError) as e:
            # Redis hiccup (restart, laptop sleep, network blip): wait and retry,
            # never crash. Jobs are safe: they stay in the queue / in Postgres.
            print(f"redis unavailable ({e.__class__.__name__}), retrying in 3s...")
            time.sleep(3)
            continue
        if item is None:
            continue
        _, job_id = item
        process(job_id)
    print("worker stopped")


if __name__ == "__main__":
    main()
