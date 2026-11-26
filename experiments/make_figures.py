"""Static matplotlib figures from results/summary.json (for README and verification).

Usage:
    python -m experiments.make_figures [--summary results/summary.json] [--out results/figures]
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

# Colour follows the method (entity), never its rank. Validated for colour-vision
# deficiency; line styles add a second, non-colour encoding.
# Colour = method FAMILY (validated for colour-vision deficiency across all pairs);
# variants within a family differ by line style and marker.
NAVY, ORANGE, AQUA, PURPLE = "#1757ac", "#f47230", "#00a888", "#9a6fd0"
STYLE = {
    "grid": dict(color=PURPLE, ls="-", marker="s"),
    "grid_centred7": dict(color=PURPLE, ls=":", marker="D"),
    "grid_trunc3": dict(color=PURPLE, ls="-", marker="s"),
    "grid_trunc3_centred": dict(color=PURPLE, ls=":", marker="D"),
    "grid_centred2": dict(color=PURPLE, ls=(0, (1, 3)), marker="d"),
    "random": dict(color=ORANGE, ls="--", marker="o"),
    "lhs": dict(color=AQUA, ls="-", marker="P"),
    "sobol": dict(color=AQUA, ls=":", marker="X"),
    "bo_init5": dict(color=NAVY, ls="-", marker="^"),
    "bo_init10": dict(color=NAVY, ls="-.", marker="v"),
}
SCEN_TITLES = {
    "2d_main": "2D main (baseline noise)",
    "2d_high_noise": "2D high noise (3x sigma)",
    "4d_stress": "4D (different, harder landscape)",
}
INK = "#2b2b2b"

plt.rcParams.update(
    {
        "font.family": "DejaVu Sans",
        "font.size": 9,
        "axes.edgecolor": "#888888",
        "axes.labelcolor": INK,
        "xtick.color": INK,
        "ytick.color": INK,
        "axes.grid": True,
        "grid.color": "#e6e6e6",
        "grid.linewidth": 0.6,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "legend.frameon": False,
        "savefig.dpi": 160,
        "savefig.bbox": "tight",
    }
)


def fig_landscape(s: dict, out: Path) -> None:
    sc = s["scenarios"]["2d_main"]
    land = sc["landscape"]
    g = np.array(land["axis"])
    J = np.array(land["J_norm"])
    keys = ["grid", "random", "bo_init5"]
    fig, axes = plt.subplots(1, 3, figsize=(10.5, 3.4), sharey=True, constrained_layout=True)
    for ax, k in zip(axes, keys):
        m = sc["methods"][k]
        cf = ax.contourf(g, g, J, levels=np.linspace(0, 1, 11), cmap="Blues")
        ax.contour(g, g, J, levels=[0.9, 0.95], colors=[INK], linewidths=0.6, linestyles=["--", "-"])
        ex = m["example_trial"]
        P = np.array(ex["controls"])
        ax.scatter(P[:, 0], P[:, 1], s=14, facecolor="white", edgecolor=INK, linewidth=0.7, zorder=3, label="evaluated")
        pk = P[ex["pick_index"]]
        ax.scatter(*pk, s=60, marker="X", color=ORANGE, edgecolor=INK, linewidth=0.6, zorder=4, label="selected")
        ax.scatter(*sc["u_star"], s=80, marker="*", color="white", edgecolor=INK, linewidth=0.7, zorder=4, label="true optimum")
        ax.set_title(f"{m['label']} (trial {ex['trial']})", fontsize=9)
        ax.set_xlabel("drive control s (dimensionless, [0, 1])")
        ax.set_aspect("equal")
        ax.grid(False)
    axes[0].set_ylabel("coupling control c (dimensionless, [0, 1])")
    axes[0].legend(loc="lower right", fontsize=7, frameon=True)
    cb = fig.colorbar(cf, ax=axes, shrink=0.85)
    cb.set_label("noise-free J / J*")
    fig.savefig(out / "fig1_landscape_2d.png")
    plt.close(fig)


def fig_convergence(s: dict, out: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4), constrained_layout=True)
    for ax, (scen, sc) in zip(axes, s["scenarios"].items()):
        for k, m in sc["methods"].items():
            c = m["convergence"]
            x = np.array(c["evaluation"])
            st = STYLE[k]
            ax.plot(x, c["median"], color=st["color"], ls=st["ls"], lw=1.6, label=m["label"])
            if m["role"] == "primary":
                ax.fill_between(x, c["q25"], c["q75"], color=st["color"], alpha=0.15, lw=0)
        ax.set_title(SCEN_TITLES[scen], fontsize=9)
        ax.set_xlabel("evaluations used (count)")
        ax.set_ylim(0, 1.02)
        ax.axhline(1.0, color="#888888", lw=0.6)
    axes[0].set_ylabel("noise-free J of current choice / J*")
    handles, labels = [], []
    for ax in axes:
        for h, l in zip(*ax.get_legend_handles_labels()):
            if l not in labels:
                handles.append(h)
                labels.append(l)
    fig.legend(handles, labels, loc="lower center", ncol=3, bbox_to_anchor=(0.5, -0.24), fontsize=8)
    fig.savefig(out / "fig2_convergence.png")
    plt.close(fig)


def fig_final(s: dict, out: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.6), constrained_layout=True)
    rng = np.random.default_rng(0)
    for ax, (scen, sc) in zip(axes, s["scenarios"].items()):
        keys = list(sc["methods"])
        data = [sc["methods"][k]["final_true_norm"]["values"] for k in keys]
        ax.boxplot(data, widths=0.5, showfliers=False, medianprops=dict(color=INK), whiskerprops=dict(color="#888888"),
                   capprops=dict(color="#888888"), boxprops=dict(color="#888888"))
        for i, (k, d) in enumerate(zip(keys, data), start=1):
            ax.scatter(i + rng.uniform(-0.12, 0.12, len(d)), d, s=10, color=STYLE[k]["color"],
                       marker=STYLE[k]["marker"], alpha=0.8, zorder=3, linewidths=0)
        ax.set_xticks(range(1, len(keys) + 1))
        ax.set_xticklabels([k.replace("_", "\n") for k in keys], fontsize=7)
        ax.set_title(SCEN_TITLES[scen], fontsize=9)
        ax.set_ylim(min(0.5, ax.get_ylim()[0]), 1.02)
    axes[0].set_ylabel("noise-free J of final selected point / J*")
    fig.savefig(out / "fig3_final_scores.png")
    plt.close(fig)


def fig_efficiency(s: dict, out: Path, thr: str = "0.95") -> None:
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4), constrained_layout=True, sharey=True)
    budget = s["meta"]["config"]["budget"]
    for ax, (scen, sc) in zip(axes, s["scenarios"].items()):
        x = np.arange(1, budget + 1)
        for k, m in sc["methods"].items():
            hits = m["efficiency"][thr]["per_trial"]
            frac = [np.mean([h is not None and h <= i for h in hits]) for i in x]
            st = STYLE[k]
            ax.step(x, frac, where="post", color=st["color"], ls=st["ls"], lw=1.5, label=m["label"])
        ax.set_title(SCEN_TITLES[scen], fontsize=9)
        ax.set_xlabel("evaluations used (count)")
        ax.set_ylim(-0.02, 1.02)
    axes[0].set_ylabel(f"fraction of trials with choice >= {thr} J*")
    handles, labels = [], []
    for ax in axes:
        for h, l in zip(*ax.get_legend_handles_labels()):
            if l not in labels:
                handles.append(h)
                labels.append(l)
    fig.legend(handles, labels, loc="lower center", ncol=3, bbox_to_anchor=(0.5, -0.24), fontsize=8)
    fig.savefig(out / "fig4_efficiency.png")
    plt.close(fig)


def fig_winners_curse(s: dict, out: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.2), constrained_layout=True)
    for ax, (scen, sc) in zip(axes, s["scenarios"].items()):
        keys = list(sc["methods"])
        for i, k in enumerate(keys):
            w = sc["methods"][k]["winners_curse_norm"]
            lo, hi = w["mean_ci95"]
            ax.errorbar(w["mean"], i, xerr=[[w["mean"] - lo], [hi - w["mean"]]], fmt=STYLE[k]["marker"],
                        color=STYLE[k]["color"], capsize=3, ms=6)
        ax.axvline(0, color="#888888", lw=0.8)
        ax.set_yticks(range(len(keys)))
        ax.set_yticklabels(keys, fontsize=7)
        ax.set_title(SCEN_TITLES[scen], fontsize=9)
        ax.set_xlabel("(observed J_hat - fresh re-measured mean) / J*")
    fig.savefig(out / "fig5_winners_curse.png")
    plt.close(fig)


def fig_runtime(s: dict, out: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.2), constrained_layout=True, sharex=True)
    for ax, (scen, sc) in zip(axes, s["scenarios"].items()):
        keys = list(sc["methods"])
        for i, k in enumerate(keys):
            rt = sc["methods"][k]["runtime"]
            ax.scatter(rt["overhead_per_evaluation_s"]["median"], i, marker=STYLE[k]["marker"], color=STYLE[k]["color"], s=36, zorder=3, label="optimiser overhead" if i == 0 else None)
            ax.scatter(rt["measurement_time_per_evaluation_s"]["median"], i, marker="|", color="#555555", s=80, zorder=3, label="synthetic measurement" if i == 0 else None)
        ax.set_xscale("log")
        ax.set_yticks(range(len(keys)))
        ax.set_yticklabels(keys, fontsize=7)
        ax.set_title(SCEN_TITLES[scen], fontsize=9)
        ax.set_xlabel("median time per evaluation (s, log scale)")
    axes[0].legend(loc="lower right", fontsize=7, frameon=True)
    fig.savefig(out / "fig6_runtime.png")
    plt.close(fig)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--summary", type=Path, default=Path("results/summary.json"))
    ap.add_argument("--out", type=Path, default=Path("results/figures"))
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with open(args.summary) as f:
        s = json.load(f)
    fig_landscape(s, args.out)
    fig_convergence(s, args.out)
    fig_final(s, args.out)
    fig_efficiency(s, args.out)
    fig_winners_curse(s, args.out)
    fig_runtime(s, args.out)
    print(f"figures written to {args.out}")


if __name__ == "__main__":
    main()
