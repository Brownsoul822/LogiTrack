const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const Order = require('../models/Order');
const Inventory = require('../models/Inventory');
const store=require('../config/local-store');
const packaging=require('../config/packaging');
const inventory=require('../config/inventory');
const { verifyToken, requireRole } = require('../middleware/auth');

function generateTrackingId() {
  return 'LT-' + crypto.randomBytes(6).toString('hex').toUpperCase();
}

// Internal inventory only; never reveal available stock to customers or drivers.
router.get('/inventory', verifyToken, requireRole('operations','warehouse','admin'), async (req, res) => {
  try {
    let inv = await Inventory.findOne({ itemCode: 'PARCEL-KIT' });
    if (!inv) return res.status(503).json({error:'Inventory is not initialized.'});
    res.json({ itemName: inv.itemName, availableKits: inv.availableKits });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/inventory/restock',verifyToken,requireRole('warehouse','admin'),async(req,res)=>{try{const inv=await store.batch(()=>inventory.move(inventory.KIT,'restock',inventory.qty(req.body.quantity),req.user));res.json(inv);}catch(e){res.status(400).json({error:e.message});}});

// Authenticated: ownership-scoped tracking (no private address or signature exposed)
router.get('/track/:trackingNumber', verifyToken, async (req, res) => {
  try {
    const order = await Order.findOne({ trackingNumber: req.params.trackingNumber.trim().toUpperCase() });
    if (!order || (req.user.role === 'customer' && String(order.customerId) !== String(req.user.id)) || (req.user.role === 'driver' && String(order.assignedDriver) !== String(req.user.id))) return res.status(404).json({ error: 'Shipment not found in your workspace.' });

    res.json({
      trackingNumber: order.trackingNumber,
      district: order.district,
      quantity: order.quantity,
      packagingService: packaging.isSelf(order)?'self':'warehouse',
      packagingKits: packaging.kits(order),
      packagingMaterials: order.packagingMaterials||[],
      packagingAllocation: order.packagingAllocation,
      parcelDescription: order.parcelDescription || null,
      status: order.status,
      estimatedArrival: order.estimatedArrival,
      locality:order.locality, routeSummary:order.routeSummary,
      packingReadyAt: order.packingReadyAt,
      autoDispatchRequestedAt: order.autoDispatchRequestedAt,
      dispatchOfferAt:order.dispatchOfferAt, dispatchNeedsReview:order.dispatchNeedsReview,
      trackingLogs: order.trackingLogs.map(log => ({
        status: log.status,
        location: log.location,
        note: log.note,
        timestamp: log.timestamp
      }))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Authenticated: get orders filtered by role
router.get('/', verifyToken, async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === 'customer') {
      filter = { customerId: req.user.id };
    } else if (req.user.role === 'driver') {
      filter = { assignedDriver: req.user.id };
    }
    const orders = await Order.find(filter).populate('assignedDriver', 'name').sort({ createdAt: -1 });
    const visible=[];
    for(const order of orders){
      const item={...order,parcelDescription:order.parcelDescription || null};
      if(order.assignedDriver&&!item.assignedVehicle)item.assignedVehicle=(await require('../models/User').findOne({_id:order.assignedDriver._id||order.assignedDriver}))?.vehicle||null;
      if(!['operations','admin'].includes(req.user.role))delete item.rejectedDriverIds;
      if(['operations','admin'].includes(req.user.role)){
        const owner=await require('../models/User').findOne({_id:order.customerId});
        item.customerEmail=owner?.email||null;
      }else if(req.user.role==='customer')item.customerEmail=req.user.email;
      visible.push(item);
    }
    res.json(visible);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Customer-facing catalog exposes names only, never inventory balances.
router.get('/packaging-options',verifyToken,requireRole('customer'),async(req,res)=>{
 try{res.json((await Inventory.find().sort({itemCode:1})).map(({itemCode,itemName,itemNameZh})=>({itemCode,itemName,itemNameZh})));}catch(e){res.status(500).json({error:'Packaging options unavailable.'});}
});
// Customer only: create shipment & record material request (no reservation)
router.post('/', verifyToken, requireRole('customer'), async (req, res) => {
  try {
    const { senderName, receiverName, receiverPhone, district, destinationAddress, quantity = 1, paymentSuccess, parcelDescription, packagingService = 'self' } = req.body;
    if (!['self','warehouse'].includes(packagingService)) return res.status(400).json({error:'Invalid packaging service.'});
    const qty = (typeof quantity === 'number' || (typeof quantity === 'string' && /^\d+$/.test(quantity.trim()))) ? Number(quantity) : NaN;

    // Validate contents before reserving stock. Older orders may have no recorded contents.
    if (typeof parcelDescription !== 'string' || !parcelDescription.trim() || parcelDescription.trim().length > 120 || /[\x00-\x1f\x7f]/.test(parcelDescription)) {
      return res.status(400).json({ error: 'Enter a goods description (1–120 characters, single line).' });
    }

    if (![receiverName,receiverPhone,district,destinationAddress].every(v=>typeof v==='string'&&v.trim()) || !Number.isSafeInteger(qty) || qty < 1 || qty > 10000 || (senderName != null && typeof senderName !== 'string')) {
      return res.status(400).json({ error: 'Please fill in all recipient, district, address, and quantity fields.' });
    }
    if (paymentSuccess !== true) {
      return res.status(402).json({ error: 'Simulated payment failed. Order was not placed.' });
    }

    const materials=[];
    if(packagingService==='warehouse'){
      const codes=req.body.packagingMaterialCodes===undefined?[inventory.KIT]:req.body.packagingMaterialCodes;
      if(!Array.isArray(codes)||!codes.length||codes.length>20||codes.some(c=>typeof c!=='string')||new Set(codes).size!==codes.length||(codes.includes(inventory.KIT)&&codes.length>1))throw Error('Choose the standard kit or one or more different custom materials.');
      for(const code of codes){const m=await Inventory.findOne({itemCode:code});if(!m)throw Error('Unknown packaging material.');materials.push({itemCode:code,itemName:m.itemName,itemNameZh:m.itemNameZh,quantity:qty});}
    }else if(req.body.packagingMaterialCodes!==undefined&&(!Array.isArray(req.body.packagingMaterialCodes)||req.body.packagingMaterialCodes.length))throw Error('Self-packed shipments cannot request packaging materials.');
    const allocated=materials.find(m=>m.itemCode===inventory.KIT)?.quantity||0;
    // Record demand only; actual stock changes atomically at warehouse confirmation.
    const order=await store.batch(async()=>{
      const trackingNumber=generateTrackingId();
      return Order.create({
        trackingNumber,customerId:req.user.id,
        senderName:senderName||req.user.name||'Customer',receiverName,receiverPhone,district,destinationAddress,
        quantity:qty,parcelDescription:parcelDescription.trim(),packagingService,packagingKits:allocated,packagingMaterials:materials,packagingAllocation:materials.length?'requested':'none',
        paymentStatus:'Paid',status:'Pending',trackingLogs:[{status:'Pending',location:district,
          note:materials.length?'Order received. Packaging materials requested; stock will be deducted at warehouse confirmation.':'Order received. Self-packed shipment; no packaging stock reserved.'}]
      });
    });
    res.status(201).json({order});
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Operations: approve a Pending shipment
router.put('/:trackingNumber/approve', verifyToken, requireRole('operations'), async (req, res) => {
  try {
    const order = await Order.findOne({ trackingNumber: req.params.trackingNumber });
    if (!order) return res.status(404).json({ error: 'Shipment not found.' });
    if (order.status !== 'Pending') {
      return res.status(400).json({ error: `Cannot approve shipment in ${order.status} status.` });
    }

    order.status = 'Approved';
    order.trackingLogs.push({
      status: 'Approved',
      location: 'Operations Hub',
      note: 'Operations approved the shipment.'
    });
    await order.save();
    store.audit(req.user,'ORDER_APPROVED',order.trackingNumber,{status:order.status});
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Customer: cancel own eligible order & restore reserved stock
router.put('/:trackingNumber/cancel', verifyToken, requireRole('customer'), async (req, res) => {
  try {
    const order = await Order.findOne({ trackingNumber: req.params.trackingNumber });
    if (!order || (req.user.role === 'customer' && String(order.customerId) !== String(req.user.id))) return res.status(404).json({ error: 'Shipment not found in your workspace.' });
    if (['Dispatched', 'Delivered', 'Cancelled'].includes(order.status)) {
      return res.status(400).json({ error: `Cannot cancel shipment once it is ${order.status}.` });
    }

    await store.batch(async()=>{
      const allocated=await inventory.release(order,req.user);
      order.status='Cancelled';order.autoDispatchRequestedAt=null;
      order.dispatchOfferAt=null;order.assignedDriver=null;order.assignedVehicle=null;order.dispatchNeedsReview=false;
      order.paymentStatus='Refunded';
      if(order.packagingAllocation==='requested')order.packagingAllocation='released';
      order.trackingLogs.push({status:'Cancelled',location:'System',note:allocated?`Order cancelled. ${allocated} kit(s) returned to inventory.`:(order.packagingAllocation==='used'?'Order cancelled. Packaging already consumed; no stock returned.':'Order cancelled. No packaging stock was reserved.')});
      await order.save();
      store.audit(req.user,'ORDER_CANCELLED',order.trackingNumber,{status:order.status,returnedPackagingKits:allocated});
    });
    await require('../config/dispatch').dispatchNext();
    res.json({order});
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;