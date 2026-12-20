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

## Character model

The character lives in `public/models/`:

- `character.fbx` – mesh, skeleton, skin weights and four animations (Idle, Walk, Run, Blink)
- `character.blend` – the Blender source file

The sculpt is one continuous piece of clay, defined as a smooth-blended signed distance field
(`tools/blender/character_def.py`). It's turned into a mesh, retopologised to even quads in Blender,
snapped back onto the exact surface, rigged, skinned and animated:

```bash
pip install numpy scikit-image
python3 tools/blender/make_clay_mesh.py clay_dense.npz          # marching cubes
blender -b --factory-startup -P tools/blender/build_character.py -- public/models clay_dense.npz   # Blender 4.2 LTS
```

To change the shape, edit the profile, limb radii or blend amounts (`BLEND`) in `character_def.py`.

Bones: `root › hips › spine › chest › head`, plus `upperArm/foreArm/hand`, `thigh/shin/foot` and `lid` per side (`_L` / `_R`).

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
