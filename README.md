# Orbit Yard

A free 2D rocket game. Build a rocket, reach orbit, land on the Moon and travel to other planets. Everything is unlocked, with no ads, accounts or payments, and it works offline.

## Play

Open the site, then add it to your Home Screen:

- **iPhone or iPad**: in Safari, tap Share, then Add to Home Screen.
- **Android**: in Chrome, tap Install, or the menu and Add to Home screen.
- **Computer**: play in any browser.

Rockets and progress are saved only on your device. Settings has a backup button.

## Change it

There is no build step: GitHub Pages serves these files as they are.

| File | What it does |
| --- | --- |
| `js/parts.js` | Every part and its numbers. Start here to add or rebalance parts |
| `js/designs.js` | The ready-made rockets |
| `js/bodies.js` | Planets and moons |
| `js/sim.js` | Flight physics, staging, landing and time warp |
| `js/orbit.js`, `js/plan.js` | Orbits and the burn planner |
| `js/art.js`, `js/gear.js` | How parts, flames and smoke look (`gear.js`: satellites and rovers) |
| `js/draw.js` | The flight view and the map |
| `js/stages.js` | The stage list on the right |
| `js/build.js`, `js/fly.js`, `js/app.js` | The yard, flight and menu screens |

A new file must also be added to `SHELL` in `sw.js`, or it will be missing offline. Run `node tests/missions.mjs` after changing physics or parts.
