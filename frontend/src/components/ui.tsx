import katex from "katex";
import type { ReactNode } from "react";
import { allRefs, refNumber } from "@/lib/data";

export function Section({ id, n, title, children }: { id: string; n: number; title: string; children: ReactNode }) {
  return (
    <section id={id} className="border-t border-rule pt-10 pb-6">
      <h2 className="mb-4 text-2xl font-semibold tracking-tight">
        <span className="mr-3 font-sans text-navy">{n}.</span>
        {title}
      </h2>
      <div className="prose-lab">{children}</div>
    </section>
  );
}

export function Sub({ id, n, title }: { id?: string; n: string; title: string }) {
  return (
    <h3 id={id} className="!mt-8">
      <span className="mr-2 font-sans text-navy">{n}</span>
      {title}
    </h3>
  );
}

export function Figure({ n, caption, children, wide }: { n: number; caption: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <figure className={`my-6 ${wide ? "lg:-mx-24" : ""}`}>
      <div className="border border-rule bg-white p-3">{children}</div>
      <figcaption className="mt-2 font-sans text-[0.8rem] leading-snug text-muted">
        <span className="font-semibold text-ink">Figure {n}.</span> {caption}
      </figcaption>
    </figure>
  );
}

export function TableBlock({ n, caption, children }: { n: number; caption: ReactNode; children: ReactNode }) {
  return (
    <div className="my-6 overflow-x-auto">
      <p className="!mb-1 font-sans text-[0.8rem] leading-snug text-muted">
        <span className="font-semibold text-ink">Table {n}.</span> {caption}
      </p>
      {children}
    </div>
  );
}

/** Server-side KaTeX rendering (no client JavaScript for maths). */
export function TeX({ children, block }: { children: string; block?: boolean }) {
  const html = katex.renderToString(children, { displayMode: !!block, throwOnError: true, output: "html" });
  return block ? (
    <div className="my-3 overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  );
}

export function Cite({ k }: { k: string | string[] }) {
  const keys = Array.isArray(k) ? k : [k];
  return (
    <span className="font-sans text-[0.85em]">
      [
      {keys.map((key, i) => {
        const n = refNumber(key);
        if (n === 0) throw new Error(`unknown reference ${key}`);
        return (
          <span key={key}>
            {i > 0 && ", "}
            <a href={`#ref-${key}`} className="!no-underline">
              {n}
            </a>
          </span>
        );
      })}
      ]
    </span>
  );
}

export function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="my-5 border-l-2 border-navy bg-navy-soft/60 px-4 py-3 font-sans text-[0.85rem] leading-relaxed">
      <p className="!my-0 font-semibold">{title}</p>
      <div className="[&>p]:!my-1">{children}</div>
    </div>
  );
}

export function ReferenceList() {
  return (
    <ol className="!list-none !pl-0 font-sans text-[0.8rem]">
      {allRefs.map((r, i) => (
        <li key={r.key} id={`ref-${r.key}`} className="mb-3 grid grid-cols-[2rem_1fr]">
          <span className="text-muted">[{i + 1}]</span>
          <span>
            {r.authors} ({r.year}). <em>{r.title}</em>. {r.venue}.{" "}
            {r.doi ? (
              <a href={`https://doi.org/${r.doi}`}>doi:{r.doi}</a>
            ) : (
              <a href={r.url}>{r.url}</a>
            )}
            <br />
            <span className="text-muted">
              Cited for ({r.topic}): {r.relevance}
            </span>
            <br />
            <span className="text-muted">Checked against: {r.verified_against}.</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
