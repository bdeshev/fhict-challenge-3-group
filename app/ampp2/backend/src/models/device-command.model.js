const database = require('../services/database.service');

async function initialize() {
  await database.execute(`
    CREATE TABLE IF NOT EXISTS device_commands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deviceId TEXT NOT NULL,
      durationMs INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
      createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      acceptedAt TEXT
    );
  `);

  await database.execute(`
    CREATE INDEX IF NOT EXISTS idx_device_commands_pending
    ON device_commands(deviceId, status, id);
  `);
}

async function findByIdForDevice(id, deviceId) {
  return database.get(
    'SELECT * FROM device_commands WHERE id = ? AND deviceId = ?',
    [id, deviceId]
  );
}

async function create(deviceId, durationMs) {
  const result = await database.run(
    `INSERT INTO device_commands (deviceId, durationMs)
     SELECT ?, ?
     WHERE NOT EXISTS (
       SELECT 1 FROM device_commands WHERE deviceId = ? AND status = 'pending'
     )`,
    [deviceId, durationMs, deviceId]
  );
  if (result.changes === 0) return undefined;
  return findByIdForDevice(result.lastID, deviceId);
}

function findPending(deviceId) {
  return database.get(
    `SELECT * FROM device_commands
     WHERE deviceId = ? AND status = 'pending'
     ORDER BY id LIMIT 1`,
    [deviceId]
  );
}

async function markAccepted(id, deviceId) {
  const command = await findByIdForDevice(id, deviceId);
  if (!command) return undefined;
  if (command.status === 'pending') {
    await database.run(
      `UPDATE device_commands
       SET status = 'accepted', acceptedAt = CURRENT_TIMESTAMP
       WHERE id = ? AND deviceId = ? AND status = 'pending'`,
      [id, deviceId]
    );
  }
  return findByIdForDevice(id, deviceId);
}

module.exports = {
  initialize,
  create,
  findPending,
  markAccepted
};
