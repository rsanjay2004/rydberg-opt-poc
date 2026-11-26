import { Cite, Section, TableBlock } from "@/components/ui";
import { results } from "@/lib/data";

export default function Motivation() {
  const cfg = results.meta.config;
  return (
    <Section id="motivation" n={1} title="Research motivation and problem statement">
      <p>
        Rydberg-atom sensors measure radio-frequency and microwave electric fields through a spectroscopic resonance
        in an atomic vapour, read out using electromagnetically induced transparency (EIT) <Cite k={["sedlacek2012", "fleischhauer2005"]} />.
        In such a readout, the incident field shows up as a splitting or amplitude change of transmission peaks, and
        the review by Fan et al. discusses what limits sensitivity <Cite k="fan2015" />. Tuning the experimental
        settings that shape such a resonance is a natural optimisation problem. Each measurement is noisy, the
        relationship between settings and signal quality is not known in closed form, and every evaluation costs
        laboratory time. Gaussian-process (GP) based optimisers have been applied to comparable problems in
        atomic-physics experiments <Cite k="wigley2016" />.
      </p>
      <p>
        I do not have access to such an experiment. This project therefore studies the <em>methodology</em> on a
        generic synthetic stand-in: given a fixed budget of {cfg.budget} noisy evaluations, how do common search
        strategies compare at finding control settings that maximise a signal-quality proxy, and how reliably and at
        what computational cost do they do it?
      </p>
      <h3>Research questions</h3>
      <ol>
        <li>
          <b>RQ1.</b> Under an equal budget of {cfg.budget} evaluations, how close to the true optimum is the setting
          each method finally selects: grid search, random search, Latin hypercube / Sobol designs, and GP Bayesian
          optimisation?
        </li>
        <li>
          <b>RQ2.</b> How do the conclusions change with higher measurement noise, and with a 4-control problem whose
          landscape is both higher-dimensional and differently shaped?
        </li>
        <li>
          <b>RQ3.</b> How often does noise cause a method to select a point that only <em>appeared</em> good (the
          winner&apos;s curse)?
        </li>
        <li>
          <b>RQ4.</b> What does the adaptivity of Bayesian optimisation cost in computation, and when does that cost
          matter compared with the measurement time?
        </li>
      </ol>
      <TableBlock n={1} caption="What comes from the literature and what is an assumption introduced by this study.">
        <table className="data text">
          <thead>
            <tr>
              <th>Topic</th>
              <th>Published context (cited)</th>
              <th>Assumption introduced here (not validated)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Sensor readout</td>
              <td>RF fields are read out through EIT resonances in Rydberg vapour cells <Cite k={["sedlacek2012", "fan2015"]} />.</td>
              <td>The signal is a single Lorentzian peak on a quadratic baseline with white Gaussian noise.</td>
            </tr>
            <tr>
              <td>Signal quality</td>
              <td>Resonance features and noise limit sensitivity <Cite k="fan2015" />.</td>
              <td>Quality is summarised by J = Â/(Γ̂·σ̂), a generic slope-to-noise proxy.</td>
            </tr>
            <tr>
              <td>Controls</td>
              <td>EIT depends on the applied optical fields <Cite k="fleischhauer2005" />.</td>
              <td>
                Abstract knobs (&ldquo;drive&rdquo;, &ldquo;coupling&rdquo;, &ldquo;alignment&rdquo;, &ldquo;averaging&rdquo;) with invented
                saturating and broadening trade-offs. No physical units or atomic physics.
              </td>
            </tr>
            <tr>
              <td>Optimiser</td>
              <td>GP-based online optimisation has been used on atomic experiments <Cite k="wigley2016" />; Expected Improvement <Cite k="jones1998" />.</td>
              <td>Hyperparameters, kernel and budget were chosen for this study and not tuned to any experiment.</td>
            </tr>
          </tbody>
        </table>
      </TableBlock>
    </Section>
  );
}
