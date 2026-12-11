"use client";
// panels.tsx: the three main sections of the screen.
//   RunPanel     -> choose circuit + shots, press Run   (the ONE primary action)
//   LivePanel    -> watch the selected job live: steps, circuit, logs, result
//   HistoryPanel -> every past job of this workspace, click to open, one-click re-run
import { useEffect, useRef, useState } from "react";
import {
  Activity, ChartColumn, CircleAlert, CircleCheck, Clock, Coins, Cpu, Gauge, History,
  Link2, LoaderCircle, Play, RotateCcw, Share2, Terminal, Timer, Atom,
} from "lucide-react";
import type { CircuitName, Job, JobStatus } from "@/lib/api";
import { CIRCUITS, circuitInfo, fmtMs, insight, runtimeMs, timeAgo, allStates, total } from "@/lib/circuits";
import { CircuitDiagram, Histogram, StatusSteps } from "./visuals";

export const CIRCUIT_ICON: Record<CircuitName, typeof Coins> = { coin: Coins, bell: Link2, ghz: Share2 };
export const SHOT_PRESETS = [100, 1000, 5000, 10000];

export interface LogLine { t: number; msg: string; kind?: "ok" | "er" }

const STATUS_LABEL: Record<JobStatus, string> = { queued: "Queued", running: "Running", done: "Done", failed: "Failed" };
export function StatusPill({ status }: { status: JobStatus }) {
  return (
    <span className={`pill ${status}`}>
      {status === "running" ? <LoaderCircle size={12} className="spin" strokeWidth={2.6} /> : <span className={`dot ${status === "queued" ? "live" : ""}`} />}
      {STATUS_LABEL[status]}
    </span>
  );
}

/* ================= Run panel ================= */
export function RunPanel(props: {
  circuit: CircuitName; setCircuit: (c: CircuitName) => void;
  shots: number; setShots: (n: number) => void;
  onRun: () => void; submitting: boolean;
}) {
  const { circuit, setCircuit, shots, setShots, onRun, submitting } = props;
  return (
    <section className="card" aria-labelledby="run-h">
      <div className="card-head">
        <h2 id="run-h"><Atom size={18} />New job</h2>
      </div>

      <div className="label"><span className="step">1</span>Circuit</div>
      <div className="options" role="radiogroup" aria-label="Circuit">
        {CIRCUITS.map((c) => {
          const Icon = CIRCUIT_ICON[c.name];
          return (
            <button key={c.name} role="radio" aria-checked={circuit === c.name} className="opt" onClick={() => setCircuit(c.name)}>
              <span className="ic"><Icon size={18} /></span>
              <span>
                <span className="t">{c.title}<span className="q">{c.qubits} qubit{c.qubits > 1 ? "s" : ""}</span></span>
                <span className="s" style={{ display: "block" }}>{c.summary}</span>
              </span>
              <span className="mini"><CircuitDiagram info={c} mini /></span>
            </button>
          );
        })}
      </div>

      <div className="label" style={{ marginTop: 20 }}><span className="step">2</span>Shots</div>
      <div className="seg seg-full" role="group" aria-label="Shots">
        {SHOT_PRESETS.map((n) => (
          <button key={n} aria-pressed={shots === n} onClick={() => setShots(n)} className="num">{n.toLocaleString()}</button>
        ))}
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>A shot is one run of the circuit. More shots give a more accurate picture.</p>

      <div className="summary">
        <span className="num">{circuitInfo(circuit).title} · {shots.toLocaleString()} shots</span>
        <span className="faint hide-sm">Ctrl + Enter</span>
      </div>
      <button className="btn btn-primary btn-lg" style={{ width: "100%", marginTop: 12 }} onClick={onRun} disabled={submitting}>
        {submitting ? <LoaderCircle size={18} className="spin" /> : <Play size={17} className="go" fill="currentColor" />}
        {submitting ? "Submitting" : "Run circuit"}
      </button>
    </section>
  );
}

