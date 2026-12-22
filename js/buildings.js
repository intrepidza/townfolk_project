(function () {
  const TF = (globalThis.TF = globalThis.TF || {});

  // wallH / roofH are pixel heights at zoom 1.
  // ridge: axis the roof ridge runs along.  jobs: worker slots.  work: build effort (worker-seconds).
  TF.BDEF = {
    shed:       { name: 'Storage Shed', w: 2, h: 2, wallH: 24, roofH: 14, ridge: 'y', wall: '#a07c55', roof: '#6b4a33', cost: {}, work: 0, stage: 0, depots: { wood: 1, stone: 1, food: 1 }, prio: 9 },
    hut:        { name: 'Hut',          w: 1, h: 1, wallH: 19, roofH: 14, ridge: 'x', wall: '#cfae82', roof: '#c9a13f', cost: { wood: 14 }, work: 35, stage: 0, beds: 2, chimney: true, prio: 9 },
    house:      { name: 'House',        w: 2, h: 2, wallH: 58, roofH: 22, ridge: 'y', wall: '#eadbb8', roof: '#b4533b', cost: { wood: 18, stone: 10, boards: 8 }, work: 70, stage: 1, beds: 16, chimney: true, storeys: 3, prio: 9 },
    woodcutter: { name: "Woodcutter's Lodge", w: 2, h: 2, wallH: 25, roofH: 15, ridge: 'x', wall: '#8b6b49', roof: '#4d6e3b', cost: { wood: 18 }, work: 45, stage: 0, jobs: 2, role: 'woodcutter', depots: { wood: 1 }, prio: 1 },
    quarry:     { name: 'Quarry',       w: 2, h: 2, wallH: 25, roofH: 13, ridge: 'y', wall: '#9a9a9f', roof: '#5f6068', cost: { wood: 24 }, work: 50, stage: 0, jobs: 2, role: 'miner', depots: { stone: 1 }, prio: 2 },
    farm:       { name: 'Farm',         w: 3, h: 3, field: true, walkable: true, cost: { wood: 16 }, work: 40, stage: 0, jobs: 2, role: 'farmer', prio: 0 },
    fishery:    { name: 'Fishing Hut',  w: 2, h: 2, wallH: 22, roofH: 15, ridge: 'x', wall: '#86a0ac', roof: '#3f6a7e', cost: { wood: 20 }, work: 45, stage: 0, jobs: 2, role: 'fisher', depots: { food: 1 }, prio: 1 },
    hunter:     { name: 'Hunting Lodge', w: 2, h: 2, wallH: 22, roofH: 15, ridge: 'y', wall: '#6f5638', roof: '#3d4a34', cost: { wood: 28 }, work: 45, stage: 0, jobs: 2, role: 'hunter', depots: { food: 1 }, prio: 1 },
    boatyard:   { name: 'Boatyard',     w: 2, h: 2, wallH: 24, roofH: 14, ridge: 'y', wall: '#9a8466', roof: '#35506a', cost: { wood: 30, stone: 5 }, work: 55, stage: 0, jobs: 1, role: 'shipwright', prio: 2 },
    carpenter:  { name: "Carpenter's Workshop", w: 2, h: 2, wallH: 24, roofH: 14, ridge: 'x', wall: '#b08a5e', roof: '#5a4636', cost: { wood: 26 }, work: 50, stage: 0, jobs: 1, role: 'carpenter', chimney: true, prio: 2 },
    arborist:   { name: "Arborist's Lodge", w: 2, h: 2, wallH: 21, roofH: 15, ridge: 'y', wall: '#7d9a62', roof: '#355a3a', cost: { wood: 20 }, work: 40, stage: 0, jobs: 1, role: 'arborist', prio: 2 },
    workshop:   { name: "Handyman's Workshop", w: 2, h: 2, wallH: 22, roofH: 14, ridge: 'x', wall: '#8a7a5a', roof: '#a05a2a', cost: { wood: 22 }, work: 45, stage: 0, jobs: 2, role: 'handyman', chimney: true, prio: 2 },
    police:     { name: 'Police Station', w: 2, h: 2, wallH: 30, roofH: 16, ridge: 'y', wall: '#6f7d90', roof: '#2b3a5a', cost: { wood: 26, stone: 20 }, work: 70, stage: 1, jobs: 1, role: 'police', prio: 3 },
    clinic:     { name: 'Clinic', w: 2, h: 2, wallH: 25, roofH: 15, ridge: 'x', wall: '#ebe8de', roof: '#3f7f78', cost: { wood: 22, stone: 8 }, work: 45, stage: 1, jobs: 1, role: 'doctor', chimney: true, prio: 1 },
    butchery:   { name: 'Butchery', w: 2, h: 2, wallH: 23, roofH: 14, ridge: 'x', wall: '#d6c0a8', roof: '#7a2f2a', cost: { wood: 22, stone: 8, boards: 3 }, work: 45, stage: 1, jobs: 1, role: 'butcher', chimney: true, prio: 2 },
    dairy:      { name: 'Dairy Farm', w: 4, h: 3, field: true, walkable: true, cost: { wood: 30 }, work: 50, stage: 1, jobs: 2, role: 'dairyman', roles: ['dairyman', 'milkman'], prio: 1 },
    well:       { name: 'Well',         w: 1, h: 1, cost: { wood: 6, stone: 12 }, work: 25, stage: 0, social: true, prio: 9 },
    market:     { name: 'Market',       w: 3, h: 2, cost: { wood: 18, stone: 12, boards: 8 }, work: 60, stage: 1, jobs: 2, role: 'merchant', social: true, prio: 3 },
    tavern:     { name: 'Tavern',       w: 3, h: 2, wallH: 38, roofH: 20, ridge: 'x', wall: '#b88a5e', roof: '#7a3f2e', cost: { wood: 24, stone: 20, boards: 12 }, work: 80, stage: 1, jobs: 2, role: 'keeper', social: true, chimney: true, storeys: 2, prio: 3 },
    windmill:   { name: 'Windmill',     w: 2, h: 2, wallH: 56, roofH: 16, wall: '#e3d9c4', roof: '#7a4a35', cost: { wood: 30, stone: 25, boards: 14 }, work: 100, stage: 2, jobs: 1, role: 'miller', prio: 3 },
    townhall:   { name: 'Town Hall',    w: 3, h: 3, wallH: 30, roofH: 16, ridge: 'x', wall: '#d9d2c3', roof: '#3f5f8a', cost: { wood: 40, stone: 60, boards: 24 }, work: 160, stage: 2, jobs: 1, role: 'mayor', prio: 3 },
  };
  // construction takes longer the bigger BUILD_SCALE is
  for (const k in TF.BDEF) TF.BDEF[k].work *= TF.CFG.BUILD_SCALE;
  // roofs are drawn thick, so keep the pitch a little lower than the old thin ones
  for (const k in TF.BDEF) if (TF.BDEF[k].roofH) TF.BDEF[k].roofH = Math.round(TF.BDEF[k].roofH * 0.88);
})();
