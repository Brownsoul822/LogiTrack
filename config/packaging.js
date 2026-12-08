// Old releases reserved one kit per parcel. Never adjust stock during migration.
const Order=require('../models/Order');
const store=require('./local-store');
const isSelf=order=>order.packagingService==='self';
const kits=order=>isSelf(order)?0:(Number.isSafeInteger(order.packagingKits)?order.packagingKits:order.quantity);
async function migrateLegacyOrders(){
 const missing=(await Order.find()).filter(o=>o.packagingService===undefined||o.packagingKits==null);
 if(!missing.length)return;
 await store.batch(async()=>{for(const order of missing){order.packagingService=isSelf(order)?'self':'warehouse';order.packagingKits=kits(order);await order.save();}});
}
module.exports={isSelf,kits,migrateLegacyOrders};