/* ================= Live panel ================= */
export function LivePanel({ job, logs }: { job: Job | undefined; logs: LogLine[] }) {
  const consoleRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    consoleRef.current?.scrollTo({ top: consoleRef.current.scrollHeight, behavior: "smooth" });
  }, [logs.length]);

  if (!job) {
    return (
      <section className="card" aria-labelledby="live-h">
        <div className="card-head"><h2 id="live-h"><Activity size={18} />Live run</h2></div>
        <div className="empty">
          <div className="orbit"><IdleOrbit /></div>
          <h3>Nothing running yet</h3>
          <p>Choose a circuit and press Run. You will see every step here, live, as the worker executes it.</p>
        </div>
      </section>
    );
  }

  const info = circuitInfo(job.circuit);
  const Icon = CIRCUIT_ICON[job.circuit];
  const sim = logs.map((l) => /done in (\d+) ms/.exec(l.msg)?.[1]).find(Boolean);
  const worker = logs.map((l) => /picked up by worker (\S+)/.exec(l.msg)?.[1]).find(Boolean);
  const endToEnd = job.finished_at ? new Date(job.finished_at).getTime() - new Date(job.created_at).getTime() : null;
  const active = job.status === "queued" || job.status === "running";

  return (
    <section className="card" aria-labelledby="live-h" aria-live="polite" key={job.id}>
      <div className="card-head">
        <h2 id="live-h"><Icon size={18} />{info.title}<span className="mono faint" style={{ fontWeight: 500 }}>#{job.id.slice(0, 8)}</span></h2>
        <StatusPill status={job.status} />
      </div>

      <StatusSteps status={job.status} />

      <div className="diagram"><CircuitDiagram info={info} running={job.status === "running"} /></div>

      <div className="label"><Terminal size={13} />Worker log</div>
      <div className="console" ref={consoleRef}>
        {logs.length === 0 && <div className="ln"><span className="ts">--:--:--</span><span>{job.status === "done" ? "Log is only kept for live runs. Result loaded from database." : "Waiting for worker"}</span></div>}
        {logs.map((l, i) => (
          <div className="ln" key={i}>
            <span className="ts">{new Date(l.t).toLocaleTimeString([], { hour12: false })}</span>
            <span className={l.kind}>{l.msg}</span>
          </div>
        ))}
        {active && <div className="ln"><span className="ts">&nbsp;</span><span className="cur" /></div>}
      </div>

      <div className="label"><ChartColumn size={13} />Result</div>
      {job.status === "done" && job.result ? (
        <ResultView job={job} />
      ) : job.status === "failed" ? (
        <div className="insight err"><CircleAlert size={18} /><div><b>Job failed</b><p>{job.error ?? "Unknown error"}</p></div></div>
      ) : (
        <ResultSkeleton qubits={info.qubits} />
      )}

      <div className="meta">
        <div><div className="k"><Gauge size={13} />Shots</div><div className="v">{job.shots.toLocaleString()}</div></div>
        <div><div className="k"><Cpu size={13} />Simulation</div><div className="v">{sim ? `${sim} ms` : "—"}</div></div>
        <div><div className="k"><Timer size={13} />End to end</div><div className="v">{fmtMs(endToEnd)}</div></div>
      </div>
      {worker && <p className="faint" style={{ fontSize: 12.5, marginTop: 12 }}>Executed by worker <span className="mono">{worker}</span></p>}
    </section>
  );
}

function ResultView({ job }: { job: Job }) {
  const info = circuitInfo(job.circuit);
  const i = insight(job.circuit, job.result!);
  return (
    <>
      <Histogram qubits={info.qubits} counts={job.result!} />
      <div className="insight">
        <CircleCheck size={18} />
        <div><b>{i.headline}</b><p>{i.detail}</p></div>
      </div>
    </>
  );
}

function ResultSkeleton({ qubits }: { qubits: number }) {
  return (
    <div className="hist" aria-hidden>
      {allStates(qubits).map((s, i) => (
        <div key={s} className="bar-col"><div className="skel" style={{ width: "100%", maxWidth: 64, height: `${30 + ((i * 37) % 50)}%` }} /></div>
      ))}
    </div>
  );
}

