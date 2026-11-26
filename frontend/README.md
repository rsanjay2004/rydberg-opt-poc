# Frontend

Static Next.js site that presents the results in `src/data/` (written by `python -m experiments.export_frontend`).

```bash
npm ci
npm test        # TypeScript signal model vs Python reference values
npm run dev     # http://localhost:3000
npm run build   # static export in out/
```

Vercel: set the project root to `frontend/`. Optional environment variable `NEXT_PUBLIC_REPO_URL` replaces the
repository placeholder link.
