const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema({
  itemCode: { type: String, default: 'PARCEL-KIT', unique: true },
  itemName: { type: String, default: 'Standard Parcel Kit' },
  availableKits: { type: Number, default: 20, min: 0 },
  reservedKits: {type:Number,default:0,min:0}, usedKits:{type:Number,default:0,min:0}, damagedKits:{type:Number,default:0,min:0},
  minimum:{type:Number,default:10,min:0}, itemNameZh:{type:String,default:''}, allocationVersion:{type:Number,default:0}
}, { timestamps: true });

module.exports = require('../config/local-store').model(mongoose.model('Inventory', inventorySchema));
