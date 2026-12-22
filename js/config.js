(function () {
  const TF = (globalThis.TF = globalThis.TF || {});

  // How tall each ground square looks on screen (tile width is 64). 32 is a classic flat 2:1 isometric view;
  // larger values look down from higher up, so the scene seems less wide. Try it live with ?th=40 in the URL.
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const TILE_H = (q && parseFloat(q.get('th'))) || 44;

  // Vertical stretch for heights (walls, roofs, trees...). Higher = you see more of the sides of buildings. Try ?zs=1.8
  const ZS = (q && parseFloat(q.get('zs'))) || 1.5;

  TF.CFG = {
    MAP: 64,              // tiles per side
    // Draw caches (buildings as sprites, ground as one layer) that cut CPU a lot. Currently OFF: everything is drawn live. The camera is
    // snapped to whole pixels while they are on so cached and live-drawn things never shift against each other. Set to true to enable.
    SPRITE_CACHE: false, GROUND_CACHE: false,
    ZS, TW: 64, TH: TILE_H,    // tile size in pixels at zoom 1 (width, height of the diamond)
    DAY_SECONDS: 240,     // real seconds per in-game day at 1x speed
    START_HOUR: 7,
    SEASON_DAYS: 7,       // in-game days per season
    SIM_DT: 0.05,         // fixed simulation step (sim seconds)
    MAX_STEPS: 90,        // max sim steps per rendered frame
    START_VILLAGERS: 3,
    START_STOCK: { wood: 34, stone: 0, food: 40, boards: 0 },
    MAX_POP: 160,
    SPEED: 0.75,          // villager walk speed, tiles / sec (animals and boats have their own speeds)
    IMMIGRATE_MIN: 200,   // sim seconds between boats of newcomers (1-3 people each, when beds + food allow)
    IMMIGRATE_MAX: 380,
    FOOD_PER_MEAL: 0.4,
    KEEP_PATHS: true,     // never put a solid building where it would cut part of the island off from the town (e.g. a gap between hills)
    FIRE_CREW: 12,        // how many villagers rush to fight one building fire
    RUN_MULT: 1.9,        // how much faster villagers move when running from (or to) a crisis
    TRIP_BOOST: 1.5,      // villagers walk slowly, so each trip carries (and each tended field yields) this much more
    // ---- mortality (each cause can be switched off) ----
    DEATH_AGE: true,        // villagers age 1 year per DAYS_PER_YEAR days and die of old age (62-86)
    DEATH_STARVE: true,     // missing STARVE_MEALS meals in a row-ish (fed meals count them back down) is fatal
    DEATH_FIRE: true,       // trapped in a burning building, or hurt fighting a fire
    DEATH_FREEZE: true,     // exposure in winter; heated homes need firewood (HEAT_WOOD per person per meal)
    DECAY: true,            // buildings wear out (DECAY_PER_DAY condition points); handymen repair them
    DECAY_PER_DAY: 4,
    DECAY_GRACE_DAYS: 4,    // a new building does not start wearing out until this many days after it is finished
    CRIME: true,            // the occasional thief; the policeman arrests them
    BUTCHERY: true,       // hunters bring carcasses to a butchery, where a butcher turns them into extra meat
    SICKNESS: true,         // villagers can fall ill and stay in bed; the doctor (from the Clinic) visits and treats them
    SICK_MIN_POP: 12,       // nobody falls ill before the settlement is this big: a tiny camp can't spare the hands
    SICK_PER_DAY: 0.02,     // chance per villager per day of falling ill (more in winter, and for the cold, hungry and old)
    SICK_SPREAD: 0.06,      // chance per day of catching it from someone ill and untreated under the same roof
    DEATH_SICK: true,       // an untreated illness can kill, mostly the old, starving or freezing
    DAIRY: true,            // dairy farms with cows; the milkman delivers milk to homes
    DEATH_ANIMAL: true,     // boar and mountain lions can kill villagers (turn off and they only injure)
    // ---- wildlife ----
    ANIMALS: true,          // deer, boar and mountain lions roam the island
    DEER: 10, BOAR: 4, LION: 2,
    PREDATOR_DAY: 3,        // mountain lions only show up from this day, boar are there from the start
    DAYS_PER_YEAR: 1,
    STARVE_MEALS: 10,       // 3 meals a day, so about 3.3 days without food
    FIRE_TRAP_RISK: 0.12,   // chance to die when your building ignites (doubled if asleep inside)
    FIRE_FIGHT_RISK: 0.0008, // per second, per villager throwing water on a fire (doubled in a storm)
    HEAT_WOOD: 0.1,
    BUILD_SCALE: 5,     // multiplier on all construction times (1 = original speed)
    HUT_TOUCH_CHANCE: 0.45, // chance a new hut may sit directly against its neighbours
  };

  // terrain types
  TF.T = { GRASS: 0, WATER: 1, ROAD: 2, FIELD: 3, PLAZA: 4 };

  TF.STAGES = [
    { name: 'Camp', pop: 0 },
    { name: 'Hamlet', pop: 6 },
    { name: 'Village', pop: 16 },
    { name: 'Town', pop: 36 },
  ];
})();
