const mongoose = require('mongoose');
const { Schema } = mongoose;

const shipmentSchema = new Schema(
  {
    trackingNumber: { type: String, required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    carrierId: { type: Schema.Types.ObjectId, ref: 'Carrier', required: true },
    originLocationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true },
    destinationLocationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true },
    routeId: { type: Schema.Types.ObjectId, ref: 'Route', required: true },
    status: { type: String, enum: ['pending', 'in_transit', 'delivered', 'cancelled'], required: true },
    weightKg: { type: Number, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
    priority: { type: String, enum: ['normal', 'high'], default: 'normal' }
  },
  {
    collection: 'shipments',
    // Older volumes have a nonunique trackingNumber index. Do not rebuild it on startup.
    autoIndex: false
  }
);

// The built-in _id index orders all shipments. This index orders each status group.
const listIndex = { status: 1, _id: 1 };
shipmentSchema.index(listIndex);
shipmentSchema.statics.ensureListIndex = function () {
  return this.collection.createIndex(listIndex);
};

module.exports = mongoose.model('Shipment', shipmentSchema);
