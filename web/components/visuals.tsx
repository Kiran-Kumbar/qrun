"use client";
// visuals.tsx: the drawn parts of the UI (logo, circuit diagram, histogram, status steps).
import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import type { Counts, JobStatus } from "@/lib/api";
import { allStates, pct, total, type CircuitInfo } from "@/lib/circuits";

/* ---------- Logo: a qubit with an orbiting electron (slow spin) ---------- */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx={0} fill="var(--accent)" />
      <g style={{ transformOrigin: "16px 16px", animation: "orbit 8s linear infinite" }}>
        <ellipse cx="16" cy="16" rx="10" ry="4.2" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.3" />
        <circle cx="26" cy="16" r="2" fill="#fff" />
      </g>
      <g style={{ transformOrigin: "16px 16px", animation: "orbit 12s linear infinite reverse" }}>
        <ellipse cx="16" cy="16" rx="10" ry="4.2" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.3" transform="rotate(60 16 16)" />
      </g>
      <circle cx="16" cy="16" r="3" fill="#fff" />
    </svg>
  );
}

/* ---------- Circuit diagram, drawn from the gate list ---------- */
export function CircuitDiagram({ info, running = false, mini = false }: { info: CircuitInfo; running?: boolean; mini?: boolean }) {
  const gap = mini ? 14 : 36;
  const col = mini ? 18 : 56;
  const x0 = mini ? 6 : 52;
  const y0 = mini ? 6 : 22;
  const box = mini ? 10 : 26;
  const n = info.qubits;
  const mx = x0 + info.gates.length * col + (mini ? 4 : 16);
  const W = mx + (mini ? 14 : 44);
  const H = y0 * 2 + (n - 1) * gap;
  const y = (q: number) => y0 + q * gap;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={mini ? W : undefined} height={mini ? H : undefined}
      style={mini ? undefined : { maxWidth: W * 1.35, margin: "0 auto" }} aria-label={`${info.title} circuit diagram`} role="img">
      {Array.from({ length: n }, (_, q) => (
        <g key={q}>
          {!mini && <text x={4} y={y(q) + 4} className="qlabel">q{q}</text>}
          <line x1={mini ? 0 : 28} x2={W - (mini ? 0 : 8)} y1={y(q)} y2={y(q)} className={mini ? "" : "wire draw-in"} stroke="currentColor" strokeOpacity={mini ? 0.45 : undefined} strokeWidth={mini ? 1.2 : undefined} style={{ ["--len" as string]: W }} />
        </g>
      ))}

      {info.gates.map((g, i) => {
        const cx = x0 + i * col + col / 2;
        const delay = { animationDelay: `${0.15 + i * 0.12}s` };
        if (g.kind === "h") {
          return mini ? (
            <rect key={i} x={cx - box / 2} y={y(g.q) - box / 2} width={box} height={box} rx={0} fill="currentColor" />
          ) : (
            <g key={i} className="gate-h gate-in" style={delay}>
              <rect x={cx - box / 2} y={y(g.q) - box / 2} width={box} height={box} rx={0} />
              <text x={cx} y={y(g.q) + 4.5} textAnchor="middle">H</text>
            </g>
          );
        }
        const r = mini ? 3.4 : 9;
        return (
          <g key={i} className={mini ? "" : "gate-cx gate-in"} style={mini ? undefined : delay} stroke="currentColor" fill="currentColor">
            <line x1={cx} x2={cx} y1={y(g.c)} y2={y(g.t) + (g.t > g.c ? r : -r)} strokeWidth={mini ? 1.2 : 1.8} />
            <circle cx={cx} cy={y(g.c)} r={mini ? 2.2 : 4.5} />
            <circle cx={cx} cy={y(g.t)} r={r} fill="none" strokeWidth={mini ? 1.2 : 1.8} />
            <line x1={cx - r} x2={cx + r} y1={y(g.t)} y2={y(g.t)} strokeWidth={mini ? 1.2 : 1.8} />
          </g>
        );
      })}

      {!mini &&
        Array.from({ length: n }, (_, q) => (
          <g key={q} className="meas gate-in" style={{ animationDelay: `${0.3 + info.gates.length * 0.12}s` }}>
            <rect x={mx} y={y(q) - 12} width={28} height={24} rx={0} />
            <path d={`M${mx + 6} ${y(q) + 5} a8 8 0 0 1 16 0`} strokeWidth={1.4} />
            <line x1={mx + 14} y1={y(q) + 5} x2={mx + 21} y2={y(q) - 6} stroke="var(--mute)" strokeWidth={1.4} />
          </g>
        ))}

      {/* while the worker runs: a glowing "signal" travels along each wire */}
      {running &&
        Array.from({ length: n }, (_, q) => (
          <circle key={`p${q}`} r={3.5} cy={y(q)} className="pulse-dot">
            <animate attributeName="cx" from={28} to={mx} dur="1.4s" begin={`${q * 0.15}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" values="0;1;1;0" dur="1.4s" begin={`${q * 0.15}s`} repeatCount="indefinite" />
          </circle>
        ))}
    </svg>
  );
}

/* ---------- Histogram: one bar per possible outcome ---------- */
export function Histogram({ qubits, counts }: { qubits: number; counts: Counts }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(false);
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setShow(true)));
    return () => cancelAnimationFrame(t);
  }, [counts]);

  const states = allStates(qubits);
  const n = total(counts);
  const max = Math.max(1, ...Object.values(counts));
  let colorIdx = 0;

  return (
    <div>
      <div className="hist" role="img" aria-label="Measurement results">
        {states.map((s, i) => {
          const v = counts[s] ?? 0;
          const color = v ? (colorIdx++ % 2 === 0 ? "var(--accent)" : "var(--qubit)") : undefined;
          return (
            <div key={s} className={`bar-col ${show ? "show" : ""}`}>
              <span className="val">{v.toLocaleString()}</span>
              <div
                className={`bar-fill ${v ? "" : "zero"}`}
                style={{ height: show ? `${(v / max) * 82}%` : 0, background: color, transitionDelay: `${i * 0.07}s` }}
              />
            </div>
          );
        })}
      </div>
      <div className="hist-x">
        {states.map((s) => (
          <span key={s}>
            |{s}⟩<b className="num">{pct(counts[s] ?? 0, n).toFixed(1)}%</b>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- Queued -> Running -> Done stepper ---------- */
export function StatusSteps({ status }: { status: JobStatus }) {
  const idx = { queued: 0, running: 1, done: 2, failed: 2 }[status];
  const failed = status === "failed";
  const node = (i: number, label: string) => {
    const cls = i < idx || (i === idx && status === "done") ? "on" : i === idx ? (failed ? "bad" : "now") : "";
    return (
      <div className={`step-node ${cls} ${cls ? "on" : ""}`}>
        <div className="ring">
          {cls === "bad" ? <X size={13} strokeWidth={3} /> : cls === "now" ? <LoaderCircle size={13} className="spin" strokeWidth={2.6} /> : cls === "on" ? <Check size={13} strokeWidth={3} /> : null}
        </div>
        <span>{i === 2 && failed ? "Failed" : label}</span>
      </div>
    );
  };
  const line = (i: number) => <div className={`step-line ${idx > i ? "on" : idx === i && status !== "done" && !failed ? "now" : ""}`}><i /></div>;
  return (
    <div className="steps">
      {node(0, "Queued")}
      {line(0)}
      {node(1, "Running")}
      {line(1)}
      {node(2, "Done")}
    </div>
  );
}

/* ---------- Numbers that count up when they change ---------- */
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 700);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}
