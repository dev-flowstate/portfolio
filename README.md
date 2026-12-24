# Muhammad Salar Khan’s Portfolio Website

**https://dev-flowstate.github.io/portfolio/**

[![My name in huge letters over a mountain lake, with PORTFOLIO WEBSITE floating in it as balloons](public/og.jpg)](https://dev-flowstate.github.io/portfolio/)

A mountain lake you scroll through. You fly through the O of a floating PORTFOLIO, and a timber water wheel lifts my projects out of the water one after another. Hover over one for its name, click it for the full story. After the wheel, all ten are on one ruled sheet. There is a night version too.

## Run it

```
npm install
npm run dev
```

## How it’s built

- React and TypeScript, built with Vite.
- The scene is three.js, drawn live. The water, sky and materials are my own shaders on top of its physical ones.
- One scroll position drives everything (`src/trip.ts`).
- The huge words stand inside the sky (`src/world/words.ts`), so the mountains and kites overlap them and the lake mirrors them.
- The words about each project are in `src/projects.ts`.
- It lowers its sharpness on slower devices. With the animation stopped, or without 3D, the same projects show as a plain sheet.

Every push to `main` puts the site live.

The typefaces are [Syne](https://gitlab.com/bonjour-monde/fonderie/syne-typeface) and [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License).
