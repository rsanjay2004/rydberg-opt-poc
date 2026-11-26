# Frontend

Static Next.js site that presents the precomputed results in `src/data/` and `public/data/`
(written by `python -m experiments.export_frontend`). No backend, database or API keys.

```bash
npm ci
npm run lint
npm test        # TypeScript model vs Python reference values, and checks of the Discussion's claims
npm run dev     # http://localhost:3000
npm run build   # static export in out/
```

Vercel: set the project's Root Directory to `frontend`. `vercel.json` sets the framework, install and build
commands; `package.json` pins Node 22.x. `NEXT_PUBLIC_REPO_URL` optionally overrides the repository link.
