const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const store=require('../config/local-store');
const inventory=require('../config/inventory');
const {isSelf}=require('../config/packaging');
const {ready,dispatchNext}=require('../config/dispatch');
const { verifyToken, requireRole } = require('../middleware/auth');

// Warehouse: scan in and start processing timer (persists packingReadyAt)
router.put('/process/:trackingNumber', verifyToken, requireRole('warehouse'), async (req, res) => {
  try {
    const { warehouseZone, prepMinutes } = req.body;
    const order = await Order.findOne({ trackingNumber: req.params.trackingNumber });
    if (!order) return res.status(404).json({ error: 'Shipment not found.' });

    const minutes = prepMinutes !== undefined ? Number(prepMinutes) : 15;

    if(!Number.isFinite(minutes)||minutes<0||minutes>120)return res.status(400).json({error:'Packing minutes must be between 0 and 120.'});
    if(warehouseZone!==undefined&&(typeof warehouseZone!=='string'||!warehouseZone.trim()))return res.status(400).json({error:'Invalid warehouse zone.'});
    // A completed legacy packing action is idempotent; do not reset the timer or log twice.
    if(order.dispatchOfferAt||order.autoDispatchRequestedAt)return res.json(order);
    if (minutes === 0 && ready(order)) return res.json(order);
    // 1. 防止重複按「Start Packing (15m timer)」
    if (minutes > 0 && order.status === 'Processing') {
      return res.status(400).json({ error: 'Packing has already started for this shipment.' });
    }

    // 2. 狀態必須是 Approved（或 Processing 狀態下按 Mark Ready Now）
    if (!['Approved', 'Processing'].includes(order.status)) {
      return res.status(400).json({ error: 'Shipment must be Approved by Operations before warehouse processing.' });
    }

    const isAlreadyProcessing = order.status === 'Processing';
    order.status = 'Processing';
    order.warehouseZone = warehouseZone || 'Zone-A1';
    order.packingReadyAt = new Date(Date.now() + minutes * 60 * 1000);

    // 3. 避免重複產生「Packing started」紀錄
    if (!isAlreadyProcessing) {
      order.trackingLogs.push({
        status: 'Processing',
        location: `Warehouse (${order.warehouseZone})`,
        note: isSelf(order)?`Parcel scanned into ${order.warehouseZone}. Inspection started.`:`Parcel scanned into ${order.warehouseZone}. Packing started.`
      });
    } else if (minutes === 0) {
      order.trackingLogs.push({
        status: 'Processing',
        location: `Warehouse (${order.warehouseZone})`,
        note: isSelf(order)?'Inspection completed. Ready for dispatch.':'Packing completed early. Ready for dispatch.'
      });
    }

    await store.batch(async()=>{if(minutes===0)await inventory.consume(order,req.user);await order.save();
    store.audit(req.user,'WAREHOUSE_PROCESS',order.trackingNumber,{status:order.status,minutes});});
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// One click packs the entire shipment (not individual pieces) and requests dispatch.
router.put('/complete/:trackingNumber', verifyToken, requireRole('warehouse'), async (req,res)=>{
  try {
    let order=await Order.findOne({trackingNumber:req.params.trackingNumber});
    if(!order)return res.status(404).json({error:'Shipment not found.'});
    // Retried requests after assignment/delivery cannot create another event or dispatch.
    if(['Dispatched','Delivered'].includes(order.status))return res.json(order);
    if(!['Approved','Processing'].includes(order.status))return res.status(400).json({error:'Shipment must be Approved by Operations before warehouse processing.'});
    if(!order.autoDispatchRequestedAt){
      const wasReady=ready(order);
      order.status='Processing';
      if(!order.warehouseZone||order.warehouseZone==='Unassigned')order.warehouseZone='Zone-A1';
      if(!wasReady){
        order.packingReadyAt=new Date();
        order.trackingLogs.push({status:'Processing',location:`Warehouse (${order.warehouseZone})`,note:isSelf(order)?`All ${order.quantity} self-packed parcel(s) inspected. Ready for dispatch.`:`All ${order.quantity} parcel(s) packed. Ready for dispatch.`});
      }
      order.autoDispatchRequestedAt=new Date();
      // Queue event is separate from the physical packing event. Even a previously packed legacy order can be enrolled.
      order.trackingLogs.push({status:'Processing',location:'Dispatch queue',note:'Automatic dispatch requested. Waiting for available driver.'});
      await store.batch(async()=>{await inventory.consume(order,req.user);await order.save();
      store.audit(req.user,'WAREHOUSE_PROCESS',order.trackingNumber,{status:'Processing',quantity:order.quantity,allParcelsPacked:!isSelf(order),allParcelsInspected:isSelf(order),packagingService:order.packagingService,automaticDispatch:true});});
    }
    await dispatchNext();
    order=await Order.findOne({trackingNumber:req.params.trackingNumber});
    res.json(order);
  }catch(e){res.status(400).json({error:e.message});}
});
module.exports = router;