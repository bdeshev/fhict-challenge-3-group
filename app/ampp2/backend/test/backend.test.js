process.env.DATABASE_PATH = ':memory:';
process.env.JWT_SECRET = 'integration-test-jwt-secret';
process.env.DEVICE_API_KEY = 'integration-test-device-key';
delete process.env.PASTO_API_KEY;

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const authService = require('../src/services/auth.service');
const database = require('../src/services/database.service');
const { closeDatabase } = require('../src/database/connection');

const models = [
  require('../src/models/user.model'),
  require('../src/models/settings.model'),
  require('../src/models/plant.model'),
  require('../src/models/watering-history.model'),
  require('../src/models/plant-information.model'),
  require('../src/models/notification.model'),
  require('../src/models/push-token.model'),
  require('../src/models/sensor-reading.model'),
  require('../src/models/watering-status.model'),
  require('../src/models/device-command.model'),
  require('../src/models/device-state.model'),
  require('../src/models/pairing-session.model')
];

test('backend configuration, device reports, pairing, push, and password integration', async (t) => {
  for (const model of models) await model.initialize();
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await closeDatabase();
  });

  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, { method = 'GET', token, device = false, body } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(device ? { Authorization: `Bearer ${process.env.DEVICE_API_KEY}` } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const payload = await response.json();
    return { status: response.status, payload };
  }
  function expectStatus(result, status) {
    assert.equal(result.status, status, JSON.stringify(result.payload));
    return result.payload.data;
  }

  const user = await authService.register({
    username: 'integration-user',
    email: 'integration@example.com',
    password: 'old-password-123'
  });
  const token = authService.createToken(user);
  const deviceId = 'integration-device-01';
  const discoveryDeviceId = 'integration-discovery-device';

  expectStatus(await request('/plants/available-devices'), 401);
  const unassignedReport = expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId: discoveryDeviceId, c: 'M', v: 42 }
  }), 200);
  assert.equal(unassignedReport.received, true);
  assert.equal(unassignedReport.plant, null);
  const availableDevices = expectStatus(await request('/plants/available-devices', { token }), 200).devices;
  const discoveredDevice = availableDevices.find((device) => device.deviceId === discoveryDeviceId);
  assert.ok(discoveredDevice);
  assert.equal(discoveredDevice.online, true);
  assert.ok(Number.isFinite(Date.parse(discoveredDevice.lastSeenAt)));

  const discoveryPlant = expectStatus(await request('/plants', {
    method: 'POST', token,
    body: { name: 'Discovery plant', species: 'Ocimum basilicum', deviceId: discoveryDeviceId, threshold: 30 }
  }), 201).plant;
  const remainingDevices = expectStatus(await request('/plants/available-devices', { token }), 200).devices;
  assert.equal(remainingDevices.some((device) => device.deviceId === discoveryDeviceId), false);

  const sharedUser = await authService.register({
    username: 'integration-shared-user',
    email: 'integration-shared@example.com',
    password: 'shared-password-123'
  });
  const sharedToken = authService.createToken(sharedUser);
  const sharedAvailable = expectStatus(await request('/plants/available-devices', { token: sharedToken }), 200).devices;
  assert.equal(sharedAvailable.some((device) => device.deviceId === discoveryDeviceId), true);
  const sharedPlant = expectStatus(await request('/plants', {
    method: 'POST', token: sharedToken,
    body: { name: 'Shared discovery plant', species: 'Ocimum basilicum', deviceId: discoveryDeviceId, threshold: 55 }
  }), 201).plant;
  assert.equal(sharedPlant.threshold, discoveryPlant.threshold, 'shared devices inherit the existing configuration');
  assert.equal(sharedPlant.desiredRevision, discoveryPlant.desiredRevision);

  const sharedUpdate = expectStatus(await request(`/plants/${sharedPlant.id}`, {
    method: 'PUT', token: sharedToken, body: { threshold: 40, autoMode: true }
  }), 200).plant;
  assert.equal(sharedUpdate.desiredRevision, 2);
  assert.equal(sharedUpdate.autoMode, true);
  let sharedStatus = expectStatus(await request(`/plants/${discoveryPlant.id}/status`, { token }), 200);
  assert.equal(sharedStatus.plant.threshold, 40);
  assert.equal(sharedStatus.configuration.desired.revision, 2);
  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId: discoveryDeviceId, c: 'M', v: 12 }
  }), 200);
  sharedStatus = expectStatus(await request(`/plants/${discoveryPlant.id}/status`, { token }), 200);
  assert.equal(sharedStatus.plant.moisture, 12);
  const sharedUserStatus = expectStatus(await request(`/plants/${sharedPlant.id}/status`, { token: sharedToken }), 200);
  assert.equal(sharedUserStatus.plant.moisture, 12);
  assert.deepEqual(sharedUserStatus.warnings, [{ key: 'soil_moisture', state: 'low' }]);

  const created = expectStatus(await request('/plants', {
    method: 'POST', token,
    body: { name: 'Test basil', species: 'Ocimum basilicum', deviceId, threshold: 30, autoMode: true }
  }), 201).plant;
  assert.equal(created.burstMs, 3000);
  assert.equal(created.soakMs, 20000);
  assert.equal(created.maxBursts, 10);
  assert.equal(created.desiredRevision, 1);

  expectStatus(await request(`/plants/${created.id}`, {
    method: 'PUT', token, body: { burstMs: 499 }
  }), 400);
  const updated = expectStatus(await request(`/plants/${created.id}`, {
    method: 'PUT', token,
    body: { burstMs: 4000, soakMs: 25000, maxBursts: 12 }
  }), 200).plant;
  assert.equal(updated.desiredRevision, 2);

  let status = expectStatus(await request(`/plants/${created.id}/status`, { token }), 200);
  assert.equal(status.device.online, false);
  assert.equal(status.device.lastSeenAt, null);
  assert.equal(status.configuration.applied, null);
  assert.equal(status.watering.possible, false);

  const configuration = {
    threshold: 30,
    autoMode: true,
    burstMs: 4000,
    soakMs: 25000,
    maxBursts: 12,
    revision: 2
  };
  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'M', v: 20 }
  }), 200);
  status = expectStatus(await request(`/plants/${created.id}/status`, { token }), 200);
  assert.equal(status.device.online, true);
  assert.deepEqual(status.warnings, [{ key: 'soil_moisture', state: 'low' }]);
  assert.equal(status.watering.possible, true);
  assert.equal(status.configuration.synced, false);

  expectStatus(await request('/settings', {
    method: 'PUT', token, body: { notificationsEnabled: false }
  }), 200);
  const originalFetch = globalThis.fetch;
  const expoBodies = [];
  globalThis.fetch = async (url, options) => {
    if (url === 'https://exp.host/--/api/v2/push/send') {
      expoBodies.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ data: [{ status: 'ok' }] }), {
        status: 200, headers: { 'Content-Type': 'application/json' }
      });
    }
    return originalFetch(url, options);
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'W', v: 1 }
  }), 200);
  assert.equal(expoBodies.length, 0);
  status = expectStatus(await request(`/plants/${created.id}/status`, { token }), 200);
  assert.equal(status.warnings.some((warning) => warning.key === 'pump_attention'), true);
  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'M', v: 10 }
  }), 200);
  status = expectStatus(await request(`/plants/${created.id}/status`, { token }), 200);
  assert.equal(status.warnings.some((warning) => warning.key === 'pump_attention'), true);
  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'M', v: 30 }
  }), 200);
  status = expectStatus(await request(`/plants/${created.id}/status`, { token }), 200);
  assert.deepEqual(status.warnings, []);

  expectStatus(await request('/push/register', {
    method: 'POST', token,
    body: { deviceToken: 'ExponentPushToken[integration-test-token]', platform: 'android' }
  }), 200);
  expectStatus(await request('/settings', {
    method: 'PUT', token, body: { notificationsEnabled: true }
  }), 200);
  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'W', v: 1 }
  }), 200);
  assert.equal(expoBodies.length, 1);
  assert.equal(expoBodies[0][0].data.type, 'warning');
  const notifications = expectStatus(await request('/notifications', { token }), 200).notifications;
  assert.equal(notifications.length, 2);
  assert.ok(notifications[0].id > notifications[1].id);
  assert.ok(notifications.every((notification) => notification.type === 'warning'));

  expectStatus(await request('/device/report', {
    method: 'POST', device: true,
    body: { deviceId, c: 'G', firmwareVersion: '1.1.0', ...configuration }
  }), 200);
  status = expectStatus(await request(`/plants/${created.id}/status`, { token }), 200);
  assert.deepEqual(status.configuration.applied, configuration);
  assert.equal(status.configuration.synced, true);

  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'M', v: 20 }
  }), 200);
  const watered = expectStatus(await request(`/plants/${created.id}/water`, {
    method: 'POST', token
  }), 202);
  status = expectStatus(await request(`/plants/${created.id}/status`, { token }), 200);
  assert.equal(status.device.pendingCommand.id, watered.commandId);
  assert.equal(status.watering.possible, false);
  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'C', v: watered.commandId }
  }), 200);

  const session = expectStatus(await request(`/plants/${created.id}/pair`, {
    method: 'POST', token
  }), 201).session;
  assert.equal(session.status, 'waiting');
  assert.equal(session.mode, 'auto');
  assert.equal(session.steps.length, 7);
  assert.equal(session.connection.host, `127.0.0.1:${server.address().port}`);
  assert.equal(session.connection.configPath, ':memory:');
  const poll = expectStatus(await request(`/device/poll?deviceId=${deviceId}`, { device: true }), 200);
  assert.equal(poll.pairingSessionId, session.id);
  assert.deepEqual(poll.configuration, configuration);

  const stepValues = {
    gateway_serial: '115200;firmware=1.1.0',
    wifi: 'connected;rssi=-50',
    uno_link: '9600;firmware=1.1.0',
    soil_sensor: 'A2;adc=330.0',
    pump_relay: 'A1;software=initialized;state=off',
    calibration: 'dry=360;wet=290;samples=20'
  };
  for (const [key, value] of Object.entries(stepValues)) {
    expectStatus(await request(`/device/pairing/${session.id}/step`, {
      method: 'POST', device: true,
      body: { deviceId, key, status: 'ok', detail: `Real test report for ${key}`, value }
    }), 200);
  }
  expectStatus(await request('/device/report', {
    method: 'POST', device: true,
    body: { deviceId, c: 'G', firmwareVersion: '1.1.0', ...configuration }
  }), 200);
  let paired = expectStatus(await request(`/pairing/${session.id}`, { token }), 200).session;
  assert.equal(paired.status, 'waiting', 'a fresh moisture report is required');
  expectStatus(await request('/device/report', {
    method: 'POST', device: true, body: { deviceId, c: 'M', v: 25 }
  }), 200);
  paired = expectStatus(await request(`/pairing/${session.id}`, { token }), 200).session;
  assert.equal(paired.status, 'connected');
  assert.ok(paired.steps.every((step) => step.status === 'ok'));

  const retry = expectStatus(await request(`/plants/${created.id}/pair`, {
    method: 'POST', token
  }), 201).session;
  const superseding = expectStatus(await request(`/plants/${created.id}/pair`, {
    method: 'POST', token
  }), 201).session;
  const superseded = expectStatus(await request(`/pairing/${retry.id}`, { token }), 200).session;
  assert.equal(superseded.status, 'failed');
  await database.run('UPDATE pairing_sessions SET createdAt = ? WHERE id = ?', [
    new Date(Date.now() - 91000).toISOString(), superseding.id
  ]);
  const timedOut = expectStatus(await request(`/pairing/${superseding.id}`, { token }), 200).session;
  assert.equal(timedOut.status, 'failed');
  assert.equal(timedOut.error, 'pairing timeout');

  expectStatus(await request('/auth/password', {
    method: 'PUT', token,
    body: { currentPassword: 'wrong-password', newPassword: 'new-password-123' }
  }), 403);
  const changedUser = expectStatus(await request('/auth/password', {
    method: 'PUT', token,
    body: { currentPassword: 'old-password-123', newPassword: 'new-password-123' }
  }), 200).user;
  assert.equal(changedUser.id, user.id);
  expectStatus(await request('/auth/me', { token }), 200);
  const login = expectStatus(await request('/auth/login', {
    method: 'POST',
    body: { identifier: 'integration-user', password: 'new-password-123' }
  }), 200);
  assert.ok(login.token);

  expectStatus(await request('/profile', {
    method: 'PUT', token, body: { username: 'integration-user-updated' }
  }), 400);
  const wrongProfilePassword = await request('/profile', {
    method: 'PUT', token,
    body: { email: 'integration-updated@example.com', currentPassword: 'wrong-password' }
  });
  expectStatus(wrongProfilePassword, 403);
  assert.equal(wrongProfilePassword.payload.message, 'Current password is incorrect');
  expectStatus(await request('/auth/me', { token }), 200);

  const updatedProfile = expectStatus(await request('/profile', {
    method: 'PUT', token,
    body: {
      username: 'integration-user-updated',
      email: 'integration-updated@example.com',
      currentPassword: 'new-password-123'
    }
  }), 200).profile;
  assert.equal(updatedProfile.username, 'integration-user-updated');
  assert.equal(updatedProfile.email, 'integration-updated@example.com');
  assert.equal('currentPassword' in updatedProfile, false);
  assert.equal('passwordHash' in updatedProfile, false);

  const pictureOnlyProfile = expectStatus(await request('/profile', {
    method: 'PUT', token, body: { profilePicture: 'https://example.com/avatar.png' }
  }), 200).profile;
  assert.equal(pictureOnlyProfile.profilePicture, 'https://example.com/avatar.png');
});
