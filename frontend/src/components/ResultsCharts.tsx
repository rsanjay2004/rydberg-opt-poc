"use client";

import * as Plot from "@observablehq/plot";
import { useState } from "react";
import { METHOD_STYLE, SCENARIO_LABEL } from "@/lib/methods";
import { usePlot } from "./usePlot";

export interface ChartMethod {
  key: string;
  label: string;
  role: string;
  conv: { median: number[]; q25: number[]; q75: number[] };
  finals: number[];
  hits95: (number | null)[];
  hits90: (number | null)[];
}
export type ChartData = Record<string, ChartMethod[]>;

function ScenarioPicker({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  return (
    <div className="mb-2 flex flex-wrap gap-4 font-sans text-[0.8rem]">
      {Object.entries(SCENARIO_LABEL).map(([k, label]) => (
        <label key={k} className="flex items-center gap-1">
          <input type="radio" checked={value === k} onChange={() => onChange(k)} />
          {label}
        </label>
      ))}
    </div>
  );
}

function MethodToggles({ methods, shown, toggle }: { methods: ChartMethod[]; shown: Set<string>; toggle: (k: string) => void }) {
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 font-sans text-[0.75rem]">
      {methods.map((mm) => {
        const st = METHOD_STYLE[mm.key];
        return (
          <label key={mm.key} className="flex items-center gap-1.5">
            <input type="checkbox" checked={shown.has(mm.key)} onChange={() => toggle(mm.key)} />
            <svg width="26" height="8" aria-hidden>
              <line x1="0" y1="4" x2="26" y2="4" stroke={st.color} strokeWidth="2.5" strokeDasharray={st.dash} />
            </svg>
            {st.short}
            {mm.role !== "primary" && <span className="text-muted">({mm.role})</span>}
          </label>
        );
      })}
    </div>
  );
}

function useShown(data: ChartData, scen: string) {
  const [shown, setShown] = useState<Record<string, Set<string>>>(() =>
    Object.fromEntries(Object.entries(data).map(([s, ms]) => [s, new Set(ms.filter((m) => m.role === "primary").map((m) => m.key))])),
  );
  const toggle = (k: string) =>
    setShown((prev) => {
      const next = new Set(prev[scen]);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return { ...prev, [scen]: next };
    });
  return [shown[scen], toggle] as const;
}

export function ConvergenceChart({ data }: { data: ChartData }) {
  const [scen, setScen] = useState("2d_main");
  const [shown, toggle] = useShown(data, scen);
  const [bands, setBands] = useState(true);
  const ms = data[scen].filter((mm) => shown.has(mm.key));
  const ref = usePlot(
    (width) => {
      const rows = ms.flatMap((mm) =>
        mm.conv.median.map((v, i) => ({ key: mm.key, i: i + 1, med: v, lo: mm.conv.q25[i], hi: mm.conv.q75[i] })),
      );
      return Plot.plot({
        width,
        height: 340,
        marginLeft: 52,
        marginBottom: 40,
        x: { domain: [1, 49], label: "evaluations used (count)" },
        y: { domain: [0, 1.02], label: "noise-free J of current choice / J* (dimensionless)", grid: true },
        marks: [
          Plot.ruleY([1], { stroke: "#888" }),
          bands
            ? Plot.areaY(rows, { x: "i", y1: "lo", y2: "hi", fill: (d) => METHOD_STYLE[d.key].color, fillOpacity: 0.12, z: "key", curve: "step-after" })
            : null,
          ...ms.map((mm) =>
            Plot.line(rows.filter((r) => r.key === mm.key), {
              x: "i",
              y: "med",
              stroke: METHOD_STYLE[mm.key].color,
              strokeDasharray: METHOD_STYLE[mm.key].dash,
              strokeWidth: 2,
              curve: "step-after",
            }),
          ),
          Plot.tip(rows, Plot.pointer({ x: "i", y: "med", title: (d) => `${METHOD_STYLE[d.key].short}\nevaluation ${d.i}\nmedian ${d.med.toFixed(3)}\nIQR [${d.lo.toFixed(3)}, ${d.hi.toFixed(3)}]` })),
        ],
      });
    },
    [scen, shown, bands],
  );
  return (
    <div>
      <ScenarioPicker value={scen} onChange={setScen} />
      <MethodToggles methods={data[scen]} shown={shown} toggle={toggle} />
      <label className="mb-1 flex items-center gap-1 font-sans text-[0.75rem]">
        <input type="checkbox" checked={bands} onChange={() => setBands((b) => !b)} /> show interquartile bands
      </label>
      <div ref={ref} />
    </div>
  );
}

