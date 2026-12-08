const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  trackingNumber: { type: String, required: true, unique: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  senderName: { type: String, required: true },
  receiverName: { type: String, required: true },
  receiverPhone: { type: String, required: true },
  district: { type: String, required: true },
  locality: { type: String, default: '' },
  deliveryUnit: { type: String, default: '' },
  routeSummary: { type: String, default: null },
  source: { type: String, default: 'local' },
  destinationAddress: { type: String, required: true },
  // itemName describes the packaging resource, not the customer's goods.
  itemName: { type: String, default: 'Standard Parcel Kit' },
  parcelDescription: { type: String, trim: true, maxlength: 120, default: null },
  quantity: { type: Number, required: true, min: 1 },
  packagingService: { type: String, enum: ['self','warehouse'], default: 'warehouse' },
  packagingKits: { type: Number, min: 0, default: null },
  packagingAllocation:{type:String,enum:["none","requested","reserved","used","released"],default:"none"},
  packagingMaterials: [{_id:false,itemCode:String,itemName:String,itemNameZh:String,quantity:Number}],
  paymentStatus: { type: String, enum: ['Paid', 'Refunded'], default: 'Paid' },
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Processing', 'Dispatched', 'Delivered', 'Cancelled'],
    default: 'Pending'
  },
  warehouseZone: { type: String, default: 'Unassigned' },
  packingReadyAt: { type: Date, default: null },
  autoDispatchRequestedAt: { type: Date, default: null },
  dispatchOfferAt: { type: Date, default: null },
  rejectedDriverIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  dispatchNeedsReview: { type: Boolean, default: false },
  dispatchAcceptedAt: { type: Date, default: null },
  assignedVehicle: { type: String, default: null },
  assignedDriver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  estimatedArrival: { type: String, default: null },
  podSignature: { type: String, default: null },
  trackingLogs: [
    {
      status: String,
      location: String,
      note: String,
      timestamp: { type: Date, default: Date.now }
    }
  ]
}, { timestamps: true });

module.exports = require('../config/local-store').model(mongoose.model('Order', orderSchema));
