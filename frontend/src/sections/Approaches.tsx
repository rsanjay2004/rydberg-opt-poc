import { Cite, Section, Sub, TableBlock, TeX } from "@/components/ui";
import { results } from "@/lib/data";

export default function Approaches() {
  const B = results.meta.config.budget;
  return (
    <Section id="approaches" n={3} title="Optimisation approaches">
      <p>
        All methods search the box <TeX>{"\\mathbf{u}\\in[0,1]^d"}</TeX> (d = 2 or 4) and may obtain a score only by
        calling a shared evaluator, which refuses call {B + 1}. All use the same selection rule at the end: report the
        evaluated point with the highest <em>observed</em> score <TeX>{"\\hat J"}</TeX>. The first four designs are{" "}
        <em>non-adaptive</em>: every point is fixed before any score is seen. Bayesian optimisation is{" "}
        <em>adaptive</em>: each new point depends on the scores observed so far.
      </p>

      <Sub n="3.1" title="Grid search" />
      <p>
        A Cartesian grid with k levels per control: <TeX>{"k^d"}</TeX> points. In 2D, k = 7 gives 7² = {B} = the
        budget exactly. In 4D no equal-resolution grid other than 2⁴ = 16 fits within {B}, so the primary 4D grid is
        the 3⁴ = 81-point lattice, randomly permuted and cut off at {B} points (60% of the lattice). Two placements are
        reported: <em>inclusive</em> levels <TeX>{"\\{0, \\tfrac{1}{k-1}, \\dots, 1\\}"}</TeX> and{" "}
        <em>cell-centred</em> levels <TeX>{"\\{\\tfrac{i+0.5}{k}\\}"}</TeX>. Points are evaluated in random order so
        the convergence curves do not depend on an arbitrary sweep direction. A grid can never return anything
        better than its best lattice point, a fixed <em>ceiling</em> reported in Table 3.
      </p>

      <Sub n="3.2" title="Random search" />
      <p>
        <TeX>{"\\mathbf{u}_i \\sim \\mathcal{U}[0,1]^d"}</TeX> independently. Unlike a grid, every sample tries a new
        value of every control, which helps when only some controls matter <Cite k="bergstra2012" />.
      </p>

      <Sub n="3.3" title="Space-filling designs: Latin hypercube and scrambled Sobol" />
      <p>
        A Latin hypercube <Cite k="mckay1979" /> divides each control&apos;s range into {B} equal strata and samples
        each stratum exactly once. Every one-dimensional projection is therefore evenly spread, while the pairing
        across controls is random. A scrambled Sobol sequence is a low-discrepancy sequence: every prefix is evenly
        spread, so it is evaluated in sequence order. Its balance guarantees hold exactly only at powers of two, and
        {" "}{B} is not one; this is a documented compromise. Both designs are still non-adaptive. They test whether
        BO&apos;s gains come from adapting to observations, or simply from covering the box more evenly than a grid or
        independent random samples.
      </p>

      <Sub n="3.4" title="Bayesian optimisation with a Gaussian process and Expected Improvement" />
      <p>
        <b>Surrogate.</b> The unknown objective is modelled as a Gaussian process <Cite k="rasmussen2006" />,{" "}
        <TeX>{"f \\sim \\mathcal{GP}(m, k)"}</TeX>, observed with noise:{" "}
        <TeX>{"\\hat J_i = f(\\mathbf{u}_i) + \\varepsilon_i,\\ \\varepsilon_i \\sim \\mathcal{N}(0,\\sigma_n^2)"}</TeX>.
        Outputs are standardised, and the kernel is
      </p>
      <TeX block>
        {"k(\\mathbf{u},\\mathbf{u}') = C\\,\\Big(1+\\sqrt5\\,r+\\tfrac53 r^2\\Big)e^{-\\sqrt5\\,r} + \\sigma_n^2\\,\\delta_{\\mathbf{u}\\mathbf{u}'},\\qquad r^2=\\sum_{j=1}^d \\frac{(u_j-u'_j)^2}{\\ell_j^2}"}
      </TeX>
      <p>
        This is a Matérn-5/2 kernel with one length scale <TeX>{"\\ell_j"}</TeX> per control plus a white-noise term.
        The hyperparameters <TeX>{"(C,\\ell_1,\\dots,\\ell_d,\\sigma_n^2)"}</TeX> are refitted after every evaluation
        by maximising the log marginal likelihood (starting from fixed initial values plus 2 random restarts). Given n observations{" "}
        <TeX>{"(\\mathbf{U}, \\hat{\\mathbf{J}})"}</TeX>, the posterior mean and variance at a candidate point are
      </p>
      <TeX block>
        {"\\mu(\\mathbf{u}) = \\mathbf{k}_*^\\top (K + \\sigma_n^2 I)^{-1}\\hat{\\mathbf{J}},\\qquad s^2(\\mathbf{u}) = k(\\mathbf{u},\\mathbf{u}) - \\mathbf{k}_*^\\top (K+\\sigma_n^2 I)^{-1}\\mathbf{k}_*"}
      </TeX>
      <p>
        For the acquisition step, the noise variance is removed so that <TeX>{"s"}</TeX> describes uncertainty about
        the <em>underlying</em> function, not about the next noisy reading.
      </p>
      <p>
        <b>Acquisition.</b> Expected Improvement <Cite k="jones1998" /> over the incumbent{" "}
        <TeX>{"\\mu^* = \\max_i \\mu(\\mathbf{u}_i)"}</TeX>, the best posterior mean at an evaluated point. The raw
        best <TeX>{"\\hat J"}</TeX> is not used here because it is biased upward by noise:
      </p>
      <TeX block>
        {"\\mathrm{EI}(\\mathbf{u}) = (\\mu-\\mu^*-\\xi)\\,\\Phi(z) + s\\,\\varphi(z),\\qquad z = \\frac{\\mu-\\mu^*-\\xi}{s}"}
      </TeX>
      <p>
        The first term rewards points predicted to be good (exploitation). The second rewards points the model is
        unsure about (exploration). Here <TeX>{"\\xi = 0.01\\,\\mathrm{sd}(\\hat{\\mathbf J})"}</TeX>. EI is maximised
        by scoring 1000·d random candidates and refining the best 5 with bounded L-BFGS-B. The first{" "}
        <TeX>{"n_0"}</TeX> points are uniform random and count towards the budget. The scenario&apos;s primary
        setting is <TeX>{"n_0 = 5"}</TeX> in 2D and <TeX>{"n_0 = 10"}</TeX> in 4D, and the other value is run as a
        sensitivity check.
      </p>

      <TableBlock n={2} caption="Summary of the methods compared.">
        <table className="data text">
          <thead>
            <tr>
              <th>Method</th>
              <th>Adaptive?</th>
              <th>Uses budget</th>
              <th>Main assumption</th>
              <th>Typical weakness</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Grid</td><td>no</td><td>k<sup>d</sup> ≤ {B}</td><td>none (fixed lattice)</td><td>ceiling set by resolution; repeats values of unimportant controls</td></tr>
            <tr><td>Random</td><td>no</td><td>{B}</td><td>none</td><td>clumps and gaps by chance</td></tr>
            <tr><td>Latin hypercube / Sobol</td><td>no</td><td>{B}</td><td>none</td><td>even coverage, but no concentration near good regions</td></tr>
            <tr><td>Bayesian optimisation</td><td>yes</td><td>{B} (incl. n₀)</td><td>smooth objective, roughly constant noise</td><td>computational overhead; model mismatch (here: the detection gate)</td></tr>
          </tbody>
        </table>
      </TableBlock>
    </Section>
  );
}
