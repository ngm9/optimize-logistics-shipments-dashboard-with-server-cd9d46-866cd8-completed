const shipmentService = require('../services/shipmentService');
const Shipment = require('../models/Shipment');

const STATUSES = Shipment.schema.path('status').enumValues;
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

function positiveInteger(value) {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
}

async function listShipments(req, res, next) {
  try {
    const { status, page = '1', limit = String(DEFAULT_LIMIT) } = req.query;
    if (Object.keys(req.query).some(key => !['status', 'page', 'limit'].includes(key))) {
      return res.status(400).json({ error: 'Supported parameters are status, page and limit' });
    }
    if (status !== undefined && !STATUSES.includes(status)) {
      return res.status(400).json({ error: 'status must be one of ' + STATUSES.join(', ') });
    }
    if (!positiveInteger(limit) || Number(limit) > MAX_LIMIT) {
      return res.status(400).json({ error: 'limit must be an integer from 1 to ' + MAX_LIMIT });
    }
    if (!positiveInteger(page) || !Number.isSafeInteger(Number(page) * Number(limit))) {
      return res.status(400).json({ error: 'page must be a positive integer within range' });
    }

    const query = { status, page: Number(page), limit: Number(limit) };
    res.locals.query = query;
    const { total, items, timings } = await shipmentService.listShipments(query);
    res.locals.timings = timings;
    res.locals.rows = items.length;
    res.json({ total, page: query.page, limit: query.limit, items });
  } catch (err) {
    next(err);
  }
}

module.exports = { listShipments };
