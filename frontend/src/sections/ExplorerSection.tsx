import SignalExplorer from "@/components/SignalExplorer";
import { Figure, Section } from "@/components/ui";
import { sc } from "@/lib/data";

export default function ExplorerSection() {
  return (
    <Section id="explorer" n={2} title="Interactive synthetic signal explorer">
      <p className="!mt-0 border border-dashed border-rule px-3 py-2 font-sans text-[0.8rem] text-muted">
        <b className="text-ink">Illustrative only.</b> This explorer runs a TypeScript copy of the signal model in
        your browser, with its own noise generator. It is separate from the benchmark. Every number in Section 5
        comes from the Python experiment output, not from this widget. The copy is tested against Python reference
        values to 12 decimal places.
      </p>
      <p>
        The first mode shows the separation the study depends on. Optimisers adjust <em>control parameters</em>;
        those determine hidden <em>signal characteristics</em> (amplitude, width, baseline, noise); the optimiser
        only observes a noisy trace. The second mode lets you set the characteristics directly, to build intuition
        for how each one affects the measured trace.
      </p>
      <Figure
        n={1}
        caption={
          <>
            Synthetic trace on a 201-point scan from x = −10 to 10 (arbitrary units). Dots: one noisy realisation.
            Solid line: noise-free signal. Dashed: baseline. Orange bar: full width at half maximum Γ. Defaults are
            close to the 2D optimum. Raising <em>drive</em> past it increases A but broadens the peak and raises σ,
            so J = A/(Γσ) falls.
          </>
        }
      >
        <SignalExplorer jStar2d={sc("2d_main").J_star} jStar4d={sc("4d_stress").J_star} />
      </Figure>
    </Section>
  );
}
