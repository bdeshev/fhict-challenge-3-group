const database = require('../services/database.service');

async function initialize() {
  await database.execute(`
    CREATE TABLE IF NOT EXISTS pairing_sessions (
      id TEXT PRIMARY KEY,
      plantId INTEGER NOT NULL,
      deviceId TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'connected', 'failed')),
      connectionHost TEXT NOT NULL,
      connectionVersion TEXT NOT NULL,
      connectionPath TEXT NOT NULL,
      error TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (plantId) REFERENCES plants(id) ON DELETE CASCADE
    );
  `);

  await database.execute(`
    CREATE INDEX IF NOT EXISTS idx_pairing_sessions_device_status
    ON pairing_sessions(deviceId, status, createdAt DESC);
  `);

  await database.execute(`
    CREATE TABLE IF NOT EXISTS pairing_steps (
      sessionId TEXT NOT NULL,
      key TEXT NOT NULL,
      label TEXT NOT NULL,
      detail TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ok', 'fail')),
      value TEXT,
      position INTEGER NOT NULL,
      PRIMARY KEY (sessionId, key),
      FOREIGN KEY (sessionId) REFERENCES pairing_sessions(id) ON DELETE CASCADE
    );
  `);
}

function sessionFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    plantId: row.plantId,
    deviceId: row.deviceId,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    connection: {
      host: row.connectionHost,
      version: row.connectionVersion,
      configPath: row.connectionPath
    },
    error: row.error
  };
}

async function findSteps(sessionId) {
  return database.all(
    `SELECT key, label, detail, status, value
     FROM pairing_steps WHERE sessionId = ? ORDER BY position`,
    [sessionId]
  );
}

async function withSteps(row) {
  const session = sessionFromRow(row);
  if (!session) return undefined;
  session.steps = await findSteps(session.id);
  return session;
}

async function create({ id, plantId, deviceId, connection, steps, timestamp }) {
  return database.transaction(async (transaction) => {
    await transaction.run(
      `UPDATE pairing_sessions
       SET status = 'failed', error = 'superseded by a new pairing session', updatedAt = ?
       WHERE deviceId = ? AND status = 'waiting'`,
      [timestamp, deviceId]
    );
    await transaction.run(
      `INSERT INTO pairing_sessions
        (id, plantId, deviceId, connectionHost, connectionVersion, connectionPath, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        plantId,
        deviceId,
        connection.host,
        connection.version,
        connection.configPath,
        timestamp,
        timestamp
      ]
    );

    for (const [position, step] of steps.entries()) {
      await transaction.run(
        `INSERT INTO pairing_steps (sessionId, key, label, detail, status, value, position)
         VALUES (?, ?, ?, ?, 'pending', NULL, ?)`,
        [id, step.key, step.label, step.detail, position]
      );
    }
  });
}

async function findById(id) {
  const row = await database.get('SELECT * FROM pairing_sessions WHERE id = ?', [id]);
  return withSteps(row);
}

async function findByIdForUser(id, userId) {
  const row = await database.get(
    `SELECT pairing_sessions.*
     FROM pairing_sessions
     JOIN plants ON plants.id = pairing_sessions.plantId
     WHERE pairing_sessions.id = ? AND plants.userId = ?`,
    [id, userId]
  );
  return withSteps(row);
}

async function findLatestWaitingByDeviceId(deviceId) {
  const row = await database.get(
    `SELECT * FROM pairing_sessions
     WHERE deviceId = ? AND status = 'waiting'
     ORDER BY createdAt DESC LIMIT 1`,
    [deviceId]
  );
  return withSteps(row);
}

async function updateStep(sessionId, key, { detail, status, value }, timestamp) {
  const result = await database.run(
    `UPDATE pairing_steps
     SET detail = ?, status = ?, value = ?
     WHERE sessionId = ? AND key = ?`,
    [detail, status, value, sessionId, key]
  );
  if (result.changes > 0) {
    await database.run(
      'UPDATE pairing_sessions SET updatedAt = ? WHERE id = ?',
      [timestamp, sessionId]
    );
  }
  return result.changes > 0;
}

function markConnected(id, timestamp) {
  return database.run(
    `UPDATE pairing_sessions
     SET status = 'connected', error = NULL, updatedAt = ?
     WHERE id = ? AND status = 'waiting'`,
    [timestamp, id]
  );
}

function markFailed(id, error, timestamp) {
  return database.run(
    `UPDATE pairing_sessions
     SET status = 'failed', error = ?, updatedAt = ?
     WHERE id = ? AND status = 'waiting'`,
    [error, timestamp, id]
  );
}

async function expireBefore(cutoff, { id, deviceId } = {}) {
  const conditions = ["status = 'waiting'", 'createdAt <= ?'];
  const parameters = [cutoff];
  if (id) {
    conditions.push('id = ?');
    parameters.push(id);
  }
  if (deviceId) {
    conditions.push('deviceId = ?');
    parameters.push(deviceId);
  }

  const result = await database.run(
    `UPDATE pairing_sessions
     SET status = 'failed', error = 'pairing timeout', updatedAt = ?
     WHERE ${conditions.join(' AND ')}`,
    [new Date().toISOString(), ...parameters]
  );
  return result.changes;
}

module.exports = {
  initialize,
  create,
  findById,
  findByIdForUser,
  findLatestWaitingByDeviceId,
  updateStep,
  markConnected,
  markFailed,
  expireBefore
};
