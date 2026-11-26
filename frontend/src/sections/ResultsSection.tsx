import LandscapeExplorer from "@/components/LandscapeExplorer";
import { type ChartData, ConvergenceChart, EfficiencyChart, FinalScoresChart } from "@/components/ResultsCharts";
import { Figure, Note, Section, Sub, TableBlock } from "@/components/ui";
import { results, robustness, sc } from "@/lib/data";
import { ci, f, pct, pval, secs } from "@/lib/format";
import { METHOD_STYLE, SCENARIOS, SCENARIO_LABEL } from "@/lib/methods";

function chartData(): ChartData {
  return Object.fromEntries(
    SCENARIOS.map((s) => [
      s,
      Object.entries(sc(s).methods).map(([key, mm]) => ({
        key,
        label: mm.label,
        role: mm.role,
        conv: { median: mm.convergence.median, q25: mm.convergence.q25, q75: mm.convergence.q75 },
        finals: mm.final_true_norm.values ?? [],
        hits95: mm.efficiency["0.95"].per_trial,
        hits90: mm.efficiency["0.90"].per_trial,
      })),
    ]),
  );
}

const Swatch = ({ k }: { k: string }) => (
  <svg width="18" height="8" className="mr-1 inline" aria-hidden>
    <line x1="0" y1="4" x2="18" y2="4" stroke={METHOD_STYLE[k].color} strokeWidth="2.5" strokeDasharray={METHOD_STYLE[k].dash} />
  </svg>
);

const roleOrder = { primary: 0, sensitivity: 1, reference: 2 } as const;
const ordered = (s: string) =>
  Object.entries(sc(s).methods).sort((a, b) => roleOrder[a[1].role] - roleOrder[b[1].role]);

