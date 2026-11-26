import { ReferenceList, Section, Sub } from "@/components/ui";
import { results } from "@/lib/data";
import { secs } from "@/lib/format";
import { site } from "@/site.config";

export default function Reproduction() {
  const meta = results.meta;
  const env = meta.environment;
  return (
    <Section id="reproduction" n={8} title="Reproduction instructions and source code">
      <p>
        Source code, raw results and the scripts that produce every number on this page:{" "}
        <a href={site.repoUrl}>{site.repoUrl}</a>
      </p>
      <Sub n="8.1" title="Commands" />
      <pre className="overflow-x-auto border border-rule bg-white p-3 font-mono text-[0.75rem] leading-relaxed">
{`python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest                                    # unit, validation and provenance tests
python -m experiments.run_experiments     # all runs -> results/raw_runs.json (~${secs(meta.total_wall_time_s)} on ${meta.workers} cores)
python -m experiments.analysis            # -> results/summary.json
python -m experiments.fit_robustness      # -> results/fit_robustness.json
python -m experiments.make_figures        # -> results/figures/*.png
python -m experiments.report              # -> results/RESULTS.md
python -m experiments.export_frontend     # copy results into frontend/
python -m experiments.verify_provenance   # check results <-> source code <-> website data
cd frontend && npm ci && npm run lint && npm test && npm run build`}
      </pre>
      <Sub n="8.2" title="Recorded environment for the published results" />
      <ul className="font-sans text-[0.8rem]">
        <li>
          Python {env.python}; NumPy {env.numpy}; SciPy {env.scipy}; scikit-learn {env.scikit_learn}; platform{" "}
          {env.platform}
        </li>
        <li>
          Base seed {meta.config.base_seed}; {meta.config.n_trials} trials; budget {meta.config.budget}; selection rule:{" "}
          {meta.config.selection_rule}
        </li>
        <li>
          Provenance ({meta.provenance.captured}): SHA-256 of the result-generating source files{" "}
          <code className="break-all">{meta.provenance.experiment_source.combined_sha256}</code>; of the analysis code{" "}
          <code className="break-all">{results.analysis_provenance.analysis_source.combined_sha256}</code>; of the raw
          results file <code className="break-all">{results.analysis_provenance.input_raw_runs_sha256}</code>. Per-file
          hashes are stored in the results files and checked by <code>verify_provenance</code>.
        </li>
        <li>
          Re-running on the same platform and library versions reproduced earlier runs bit-for-bit. A different CPU,
          BLAS library or package version may change the last digits of GP fits, and through them which points BO
          proposes. Summary statistics should then agree closely but not exactly.
        </li>
      </ul>

      <Sub n="8.3" title="Disclosure of AI-assisted development" />
      <p>
        This project was initiated and directed by Rajkumar Sanjay. Claude (Anthropic) assisted substantially with
        the implementation, documentation and visualisation. ChatGPT (OpenAI) assisted with methodology suggestions,
        technical review and release preparation. All reported numbers are produced by the code in the repository;
        none were written by hand.
      </p>

      <Sub n="8.4" title="References" />
      <p className="font-sans text-[0.8rem] text-muted">
        Each entry lists what it was checked against. Background works [1–4] provide context only; none of them
        validates the synthetic model or objective used here, and this study does not reproduce any experimental
        system described in them.
      </p>
      <ReferenceList />
    </Section>
  );
}
