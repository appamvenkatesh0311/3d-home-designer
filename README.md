# 3D Home Designer

An interactive 3D home designer you can walk through — design a home, step inside it at eye level, view it from the street, and let AI apply a design from a plain-language requirement.

Built by **Appam Venkatesh** as proof of building AI products end to end: product thinking, real-time 3D, and honest iteration when the first version "looked like AI".

![3D Home Designer](docs/icon.webp)

## The journey

1. **v1 — features worked, feeling didn't.** The first build had rooms, furniture and controls, but flat materials and a floating camera made it feel like a diagram, not a home.
2. **Rebuild for realism.** Instead of tweaking colours, the scene was rebuilt with real scanned CC0 3D models, photographic PBR textures (diffuse / normal / roughness), and HDRI environment lighting for morning, golden-hour and night moods.
3. **Eye-level walkthrough.** A first-person walk mode with collision-aware movement so you experience the space the way a person would.
4. **Interior + exterior.** Street and orbit exterior views with facade, paving, planting and street props, alongside the full interior.
5. **AI customisation.** Describe a requirement ("warm minimal living room, budget-friendly") and the AI composes furniture, colours and finishes into validated placement slots — coordinates stay sane because the model chooses, the engine places.

> Honest note: this is realistic real-time 3D in the browser, not a literal photograph. A few pieces (bed, kitchen island, tub, vanity) are improved composites.

## Features

- **Walkthrough mode** — first-person, eye-level navigation with wall collision
- **Design mode** — place, move, recolour and refinish furniture from a catalog
- **Present mode** — guided tour for showing a design to someone else
- **Exterior views** — street-level and orbit views of the facade and surroundings
- **AI designer** — natural-language requirement → validated design (slots, kinds, colours, finishes, floor, wall, lighting mood)
- **Realistic assets** — CC0 scanned models (Poly Haven), photographic PBR textures (Poly Haven / ambientCG), HDRI lighting
- **Lighting moods** — morning, golden, evening and night, with window light and contact shadows
- **Saved designs** — persist named designs server-side (Drizzle + SQLite schema included)
- **Post-processing** — GTAO ambient occlusion, bloom and tone mapping via Three.js

## Screenshots

<!-- Add screenshots here before publishing -->
| Interior walkthrough | Exterior street view | AI design result |
|---|---|---|
| `docs/screenshots/interior.png` | `docs/screenshots/exterior.png` | `docs/screenshots/ai-design.png` |

## Tech stack

| Layer | Technology |
|---|---|
| UI | React 19, TypeScript 5.6, Tailwind CSS 4, Lucide icons |
| 3D | Three.js 0.180 (WebGL, GLTF + Meshopt, RGBE/HDRI, EffectComposer, GTAO, UnrealBloom) |
| Data fetching | TanStack React Query 5 |
| Validation | Zod 4 |
| Server | TypeScript actions, Drizzle ORM 0.45, SQLite |
| Tooling | Bun 1.3 |

## Architecture

```
client/
  src/
    App.tsx            UI shell: modes, panels, catalog, AI prompt
    api.ts             typed action client
    designer/
      engine.ts        Three.js scene, camera modes, lighting, collision
      furniture.ts     procedural + model-backed furniture builders
      catalog.ts       furniture catalog, prices, finishes
      assets.ts        GLB models, PBR textures, HDRI loading/caching
    assets/            CC0 models (.glb), textures (.jpg), HDRI (.hdr)
server/
  src/
    actions.ts         saved-design CRUD + AI designer action (Zod-validated)
    schema.ts          Drizzle schema (designs table)
drizzle/               SQL migrations
```

Key design decision: the AI never emits raw coordinates. It selects pieces for **named placement slots** on a fixed 12m × 9m floor plan, with colours/finishes validated by Zod. The engine owns geometry, so AI output can't produce a broken room.

## Getting started

Prerequisites: [Bun](https://bun.sh) 1.3+

```bash
git clone https://github.com/<your-username>/3d-home-designer.git
cd 3d-home-designer
bun install
bun run typecheck
bun run build
```

> **Runtime note:** this project was originally built as a hosted "space" and its client/server wiring (`client/src/api.ts`, `client/build.mjs`, `server/src/actions.ts`) targets that runtime's action SDK, which is not published on npm and is therefore not listed in `package.json`. The 3D engine, catalog, assets and UI are fully standalone; to run it outside that runtime, replace the action client with your own HTTP/WebSocket transport and serve `client/` with any Vite/Bun setup. Saved-design persistence uses the included Drizzle/SQLite schema.

## Roadmap

- [ ] Standalone Vite + Hono transport (remove hosted-runtime dependency)
- [ ] More floor plans and room-by-room AI redesign
- [ ] Budget estimator with per-item pricing breakdown
- [ ] Export: shareable link, PNG renders, PDF presentation
- [ ] Mobile touch walkthrough controls
- [ ] PostgreSQL + GraphQL API variant

## Author

**Appam Venkatesh** — Senior Full-Stack Developer (React, React Native, Node.js, TypeScript)

- Portfolio: https://appam-venkatesh.netlify.app/
- Blog: https://appamvenkatesh.hashnode.dev
- LinkedIn: https://www.linkedin.com/in/appam-venkatesh-b96948ab

Open to senior full-stack roles and contract sprints.

## Licence

Code: [MIT](LICENSE) © Appam Venkatesh.

3D models, textures and HDRIs in `client/src/assets/` are **CC0** assets from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com). CC0 requires no attribution, but credit is gladly given — please keep this note if you redistribute the assets.
