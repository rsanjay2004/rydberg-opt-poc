"use client";

import * as Plot from "@observablehq/plot";
import { useMemo, useState } from "react";
import { f } from "@/lib/format";
import {
  type Characteristics,
  baseline,
  controlsToCharacteristics,
  noiselessTrace,
  noisyTrace,
  scanX,
  trueObjective,
} from "@/lib/signalModel";
import { usePlot } from "./usePlot";

type Mode = "controls" | "direct";

const CONTROL_INFO = [
  { key: "drive", sym: "s", help: "raises amplitude (saturating) but broadens the peak and adds noise" },
  { key: "coupling", sym: "c", help: "raises amplitude (saturating) and broadens the peak" },
  { key: "alignment", sym: "a", help: "4D only: amplitude falls off away from an unknown best value" },
  { key: "averaging", sym: "f", help: "4D only: lowers noise but adds width" },
];

function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  help?: string;
  disabled?: boolean;
  digits?: number;
}) {
  return (
    <label className={`block ${props.disabled ? "opacity-40" : ""}`}>
      <span className="flex justify-between text-[0.8rem]">
        <span>{props.label}</span>
        <span className="tabular-nums">{props.value.toFixed(props.digits ?? 2)}</span>
      </span>
      <input
        type="range"
        className="w-full"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        disabled={props.disabled}
        onChange={(e) => props.onChange(parseFloat(e.target.value))}
      />
      {props.help && <span className="block text-[0.7rem] leading-tight text-muted">{props.help}</span>}
    </label>
  );
}

