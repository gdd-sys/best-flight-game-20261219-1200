[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/gdd-sys/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/gdd-sys/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# Skyhaven Courier — the morning mail run

A complete little flight game in the browser. You fly SKY-7, a cream-and-teal
mail plane, out of the Skyhaven strip at dawn. Eight villages are waiting on
the post: thread every glowing hoop in order — over Northmere, up the river,
across the high shoulder, past the windmill, through Millbrook's fields, out
to the lighthouse and back — then land her home gently. Fuel burns, gusts
push, the airframe complains, and the score rewards centre-threaded hoops, a
silk touchdown and reserves in the tanks.

## The flying

- Real sortie arc: throttle up, rotate, climb out, navigate by compass tape,
  minimap and hoop marker, then a proper final approach and rollout.
- Energy flight model: throttle, pitch and bank trade speed for height;
  stall warning and nose-drop when slow, overspeed stress in a dive.
- Decisions: fuel burn against throttle, gear and flap drag against speed,
  wind and gusts by difficulty (Calm Morning / Sea Breeze / Gale Day),
  hull damage from hoop clips, heavy arrivals and belly landings.
- Two views: chase camera behind the aeroplane, or the lit cockpit panel
  with six gauges, moving yoke and throttle quadrant (C).
- Instruments: airspeed, attitude, altimeter, vertical speed, fuel, compass
  tape with hoop bug, minimap, gear/flap lamps, terrain and stall warnings.
- The valley: heightfield terrain with patchwork fields, a carved river,
  coast and bay with sailboats, pine forests, three villages, a lighthouse,
  turning windmills, morning sun and drifting cloud — all drawn in code,
  no assets, no network.
- Sound is synthesised live with WebAudio: prop engine, wind, hoop chimes,
  warning beeps, touchdown thuds (M to mute).

## Controls

| Input | Does |
| --- | --- |
| ↑ ↓ or W S | Pitch — pull ↓ / S to climb, push ↑ / W to descend |
| ← → or A D | Bank and turn (rudder-steer on the ground) |
| Shift / Ctrl | Throttle up / down (it stays where you leave it) |
| G / F / Space | Landing gear / flaps / wheel brake |
| C / P / M / R | Cockpit view / pause / mute / restart |
| Mouse drag / wheel | Steer / throttle; click menus |

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static file server and open `index.html`.

`node main.ts` (with `MAKEFUN_OUTPUT_DIR` set outside the grader) copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`
for the make.fun hand-in. Source layout: `game/src/world.js` (valley and
circuit), `flight.js` (aeroplane and sortie), `render.js` (software 3D),
`aircraft.js` (the plane and cockpit), `hud.js` (instruments and screens),
`input.js`, `audio.js`, `main.js` (boot, cameras, particles).
