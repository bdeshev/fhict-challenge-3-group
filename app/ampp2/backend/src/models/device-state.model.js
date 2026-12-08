const database = require('../services/database.service');

async function initialize() {
  await database.execute(`
    CREATE TABLE IF NOT EXISTS device_states (
      deviceId TEXT PRIMARY KEY,
      lastSeenAt TEXT,
      lastMoistureAt TEXT,
      pumpAttention INTEGER NOT NULL DEFAULT 0 CHECK (pumpAttention IN (0, 1)),
      firmwareVersion TEXT,
      appliedThreshold REAL,
      appliedAutoMode INTEGER CHECK (appliedAutoMode IN (0, 1)),
      appliedBurstMs INTEGER,
      appliedSoakMs INTEGER,
      appliedMaxBursts INTEGER,
      appliedRevision INTEGER,
      appliedAt TEXT,
      updatedAt TEXT NOT NULL
    );
  `);

  await database.execute(`
    CREATE INDEX IF NOT EXISTS idx_device_states_lastSeenAt
    ON device_states(lastSeenAt);
  `);
}

function fromRow(row) {
  if (!row) return undefined;

  const applied = row.appliedRevision === null || row.appliedRevision === undefined
    ? null
    : {
        threshold: row.appliedThreshold,
        autoMode: Boolean(row.appliedAutoMode),
        burstMs: row.appliedBurstMs,
        soakMs: row.appliedSoakMs,
        maxBursts: row.appliedMaxBursts,
        revision: row.appliedRevision
      };

  return {
    deviceId: row.deviceId,
    lastSeenAt: row.lastSeenAt,
    lastMoistureAt: row.lastMoistureAt,
    pumpAttention: Boolean(row.pumpAttention),
    firmwareVersion: row.firmwareVersion,
    applied,
    appliedAt: row.appliedAt,
    updatedAt: row.updatedAt
  };
}

async function findByDeviceId(deviceId) {
  const row = await database.get('SELECT * FROM device_states WHERE deviceId = ?', [deviceId]);
  return fromRow(row);
}

async function findAvailableForUser(userId) {
  const rows = await database.all(
    `SELECT * FROM device_states AS state
     WHERE NOT EXISTS (
       SELECT 1 FROM plants
       WHERE plants.deviceId = state.deviceId AND plants.userId = ?
     )
     ORDER BY state.deviceId`,
    [userId]
  );
  return rows.map(fromRow);
}

async function ensure(deviceId, timestamp) {
  await database.run(
    `INSERT OR IGNORE INTO device_states (deviceId, updatedAt)
     VALUES (?, ?)`,
    [deviceId, timestamp]
  );
}

async function touch(deviceId, timestamp, { moisture = false } = {}) {
  await ensure(deviceId, timestamp);
  await database.run(
    `UPDATE device_states
     SET lastSeenAt = ?,
         lastMoistureAt = CASE WHEN ? THEN ? ELSE lastMoistureAt END,
         updatedAt = ?
     WHERE deviceId = ?`,
    [timestamp, moisture ? 1 : 0, timestamp, timestamp, deviceId]
  );
}

async function setPumpAttention(deviceId, active, timestamp) {
  await ensure(deviceId, timestamp);
  await database.run(
    `UPDATE device_states
     SET pumpAttention = ?, updatedAt = ?
     WHERE deviceId = ?`,
    [active ? 1 : 0, timestamp, deviceId]
  );
}

async function storeApplied(deviceId, configuration, firmwareVersion, timestamp) {
  await ensure(deviceId, timestamp);
  await database.run(
    `UPDATE device_states
     SET appliedThreshold = ?,
         appliedAutoMode = ?,
         appliedBurstMs = ?,
         appliedSoakMs = ?,
         appliedMaxBursts = ?,
         appliedRevision = ?,
         appliedAt = ?,
         firmwareVersion = COALESCE(?, firmwareVersion),
         updatedAt = ?
     WHERE deviceId = ?`,
    [
      configuration.threshold,
      configuration.autoMode ? 1 : 0,
      configuration.burstMs,
      configuration.soakMs,
      configuration.maxBursts,
      configuration.revision,
      timestamp,
      firmwareVersion || null,
      timestamp,
      deviceId
    ]
  );
}

module.exports = {
  initialize,
  findByDeviceId,
  findAvailableForUser,
  touch,
  setPumpAttention,
  storeApplied
};
