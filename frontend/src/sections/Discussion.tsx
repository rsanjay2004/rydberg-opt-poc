import { Section, Sub } from "@/components/ui";
import { m, robustness, sc } from "@/lib/data";
import { f, pct, pval, secs } from "@/lib/format";
import { controlsToCharacteristics, trueObjective } from "@/lib/signalModel";

const med = (s: string, k: string) => m(s, k).final_true_norm.median;
const holm = (s: string, c: string) => sc(s).comparisons[c].wilcoxon_p_holm ?? NaN;
const e95 = (s: string, k: string) => m(s, k).efficiency["0.95"];
const e90 = (s: string, k: string) => m(s, k).efficiency["0.90"];

/** J/J* in 4D at the optimum but with the averaging control set to f (from the parity-tested model). */
function avgRatio(fv: number) {
  const u = [...sc("4d_stress").u_star];
  u[3] = fv;
  return trueObjective(controlsToCharacteristics(u)) / sc("4d_stress").J_star;
}

export default function Discussion() {
  const S2 = "2d_main", SH = "2d_high_noise", S4 = "4d_stress";
  const postMeanBetter = (["2d_main", "2d_high_noise", "4d_stress"] as const).flatMap((s) =>
    (["bo_init5", "bo_init10"] as const).map((k) => {
      const mm = m(s, k);
      return (mm.bo_posterior_recommendation_true_norm?.mean ?? 0) > mm.final_true_norm.mean;
    }),
  );
  return (
    <Section id="discussion" n={6} title="Discussion of findings">
      <p>
        All statements below refer to this synthetic model and these settings. They describe how the methods
        behaved here and are not general rankings of the methods.
      </p>

      <Sub n="6.1" title="2D: every method gets close; BO's edge over a space-filling design is not significant" />
      <p>
        In the main 2D scenario every primary method finished with a median above 0.95 J*. BO with 5 initial points
        had the highest median ({f(med(S2, "bo_init5"))}, against {f(med(S2, "grid"))} for the grid,{" "}
        {f(med(S2, "random"))} for random search and {f(med(S2, "lhs"))} for the Latin hypercube). Its advantage over
        grid and random search survives the Holm correction (p = {pval(holm(S2, "grid_vs_bo_init5"))} and{" "}
        {pval(holm(S2, "random_vs_bo_init5"))}). Its advantage over the Latin hypercube does not (p ={" "}
        {pval(holm(S2, "bo_init5_vs_lhs"))}). This matches the landscape: about{" "}
        {pct(sc(S2).structure["volume_fraction_ge_0.90"], 0)} of the 2D box lies within 10% of the optimum, so evenly
        spread non-adaptive samples are very likely to land near it. The data do not support claiming that BO is
        better than a good space-filling design in this 2D setting.
      </p>
      <p>
        <b>Unexpected: BO was slower at the start.</b> The median trial first reached 0.90 J* after{" "}
        {f(e90(S2, "grid").median_evals_to_first_attainment, 1)} evaluations for the grid and{" "}
        {f(e90(S2, "lhs").median_evals_to_first_attainment, 1)} for the Latin hypercube, but{" "}
        {f(e90(S2, "bo_init5").median_evals_to_first_attainment, 1)} for BO (5 initial points). BO spends its first
        evaluations on random initialisation and early exploration, while the model is still uncertain. &ldquo;BO is
        more sample-efficient&rdquo; was not true for very small budgets here.
      </p>

      <Sub n="6.2" title="Reaching a good point is not the same as keeping it" />
      <p>
        Separating first attainment from retention changes the picture. In 2D main, the grid&apos;s choice reached
        0.95 J* at some point in {pct(e95(S2, "grid").fraction_first_attained)} of trials, but only{" "}
        {pct(e95(S2, "grid").fraction_retained_at_end)} still met it at the end. For random search the figures were{" "}
        {pct(e95(S2, "random").fraction_first_attained)} and {pct(e95(S2, "random").fraction_retained_at_end)}. For BO
        they were {pct(e95(S2, "bo_init5").fraction_first_attained)} and {pct(e95(S2, "bo_init5").fraction_retained_at_end)}.
        Under high noise the share of trials that reached 0.95 and then lost it was{" "}
        {pct(e95(SH, "grid").fraction_attained_then_lost)} for the grid and{" "}
        {pct(e95(SH, "bo_init5").fraction_attained_then_lost)} for BO.
      </p>
      <p>
        The mechanism is visible in Figure 2 and Section 5.9. The estimate Ĵ is noisiest where the signal is weakest:
        for detected 2D fits, the relative error of Ĵ has a 5th percentile of{" "}
        {pct(robustness.A_outcomes_over_box["2d"].ok_fit_relative_error_of_J.p05)} but a 99th percentile of +
        {pct(robustness.A_outcomes_over_box["2d"].ok_fit_relative_error_of_J.p99)} (Table 10). Among 49 evaluations,
        one lucky reading at a mediocre low-signal point can overtake a genuinely good point and become the final
        choice.
      </p>
      <p>
        <b>A counter-intuitive detail.</b> BO&apos;s mean winner&apos;s curse in 2D main (
        {f(m(S2, "bo_init5").winners_curse_norm.mean)}) was <em>larger</em> than the grid&apos;s (
        {f(m(S2, "grid").winners_curse_norm.mean)}), yet its final choices were better. A plausible explanation, not
        tested directly: BO concentrates its evaluations near the optimum, so the maximum of many similar noisy
        readings is strongly inflated, but whichever of them wins is still a genuinely good point. For non-adaptive
        designs, the dangerous competitors are poor points with heavy-tailed noise. The size of the winner&apos;s
        curse alone therefore does not show how harmful it is.
      </p>
      <p>
        <b>Selection rule.</b> Choosing BO&apos;s final answer as the evaluated point with the highest GP posterior
        mean, rather than the highest raw reading, gave a higher mean quality in{" "}
        {postMeanBetter.filter(Boolean).length} of {postMeanBetter.length} BO configurations. The medians were not
        uniformly better (for example {f(m(SH, "bo_init5").bo_posterior_recommendation_true_norm?.median)} vs{" "}
        {f(med(SH, "bo_init5"))} in 2D high noise with n₀ = 5). This was not tested statistically. Using the same
        argmax rule for every method keeps the comparison fair, but in practice a model-based or replicated final
        selection is worth investigating.
      </p>

      <Sub n="6.3" title="Higher noise narrows the differences" />
      <p>
        Tripling σ lowered every method&apos;s results (BO median {f(med(SH, "bo_init5"))}, grid {f(med(SH, "grid"))},
        Latin hypercube {f(med(SH, "lhs"))}, random {f(med(SH, "random"))}). After correction, only BO versus random
        search remains significant (p = {pval(holm(SH, "random_vs_bo_init5"))}). BO versus the Latin hypercube had a
        raw p of {pval(sc(SH).comparisons.bo_init5_vs_lhs.wilcoxon_p)} but a corrected p of{" "}
        {pval(holm(SH, "bo_init5_vs_lhs"))}, and BO versus the grid was not significant (
        {pval(holm(SH, "grid_vs_bo_init5"))}). The GP attributed a larger share of the variance to noise (fitted noise
        fraction {f(m(SH, "bo_init5").bo_final_noise_fraction?.median, 2)} versus{" "}
        {f(m(S2, "bo_init5").bo_final_noise_fraction?.median, 2)} in 2D main), consistent with a flatter, less
        informative surrogate. With 30 trials, effects of a few percent of J* cannot be resolved reliably at this noise
        level.
      </p>

      <Sub n="6.4" title="4D (a different, harder landscape): a large, consistent advantage for BO" />
      <p>
        In 4D, BO with 10 initial points reached a median of {f(med(S4, "bo_init10"))}. The Latin hypercube reached{" "}
        {f(med(S4, "lhs"))}, random search {f(med(S4, "random"))} and the truncated grid {f(med(S4, "grid_trunc3"))}.
        BO beat the Latin hypercube in {sc(S4).comparisons.bo_init10_vs_lhs.wins} of 30 paired trials (Holm-corrected{" "}
        {holm(S4, "bo_init10_vs_lhs") < 0.001 ? "p < 0.001" : `p = ${pval(holm(S4, "bo_init10_vs_lhs"))}`}). The grid&apos;s result is fully explained by its ceiling: the best point
        on its lattice is {f(sc(S4).grid_best_possible_norm.grid_trunc3)} J*, and even the cell-centred 3⁴ lattice
        tops out at {f(sc(S4).grid_best_possible_norm.grid_trunc3_centred)}. Here the grid could not have done better,
        so the comparison measures the lattice resolution rather than a search strategy. Space-filling designs beat
        random search only slightly and not significantly (Latin hypercube vs random, p ={" "}
        {pval(holm(S4, "random_vs_lhs"))}).
      </p>
      <p>
        As stated in Section 4.3, this scenario differs from 2D in both dimension and landscape shape: the region
        within 5% of the optimum is {pct(sc(S4).structure["volume_fraction_ge_0.95"], 2)} of the box, against{" "}
        {pct(sc(S2).structure["volume_fraction_ge_0.95"], 1)} in 2D. The larger BO advantage is consistent with
        adaptivity paying off when good regions are small, but this design cannot separate &ldquo;more
        dimensions&rdquo; from &ldquo;narrower optimum&rdquo;.
      </p>

      <Sub n="6.5" title="5 vs 10 initial points: no reliable difference" />
      <p>
        No scenario showed a statistically significant difference between 5 and 10 initial points (paired Wilcoxon p ={" "}
        {pval(sc(S2).comparisons.bo_init5_vs_bo_init10.wilcoxon_p)}, {pval(sc(SH).comparisons.bo_init5_vs_bo_init10.wilcoxon_p)}{" "}
        and {pval(sc(S4).comparisons.bo_init5_vs_bo_init10.wilcoxon_p)}). In 4D, the bootstrap interval of the mean
        difference only just excludes zero, while the rank test does not reject; I read this as inconclusive. The
        tested range (5 vs 10 of 49) is narrow, so a larger initial design might still matter.
      </p>

      <Sub n="6.6" title="Computational overhead versus measurement cost" />
      <p>
        In this synthetic setting one evaluation takes about{" "}
        {secs(m(S2, "random").runtime.measurement_time_per_evaluation_s.median)}, while BO adds about{" "}
        {secs(m(S2, "bo_init5").runtime.overhead_per_evaluation_s.median)} (2D) to{" "}
        {secs(m(S4, "bo_init10").runtime.overhead_per_evaluation_s.median)} (4D) per evaluation for GP fitting and
        acquisition search. For a fast simulator that makes BO&apos;s wall time {f(m(S2, "bo_init5").runtime.wall_time_s.median / m(S2, "lhs").runtime.wall_time_s.median, 0)}× that of the Latin hypercube, and a
        comparison at equal <em>time</em> rather than equal evaluations could come out differently. That comparison was
        not run. If each physical measurement took 1 s, the overhead would be about{" "}
        {pct(m(S4, "bo_init10").runtime.projected_overhead_share["1"], 0)} of total time in 4D. At 60 s per
        measurement it would be {pct(m(S4, "bo_init10").runtime.projected_overhead_share["60"], 1)}. These
        projections assume the overhead stays as measured, although GP cost grows roughly with the cube of the number
        of observations. For slow measurements the deciding factor is the number of evaluations, which is where
        adaptivity can help.
      </p>

      <Sub n="6.7" title="Unequal measurement costs: the averaging control" />
      <p>
        The study charges every evaluation equally. In a real instrument, an &ldquo;averaging&rdquo; control would
        normally lengthen each measurement (e.g. integration time, or the number of repeated sweeps). The model
        reduces σ by <span className="whitespace-nowrap">1/√(1 + 9f)</span>, which is what averaging about 1 + 9f
        independent sweeps would do, so a measurement at f = 1 could cost about 10× one at f = 0. Under an equal-count
        budget, high-averaging settings look artificially cheap. From the model, at the 4D optimum, J/J* is{" "}
        {f(avgRatio(0.5))} at f = 0.5, {f(avgRatio(0.25))} at f = 0.25 and {f(avgRatio(0))} at f = 0. The GP&apos;s
        length scale for averaging was large ({f(m(S4, "bo_init10").bo_final_length_scales_median?.[3], 2)}, near the
        upper bound), consistent with J being flat over much of that range. A cost-aware method would prefer the cheaper
        end of that plateau, for example EI per unit cost, or a fixed total-time budget instead of a fixed evaluation
        count. Treating cost as a function of the controls is a natural next step (Section 7).
      </p>
    </Section>
  );
}
