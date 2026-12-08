const Order=require('../models/Order'),User=require('../models/User'),store=require('./local-store');
const {distance,base}=require('./fleet');
const ready=o=>o.packagingAllocation!=='requested'&&o.status==='Processing' && o.packingReadyAt && Number.isFinite(Date.parse(o.packingReadyAt)) && Date.parse(o.packingReadyAt)<=Date.now();
const offered=o=>o.status==='Processing'&&!!o.dispatchOfferAt&&!!o.assignedDriver;
const active=o=>o.status==='Dispatched'||offered(o);
const systemActor={id:'system',role:'system'};
const rejected=(o,id)=>(o.rejectedDriverIds||[]).map(String).includes(String(id));
async function driverBusy(id){return (await Order.find({assignedDriver:id})).some(active);}
function lastDelivered(orders){return orders.filter(o=>o.status==='Delivered').sort((a,b)=>Date.parse(b.trackingLogs.filter(l=>l.status==='Delivered').at(-1)?.timestamp||b.updatedAt)-Date.parse(a.trackingLogs.filter(l=>l.status==='Delivered').at(-1)?.timestamp||a.updatedAt))[0];}
async function fleetStatus(){const drivers=await User.find({role:'driver'}).select('_id name email vehicle');const orders=await Order.find();return drivers.map(d=>{const own=orders.filter(o=>String(o.assignedDriver)===String(d._id));const task=own.find(active);const last=lastDelivered(own);return {...d,vehicle:d.vehicle||d.name,availability:task?(offered(task)?'Awaiting acceptance':'Busy'):'Available',lastDistrict:last?.district||null,activeTracking:task?.trackingNumber||null};});}
async function offer(order,driver,actor,automatic=false){
  await require('./inventory').consume(order,actor);
  order.assignedDriver=driver._id;order.assignedVehicle=driver.vehicle||driver.name;order.dispatchOfferAt=new Date();order.dispatchNeedsReview=false;order.autoDispatchRequestedAt=order.autoDispatchRequestedAt||new Date();
  order.trackingLogs.push({status:'Processing',location:'Dispatch queue',note:`Delivery offered to ${driver.name}. Awaiting acceptance.`});await order.save();
  store.audit(actor,automatic?'DRIVER_AUTO_OFFERED':'DRIVER_OFFERED',order.trackingNumber,{driverId:driver._id,vehicle:order.assignedVehicle,automatic});return order;
}
async function accept(order,driver,actor){const etaTime=new Date(Date.now()+45*60000).toLocaleTimeString('en-HK',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Hong_Kong'});const etaLabel=`${etaTime} — Estimated arrival (demo route)`;
  order.status='Dispatched';order.dispatchOfferAt=null;order.dispatchAcceptedAt=new Date();order.autoDispatchRequestedAt=null;order.estimatedArrival=etaLabel;order.trackingLogs.push({status:'Dispatched',location:`In Transit to ${order.district}`,note:`Dispatched with ${driver.name} (${order.assignedVehicle||driver.vehicle||driver.name}). ${etaLabel}.`});await order.save();store.audit(actor,'DRIVER_ACCEPTED',order.trackingNumber,{driverId:driver._id,vehicle:order.assignedVehicle});return order;}
async function dispatchNext(){const drivers=await fleetStatus();const waiting=(await Order.find({status:'Processing'})).filter(o=>o.autoDispatchRequestedAt&&ready(o)&&!offered(o)&&!o.dispatchNeedsReview).sort((a,b)=>Date.parse(a.autoDispatchRequestedAt)-Date.parse(b.autoDispatchRequestedAt)||a.trackingNumber.localeCompare(b.trackingNumber));let count=0;
 for(const o of waiting){const eligible=drivers.filter(d=>!rejected(o,d._id));if(!eligible.length){o.dispatchNeedsReview=true;o.trackingLogs.push({status:'Processing',location:'Dispatch queue',note:'No eligible drivers remain. Operations review required.'});await o.save();store.audit(systemActor,'DISPATCH_REVIEW_REQUIRED',o.trackingNumber);continue;}
 const choices=eligible.filter(d=>d.availability==='Available').sort((a,b)=>{const da=distance(a.lastDistrict||base,o.district),db=distance(b.lastDistrict||base,o.district);return (da===db?0:da-db)||a.email.localeCompare(b.email);});if(!choices.length)continue;const d=choices[0];await offer(o,d,systemActor,true);d.availability='Awaiting acceptance';count++;}return count;}
module.exports={ready,offered,active,driverBusy,fleetStatus,offer,accept,dispatchNext,rejected};
