# Townfolk — a living town

A passive isometric town simulation. It starts with a storage shed, a campfire and three settlers, and grows on its own into a bustling town. Villagers chop wood, quarry stone, farm, build, eat, socialise at the tavern, and go home to sleep. There are day/night cycles, seasons and weather.

No build step and no dependencies. Open `index.html` in a browser (double-click works), or run `node tools/serve.js` and visit http://127.0.0.1:5173.

## Controls
| Key | Action |
|---|---|
| Space | pause |
| `+` / `-` | simulation speed (0.5x – 64x) |
| H | toggle HUD |
| C | toggle auto camera |
| F | fullscreen |
| drag / scroll | pan / zoom (auto camera resumes after 45 s) |
| Shift+R | start a new town (new random seed) |
| D | debug panel: speed buttons (0.5×–64×), skip +1 h / +6 h / +1 day / +5 days, live stats (`?debug=1` opens it at start) |
| P | debug: turn rain/snow off / on (the panel also has weather override buttons: Auto, Rain, Storm, Fog, Snow, Blizzard) |
| 1–8 | jump straight to a speed (0.5× … 64×) |
| `]` / `}` | skip forward 1 hour / 1 day |

**Weather & fire:** rain helps crops, snow and fog stunt them, and bad weather slows construction. In thunderstorms lightning strikes a building, tree or open ground; buildings and trees can catch fire, flames spread (rain damps them), and awake villagers run to put building fires out. Buildings that burn down become smouldering ruins and get rebuilt by the planner. The debug panel has "Strike building" / "Strike random" buttons to test this.

**Food, fishing & boats:** berry bushes dot the land; idle villagers forage ripe ones when food runs low and the bushes regrow (not in winter). The planner builds Fishing Huts near water, whose fishers stand on the shore with a rod. New citizens arrive by sailboat: it sails in from the open sea to a jetty on the shore nearest the town, unloads 1–3 people who walk to the shed, then sails away (a track from the jetty to the town is laid the first time). The debug panel has a "Send boat" button.

**Upkeep, law & dairy:** buildings slowly wear out (grime, cracks, moss, missing shingles) and collapse if neglected; the planner builds a Handyman's Workshop and handymen go round repairing the most worn-out building, using a little wood. Now and then someone turns thief and raids the stores at night; if they are seen, the single policeman (night shift, from the Police Station) chases and jails them, and without police they flee the island. A Dairy Farm has fenced pasture, a barn and cows; the dairyman milks and the milkman delivers bottles to house doorsteps, where residents drink them instead of eating from the stores. Each system can be switched off in `js/config.js` (`DECAY`, `CRIME`, `DAIRY`).

**Sickness & the doctor:** now and then a villager falls ill, more often in winter or when cold, hungry or old, and it can spread to people under the same roof. The sick turn green, go home and stay in bed. Once a dozen people live in the settlement the planner builds a Clinic, whose doctor visits patients at home (also at night, or in a storm, for serious cases) and gets them back on their feet in about half a day. Untreated, most recover within a week, but it can be fatal, mainly for the old. The debug panel has a "Make 3 ill" button. Tune or switch it off with `SICKNESS`, `SICK_PER_DAY`, `SICK_SPREAD` and `DEATH_SICK` in `js/config.js`.

**Wildlife:** deer wander the forests and are hunted from the Hunting Lodge for meat. Wild boar and (from day 3) mountain lions attack lone villagers out in the wild; the settlement itself is safe ground. Villagers who spot a predator run for shelter, while hunters stand and shoot back. Animal deaths can be turned off with `DEATH_ANIMAL`. A Boatyard builds small fishing boats that fishers take out onto open water. Birds, whales, leaping fish and drifting clouds (with ground shadows) are purely decorative.

**Look:** shadows follow the sun (long and leftward at dawn, short at noon, long and rightward at dusk, faint under cloud, soft moonlight at night). A few hills rise from the map as impassable plateaus with cliff sides; villagers and buildings stay off them.

Pacing knobs are in `js/config.js`: `BUILD_SCALE` (construction time) and `HUT_TOUCH_CHANCE`.

URL options: `?seed=123` (reproducible map), `?hud=0`, `?speed=4`, `?lowpower=1`, `?wallpaper=1` (no HUD, 30 fps cap).
The town is auto-saved to `localStorage` and resumes when you reopen the page.

## As a wallpaper
- **Wallpaper Engine**: Create Wallpaper → choose this folder's `project.json` (type: web). Properties for speed, HUD and low-power mode are included.
- **Lively Wallpaper**: Add Wallpaper → drag in `index.html` (append `?wallpaper=1` if the URL can be edited).

## Layout
- `js/config.js` – tunables (map size, day length, growth pace)
- `js/world.js`, `js/path.js` – terrain, forests, rocks, A* pathfinding
- `js/buildings.js` – building definitions
- `js/town.js` – settlement planner (what to build next, where, roads), population and economy
- `js/npc.js` – villager AI and daily schedule
- `js/render.js` – all drawing, procedural (no image assets)
- `js/main.js` – loop, camera, input, save/load
- `tools/headless.js` – run the simulation without a browser: `node tools/headless.js <seed> <days>`

## Performance notes (wallpaper)
- Draw caches for buildings and the ground (`SPRITE_CACHE` / `GROUND_CACHE` in `js/config.js`) are currently **off** (everything is drawn live).
  Set them to `true` to cut CPU use; the camera then snaps to whole pixels so nothing shifts against anything else.
- Wallpaper Engine properties: **Frame rate cap** (default 30 fps) and **Render resolution** (Low / Balanced / High pixel budget, default
  High, so very large monitors are rendered smaller and scaled up). In a browser: `?fps=20&quality=low&lowpower=1`.
