import { Section, Sub } from "@/components/ui";
import { results } from "@/lib/data";

export default function Limitations() {
  const n = results.meta.config.n_trials;
  return (
    <Section id="limitations" n={7} title="Assumptions, limitations and future investigations">
      <Sub n="7.1" title="The synthetic signal model" />
      <ul>
        <li>
          <b>Lineshape.</b> A single symmetric Lorentzian with fixed centre x₀ = 0 and a polynomial baseline. Real
          spectroscopic features can be asymmetric, split into several peaks, drift in position, or sit on baselines
          (e.g. fringes) that a quadratic does not capture. Here the fit model matches the generator exactly, which
          makes estimation easier than it would be on real data.
        </li>
        <li>
          <b>Noise.</b> Independent, Gaussian, constant across the scan, and stationary across evaluations. Correlated
          noise, outliers, 1/f drift and time-dependent changes between evaluations are absent.
        </li>
        <li>
          <b>Control mapping.</b> Invented saturation and broadening forms with arbitrary constants. Each scenario is a
          single smooth, single-peaked landscape; results on multi-modal or ridge-shaped landscapes may differ.
        </li>
        <li>
          <b>Objective.</b> J = A/(Γσ) is a generic proxy (Section 4.2), not a validated sensor-sensitivity measure.
        </li>
      </ul>

      <Sub n="7.2" title="The detection gate" />
      <ul>
        <li>
          The threshold Z ≥ 5 is a heuristic. It is justified by an empirical null on this model only, and the
          covariance-based SE is less reliable near the threshold (Section 5.9).
        </li>
        <li>
          The gate makes Ĵ discontinuous: setting it to 0 throws away the information that a weak peak is
          &ldquo;almost&rdquo; detectable, and creates a flat zero region that gives an optimiser no direction.
        </li>
        <li>
          Re-measured means near the threshold are biased low by the zeros, so noise-free J is used as the primary
          metric.
        </li>
      </ul>

      <Sub n="7.3" title="Assumptions of the Gaussian process" />
      <ul>
        <li>
          <b>Smoothness and stationarity.</b> A Matérn-5/2 kernel with one length scale per control assumes J varies
          smoothly and equally quickly everywhere. The jump to zero at the detection gate and the plateau near the
          optimum violate this.
        </li>
        <li>
          <b>Constant (homoscedastic) noise.</b> One noise variance is shared by all inputs. Section 5.9 shows the
          error in Ĵ depends on the signal level, with a heavier upper tail at low signal. A model with input-dependent
          noise or an output transformation might handle this better.
        </li>
        <li>
          <b>Hyperparameter fitting from few points.</b> With 5–10 initial points the marginal-likelihood fit can be
          poorly determined, and the bounds on length scale and noise (0.03–3, 10⁻⁶–1) were chosen by me rather than
          derived.
        </li>
      </ul>

      <Sub n="7.4" title="Experimental design" />
      <ul>
        <li>
          {n} trials per configuration resolve differences of a few percent of J* only when the variance is low;
          several comparisons are inconclusive rather than negative.
        </li>
        <li>
          The 4D scenario changes both dimension and landscape structure, so its effects cannot be attributed to
          either one alone.
        </li>
        <li>
          Every evaluation costs the same (Section 6.7), and comparisons are at equal evaluation counts, not equal
          wall-clock time.
        </li>
        <li>
          All methods use one final-selection rule (best observed). Model-based or replicated selection was examined
          only descriptively.
        </li>
        <li>
          J* is known only because the model is synthetic. A real experiment could not report regret this way.
        </li>
      </ul>

      <Sub n="7.5" title="Possible future investigations" />
      <ol>
        <li>
          <b>Separate dimension from structure:</b> embed the 2D landscape in 4D with two inactive controls, and
          separately vary the size of the near-optimal region at fixed dimension.
        </li>
        <li>
          <b>Cost-aware optimisation:</b> make the cost of a measurement depend on the averaging control and compare
          EI-per-unit-cost or fixed-time budgets.
        </li>
        <li>
          <b>Noise-robust selection and acquisition:</b> re-measure the top candidates before the final choice; try
          noisy-EI-style or knowledge-gradient acquisitions and input-dependent noise models.
        </li>
        <li>
          <b>More realistic signals:</b> replace the Lorentzian with a lineshape model taken from the published
          literature on EIT spectra, ideally with guidance from people who run such experiments, and add drift and
          correlated noise.
        </li>
        <li>
          <b>Validation on real data:</b> the methodology would need to be repeated on measured spectra before any
          conclusion could be transferred to an instrument.
        </li>
      </ol>
    </Section>
  );
}
