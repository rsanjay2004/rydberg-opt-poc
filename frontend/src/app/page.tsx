import { site } from "@/site.config";
import Motivation from "@/sections/Motivation";
import ExplorerSection from "@/sections/ExplorerSection";
import Approaches from "@/sections/Approaches";
import Methodology from "@/sections/Methodology";
import ResultsSection from "@/sections/ResultsSection";
import Discussion from "@/sections/Discussion";
import Limitations from "@/sections/Limitations";
import Reproduction from "@/sections/Reproduction";

const NAV = [
  ["motivation", "Motivation"],
  ["explorer", "Signal explorer"],
  ["approaches", "Methods"],
  ["methodology", "Methodology"],
  ["results", "Results"],
  ["discussion", "Discussion"],
  ["limitations", "Limitations"],
  ["reproduction", "Reproduction"],
] as const;

export default function Page() {
  return (
    <>
      <nav className="sticky top-0 z-10 border-b border-rule bg-paper/95 font-sans text-[0.78rem] backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl gap-4 overflow-x-auto px-5 py-2 whitespace-nowrap">
          {NAV.map(([id, label], i) => (
            <a key={id} href={`#${id}`} className="text-muted hover:text-navy">
              {i + 1}. {label}
            </a>
          ))}
        </div>
      </nav>
      <main className="mx-auto max-w-3xl px-5 pb-24">
        <header className="pt-12 pb-8">
          <p className="font-sans text-[0.75rem] tracking-wide text-muted uppercase">
            Independent computational proof of concept · {site.date}
          </p>
          <h1 className="mt-2 text-3xl leading-tight font-semibold">{site.title}</h1>
          <p className="mt-3 text-lg text-muted">{site.subtitle}</p>
          <p className="mt-4 font-sans text-sm">
            {site.author} · {site.affiliation}
          </p>
          <div className="mt-6 border border-ink/70 px-4 py-3 font-sans text-[0.82rem] leading-relaxed">
            <b>Scope.</b> All data on this page come from a deliberately simplified, generic synthetic signal model
            (a Lorentzian peak on a polynomial baseline with Gaussian noise). This is a study of optimisation
            <em> methodology</em>. It is not a simulation of a Rydberg-atom RF sensor or of electromagnetically induced
            transparency, its parameters are not calibrated to any instrument, and no result here should be read as a
            statement about real sensor performance.
          </div>
        </header>
        <Motivation />
        <ExplorerSection />
        <Approaches />
        <Methodology />
        <ResultsSection />
        <Discussion />
        <Limitations />
        <Reproduction />
      </main>
    </>
  );
}
