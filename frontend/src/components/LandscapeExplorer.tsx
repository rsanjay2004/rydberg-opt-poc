"use client";

import * as Plot from "@observablehq/plot";
import { useEffect, useMemo, useState } from "react";
import { f } from "@/lib/format";
import { METHOD_STYLE } from "@/lib/methods";
import { usePlot } from "./usePlot";

interface Trial {
  u: number[][];
  obs: number[];
  tru: number[];
  pick: number;
}
interface TrajData {
  landscape: Record<string, { axis: number[]; J_norm: number[][] }>;
  u_star: Record<string, number[]>;
  trials: Record<string, Record<string, Trial[]>>;
}

const METHODS = ["grid", "random", "lhs", "bo_init5"] as const;

export default function LandscapeExplorer() {
  const [data, setData] = useState<TrajData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [scen, setScen] = useState<"2d_main" | "2d_high_noise">("2d_main");
  const [method, setMethod] = useState<(typeof METHODS)[number]>("bo_init5");
  const [trial, setTrial] = useState(0);
  const [step, setStep] = useState(49);

  useEffect(() => {
    fetch("/data/trajectories_2d.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setErr(String(e)));
  }, []);

  const t = data?.trials[scen][method][trial];
  const k = Math.min(step, t?.u.length ?? 1);

  // Incumbent after k evaluations: argmax of OBSERVED J_hat (same rule as the benchmark).
  const inc = useMemo(() => {
    if (!t) return 0;
    let best = 0;
    for (let i = 1; i < k; i++) if (t.obs[i] > t.obs[best]) best = i;
    return best;
  }, [t, k]);

  const mapRef = usePlot(
    (width) => {
      if (!data || !t) return document.createElement("div");
      const land = data.landscape[scen];
      const n = land.axis.length;
      const flat = land.J_norm.flat(); // rows = coupling (y), columns = drive (x)
      const pts = t.u.slice(0, k).map((u, i) => ({ s: u[0], c: u[1], i }));
      const size = Math.min(width, 420);
      return Plot.plot({
        width: size,
        height: size,
        marginLeft: 48,
        marginBottom: 40,
        x: { domain: [0, 1], label: "drive s (dimensionless)" },
        y: { domain: [0, 1], label: "coupling c (dimensionless)" },
        color: { type: "linear", domain: [0, 1], scheme: "blues", legend: true, label: "noise-free J / J*" },
        marks: [
          Plot.raster(flat, { width: n, height: n, x1: 0, x2: 1, y1: 0, y2: 1, interpolate: "nearest" }),
          Plot.contour(flat, { width: n, height: n, x1: 0, x2: 1, y1: 0, y2: 1, thresholds: [0.9, 0.95], stroke: "#222", strokeWidth: 0.8, fill: null }),
          Plot.dot(pts, { x: "s", y: "c", r: 3, fill: "white", stroke: "#222", strokeWidth: 0.8, title: (d) => `evaluation ${d.i + 1}` }),
          Plot.dot([t.u[k - 1]], { x: (d) => d[0], y: (d) => d[1], r: 6, stroke: "#1757ac", strokeWidth: 2, fill: "none" }),
          Plot.dot([t.u[inc]], { x: (d) => d[0], y: (d) => d[1], symbol: "times", r: 7, stroke: "#c0392b", strokeWidth: 2.5 }),
          Plot.dot([data.u_star[scen]], { x: (d) => d[0], y: (d) => d[1], symbol: "star", r: 7, fill: "white", stroke: "#222" }),
        ],
      });
    },
    [data, scen, method, trial, k, inc],
  );

  const seriesRef = usePlot(
    (width) => {
      if (!t) return document.createElement("div");
      const rows = t.obs.slice(0, k).map((o, i) => ({ i: i + 1, obs: o, tru: t.tru[i] }));
      const incTrue: { i: number; v: number }[] = [];
      let b = 0;
      for (let i = 0; i < k; i++) {
        if (t.obs[i] > t.obs[b]) b = i;
        incTrue.push({ i: i + 1, v: t.tru[b] });
      }
      return Plot.plot({
        width: Math.min(width, 420),
        height: 300,
        marginLeft: 48,
        marginBottom: 40,
        x: { domain: [1, 49], label: "evaluation index (count)" },
        y: { label: "J / J* (dimensionless)", grid: true, domain: [0, Math.max(1.3, ...rows.map((r) => r.obs))] },
        marks: [
          Plot.ruleY([1], { stroke: "#888" }),
          Plot.dot(rows, { x: "i", y: "obs", r: 2.5, fill: "#9aa3b2", title: (d) => `observed Ĵ/J* = ${d.obs.toFixed(3)}` }),
          Plot.dot(rows, { x: "i", y: "tru", r: 2, stroke: "#222", fill: "none" }),
          Plot.line(incTrue, { x: "i", y: "v", stroke: "#1757ac", strokeWidth: 2, curve: "step-after" }),
        ],
      });
    },
    [t, k],
  );

  if (err) return <p className="font-sans text-sm text-red-800">Could not load trajectory data ({err}).</p>;
  if (!data || !t) return <p className="font-sans text-sm text-muted">Loading per-trial trajectories…</p>;

  return (
    <div className="font-sans text-[0.8rem]">
      <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          Scenario
          <select className="mt-1 block w-full border border-rule bg-white" value={scen} onChange={(e) => setScen(e.target.value as typeof scen)}>
            <option value="2d_main">2D main</option>
            <option value="2d_high_noise">2D high noise</option>
          </select>
        </label>
        <label className="block">
          Method
          <select className="mt-1 block w-full border border-rule bg-white" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            {METHODS.map((mm) => (
              <option key={mm} value={mm}>
                {METHOD_STYLE[mm].short}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Trial (seed index): {trial}
          <input type="range" className="block w-full" min={0} max={29} value={trial} onChange={(e) => setTrial(+e.target.value)} />
        </label>
        <label className="block">
          Evaluations shown: {k}
          <input type="range" className="block w-full" min={1} max={49} value={step} onChange={(e) => setStep(+e.target.value)} />
        </label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div ref={mapRef} />
        <div ref={seriesRef} />
      </div>
      <p className="!mt-2 text-muted">
        After {k} evaluations the current choice (red ×, best <em>observed</em> Ĵ) has observed Ĵ/J* ={" "}
        <b className="text-ink">{f(t.obs[inc])}</b> but noise-free J/J* = <b className="text-ink">{f(t.tru[inc])}</b>. Blue
        ring: most recent evaluation. Star: true optimum. Contours: 0.90 and 0.95 J*. Right panel: grey dots = observed
        Ĵ/J*, open circles = noise-free J/J* at the same points, blue step = noise-free quality of the current choice.
      </p>
    </div>
  );
}
