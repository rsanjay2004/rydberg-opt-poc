import { Note, Section, Sub, TableBlock, TeX } from "@/components/ui";
import { results, sc } from "@/lib/data";
import { f, pct } from "@/lib/format";
import { SCENARIOS, SCENARIO_LABEL } from "@/lib/methods";
import { controlsToCharacteristics, trueObjective } from "@/lib/signalModel";

export default function Methodology() {
  const cfg = results.meta.config;
  const s2 = sc("2d_main");
  const s4 = sc("4d_stress");
  return (
    <Section id="methodology" n={4} title="Experimental methodology and evaluation criteria">
      <Sub n="4.1" title="Synthetic signal model" />
      <p>One evaluation produces a 201-point trace on <TeX>{"x\\in[-10,10]"}</TeX> (arbitrary units):</p>
      <TeX block>
        {"y(x) = A\\,\\frac{(\\Gamma/2)^2}{(x-x_0)^2+(\\Gamma/2)^2} + b_0 + b_1x + b_2x^2 + \\varepsilon(x),\\qquad \\varepsilon \\overset{\\text{iid}}{\\sim}\\mathcal N(0,\\sigma^2)"}
      </TeX>
      <p>
        The controls determine the characteristics through an <em>invented</em> mapping. For drive s and coupling c:
      </p>
      <TeX block>
        {"\\begin{aligned} A &= \\frac{s^2}{s^2+0.35^2}\\cdot\\frac{c}{c+0.15} \\\\ \\Gamma &= 0.6\\sqrt{1+\\Big(\\frac{s}{0.25}\\Big)^2+\\Big(\\frac{c}{0.45}\\Big)^2} \\\\ \\sigma &= 0.02\\sqrt{1+\\Big(\\frac{s}{0.7}\\Big)^2} \\end{aligned}"}
      </TeX>
      <p>
        and <TeX>{"b_1 = 0.01s,\\ b_2 = 0.002s^2"}</TeX>. In 4D, an alignment control a multiplies A by{" "}
        <TeX>{"\\exp[-\\tfrac12((a-0.62)/0.2)^2]"}</TeX>, and an averaging control f divides σ by{" "}
        <TeX>{"\\sqrt{1+9f}"}</TeX> while broadening{" "}
        <TeX>{"\\Gamma \\to \\sqrt{\\Gamma^2+(2f)^2}"}</TeX>. The functional forms (saturation, quadrature
        broadening) were chosen to create a generic &ldquo;more drive gives more signal but a worse peak&rdquo;
        trade-off with an interior optimum. They are not derived from atomic physics, and the constants are not
        calibrated to anything. In the high-noise scenario σ is multiplied by 3.
      </p>

      <Sub n="4.2" title="Objective function" />
      <p>The optimisation target is a slope-to-noise proxy:</p>
      <TeX block>{"J = \\frac{A}{\\Gamma\\,\\sigma}"}</TeX>
      <p>
        <b>Motivation.</b> The steepest slope of a Lorentzian of height A and FWHM Γ is{" "}
        <TeX>{"|\\partial y/\\partial x|_{\\max} = \\tfrac{3\\sqrt3}{4}\\,A/\\Gamma \\approx 1.30\\,A/\\Gamma"}</TeX>. If a
        quantity of interest moves the resonance by a small δx, the output changes by about slope × δx, and that
        change must be compared with the noise σ. J is therefore proportional to the output change per unit shift,
        measured in noise standard deviations. The constant 1.30 is dropped because it does not move the maximiser.
      </p>
      <p>
        <b>Why not maximise A alone?</b> Under this model, A increases monotonically with drive and coupling, so
        maximising A pushes both controls to 1, where the peak is broad and noisy. In 2D the A-maximising corner
        (1, 1) has J/J* = {f(cornerRatio(), 2)}.
      </p>
      <p>
        <b>Estimation from one noisy trace.</b> The optimisers never see J. They see{" "}
        <TeX>{"\\hat J = \\hat A/(\\hat\\Gamma\\hat\\sigma)"}</TeX>, obtained by fitting the 6-parameter model (A, x₀,
        Γ, b₀, b₁, b₂) with bounded trust-region least squares (<code>scipy.optimize.curve_fit</code>) and taking{" "}
        <TeX>{"\\hat\\sigma = \\sqrt{\\mathrm{RSS}/(N-6)}"}</TeX>.
      </p>
      <p>
        <b>Safeguards against numerical instability.</b> (i) <TeX>{"\\hat\\Gamma \\ge 3\\Delta x"}</TeX>; a narrower
        peak is not resolved by the scan, and without this bound a single noise spike fitted as an ultra-narrow peak
        sends <TeX>{"\\hat J\\to\\infty"}</TeX>. (ii) <TeX>{"\\hat\\sigma"}</TeX> is floored at 10⁻⁶. (iii) A detection
        gate: <TeX>{"\\hat A/\\mathrm{SE}(\\hat A) \\ge 5"}</TeX>, with SE taken from the fit covariance; otherwise{" "}
        <TeX>{"\\hat J = 0"}</TeX> (&ldquo;not detected&rdquo;). (iv) Fit failures, singular covariances, or a width on the
        lower bound also score 0. These rules make <TeX>{"\\hat J"}</TeX> drop abruptly to zero in low-signal regions;
        Section 5.9 tests whether they behave as intended.
      </p>
      <Note title="Three different objective values (used consistently throughout)">
        <p>
          <b>J</b>: the noise-free objective, computable only because the model is synthetic. It is used for
          evaluation and never shown to an optimiser. <b>Ĵ</b> (observed): the value estimated from the single noisy
          trace an optimiser receives; all selection decisions use only Ĵ. <b>Re-measured</b>: the mean of{" "}
          {cfg.n_reeval} new, independent Ĵ values at a fixed chosen point, used to quantify how much the observed
          value was inflated by noise.
        </p>
      </Note>
      <Note title="Limitation of the objective">
        <p>
          J is a simplified signal-quality proxy chosen for this study. It is not a validated sensitivity measure for
          Rydberg RF sensors or any real instrument. It ignores, among other things, the response of the resonance to
          the quantity being measured, correlated or non-Gaussian noise, systematic drifts and lineshapes that are not
          Lorentzian.
        </p>
      </Note>

      <Sub n="4.3" title="Experimental design" />
      <ul>
        <li>
          <b>Budget:</b> exactly {cfg.budget} evaluations per run for every method, enforced by the evaluator. The
          only exception is the 2⁴ reference grid, which uses 16.
        </li>
        <li>
          <b>Trials:</b> {cfg.n_trials} independent trials per (scenario, method), with seeds derived deterministically
          from base seed {cfg.base_seed} using NumPy&apos;s <code>SeedSequence</code>.
        </li>
        <li>
          <b>Common random numbers:</b> within a trial, every method draws measurement noise from the same stream, so
          comparisons between methods are paired and noise luck is shared.
        </li>
        <li>
          <b>Fresh re-measurement:</b> each method&apos;s final choice is re-measured on {cfg.n_reeval} new, independent
          noisy traces, using a stream shared across methods within a trial.
        </li>
        <li>
          <b>Ground truth:</b> J* (the noise-free maximum) is found by dense search plus L-BFGS-B polishing. This is
          possible only because the model is synthetic. It is used for evaluation, never by the optimisers.
        </li>
      </ul>

      <TableBlock
        n={3}
        caption="Scenarios and landscape structure. Volume fractions are Monte Carlo estimates (100,000 uniform points) of how much of the search box lies near the optimum. Grid ceilings are the best noise-free value among a grid's own points."
      >
        <table className="data">
          <thead>
            <tr>
              <th>Scenario</th>
              <th>d</th>
              <th>J*</th>
              <th>box with J ≥ 0.90 J*</th>
              <th>box with J ≥ 0.95 J*</th>
              <th>box with J &lt; 0.10 J*</th>
              <th>grid ceilings (J/J*)</th>
            </tr>
          </thead>
          <tbody>
            {SCENARIOS.map((k) => {
              const s = sc(k);
              return (
                <tr key={k}>
                  <td>{SCENARIO_LABEL[k]}</td>
                  <td>{s.dim}</td>
                  <td>{f(s.J_star, 2)}</td>
                  <td>{pct(s.structure["volume_fraction_ge_0.90"], 1)}</td>
                  <td>{pct(s.structure["volume_fraction_ge_0.95"], 2)}</td>
                  <td>{pct(s.structure["volume_fraction_lt_0.10"], 1)}</td>
                  <td>
                    {Object.entries(s.grid_best_possible_norm)
                      .map(([g, v]) => `${s.methods[g].label.replace("Grid search ", "")}: ${f(v)}`)
                      .join("; ")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableBlock>
      <Note title="The 4D scenario is a different, harder landscape, not a controlled test of dimensionality">
        <p>
          Going from 2D to 4D adds two controls with their own trade-offs (a narrow alignment tolerance, and averaging
          that trades noise against width). The near-optimal volume therefore shrinks from{" "}
          {pct(s2.structure["volume_fraction_ge_0.95"], 1)} to {pct(s4.structure["volume_fraction_ge_0.95"], 2)} of
          the box, and the zero-signal region grows from {pct(s2.structure["volume_fraction_lt_0.10"], 0)} to{" "}
          {pct(s4.structure["volume_fraction_lt_0.10"], 0)}. These changes come from both the dimension and the
          landscape&apos;s shape, and this design cannot separate the two. Differences between the 2D and 4D results
          should not be attributed to dimensionality alone.
        </p>
      </Note>

      <Sub n="4.4" title="Evaluation criteria" />
      <ul>
        <li>
          <b>Final quality</b> (primary): noise-free <TeX>{"J(\\mathbf u_{\\text{pick}})/J^*"}</TeX> of the point the
          method finally selects.
        </li>
        <li>
          <b>Convergence:</b> after i evaluations, the noise-free quality of the <em>current</em> choice (best observed
          so far). Reported as median and interquartile range (IQR) over trials.
        </li>
        <li>
          <b>First attainment vs retention</b> (kept separate): <em>first attainment</em> is the first i at which the
          current choice reaches 0.90 or 0.95 J*. <em>Retention</em> asks whether the choice at the end of the budget
          is still above that threshold. The current choice can get worse, when a lucky reading at a poorer point
          overtakes it.
        </li>
        <li>
          <b>Winner&apos;s curse:</b> (observed <TeX>{"\\hat J"}</TeX> at the pick − mean of {cfg.n_reeval} fresh
          re-measurements)/J*.
        </li>
        <li>
          <b>Runtime:</b> wall time, split into measurement time (trace generation and fit inside the evaluator) and
          optimiser overhead (everything else).
        </li>
        <li>
          <b>Statistics:</b> medians with bootstrap 95% CIs (10,000 resamples). Paired two-sided Wilcoxon
          signed-rank tests between primary methods on final quality, with a Holm correction within each scenario.
          The 5-vs-10 initial-point comparison is a separate sensitivity check, outside the corrected family.
        </li>
      </ul>
    </Section>
  );
}

// The A-maximising corner (1,1) in 2D, computed from the same (TypeScript-ported, parity-tested) model.
function cornerRatio() {
  return trueObjective(controlsToCharacteristics([1, 1])) / sc("2d_main").J_star;
}
