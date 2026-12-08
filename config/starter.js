// Import the fictional starter records extracted by running 03ver, not live customer data.
const source=require('../fixtures/03ver-starter.json');
const User=require('../models/User'),Order=require('../models/Order'),Inventory=require('../models/Inventory');
const store=require('./local-store');
async function importStarter(){
 if(store.hasStarter()) return {imported:false,reason:'Already imported. Existing history is preserved.'};
 const inv=await Inventory.findOne({itemCode:'PARCEL-KIT'});
 if(await Order.countDocuments()!==0 || !inv || inv.availableKits!==source.openingStock) return {imported:false,reason:'Import requires an empty order database with 20 kits. Use a fresh folder; no existing data was changed.'};
 const accounts={};
 for(const [key,email] of Object.entries({customer:'customer@logistics.com',customer2:'customer2@logistics.com',driver:'driver@logistics.com'})){
  const u=await User.findOne({email});
  if(!u||u.credentialVersion!==4||u.role!==(key==='driver'?'driver':'customer'))return {imported:false,reason:'Built-in demo accounts unavailable; use a fresh folder.'};
  accounts[key]=u;
 }
 const delta=Date.now()-source.anchor, at=v=>v==null?null:new Date(v+delta);
 return store.batch(async()=>{
  for(const row of source.orders){
   const user=accounts[row.owner];
   await Order.create({trackingNumber:row.code,customerId:user._id,senderName:user.name,receiverName:row.recipient,receiverPhone:row.contact,district:row.district,locality:row.area,deliveryUnit:row.flat,destinationAddress:row.address,quantity:row.quantity,packagingService:'warehouse',packagingKits:row.quantity,paymentStatus:row.status==='Cancelled'?'Refunded':'Paid',status:row.status,assignedDriver:row.driver?accounts.driver._id:null,warehouseZone:row.zone||'Unassigned',packingReadyAt:at(row.ready),estimatedArrival:row.eta?at(row.eta).toLocaleString('en-GB',{timeZone:'Asia/Hong_Kong'})+' HKT — imported demo ETA':null,routeSummary:row.route||null,podSignature:row.signature||null,source:'03ver-starter',createdAt:at(row.created),trackingLogs:row.events.map(e=>({status:e.status,note:e.note,timestamp:at(e.at),location:e.status==='Processing'?(row.zone||'Warehouse'):e.status==='Approved'?'Operations Hub':row.area||row.district}))});
  }
  await Inventory.updateOne({itemCode:'PARCEL-KIT'},{$set:{availableKits:source.remainingStock}});
  store.markStarter();
  return {imported:true,count:source.orders.length,remainingStock:source.remainingStock};
 });
}
module.exports={importStarter};
