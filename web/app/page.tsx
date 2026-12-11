"use client";
// page.tsx: the whole app is one screen (fewer steps for the user).
// This file owns the STATE; the panels only display it.
//
// Data flow:
//   Run  -> POST /jobs (API)            -> job appears as "queued"
//   Live -> Socket.IO "job-event"       -> status + log lines update instantly
//   Done -> GET /jobs/:id               -> final result + timestamps from Postgres
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { Building2, CircleCheck, CircleAlert, Gauge, Layers, Percent, Timer } from "lucide-react";
import { API_URL, api, type CircuitName, type Job, type JobEvent } from "@/lib/api";
import { circuitInfo, runtimeMs } from "@/lib/circuits";
import { CountUp, Logo } from "@/components/visuals";
import { ThemeSwitch } from "@/components/theme-switch";
import { HistoryPanel, LivePanel, RunPanel, type LogLine } from "@/components/panels";

const WORKSPACES = [
  { id: "team-a", label: "Team A" },
  { id: "team-b", label: "Team B" },
];

type Toast = { id: number; msg: string; kind: "ok" | "er" };
const RANK = { queued: 0, running: 1, done: 2, failed: 2 } as const;

export default function Home() {
  const [ws, setWs] = useState("team-a");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<Record<string, LogLine[]>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [circuit, setCircuit] = useState<CircuitName>("bell"); // smart default: 1 click to a result
  const [shots, setShots] = useState(1000);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeId;

  const notify = useCallback((msg: string, kind: Toast["kind"] = "ok") => setToast({ id: Date.now(), msg, kind }), []);
  const addLog = useCallback((id: string, msg: string, kind?: LogLine["kind"]) => {
    setLogs((l) => ({ ...l, [id]: [...(l[id] ?? []), { t: Date.now(), msg, kind }] }));
  }, []);
  // Live events and HTTP replies can arrive in any order, so a status may only move FORWARD
  // (queued -> running -> done/failed). An older reply can never undo a newer event.
  const upsert = useCallback((job: Job) => {
    setJobs((list) => {
      const old = list.find((j) => j.id === job.id);
      if (!old) return [job, ...list];
      const merged = RANK[job.status] >= RANK[old.status] ? { ...old, ...job } : { ...job, ...old };
      return list.map((j) => (j.id === job.id ? merged : j));
    });
  }, []);

  // remember the last workspace
  useEffect(() => { const saved = localStorage.getItem("qrun:ws"); if (saved) setWs(saved); }, []);

  // 1) load history whenever the workspace changes
  useEffect(() => {
    localStorage.setItem("qrun:ws", ws);
    setLoading(true);
    setActiveId(null);
    api.list(ws)
      .then((list) => { setJobs(list); setActiveId(list[0]?.id ?? null); })
      .catch((e) => notify(`Could not load jobs: ${e.message}`, "er"))
      .finally(() => setLoading(false));
  }, [ws, notify]);

  // 2) live connection, one per workspace (the server puts us in our team's room only)
  useEffect(() => {
    const socket: Socket = io(API_URL, { auth: { workspace: ws } });
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("job-event", async (e: JobEvent) => {
      if (e.type === "log" && e.message) {
        addLog(e.jobId, e.message, e.message.startsWith("done") ? "ok" : undefined);
        return;
      }
      if (e.type !== "status" || !e.status) return;
      setJobs((list) => list.map((j) => (j.id === e.jobId && RANK[e.status!] >= RANK[j.status] ? { ...j, status: e.status!, result: e.result ?? j.result, error: e.error ?? j.error } : j)));
      if (e.status === "failed") addLog(e.jobId, `failed: ${e.error}`, "er");
      // fetch the saved row (Postgres = truth): picks up jobs from other tabs + timestamps
      const job = await api.get(ws, e.jobId).catch(() => null);
      if (job) upsert({ ...job, status: e.status });
      if (job && e.status === "done" && e.jobId === activeRef.current) {
        notify(`${circuitInfo(job.circuit).title} finished`);
      }
    });
    return () => { socket.close(); setConnected(false); };
  }, [ws, addLog, upsert, notify]);

  // 3) the ONE primary action
  const run = useCallback(async (c: CircuitName = circuit, s: number = shots) => {
    setSubmitting(true);
    try {
      const { position, ...job } = await api.create(ws, c, s);
      upsert(job);
      setActiveId(job.id);
      setFreshId(job.id);
      // the worker may already have logged before this reply arrived, so put this line FIRST
      setLogs((l) => ({ ...l, [job.id]: [{ t: Date.now(), msg: `job accepted by API (202), queued${position ? ` at position ${position}` : ""}` }, ...(l[job.id] ?? [])] }));
      document.getElementById("live-h")?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (e) {
      notify(`Could not submit: ${(e as Error).message}`, "er");
    } finally {
      setSubmitting(false);
    }
  }, [circuit, shots, ws, upsert, addLog, notify]);

  // keyboard shortcut: Ctrl/Cmd + Enter = Run
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run]);

  const stats = useMemo(() => {
    const done = jobs.filter((j) => j.status === "done");
    const finished = done.length + jobs.filter((j) => j.status === "failed").length;
    const times = done.map(runtimeMs).filter((x): x is number => x != null);
    return {
      total: jobs.length,
      success: finished ? (done.length / finished) * 100 : 0,
      avg: times.length ? times.reduce((a, b) => a + b, 0) / times.length / 1000 : 0,
      shots: done.reduce((a, j) => a + j.shots, 0),
    };
  }, [jobs]);

  const active = jobs.find((j) => j.id === activeId);

  return (
    <>
      <header className="bar">
        <div className="bar-in">
          <div className="brand"><Logo />QRun<small>Quantum job runner</small></div>
          <div className="row" style={{ gap: 12 }}>
            <span className={`conn ${connected ? "on" : ""}`} title={connected ? "Live updates connected" : "Live updates offline"}>
              <span className={`dot ${connected ? "live" : ""}`} /><span>{connected ? "Live" : "Offline"}</span>
            </span>
            <ThemeSwitch />
            <div className="seg" role="group" aria-label="Workspace">
              {WORKSPACES.map((w) => (
                <button key={w.id} aria-pressed={ws === w.id} onClick={() => setWs(w.id)}>
                  <Building2 size={13} />{w.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="wrap page">
        <div style={{ marginBottom: 24 }}>
          <p className="label" style={{ marginBottom: 8 }}>Workspace · {WORKSPACES.find((w) => w.id === ws)?.label}</p>
          <h1>Run quantum circuits</h1>
          <p className="mute" style={{ marginTop: 8, fontSize: 17, maxWidth: 620 }}>
            Pick a circuit, choose how many shots, press Run. A worker executes it on a quantum simulator and the result streams back live.
          </p>
        </div>

        <div className="stats" style={{ marginBottom: 20 }}>
          <Stat icon={<Layers size={14} />} k="Jobs" v={<CountUp value={stats.total} />} delay={0} />
          <Stat icon={<Percent size={14} />} k="Success rate" v={<><CountUp value={stats.success} /><small>%</small></>} delay={0.04} />
          <Stat icon={<Timer size={14} />} k="Avg run time" v={<><CountUp value={stats.avg} decimals={2} /><small>s</small></>} delay={0.08} />
          <Stat icon={<Gauge size={14} />} k="Shots executed" v={<CountUp value={stats.shots} />} delay={0.12} />
        </div>

        <div className="grid">
          <RunPanel circuit={circuit} setCircuit={setCircuit} shots={shots} setShots={setShots} onRun={() => run()} submitting={submitting} />
          <LivePanel job={active} logs={active ? logs[active.id] ?? [] : []} />
        </div>

        <div style={{ marginTop: 20 }}>
          <HistoryPanel jobs={jobs} loading={loading} activeId={activeId} freshId={freshId}
            onOpen={(id) => { setActiveId(id); requestAnimationFrame(() => document.getElementById("live-h")?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "start" })); }}
            onRerun={(j) => { setCircuit(j.circuit); setShots(j.shots); run(j.circuit, j.shots); }} />
        </div>
      </main>

      {toast && (
        <div className="toast" key={toast.id} role="status" onAnimationEnd={() => setToast(null)}>
          {toast.kind === "ok" ? <CircleCheck size={16} color="var(--ok)" /> : <CircleAlert size={16} color="var(--bad)" />}
          {toast.msg}
        </div>
      )}
    </>
  );
}

function Stat({ icon, k, v, delay }: { icon: React.ReactNode; k: string; v: React.ReactNode; delay: number }) {
  return (
    <div className="card stat" style={{ animationDelay: `${delay}s` }}>
      <div className="k">{icon}{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}
