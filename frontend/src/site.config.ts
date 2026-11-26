/**
 * Site-level settings. The repository URL is a placeholder until the author
 * publishes the code: set NEXT_PUBLIC_REPO_URL (e.g. in Vercel project settings)
 * or edit the fallback below.
 */
export const site = {
  title: "Optimising a Noisy Synthetic Resonance Signal",
  subtitle:
    "A small computational study comparing grid search, random search, space-filling designs and Gaussian-process Bayesian optimisation",
  author: "Sanjay",
  affiliation: "Year 2 Computer Engineering, National University of Singapore",
  date: "November 2026",
  repoUrl: process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/<your-username>/<repo-name>",
  repoIsPlaceholder: !process.env.NEXT_PUBLIC_REPO_URL,
};
