const Shipment = require('../models/Shipment');

const TABLE_FIELDS = '_id trackingNumber status weightKg priority updatedAt';

function elapsedMs(start) {
  return Number((performance.now() - start).toFixed(3));
}

async function timed(query) {
  const start = performance.now();
  const value = await query.exec();
  return { value, ms: elapsedMs(start) };
}

async function listShipments({ status, page, limit }) {
  const filter = status ? { status } : {};
  const rows = Shipment.find(filter)
    .select(TABLE_FIELDS)
    .sort({ _id: 1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  // Preserve an exact total. Without a filter MongoDB otherwise scans every document.
  const count = Shipment.countDocuments(filter);
  if (!status) count.hint('_id_');

  const start = performance.now();
  const [pageResult, countResult] = await Promise.all([timed(rows), timed(count)]);
  return {
    items: pageResult.value,
    total: countResult.value,
    timings: { dbMs: elapsedMs(start), pageMs: pageResult.ms, countMs: countResult.ms }
  };
}

module.exports = { listShipments };
