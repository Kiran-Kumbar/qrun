// circuits.ts: what each circuit means in plain words, and how to read its result.
import type { CircuitName, Counts, Job } from "./api";

export interface CircuitInfo {
  name: CircuitName;
  title: string;
  qubits: number;
  summary: string;
  // gates for the diagram: H on a wire, or CNOT from control -> target
  gates: ({ kind: "h"; q: number } | { kind: "cx"; c: number; t: number })[];
}

export const CIRCUITS: CircuitInfo[] = [
  {
    name: "coin",
    title: "Quantum coin",
    qubits: 1,
    summary: "One qubit in superposition. A perfectly fair 50 / 50 coin.",
    gates: [{ kind: "h", q: 0 }],
  },
  {
    name: "bell",
    title: "Bell pair",
    qubits: 2,
    summary: "Two entangled qubits. They always give the same answer.",
    gates: [{ kind: "h", q: 0 }, { kind: "cx", c: 0, t: 1 }],
  },
  {
    name: "ghz",
    title: "GHZ state",
    qubits: 3,
    summary: "Three qubits linked together. All agree, every single shot.",
    gates: [{ kind: "h", q: 0 }, { kind: "cx", c: 0, t: 1 }, { kind: "cx", c: 0, t: 2 }],
  },
];

export const circuitInfo = (name: CircuitName) => CIRCUITS.find((c) => c.name === name)!;

// Every possible outcome for n qubits: 1 -> [0,1], 2 -> [00,01,10,11] ...
export function allStates(n: number): string[] {
  return Array.from({ length: 2 ** n }, (_, i) => i.toString(2).padStart(n, "0"));
}

export const total = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);
export const pct = (n: number, of: number) => (of ? (n / of) * 100 : 0);

// One plain sentence that explains the result, so nobody needs to read the chart.
export function insight(circuit: CircuitName, counts: Counts): { headline: string; detail: string } {
  const n = total(counts);
  if (circuit === "coin") {
    const one = pct(counts["1"] ?? 0, n);
    return {
      headline: `${fmtPct(100 - one)} landed on 0, ${fmtPct(one)} on 1`,
      detail: "A fair coin made from a single qubit. Each shot is genuinely random.",
    };
  }
  // bell / ghz: success = every qubit agreed (all 0s or all 1s)
  const agreed = Object.entries(counts)
    .filter(([s]) => /^(0+|1+)$/.test(s))
    .reduce((a, [, v]) => a + v, 0);
  const qubits = circuit === "bell" ? "Both qubits" : "All three qubits";
  return {
    headline: `${qubits} agreed in ${fmtPct(pct(agreed, n))} of shots`,
    detail: `${(n - agreed).toLocaleString()} mismatches out of ${n.toLocaleString()}. That is entanglement at work.`,
  };
}

export const fmtPct = (v: number) => `${v.toFixed(v === 100 || v === 0 ? 0 : 1)}%`;

export function runtimeMs(job: Job): number | null {
  if (!job.started_at || !job.finished_at) return null;
  return new Date(job.finished_at).getTime() - new Date(job.started_at).getTime();
}

export function fmtMs(ms: number | null): string {
  if (ms == null) return "—";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}
