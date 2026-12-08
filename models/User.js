const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  credentialVersion: { type: Number, default: 0 },
  vehicle: { type: String, default: null },
  role: {
    type: String,
    enum: ['customer', 'operations', 'warehouse', 'driver', 'admin'],
    default: 'customer'
  }
}, { timestamps: true });

module.exports = require('../config/local-store').model(mongoose.model('User', userSchema));
