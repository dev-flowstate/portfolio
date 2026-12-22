# Muhammad Salar Khan’s Portfolio Website

**https://dev-flowstate.github.io/portfolio/**

[![A flower meadow with PORTFOLIO WEBSITE standing in the grass as big letters](public/og.jpg)](https://dev-flowstate.github.io/portfolio/)

A meadow you scroll through. The ground curls into a small planet, and my projects come up over it one after another. Hover over one for its name, click it for the full story.

## Run it

```
npm install
npm run dev
```

## How it’s built

- React and TypeScript, built with Vite.
- The world is three.js. The grass, flowers, hills, sky and every little building are made in code, so there are no 3D files to download.
- One scroll position drives everything (`src/trip.ts`), so the cards and the planet always move together.
- The words about each project are in `src/projects.ts`.
- It lowers its own detail on slower devices. With motion turned off, or without 3D, the same projects show as a plain grid.

Every push to `main` puts the site live.

The typeface is [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License).