export function FinalScoresChart({ data }: { data: ChartData }) {
  const [scen, setScen] = useState("2d_main");
  const ms = data[scen];
  const ref = usePlot(
    (width) => {
      type Row = { key: string; name: string; v: number; t: number; jit: number };
      // Deterministic vertical jitter (by trial index) so overlapping trials stay visible.
      const rows: Row[] = ms.flatMap((mm) =>
        mm.finals.map((v, t) => ({ key: mm.key, name: METHOD_STYLE[mm.key].short, v, t, jit: ((t % 7) - 3) / 4 })),
      );
      const order = ms.map((mm) => METHOD_STYLE[mm.key].short);
      return Plot.plot({
        width,
        height: 50 + 40 * ms.length,
        marginLeft: 170,
        marginBottom: 40,
        x: { label: "noise-free J of final selected point / J* (dimensionless)", grid: true, domain: [Math.min(0.45, ...rows.map((r) => r.v)), 1.01] },
        y: { domain: [-1.4, 1.4], axis: null },
        fy: { domain: order, label: null, padding: 0.1 },
        facet: { data: rows, y: "name", marginLeft: 170 },
        marks: [
          Plot.boxX(rows, { x: "v", stroke: "#888", fill: "none", r: 0 }),
          Plot.dot(rows, {
            x: "v",
            y: "jit",
            r: 2.5,
            fill: (d: Row) => METHOD_STYLE[d.key].color,
            stroke: (d: Row) => METHOD_STYLE[d.key].color, // stroke-only symbols (plus, times) need a stroke
            symbol: (d: Row) => METHOD_STYLE[d.key].symbol,
            title: (d: Row) => `trial ${d.t}: ${d.v.toFixed(3)}`,
          }),
        ],
      });
    },
    [scen],
  );
  return (
    <div>
      <ScenarioPicker value={scen} onChange={setScen} />
      <div ref={ref} />
    </div>
  );
}

export function EfficiencyChart({ data }: { data: ChartData }) {
  const [scen, setScen] = useState("2d_main");
  const [thr, setThr] = useState<"0.95" | "0.90">("0.95");
  const [shown, toggle] = useShown(data, scen);
  const ms = data[scen].filter((mm) => shown.has(mm.key));
  const ref = usePlot(
    (width) => {
      const rows = ms.flatMap((mm) => {
        const hits = thr === "0.95" ? mm.hits95 : mm.hits90;
        return Array.from({ length: 49 }, (_, i) => ({
          key: mm.key,
          i: i + 1,
          frac: hits.filter((h) => h !== null && h <= i + 1).length / hits.length,
        }));
      });
      return Plot.plot({
        width,
        height: 300,
        marginLeft: 52,
        marginBottom: 40,
        x: { domain: [1, 49], label: "evaluations used (count)" },
        y: { domain: [0, 1], label: `fraction of trials that have FIRST reached ≥ ${thr} J*`, grid: true, percent: false },
        marks: ms.map((mm) =>
          Plot.line(rows.filter((r) => r.key === mm.key), {
            x: "i",
            y: "frac",
            stroke: METHOD_STYLE[mm.key].color,
            strokeDasharray: METHOD_STYLE[mm.key].dash,
            strokeWidth: 2,
            curve: "step-after",
          }),
        ),
      });
    },
    [scen, shown, thr],
  );
  return (
    <div>
      <ScenarioPicker value={scen} onChange={setScen} />
      <div className="mb-1 flex gap-4 font-sans text-[0.75rem]">
        threshold:
        {(["0.90", "0.95"] as const).map((t) => (
          <label key={t} className="flex items-center gap-1">
            <input type="radio" checked={thr === t} onChange={() => setThr(t)} /> {t} J*
          </label>
        ))}
      </div>
      <MethodToggles methods={data[scen]} shown={shown} toggle={toggle} />
      <div ref={ref} />
    </div>
  );
}
