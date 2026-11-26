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
        Source repository:{" "}
        {site.repoIsPlaceholder ? (
          <span>
            <code>{site.repoUrl}</code> <span className="font-sans text-[0.8rem] text-muted">(placeholder: link will be added on publication)</span>
          </span>
        ) : (
          <a href={site.repoUrl}>{site.repoUrl}</a>
        )}
      </p>
      <Sub n="8.1" title="Commands" />
      <pre className="overflow-x-auto border border-rule bg-white p-3 font-mono text-[0.75rem] leading-relaxed">
{`python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest                                    # unit tests (signal, objective, budget)
python -m experiments.run_experiments     # all runs -> results/raw_runs.json (~${secs(meta.total_wall_time_s)} on ${meta.workers} cores)
python -m experiments.analysis            # -> results/summary.json
python -m experiments.fit_robustness      # -> results/fit_robustness.json
python -m experiments.make_figures        # -> results/figures/*.png
python -m experiments.report              # -> results/RESULTS.md
python -m experiments.export_frontend     # copy results into frontend/
cd frontend && npm ci && npm test && npm run build`}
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
          SHA-256 of the experiment source files used: <code className="break-all">{meta.source_sha256}</code>
        </li>
        <li>
          Re-running on the same platform and library versions reproduced earlier runs bit-for-bit. A different CPU,
          BLAS library or package version may change the last digits of GP fits, and through them which points BO
          proposes. Summary statistics should then agree closely but not exactly.
        </li>
      </ul>

      <Sub n="8.3" title="Disclosure of AI-assisted development" />
      <p>
        The code, documentation and this website were developed with the assistance of an AI model (Claude, by
        Anthropic), working under my direction. I set the research question, requirements and constraints, reviewed
        the design decisions and assumptions at each stage, asked for changes (including the space-filling baselines,
        grid ceilings, runtime analysis and robustness checks added after my review), ran the tests and reproduced
        the results independently. Every number reported here was produced by the code in the repository, not written
        by hand or by the AI. Responsibility for the content, and for any errors, is mine.
      </p>

      <Sub n="8.4" title="References" />
      <p className="font-sans text-[0.8rem] text-muted">
        All DOIs were checked against publisher or index pages. Background works [1–4] provide context only; none of
        them validates the synthetic model or objective used here.
      </p>
      <ReferenceList />
    </Section>
  );
}
