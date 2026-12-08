const DEFAULTS = Object.freeze({
  burstMs: 3000,
  soakMs: 20000,
  maxBursts: 10
});

const RANGES = Object.freeze({
  burstMs: Object.freeze({ min: 500, max: 10000 }),
  soakMs: Object.freeze({ min: 0, max: 600000 }),
  maxBursts: Object.freeze({ min: 1, max: 50 })
});

function desiredForPlant(plant) {
  return {
    threshold: plant.threshold,
    autoMode: plant.autoMode,
    burstMs: plant.burstMs,
    soakMs: plant.soakMs,
    maxBursts: plant.maxBursts,
    revision: plant.desiredRevision
  };
}

function isSynced(desired, applied) {
  if (!applied) return false;
  return ['threshold', 'autoMode', 'burstMs', 'soakMs', 'maxBursts', 'revision']
    .every((field) => desired[field] === applied[field]);
}

function describe(configuration) {
  return `revision=${configuration.revision};mode=${configuration.autoMode ? 'auto' : 'manual'};threshold=${configuration.threshold};burstMs=${configuration.burstMs};soakMs=${configuration.soakMs};maxBursts=${configuration.maxBursts}`;
}

module.exports = {
  DEFAULTS,
  RANGES,
  desiredForPlant,
  isSynced,
  describe
};
