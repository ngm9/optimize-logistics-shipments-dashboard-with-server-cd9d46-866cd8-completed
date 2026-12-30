const express = require('express');
const router = express.Router();

const shipmentsController = require('../controllers/shipmentsController');

router.get('/', shipmentsController.listShipments);

module.exports = router;
