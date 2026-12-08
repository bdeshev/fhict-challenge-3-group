const express = require('express');
const plantController = require('../controllers/plant.controller');
const authenticate = require('../middleware/auth.middleware');
const wateringController = require('../controllers/watering.controller');
const wateringHistoryController = require('../controllers/watering-history.controller');
const pairingController = require('../controllers/pairing.controller');

const router = express.Router();

router.use(authenticate);

/**
 * @openapi
 * /plants/{id}/status:
 *   get:
 *     summary: Get live device, warnings, watering availability, and desired/applied configuration
 *     tags: [Plants]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       200:
 *         description: Live status built from persisted device reports; applied configuration is null until reported by the device
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data: { $ref: '#/components/schemas/PlantStatus' }
 *       400:
 *         description: Invalid plant id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Missing, invalid, or expired JWT
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Plant not found or not owned by the user
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.get('/:id/status', plantController.getStatus);

/**
 * @openapi
 * /plants/{id}/pair:
 *   post:
 *     summary: Start on-demand pairing and real boot diagnostics for the assigned device
 *     description: Creates a new 90-second session. Connected requires every diagnostic OK, current moisture, WiFi, and the desired configuration revision reported as applied.
 *     tags: [Pairing]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       201:
 *         description: Pairing session created; retrying supersedes a previous waiting session
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   required: [session]
 *                   properties:
 *                     session: { $ref: '#/components/schemas/PairingSession' }
 *       400:
 *         description: Invalid plant id or Host header
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Missing, invalid, or expired JWT
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Plant not found or not owned by the user
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       409:
 *         description: No device is assigned to the plant
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.post('/:id/pair', pairingController.create);

/**
 * @openapi
 * /plants/{id}/water:
 *   post:
 *     summary: Water a plant
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, example: 1 }
 *     responses:
 *       202:
 *         description: Watering command queued
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [message, plant, commandId, durationMs]
 *                   properties:
 *                     message:
 *                       type: string
 *                       example: Watering command queued
 *                     plant:
 *                       $ref: '#/components/schemas/Plant'
 *                     commandId:
 *                       type: integer
 *                       example: 1
 *                     durationMs:
 *                       type: integer
 *                       example: 3000
 *       400:
 *         description: Plant id must be a positive integer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Plant not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Plant is already being watered
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/:id/water', wateringController.water);

/**
 * @openapi
 * /plants/{id}/history:
 *   get:
 *     summary: Get the watering history of a plant
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, example: 1 }
 *     responses:
 *       200:
 *         description: Watering history entries
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [history]
 *                   properties:
 *                     history:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/WateringHistory'
 *       400:
 *         description: Plant id must be a positive integer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Plant not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/:id/history', wateringHistoryController.listForPlant);

/**
 * @openapi
 * /plants/{id}/auto-decision:
 *   get:
 *     summary: Get the automatic watering decision for a plant
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, example: 1 }
 *     responses:
 *       200:
 *         description: Whether the plant should be watered now, and why
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [wateringNeeded]
 *                   properties:
 *                     wateringNeeded:
 *                       type: boolean
 *                       example: true
 *       400:
 *         description: Plant id must be a positive integer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Plant not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/:id/auto-decision', plantController.getAutomaticWateringDecision);

/**
 * @openapi
 * /plants/search:
 *   get:
 *     summary: Search plants
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         schema: { type: string, example: basil }
 *         description: Search text matched against plant name and species
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 50, example: 10 }
 *         description: Maximum number of results
 *     responses:
 *       200:
 *         description: Matching plants
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [plants]
 *                   properties:
 *                     plants:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Plant'
 *       400:
 *         description: A non-empty q search parameter is required / Search query must be 100 characters or fewer / limit must be an integer between 1 and 100
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/search', plantController.search);

/**
 * @openapi
 * /plants/available-devices:
 *   get:
 *     summary: List known devices available to the current user
 *     description: Inventory comes from authenticated device reports. Devices assigned to the current user are excluded; devices shared with other users remain available. A device is online when its last accepted report was within the last 30 seconds.
 *     tags: [Plants]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: Devices from inventory not assigned to the current user
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   required: [devices]
 *                   properties:
 *                     devices:
 *                       type: array
 *                       items:
 *                         type: object
 *                         required: [deviceId, lastSeenAt, online]
 *                         properties:
 *                           deviceId: { type: string, example: powerpins-02 }
 *                           lastSeenAt: { type: string, format: date-time, nullable: true }
 *                           online: { type: boolean, example: true }
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.get('/available-devices', plantController.listAvailableDevices);

/**
 * @openapi
 * /plants:
 *   get:
 *     summary: List the current user's plants
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of plants
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [plants]
 *                   properties:
 *                     plants:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Plant'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/', plantController.list);

/**
 * @openapi
 * /plants/{id}:
 *   get:
 *     summary: Get a plant by id
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, example: 1 }
 *     responses:
 *       200:
 *         description: The plant
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [plant]
 *                   properties:
 *                     plant:
 *                       $ref: '#/components/schemas/Plant'
 *       400:
 *         description: Plant id must be a positive integer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Plant not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/:id', plantController.get);

/**
 * @openapi
 * /plants:
 *   post:
 *     summary: Create a plant
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, species, threshold]
 *             properties:
 *               name:
 *                 type: string
 *                 example: Basil
 *               species:
 *                 type: string
 *                 example: Ocimum basilicum
 *               deviceId:
 *                 type: string
 *                 example: powerpins-01
 *               threshold:
 *                 type: number
 *                 example: 30
 *               autoMode:
 *                 type: boolean
 *                 example: false
 *               burstMs:
 *                 type: integer
 *                 minimum: 500
 *                 maximum: 10000
 *                 default: 3000
 *               soakMs:
 *                 type: integer
 *                 minimum: 0
 *                 maximum: 600000
 *                 default: 20000
 *               maxBursts:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 50
 *                 default: 10
 *     responses:
 *       201:
 *         description: Plant created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [plant]
 *                   properties:
 *                     plant:
 *                       $ref: '#/components/schemas/Plant'
 *       400:
 *         description: A plant object is required / One or more plant fields are not supported / At least one plant field is required / name must be a non-empty string / species must be a non-empty string / threshold must be a finite number / name and species are required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/', plantController.create);

/**
 * @openapi
 * /plants/{id}:
 *   put:
 *     summary: Update a plant
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, example: 1 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: Basil
 *               species:
 *                 type: string
 *                 example: Ocimum basilicum
 *               deviceId:
 *                 type: string
 *                 example: powerpins-01
 *               threshold:
 *                 type: number
 *                 example: 30
 *               autoMode:
 *                 type: boolean
 *                 example: true
 *               burstMs:
 *                 type: integer
 *                 minimum: 500
 *                 maximum: 10000
 *                 default: 3000
 *               soakMs:
 *                 type: integer
 *                 minimum: 0
 *                 maximum: 600000
 *                 default: 20000
 *               maxBursts:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 50
 *                 default: 10
 *             description: At least one of name, species, deviceId, threshold, autoMode, burstMs (500-10000), soakMs (0-600000), maxBursts (1-50) is required. Changed configuration or device assignment increments desiredRevision.
 *     responses:
 *       200:
 *         description: Plant updated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   required: [plant]
 *                   properties:
 *                     plant:
 *                       $ref: '#/components/schemas/Plant'
 *       400:
 *         description: Plant id must be a positive integer / A plant object is required / One or more plant fields are not supported / At least one plant field is required / name must be a non-empty string / species must be a non-empty string / threshold must be a finite number / autoMode must be a boolean
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Plant not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.put('/:id', plantController.update);

/**
 * @openapi
 * /plants/{id}:
 *   delete:
 *     summary: Delete a plant
 *     tags: [Plants]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, example: 1 }
 *     responses:
 *       200:
 *         description: Plant deleted
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [success, data]
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   example: {}
 *       400:
 *         description: Plant id must be a positive integer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Bearer token is required or Invalid or expired token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Plant not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.delete('/:id', plantController.remove);

module.exports = router;
