/**
 * Site-level settings. NEXT_PUBLIC_REPO_URL (set in the Vercel project) overrides
 * the repository link; the fallback is the intended public repository.
 */
export const site = {
  title: "Optimising a Noisy Synthetic Resonance Signal",
  subtitle:
    "A small computational study comparing grid search, random search, space-filling designs and Gaussian-process Bayesian optimisation",
  author: "Rajkumar Sanjay",
  affiliation: "Computer Engineering, National University of Singapore",
  date: "November 2026",
  repoUrl: process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/rsanjay2004/rydberg-opt-poc",
};