export default function SignalExplorer({ jStar2d, jStar4d }: { jStar2d: number; jStar4d: number }) {
  const [mode, setMode] = useState<Mode>("controls");
  const [dim, setDim] = useState<2 | 4>(2);
  const [u, setU] = useState([0.42, 0.49, 0.62, 0.71]);
  const [noiseScale, setNoiseScale] = useState(1);
  const [direct, setDirect] = useState<Characteristics>({
    amplitude: 0.45,
    width: 1.34,
    center: 0,
    b0: 0.1,
    b1: 0.004,
    b2: 0.0003,
    sigma: 0.023,
  });
  const [seed, setSeed] = useState(1);

  const ch: Characteristics = useMemo(
    () => (mode === "controls" ? controlsToCharacteristics(u.slice(0, dim), noiseScale) : direct),
    [mode, u, dim, noiseScale, direct],
  );
  const J = trueObjective(ch);
  const jStar = dim === 2 ? jStar2d : jStar4d;

  const ref = usePlot(
    (width) => {
      const noisy = noisyTrace(ch, seed);
      const clean = noiselessTrace(ch);
      const pts = scanX.map((x, i) => ({ x, noisy: noisy[i], clean: clean[i], base: baseline(ch, x) }));
      const half = ch.amplitude / 2 + baseline(ch, 0);
      return Plot.plot({
        width,
        height: 300,
        marginLeft: 52,
        marginBottom: 40,
        x: { label: "scan coordinate x (arbitrary units)", domain: [-10, 10] },
        y: { label: "measured signal y (arbitrary units)", grid: true },
        marks: [
          Plot.dot(pts, { x: "x", y: "noisy", r: 1.6, fill: "#9aa3b2", title: (d) => `x = ${d.x.toFixed(2)}\ny = ${d.noisy.toFixed(4)}` }),
          Plot.line(pts, { x: "x", y: "base", stroke: "#888", strokeDasharray: "4,3", strokeWidth: 1 }),
          Plot.line(pts, { x: "x", y: "clean", stroke: "#1f3a68", strokeWidth: 2 }),
          ch.amplitude > 0
            ? Plot.ruleY([half], { x1: -ch.width / 2, x2: ch.width / 2, stroke: "#f47230", strokeWidth: 2 })
            : null,
          Plot.text(
            [
              { x: 9.8, y: Math.max(...noisy), t: "dots: noisy trace · line: noise-free · dashed: baseline · orange: FWHM Γ" },
            ],
            { x: "x", y: "y", text: "t", textAnchor: "end", fontSize: 10, fill: "#5c5c5c", dy: -4 },
          ),
        ],
      });
    },
    [ch, seed],
  );

  const setUi = (i: number, v: number) => setU((prev) => prev.map((p, j) => (j === i ? v : p)));
  const setD = (k: keyof Characteristics, v: number) => setDirect((prev) => ({ ...prev, [k]: v }));

  return (
    <div className="font-sans">
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.8rem]">
        <fieldset className="flex gap-3">
          <legend className="sr-only">Explorer mode</legend>
          <label className="flex items-center gap-1">
            <input type="radio" checked={mode === "controls"} onChange={() => setMode("controls")} />
            Control parameters → characteristics
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" checked={mode === "direct"} onChange={() => setMode("direct")} />
            Set characteristics directly
          </label>
        </fieldset>
        <button
          type="button"
          className="border border-rule bg-white px-2 py-0.5 hover:border-navy"
          onClick={() => setSeed((s) => s + 1)}
        >
          New noise realisation (seed {seed})
        </button>
      </div>

      <div ref={ref} />

      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          {mode === "controls" ? (
            <>
              <div className="flex gap-4 text-[0.8rem]">
                <label className="flex items-center gap-1">
                  <input type="radio" checked={dim === 2} onChange={() => setDim(2)} /> 2 controls
                </label>
                <label className="flex items-center gap-1">
                  <input type="radio" checked={dim === 4} onChange={() => setDim(4)} /> 4 controls
                </label>
                <label className="flex items-center gap-1">
                  noise ×
                  <select
                    className="border border-rule bg-white"
                    value={noiseScale}
                    onChange={(e) => setNoiseScale(parseFloat(e.target.value))}
                  >
                    <option value={1}>1</option>
                    <option value={3}>3</option>
                  </select>
                </label>
              </div>
              {CONTROL_INFO.map((c, i) => (
                <Slider
                  key={c.key}
                  label={`${c.key} ${c.sym} (dimensionless)`}
                  value={u[i]}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={(v) => setUi(i, v)}
                  help={c.help}
                  disabled={i >= dim}
                />
              ))}
            </>
          ) : (
            <>
              <Slider label="peak amplitude A (a.u.)" value={direct.amplitude} min={0} max={1} step={0.01} onChange={(v) => setD("amplitude", v)} />
              <Slider label="peak width Γ, FWHM (a.u. of x)" value={direct.width} min={0.3} max={8} step={0.05} onChange={(v) => setD("width", v)} />
              <Slider label="baseline slope b₁ (a.u. per unit x)" value={direct.b1} min={-0.02} max={0.02} step={0.001} digits={3} onChange={(v) => setD("b1", v)} />
              <Slider label="baseline curvature b₂ (a.u. per unit x²)" value={direct.b2} min={-0.003} max={0.003} step={0.0001} digits={4} onChange={(v) => setD("b2", v)} />
              <Slider label="noise standard deviation σ (a.u.)" value={direct.sigma} min={0.002} max={0.15} step={0.001} digits={3} onChange={(v) => setD("sigma", v)} />
            </>
          )}
        </div>
        <div>
          <table className="data">
            <thead>
              <tr>
                <th>Resulting signal characteristic</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Peak amplitude A</td><td>{f(ch.amplitude, 4)}</td></tr>
              <tr><td>Peak width Γ (FWHM)</td><td>{f(ch.width, 3)}</td></tr>
              <tr><td>Noise σ</td><td>{f(ch.sigma, 4)}</td></tr>
              <tr><td>Baseline b₀ + b₁x + b₂x²</td><td>{f(ch.b0, 2)}, {f(ch.b1, 4)}, {f(ch.b2, 5)}</td></tr>
              <tr><td>Per-sample SNR A/σ</td><td>{f(ch.amplitude / ch.sigma, 1)}</td></tr>
              <tr><td>Noise-free J = A/(Γσ)</td><td>{f(J, 2)}</td></tr>
              {mode === "controls" && (
                <tr>
                  {/* sigma scales uniformly with the noise multiplier, so J* scales by 1/noiseScale */}
                  <td>J / J* ({dim}D, noise ×{noiseScale})</td>
                  <td>{f(J / (jStar / noiseScale), 3)}</td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="!mt-2 text-[0.72rem] leading-snug text-muted">
            Optimisers only ever see a noisy trace like the dots above (and the J estimated from it). The
            characteristics in this table are hidden from them. This explorer computes only the noise-free J; the
            fitted estimate Ĵ used in the benchmark is computed in Python.
          </p>
        </div>
      </div>
    </div>
  );
}
