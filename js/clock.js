(function () {
  const TF = (globalThis.TF = globalThis.TF || {});
  const CFG = TF.CFG;

  TF.SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

  TF.Clock = class Clock {
    constructor() { this.t = 0; }
    update(dt) { this.t += dt; }
    get totalHours() { return CFG.START_HOUR + (this.t * 24) / CFG.DAY_SECONDS; }
    get hour() { return this.totalHours % 24; }
    get dayIndex() { return Math.floor(this.totalHours / 24); }
    get day() { return this.dayIndex + 1; }
    // 0..1 through the year; starts in spring
    get yearFrac() { return (this.totalHours / 24 / (CFG.SEASON_DAYS * 4) + 0.1) % 1; }
    get season() { return Math.floor(this.yearFrac * 4); }
  };

  // What a villager should be doing at a given hour. `jit` is a personal offset in hours.
  TF.activity = function (hour, jit, role) {
    if (role === 'police') {
      const h = (hour + 24 - jit) % 24;
      return h >= 17 || h < 5 ? 'work' : 'sleep';
    }
    if (role === 'keeper') {
      const h = (hour + 24 - jit) % 24;
      return h >= 11 && h < 23 ? 'work' : 'sleep';
    }
    const h = (hour + jit + 24) % 24;
    if (h >= 21.3 || h < 5.8) return 'sleep';
    if (h < 12) return 'work';
    if (h < 13) return 'lunch';
    if (h < 17.8) return 'work';
    return 'evening';
  };
})();
