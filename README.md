# Creations

3D web experience built with React, Three.js and React Three Fiber, bundled with Vite.

## Getting started

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Scripts

- `npm run dev` – start the dev server
- `npm run build` – production build into `dist/`
- `npm run preview` – preview the production build

## Deployment

Every push to `main` builds the site and deploys it to GitHub Pages via `.github/workflows/deploy.yml`:
https://robbertgroenendijk.github.io/Creations/

One-time setup: in the repo go to **Settings → Pages** and set **Source** to **GitHub Actions**.

## Stack

- [React](https://react.dev)
- [Three.js](https://threejs.org)
- [@react-three/fiber](https://r3f.docs.pmnd.rs) – React renderer for Three.js
- [@react-three/drei](https://drei.docs.pmnd.rs) – helpers (controls, environments, loaders)
- [Vite](https://vite.dev)