export default function ResultsSection() {
  const data = chartData();
  const cfg = results.meta.config;
  return (
    <Section id="results" n={5} title="Computational results">
      <p>
        Everything in this section is read from <code>results/summary.json</code>, which is produced by the Python
        pipeline ({cfg.n_trials} trials × {Object.values(results.scenarios).reduce((a, s) => a + Object.keys(s.methods).length, 0)}{" "}
        scenario–method pairs). No value is entered by hand. Quality is always the <em>noise-free</em> J of the
        relevant point divided by J* (1.000 = optimal). Primary methods are compared formally; sensitivity and
        reference variants are shown for context.
      </p>

      <Sub n="5.1" title="Optimisation landscape and individual trajectories (2D)" />
      <Figure
        n={2}
        wide
        caption={
          <>
            Left: noise-free landscape J/J* over the two controls, with the points one method evaluated in one trial.
            Right: for the same trial, observed Ĵ/J* (grey) versus the noise-free value at the same points (open
            circles), and the noise-free quality of the current choice (blue step). Use the sliders to step through
            any of the {cfg.n_trials} recorded trials.
          </>
        }
      >
        <LandscapeExplorer />
      </Figure>

      <Sub n="5.2" title="Convergence" />
      <Figure
        n={3}
        wide
        caption={
          <>
            Median (line) and interquartile range (band) over {cfg.n_trials} trials of the noise-free quality of each
            method&apos;s current choice, against evaluations used. Toggle methods and scenarios; bands are drawn
            for the methods shown.
          </>
        }
      >
        <ConvergenceChart data={data} />
      </Figure>

      <Sub n="5.3" title="Final quality across repeated trials" />
      <Figure
        n={4}
        wide
        caption={
          <>
            Distribution over {cfg.n_trials} trials of the noise-free quality of the point each method selects at the
            end of its budget. One marker per trial; box = median and IQR; whiskers to 1.5 IQR.
          </>
        }
      >
        <FinalScoresChart data={data} />
      </Figure>
      <TableBlock
        n={4}
        caption={
          <>
            Final quality J(u<sub>pick</sub>)/J*. Bracketed values are the IQR and the bootstrap 95% CI of the mean.
            &ldquo;Re-measured&rdquo; is the mean of {cfg.n_reeval} fresh noisy measurements at the selected point.
            &ldquo;Winner&apos;s curse&rdquo; is the mean of (observed − re-measured)/J*. &ldquo;BO alt.&rdquo; is the
            median quality if BO instead reports the evaluated point with the highest GP posterior mean.
          </>
        }
      >
        <table className="data">
          <thead>
            <tr>
              <th>Method</th>
              <th>Median [IQR]</th>
              <th>Mean [95% CI]</th>
              <th>Worst</th>
              <th>Re-measured</th>
              <th>Winner&apos;s curse</th>
              <th>BO alt.</th>
            </tr>
          </thead>
          {SCENARIOS.map((s) => (
            <tbody key={s}>
              <tr>
                <td colSpan={7} className="!pt-3 font-semibold">
                  {SCENARIO_LABEL[s]}
                </td>
              </tr>
              {ordered(s).map(([k, mm]) => (
                <tr key={k} className={mm.role === "primary" ? "" : "text-muted"}>
                  <td>
                    <Swatch k={k} />
                    {mm.label}
                    {mm.role !== "primary" && ` (${mm.role})`}
                  </td>
                  <td>
                    {f(mm.final_true_norm.median)} [{f(mm.final_true_norm.q25)}, {f(mm.final_true_norm.q75)}]
                  </td>
                  <td>
                    {f(mm.final_true_norm.mean)} {ci(mm.final_true_norm.mean_ci95)}
                  </td>
                  <td>{f(mm.final_true_norm.min)}</td>
                  <td>{f(mm.final_reeval_norm.mean)}</td>
                  <td>{mm.winners_curse_norm.mean >= 0 ? "+" : ""}{f(mm.winners_curse_norm.mean)}</td>
                  <td>{mm.bo_posterior_recommendation_true_norm ? f(mm.bo_posterior_recommendation_true_norm.median) : ""}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </TableBlock>

      <Sub n="5.4" title="Paired statistical comparisons" />
      <TableBlock
        n={5}
        caption={
          <>
            Paired comparisons of final quality between primary methods (same {cfg.n_trials} seeds). Mean difference
            A − B with bootstrap 95% CI; counts of trials where A was better, tied or worse; two-sided Wilcoxon
            signed-rank p-value, raw and Holm-corrected within each scenario. Shaded rows are significant at 0.05 after
            correction.
          </>
        }
      >
        <table className="data">
          <thead>
            <tr>
              <th>A vs B</th>
              <th>Mean diff [95% CI]</th>
              <th>A / tie / B</th>
              <th>p</th>
              <th>p (Holm)</th>
            </tr>
          </thead>
          {SCENARIOS.map((s) => (
            <tbody key={s}>
              <tr>
                <td colSpan={5} className="!pt-3 font-semibold">
                  {SCENARIO_LABEL[s]}
                </td>
              </tr>
              {Object.entries(sc(s).comparisons)
                .filter(([, c]) => c.family === "primary")
                .map(([name, c]) => {
                  const [a, b] = name.split("_vs_");
                  const sig = (c.wilcoxon_p_holm ?? 1) < 0.05;
                  return (
                    <tr key={name} className={sig ? "bg-navy-soft/70" : ""}>
                      <td>
                        {METHOD_STYLE[a].short} vs {METHOD_STYLE[b].short}
                      </td>
                      <td>
                        {c.mean_diff >= 0 ? "+" : ""}
                        {f(c.mean_diff)} {ci(c.mean_diff_ci95)}
                      </td>
                      <td>
                        {c.wins} / {c.ties} / {c.losses}
                      </td>
                      <td>{pval(c.wilcoxon_p)}</td>
                      <td>{pval(c.wilcoxon_p_holm ?? 1)}</td>
                    </tr>
                  );
                })}
            </tbody>
          ))}
        </table>
      </TableBlock>

      <Sub n="5.5" title="Evaluation efficiency: first attainment versus retention" />
      <Figure
        n={5}
        wide
        caption={
          <>
            Fraction of trials whose current choice has <em>first</em> reached the threshold by each evaluation.
            This curve never goes down, even if the choice later gets worse; Table 6 reports whether the threshold is
            still met at the end.
          </>
        }
      >
        <EfficiencyChart data={data} />
      </Figure>
      <TableBlock
        n={6}
        caption={
          <>
            First attainment (fraction of trials; median evaluations, counting trials that never reach the threshold as
            exceeding the budget) versus retention at the end of the {cfg.budget}-evaluation budget, at 0.95 J*.
            &ldquo;Lost&rdquo; = attained at some point but not retained.
          </>
        }
      >
        <table className="data">
          <thead>
            <tr>
              <th>Method</th>
              <th>First reached 0.95</th>
              <th>Median evals to first reach</th>
              <th>Retained at end</th>
              <th>Lost</th>
              <th>Retained 0.90 at end</th>
            </tr>
          </thead>
          {SCENARIOS.map((s) => (
            <tbody key={s}>
              <tr>
                <td colSpan={6} className="!pt-3 font-semibold">
                  {SCENARIO_LABEL[s]}
                </td>
              </tr>
              {ordered(s).map(([k, mm]) => {
                const e = mm.efficiency["0.95"];
                return (
                  <tr key={k} className={mm.role === "primary" ? "" : "text-muted"}>
                    <td>
                      <Swatch k={k} />
                      {METHOD_STYLE[k].short}
                    </td>
                    <td>{pct(e.fraction_first_attained)}</td>
                    <td>{e.median_evals_to_first_attainment === null ? `> ${cfg.budget}` : f(e.median_evals_to_first_attainment, 1)}</td>
                    <td>{pct(e.fraction_retained_at_end)}</td>
                    <td>{pct(e.fraction_attained_then_lost)}</td>
                    <td>{pct(mm.efficiency["0.90"].fraction_retained_at_end)}</td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </TableBlock>

      <Sub n="5.6" title="Computational cost" />
      <TableBlock
        n={7}
        caption={
          <>
            Median runtime per run of {cfg.budget} evaluations ({results.meta.environment.platform}, {results.meta.workers}{" "}
            worker processes). &ldquo;Measurement&rdquo; is the time inside the evaluator (generating and fitting a
            synthetic trace), about {secs(sc("2d_main").methods.random.runtime.measurement_time_per_evaluation_s.median)}{" "}
            per evaluation. &ldquo;Overhead&rdquo; is everything else. The last two columns project the share of total
            time spent on overhead if each measurement instead took 1 s or 60 s.
          </>
        }
      >
        <table className="data">
          <thead>
            <tr>
              <th>Method</th>
              <th>Wall time</th>
              <th>Overhead</th>
              <th>Overhead / eval</th>
              <th>Share if 1 s / meas.</th>
              <th>Share if 60 s / meas.</th>
            </tr>
          </thead>
          {SCENARIOS.map((s) => (
            <tbody key={s}>
              <tr>
                <td colSpan={6} className="!pt-3 font-semibold">
                  {SCENARIO_LABEL[s]}
                </td>
              </tr>
              {ordered(s)
                .filter(([, mm]) => mm.role !== "reference")
                .map(([k, mm]) => (
                  <tr key={k}>
                    <td>
                      <Swatch k={k} />
                      {METHOD_STYLE[k].short}
                    </td>
                    <td>{secs(mm.runtime.wall_time_s.median)}</td>
                    <td>{secs(mm.runtime.overhead_time_s.median)}</td>
                    <td>{secs(mm.runtime.overhead_per_evaluation_s.median)}</td>
                    <td>{pct(mm.runtime.projected_overhead_share["1"], 1)}</td>
                    <td>{pct(mm.runtime.projected_overhead_share["60"], 2)}</td>
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      </TableBlock>

      <Sub n="5.7" title="Sensitivity: 5 versus 10 initial random points in BO" />
      <TableBlock
        n={8}
        caption="BO final quality with 5 or 10 initial random points (both within the same 49-evaluation budget). The paired test is reported without multiple-comparison correction and outside the primary family."
      >
        <table className="data">
          <thead>
            <tr>
              <th>Scenario</th>
              <th>n₀ = 5 median [IQR]</th>
              <th>n₀ = 10 median [IQR]</th>
              <th>Mean diff (5 − 10) [95% CI]</th>
              <th>5 better / tie / 10 better</th>
              <th>p</th>
            </tr>
          </thead>
          <tbody>
            {SCENARIOS.map((s) => {
              const a = sc(s).methods.bo_init5.final_true_norm;
              const b = sc(s).methods.bo_init10.final_true_norm;
              const c = sc(s).comparisons.bo_init5_vs_bo_init10;
              return (
                <tr key={s}>
                  <td>{SCENARIO_LABEL[s]}</td>
                  <td>{f(a.median)} [{f(a.q25)}, {f(a.q75)}]</td>
                  <td>{f(b.median)} [{f(b.q25)}, {f(b.q75)}]</td>
                  <td>
                    {c.mean_diff >= 0 ? "+" : ""}
                    {f(c.mean_diff)} {ci(c.mean_diff_ci95)}
                  </td>
                  <td>{c.wins} / {c.ties} / {c.losses}</td>
                  <td>{pval(c.wilcoxon_p)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableBlock>

      <Sub n="5.8" title="What the GP learned" />
      <p>
        Median fitted ARD length scales at the end of the budget. Larger means the GP judged J to vary more slowly
        along that control (upper bound 3.0). The fitted noise term is a fraction of the standardised output
        variance.
      </p>
      <TableBlock n={9} caption="Final GP hyperparameters (median over trials) for the primary BO setting of each scenario.">
        <table className="data">
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Length scales (drive, coupling[, alignment, averaging])</th>
              <th>Noise fraction</th>
            </tr>
          </thead>
          <tbody>
            {([["2d_main", "bo_init5"], ["2d_high_noise", "bo_init5"], ["4d_stress", "bo_init10"]] as const).map(([s, k]) => {
              const mm = sc(s).methods[k];
              return (
                <tr key={s}>
                  <td>{SCENARIO_LABEL[s]}</td>
                  <td>{mm.bo_final_length_scales_median?.map((v) => f(v, 2)).join(", ")}</td>
                  <td>{f(mm.bo_final_noise_fraction?.median, 3)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableBlock>

      <Sub n="5.9" title="Robustness of the peak-fitting objective" />
      <Robustness />
    </Section>
  );
}

function Robustness() {
  const a2 = robustness.A_outcomes_over_box["2d"];
  const a4 = robustness.A_outcomes_over_box["4d"];
  const b = robustness.B_null_distribution;
  const c = robustness.C_covariance_calibration;
  const d = robustness.D_detection_curve.curve as { per_sample_snr: number; detection_probability: number }[];
  const e = robustness.E_initial_guess_sensitivity;
  return (
    <>
      <p>
        These are separate checks of the fitting procedure, produced by <code>experiments/fit_robustness.py</code>{" "}
        with a fixed seed.
      </p>
      <TableBlock n={10} caption="Peak-fit robustness checks.">
        <table className="data text">
          <thead>
            <tr>
              <th>Check</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Outcomes at {a2.n} random 2D / {a4.n} random 4D settings</td>
              <td>
                not detected: {pct(a2.status_fraction.not_detected, 1)} / {pct(a4.status_fraction.not_detected, 1)}; fit
                failed: {pct(a2.status_fraction.fit_failed ?? 0, 1)} / {pct(a4.status_fraction.fit_failed ?? 0, 1)};
                width on upper bound: {pct(a2.fraction_width_at_upper_bound, 1)} / {pct(a4.fraction_width_at_upper_bound, 1)}
              </td>
            </tr>
            <tr>
              <td>Relative error of Ĵ vs J (detected fits)</td>
              <td>
                2D median {f(a2.ok_fit_relative_error_of_J.median)}, 5–95% [{f(a2.ok_fit_relative_error_of_J.p05)},{" "}
                {f(a2.ok_fit_relative_error_of_J.p95)}], 99th percentile {f(a2.ok_fit_relative_error_of_J.p99)}; 4D 99th
                percentile {f(a4.ok_fit_relative_error_of_J.p99)}. The upper tail is heavier than the lower.
              </td>
            </tr>
            <tr>
              <td>False detections on {b.n} peak-free traces</td>
              <td>
                {b.false_detection_rate_at_Z_DETECT === 0 ? "0" : f(b.false_detection_rate_at_Z_DETECT, 4)} at Z ≥{" "}
                {b.Z_DETECT}. Null Z quantiles: 99% = {f(b.z_quantiles["99"], 2)}, 99.9% = {f(b.z_quantiles["99.9"], 2)};{" "}
                {pct(b.fraction_z_ge_3, 1)} reach Z ≥ 3. With {b.n} traces, a true rate of up to about{" "}
                {f(3 / b.n, 4)} cannot be excluded (rule of three).
              </td>
            </tr>
            <tr>
              <td>Detection probability vs per-sample SNR A/σ (Γ = 1)</td>
              <td>{d.map((r) => `${r.per_sample_snr}: ${f(r.detection_probability, 2)}`).join(" · ")}</td>
            </tr>
            {Object.entries(c).map(([name, v]) => {
              const vv = v as { per_sample_snr: number; SE_ratio_A: number; SE_ratio_Gamma: number; A_bias_rel: number };
              return (
                <tr key={name}>
                  <td>Covariance SE / empirical SD, {name.replaceAll("_", " ")} (A/σ = {f(vv.per_sample_snr, 1)})</td>
                  <td>
                    A: {f(vv.SE_ratio_A, 2)}, Γ: {f(vv.SE_ratio_Gamma, 2)}; bias in Â {vv.A_bias_rel >= 0 ? "+" : ""}
                    {pct(vv.A_bias_rel, 1)}
                  </td>
                </tr>
              );
            })}
            <tr>
              <td>Initial-guess sensitivity ({e.n} traces × {e.n_starts} starts)</td>
              <td>
                default fit not the lowest-residual solution in {pct(e.fraction_default_fit_not_best, 1)} of traces; the
                reported Ĵ changed in {e.improved_cases_where_reported_J_changes} of {e.improved_cases.length} such cases
                (all had true A/σ ≤{" "}
                {f(Math.max(...e.improved_cases.map((x: { true_A_over_sigma: number }) => x.true_A_over_sigma)), 2)}, i.e.
                below detection)
              </td>
            </tr>
          </tbody>
        </table>
      </TableBlock>
      <Note title="Limits of using the fit covariance for detection">
        <p>
          The SE comes from a linearised (Gauss–Newton) approximation. It assumes the model is correct, the noise is
          Gaussian with constant variance, and the parameters are away from their bounds. In the tests above it is
          close to calibrated for Â at every SNR tested, but at the detection threshold (A/σ = 3) the SE of Γ̂
          understates the true spread (ratio {f(c.near_detection_threshold.SE_ratio_Gamma, 2)}), and Â is biased upward
          by {pct(c.near_detection_threshold.A_bias_rel, 1)}. Because x₀ and Γ are free, Z is a maximum over many
          possible bump locations, so nominal Gaussian tail probabilities do not apply; only the empirical null above
          justifies the threshold. Real data with correlated noise or baseline structure would need this check
          repeated.
        </p>
      </Note>
    </>
  );
}