function IdleOrbit() {
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden>
      <circle cx="48" cy="48" r="30" fill="none" stroke="var(--line-strong)" strokeDasharray="3 5" />
      <g style={{ transformOrigin: "48px 48px", animation: "orbit 6s linear infinite" }}>
        <ellipse cx="48" cy="48" rx="40" ry="14" fill="none" stroke="var(--accent)" strokeOpacity=".5" strokeWidth="1.5" />
        <circle cx="88" cy="48" r="4.5" fill="var(--accent)" />
      </g>
      <g style={{ transformOrigin: "48px 48px", animation: "orbit 9s linear infinite reverse" }}>
        <ellipse cx="48" cy="48" rx="40" ry="14" fill="none" stroke="var(--qubit)" strokeOpacity=".45" strokeWidth="1.5" transform="rotate(60 48 48)" />
        <circle cx="68" cy="82.6" r="3.5" fill="var(--qubit)" />
      </g>
      <circle cx="48" cy="48" r="7" fill="var(--accent)" />
    </svg>
  );
}

/* ================= History panel ================= */
type Filter = "all" | "done" | "failed";
export function HistoryPanel(props: {
  jobs: Job[]; loading: boolean; activeId: string | null; freshId: string | null;
  onOpen: (id: string) => void; onRerun: (j: Job) => void;
}) {
  const { jobs, loading, activeId, freshId, onOpen, onRerun } = props;
  const [filter, setFilter] = useState<Filter>("all");
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t); }, []);

  const count = (f: Filter) => (f === "all" ? jobs.length : jobs.filter((j) => j.status === f).length);
  const rows = filter === "all" ? jobs : jobs.filter((j) => j.status === filter);

  return (
    <section className="card" aria-labelledby="hist-h" style={{ animationDelay: ".12s" }}>
      <div className="card-head">
        <h2 id="hist-h"><History size={18} />History</h2>
        <div className="seg" role="group" aria-label="Filter jobs">
          {(["all", "done", "failed"] as Filter[]).map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : STATUS_LABEL[f]} <span className="c">{count(f)}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="stack" style={{ gap: 12 }}>{[0, 1, 2].map((i) => <div key={i} className="skel" style={{ height: 40 }} />)}</div>
      ) : rows.length === 0 ? (
        <div className="empty" style={{ padding: "24px 16px" }}>
          <Clock size={22} className="faint" />
          <p>{jobs.length === 0 ? "No jobs in this workspace yet. Run your first circuit above." : "No jobs match this filter."}</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Circuit</th><th>Status</th><th className="hide-sm">Result</th>
                <th className="r">Shots</th><th className="r hide-sm">Run time</th><th className="r">Submitted</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((j, i) => {
                const Icon = CIRCUIT_ICON[j.circuit];
                const info = circuitInfo(j.circuit);
                return (
                  <tr key={j.id} onClick={() => onOpen(j.id)} className={`${j.id === activeId ? "sel" : ""} ${j.id === freshId ? "fresh" : ""}`} style={{ animationDelay: `${Math.min(i, 10) * 0.03}s` }}>
                    <td><div className="cname"><span className="ic"><Icon size={15} /></span>{info.title}</div></td>
                    <td><StatusPill status={j.status} /></td>
                    <td className="hide-sm"><Spark qubits={info.qubits} job={j} /></td>
                    <td className="r num">{j.shots.toLocaleString()}</td>
                    <td className="r num mute hide-sm">{fmtMs(runtimeMs(j))}</td>
                    <td className="r mute">{timeAgo(j.created_at)}</td>
                    <td className="r">
                      <button className="btn btn-ghost btn-sm icon-btn" title="Run again" aria-label={`Run ${info.title} again`}
                        onClick={(e) => { e.stopPropagation(); onRerun(j); }}>
                        <RotateCcw size={15} className="turn" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Spark({ job, qubits }: { job: Job; qubits: number }) {
  if (!job.result) return <span className="faint">—</span>;
  const n = total(job.result);
  const max = Math.max(1, ...Object.values(job.result));
  return (
    <div className="spark" title={Object.entries(job.result).map(([k, v]) => `${k}: ${v}`).join("  ")}>
      {allStates(qubits).map((s) => {
        const v = job.result![s] ?? 0;
        return <i key={s} className={v ? "" : "z"} style={{ height: `${Math.max(10, (v / max) * 100)}%` }} aria-label={`${s} ${((v / n) * 100).toFixed(0)}%`} />;
      })}
    </div>
  );
}
