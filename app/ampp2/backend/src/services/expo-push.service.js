const pushTokenModel = require('../models/push-token.model');
const settingsModel = require('../models/settings.model');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_TOKEN_PATTERN = /^Expo(?:nent)?PushToken\[[^\]\r\n]+\]$/;

async function sendWarning({ plant, notification }) {
  try {
    const settings = await settingsModel.findByUserId(plant.userId);
    if (!settings || !settings.notificationsEnabled) return false;

    const registeredTokens = await pushTokenModel.findAllByUserId(plant.userId);
    const tokens = registeredTokens.filter((token) => EXPO_TOKEN_PATTERN.test(token.deviceToken));
    if (tokens.length === 0) return false;

    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(tokens.map((token) => ({
        to: token.deviceToken,
        sound: 'default',
        priority: 'high',
        title: notification.title,
        body: notification.message,
        data: {
          type: 'warning',
          plantId: plant.id,
          notificationId: notification.id
        }
      }))),
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      console.error(`Expo push request failed with HTTP ${response.status}`);
      return false;
    }

    const payload = await response.json();
    const tickets = Array.isArray(payload.data) ? payload.data : [];
    for (const [index, ticket] of tickets.entries()) {
      if (!ticket || ticket.status !== 'error') continue;
      const errorCode = ticket.details && ticket.details.error;
      if (errorCode === 'DeviceNotRegistered' && tokens[index]) {
        await pushTokenModel.removeById(tokens[index].id);
      }
      console.error(`Expo push ticket ${index + 1} failed: ${errorCode || 'unknown error'}`);
    }
    return true;
  } catch (error) {
    console.error(`Expo push delivery failed: ${error.message}`);
    return false;
  }
}

module.exports = {
  EXPO_PUSH_URL,
  sendWarning
};
