const express = require('express');
const authenticateDevice = require('../middleware/device-auth.middleware');
const deviceController = require('../controllers/device.controller');

const router = express.Router();

router.use(authenticateDevice);
router.post('/report', deviceController.report);
router.get('/command', deviceController.getCommand);

module.exports = router;
