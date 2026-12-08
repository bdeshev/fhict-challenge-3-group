const express = require('express');
const authenticateDevice = require('../middleware/device-auth.middleware');
const deviceController = require('../controllers/device.controller');
const pairingController = require('../controllers/pairing.controller');

const router = express.Router();

router.use(authenticateDevice);

/**
 * @openapi
 * /device/report:
 *   post:
 *     summary: Submit a real device event
 *     description: 'Compact events: M moisture 0-100, P pump 0/1, S cycle, W warning 1, C acknowledged command id. G applied configuration has no v and requires threshold, autoMode, burstMs, soakMs, maxBursts, revision and optional firmwareVersion. Every accepted event updates lastSeenAt, including reports from unassigned devices, which return plant null. For assigned devices, W always stores warning history and conditionally sends Expo push.'
 *     tags: [Device]
 *     security: [{ deviceAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [deviceId, c]
 *             properties:
 *               deviceId: { type: string, maxLength: 128 }
 *               c: { type: string, enum: [M, P, S, W, C, G] }
 *               v: { type: number, description: 'Required for M/P/S/W/C, not used for G' }
 *               threshold: { type: number, minimum: 0, maximum: 100 }
 *               autoMode: { type: boolean }
 *               burstMs: { type: integer, minimum: 500, maximum: 10000 }
 *               soakMs: { type: integer, minimum: 0, maximum: 600000 }
 *               maxBursts: { type: integer, minimum: 1, maximum: 50 }
 *               revision: { type: 'integer', minimum: 0 }
 *               firmwareVersion: { type: string, maxLength: 64 }
 *     responses:
 *       200:
 *         description: Event accepted. Unassigned devices return plant null; Expo delivery failures are logged and do not fail this request.
 *       400:
 *         description: Invalid event or applied configuration
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Invalid device API key
 *       404:
 *         description: Watering command does not exist for an assigned device
 */
router.post('/report', deviceController.report);

/**
 * @openapi
 * /device/command:
 *   get:
 *     summary: Get the oldest pending manual watering command (compatibility endpoint)
 *     tags: [Device]
 *     security: [{ deviceAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: deviceId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Real pending command or null
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     command: { $ref: '#/components/schemas/DeviceCommand', nullable: true }
 *       401:
 *         description: Invalid device API key
 *       404:
 *         description: Device is not assigned
 */
router.get('/command', deviceController.getCommand);

/**
 * @openapi
 * /device/poll:
 *   get:
 *     summary: Poll desired configuration, pending pairing, and manual command
 *     tags: [Device]
 *     security: [{ deviceAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: deviceId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Gateway synchronization state; polling itself does not mark the device online
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   required: [command, pairingSessionId, configuration]
 *                   properties:
 *                     command: { $ref: '#/components/schemas/DeviceCommand', nullable: true }
 *                     pairingSessionId: { type: string, format: uuid, nullable: true }
 *                     configuration: { $ref: '#/components/schemas/WateringConfiguration' }
 *       401:
 *         description: Invalid device API key
 *       404:
 *         description: Device is not assigned
 */
router.get('/poll', deviceController.getPoll);

/**
 * @openapi
 * /device/pairing/{sessionId}/step:
 *   post:
 *     summary: Report a real gateway or Uno diagnostic step
 *     description: configuration cannot be reported through this endpoint; it is marked OK only by a matching G applied-configuration report. Any failed step fails the session.
 *     tags: [Device, Pairing]
 *     security: [{ deviceAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [deviceId, key, status, detail]
 *             properties:
 *               deviceId: { type: string }
 *               key: { type: string, enum: [gateway_serial, wifi, uno_link, soil_sensor, pump_relay, calibration] }
 *               status: { type: string, enum: [ok, fail] }
 *               detail: { type: string, maxLength: 500 }
 *               value: { type: string, maxLength: 240, nullable: true }
 *     responses:
 *       200:
 *         description: Step persisted and connection criteria reevaluated
 *       400:
 *         description: Invalid step report
 *       401:
 *         description: Invalid device API key
 *       404:
 *         description: Session/device assignment not found
 *       409:
 *         description: Session is no longer waiting or its assignment changed
 */
router.post('/pairing/:sessionId/step', pairingController.reportStep);

module.exports = router;
