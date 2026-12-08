const express = require('express');
const pairingController = require('../controllers/pairing.controller');
const authenticate = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * @openapi
 * /pairing/{sessionId}:
 *   get:
 *     summary: Get an owned pairing session and its real device diagnostics
 *     tags: [Pairing]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Pairing session. Waiting sessions expire after 90 seconds.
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
 *         description: Invalid session id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: Missing, invalid, or expired JWT
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Pairing session not found or not owned by the user
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
router.get('/:sessionId', authenticate, pairingController.get);

module.exports = router;
