# Tour de Farce

A very fast, very silly 2D bicycle race. Eight riders, four lanes, three tracks and a trout.

Open `index.html` in a browser. There is no build step and nothing to install.

## How to go fast

Pedalling only gets you to your rider's top speed. Everything above that comes from the hills: leap off a crest, stay in the air, and come down along a downhill slope. The longer the flight, the bigger the boost, and consecutive smooth landings multiply it. Hold down in the air to dive onto a slope you would otherwise overshoot, and keep holding to tuck and coast down it. The ring on the road shows where you will land: green is good, red is a hillside.

| | Keyboard | Touch |
|---|---|---|
| Pedal (hold) | → or D | green button |
| Brake | ← or A | red button |
| Change lane (tap) | ↑ ↓ or W S | arrow buttons |
| Dive (hold, in the air) | ↓ or S | down arrow |
| Tuck (hold, going downhill) | ↓ or S | down arrow |
| Jump | Space | Jump |
| Punch or use weapon | X or J | Bonk |
| Pause / restart / mute | P / R / M | corner buttons |

Land on a rider to squash them. Changing lane into someone shoves them over. `?` boxes hold a baguette, trout, jousting lance, bananas, cabbages or an air horn. Do not hit the cow. Landing on the cow is fine.

## Code

- `js/sim.js`: riders, tracks, weapons, physics, combat and AI. No DOM, so it also runs in Node. Tuning lives in the tables at the top.
- `js/riders.js`: draws bikes and riders. `js/scene.js`: backdrops, road, road items.
- `js/audio.js`: synthesised sound and music.
- `js/main.js`: loop, camera, input, HUD, menus.

`npm test` runs the rules tests and whole simulated races on each track.
