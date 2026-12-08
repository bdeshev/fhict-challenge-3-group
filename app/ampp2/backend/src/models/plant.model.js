const database = require('../services/database.service');
const CONFIGURATION_FIELDS = new Set(['threshold', 'autoMode', 'burstMs', 'soakMs', 'maxBursts']);
const UPDATEABLE_FIELDS = new Set([
  'name',
  'species',
  'deviceId',
  'moisture',
  'threshold',
  'autoMode',
  'burstMs',
  'soakMs',
  'maxBursts',
  'isWatering',
  'lastWateredAt'
]);

async function initialize() {
  await database.execute(`
    CREATE TABLE IF NOT EXISTS plants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      name TEXT NOT NULL,
      species TEXT NOT NULL,
      deviceId TEXT,
      moisture REAL,
      threshold REAL NOT NULL,
      autoMode INTEGER NOT NULL DEFAULT 0 CHECK (autoMode IN (0, 1)),
      burstMs INTEGER NOT NULL DEFAULT 3000 CHECK (burstMs BETWEEN 500 AND 10000),
      soakMs INTEGER NOT NULL DEFAULT 20000 CHECK (soakMs BETWEEN 0 AND 600000),
      maxBursts INTEGER NOT NULL DEFAULT 10 CHECK (maxBursts BETWEEN 1 AND 50),
      desiredRevision INTEGER NOT NULL DEFAULT 1,
      isWatering INTEGER NOT NULL DEFAULT 0 CHECK (isWatering IN (0, 1)),
      lastWateredAt TEXT,
      createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  await database.execute(`
    CREATE INDEX IF NOT EXISTS idx_plants_userId ON plants(userId);
  `);

  const columns = await database.all('PRAGMA table_info(plants)');
  if (!columns.some((column) => column.name === 'deviceId')) {
    await database.execute('ALTER TABLE plants ADD COLUMN deviceId TEXT');
  }
  const additions = [
    ['burstMs', 'INTEGER NOT NULL DEFAULT 3000 CHECK (burstMs BETWEEN 500 AND 10000)'],
    ['soakMs', 'INTEGER NOT NULL DEFAULT 20000 CHECK (soakMs BETWEEN 0 AND 600000)'],
    ['maxBursts', 'INTEGER NOT NULL DEFAULT 10 CHECK (maxBursts BETWEEN 1 AND 50)'],
    ['desiredRevision', 'INTEGER NOT NULL DEFAULT 1']
  ];
  for (const [name, definition] of additions) {
    if (!columns.some((column) => column.name === name)) {
      await database.execute(`ALTER TABLE plants ADD COLUMN ${name} ${definition}`);
    }
  }
  await database.execute('DROP INDEX IF EXISTS idx_plants_deviceId;');
  await database.execute(`
    CREATE INDEX IF NOT EXISTS idx_plants_deviceId
    ON plants(deviceId) WHERE deviceId IS NOT NULL;
  `);
}

function toPlant(row) {
  if (!row) return undefined;

  return {
    ...row,
    autoMode: Boolean(row.autoMode),
    isWatering: Boolean(row.isWatering)
  };
}

async function create({
  userId,
  name,
  species,
  deviceId = null,
  moisture = null,
  threshold,
  autoMode = false,
  burstMs = 3000,
  soakMs = 20000,
  maxBursts = 10,
  desiredRevision = 1,
  isWatering = false,
  lastWateredAt = null
}) {
  const result = await database.run(
    `INSERT INTO plants
      (userId, name, species, deviceId, moisture, threshold, autoMode, burstMs, soakMs, maxBursts, desiredRevision, isWatering, lastWateredAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      name,
      species,
      deviceId,
      moisture,
      threshold,
      autoMode ? 1 : 0,
      burstMs,
      soakMs,
      maxBursts,
      desiredRevision,
      isWatering ? 1 : 0,
      lastWateredAt
    ]
  );

  return result.lastID;
}

async function findByIdForUser(id, userId) {
  const row = await database.get(
    'SELECT * FROM plants WHERE id = ? AND userId = ?',
    [id, userId]
  );
  return toPlant(row);
}

async function findById(id) {
  const row = await database.get('SELECT * FROM plants WHERE id = ?', [id]);
  return toPlant(row);
}

async function findByDeviceId(deviceId) {
  const row = await database.get(
    'SELECT * FROM plants WHERE deviceId = ? ORDER BY id LIMIT 1',
    [deviceId]
  );
  return toPlant(row);
}

async function findAllByDeviceId(deviceId) {
  const rows = await database.all(
    'SELECT * FROM plants WHERE deviceId = ? ORDER BY id',
    [deviceId]
  );
  return rows.map(toPlant);
}

function updateMoisture(id, moisture) {
  return database.run('UPDATE plants SET moisture = ? WHERE id = ?', [moisture, id]);
}

function updateWateringState(id, isWatering) {
  return database.run(
    'UPDATE plants SET isWatering = ? WHERE id = ?',
    [isWatering ? 1 : 0, id]
  );
}

async function findAllByUserId(userId) {
  const rows = await database.all(
    'SELECT * FROM plants WHERE userId = ? ORDER BY createdAt DESC, id DESC',
    [userId]
  );
  return rows.map(toPlant);
}

async function searchByUserId(userId, term, limit) {
  const rows = await database.all(
    `SELECT * FROM plants
     WHERE userId = ?
       AND (name LIKE ? ESCAPE '!' OR species LIKE ? ESCAPE '!')
     ORDER BY createdAt DESC, id DESC
     LIMIT ?`,
    [userId, term, term, limit]
  );
  return rows.map(toPlant);
}

function updateForUser(id, userId, changes, { incrementRevision = false } = {}) {
  const fields = Object.keys(changes);
  if (fields.length === 0 || fields.some((field) => !UPDATEABLE_FIELDS.has(field))) {
    throw new Error('Plant update contains no fields or unsupported fields');
  }

  const values = fields.map((field) => {
    const value = changes[field];
    return field === 'autoMode' || field === 'isWatering'
      ? (value ? 1 : 0)
      : value;
  });
  const assignments = fields.map((field) => `${field} = ?`).join(', ');
  const revisionAssignment = incrementRevision ? ', desiredRevision = desiredRevision + 1' : '';

  return database.run(
    `UPDATE plants SET ${assignments}${revisionAssignment} WHERE id = ? AND userId = ?`,
    [...values, id, userId]
  );
}

function updateConfigurationByDeviceId(deviceId, changes) {
  const fields = Object.keys(changes);
  if (fields.length === 0) return Promise.resolve({ changes: 0 });
  if (fields.some((field) => !CONFIGURATION_FIELDS.has(field))) {
    throw new Error('Shared plant configuration update contains unsupported fields');
  }
  const values = fields.map((field) => {
    return field === 'autoMode' ? (changes[field] ? 1 : 0) : changes[field];
  });
  const assignments = fields.map((field) => `${field} = ?`).join(', ');
  return database.run(
    `UPDATE plants
     SET ${assignments}, desiredRevision = desiredRevision + 1
     WHERE deviceId = ?`,
    [...values, deviceId]
  );
}

function deleteForUser(id, userId) {
  return database.run(
    'DELETE FROM plants WHERE id = ? AND userId = ?',
    [id, userId]
  );
}

module.exports = {
  initialize,
  create,
  findById,
  findByIdForUser,
  findByDeviceId,
  findAllByDeviceId,
  updateConfigurationByDeviceId,
  updateMoisture,
  updateWateringState,
  findAllByUserId,
  searchByUserId,
  updateForUser,
  deleteForUser
};
