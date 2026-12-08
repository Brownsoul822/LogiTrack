const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lt206-')),file=path.join(tmp,'db.json'),port=30441,base='http://127.0.0.1:'+port;let p,n=0;
async function start(){p=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),LOGITRACK_DATA_FILE:file,LOGITRACK_SKIP_STARTER:'0',LOGITRACK_SKIP_FLEET_DEMO:'1'},stdio:['ignore','ignore','inherit']});for(let i=0;i<150;i++){try{if((await fetch(base+'/api/health')).ok)return;}catch{}if(p.exitCode!==null)throw Error('Server failed');await new Promise(r=>setTimeout(r,100));}throw Error('Startup timeout');}
async function stop(){if(p&&p.exitCode===null)await new Promise(r=>{p.once('exit',r);p.kill();});}
async function req(method,url,body,t,status=200){let r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});let d=await r.json();assert.equal(r.status,status,method+' '+url+' '+JSON.stringify(d).slice(0,500));n++;return d;}
const login=(email,staff=false)=>req('POST','/api/auth/'+(staff?'staff-login':'login'),{email,password:'123'});
const list=t=>req('GET','/api/orders',undefined,t);const inv=async()=>{const admin=await login('admin@logistics.com',true);return req('GET','/api/orders/inventory',undefined,admin.token);};
(async()=>{try{
await start();
const a=await login('customer@logistics.com'), b=await login('customer2@logistics.com');
const op=await login('ops@logistics.com',true), wh=await login('wh@logistics.com',true), dr=await login('driver@logistics.com',true), ad=await login('admin@logistics.com',true);
const originals=[...await list(a.token),...await list(b.token)];assert.equal(originals.length,6);assert(originals.every(o=>o.parcelDescription===null));assert.equal((await inv()).availableKits,11);
const body={packagingService:'warehouse',receiverName:'Sample',receiverPhone:'91234567',district:'Kwun Tong',destinationAddress:'Demo road',paymentSuccess:true};
for(const parcelDescription of [undefined,null,'','  ',123,'x'.repeat(121),'line\nbreak'])await req('POST','/api/orders',{...body,parcelDescription},a.token,400);
for(const quantity of [null,true,0,-1,1.5,'1.5',-12])await req('POST','/api/orders',{...body,parcelDescription:'Books',quantity},a.token,400);
assert.equal((await inv()).availableKits,11);
const x=(await req('POST','/api/orders',{...body,parcelDescription:'  Books & stationery  '},a.token,201)).order;
assert.equal(x.quantity,1);assert.equal(x.parcelDescription,'Books & stationery');assert.equal((await inv()).availableKits,11);
const y=(await req('POST','/api/orders',{...body,parcelDescription:'衣服 / Clothing',quantity:2},b.token,201)).order;assert.equal(y.quantity,2);assert.equal(y.parcelDescription,'衣服 / Clothing');assert.equal((await inv()).availableKits,11);
const url='/api/orders/track/'+x.trackingNumber;
assert.equal((await req('GET',url,undefined,a.token)).parcelDescription,x.parcelDescription);
await req('GET',url,undefined,b.token,404);assert(!(await list(b.token)).some(o=>o.trackingNumber===x.trackingNumber));
for(const staff of [op,wh,ad])assert((await list(staff.token)).some(o=>o.trackingNumber===x.trackingNumber&&o.parcelDescription===x.parcelDescription));
assert(!(await list(dr.token)).some(o=>o.trackingNumber===x.trackingNumber));
const busy=originals.find(o=>o.status==='Dispatched');const pod=originals.find(o=>o.podSignature).podSignature;
await req('PUT','/api/driver/deliver/'+busy.trackingNumber,{podSignature:pod},dr.token);
await req('PUT','/api/orders/'+x.trackingNumber+'/approve',{},op.token);
await req('PUT','/api/warehouse/process/'+x.trackingNumber,{prepMinutes:0},wh.token);
await req('PUT','/api/driver/assign',{trackingNumber:x.trackingNumber,driverId:dr.userId},op.token);await req('PUT','/api/driver/accept/'+x.trackingNumber,{},dr.token);
assert((await list(dr.token)).some(o=>o.trackingNumber===x.trackingNumber&&o.parcelDescription===x.parcelDescription));
await req('PUT','/api/driver/deliver/'+x.trackingNumber,{podSignature:pod},dr.token);
const delivered=await req('GET',url,undefined,a.token);assert.equal(delivered.status,'Delivered');assert.equal(delivered.parcelDescription,x.parcelDescription);
await req('PUT','/api/orders/'+y.trackingNumber+'/cancel',{},b.token);assert.equal((await inv()).availableKits,10);
await stop();await start();assert.equal((await req('GET',url,undefined,a.token)).parcelDescription,x.parcelDescription);assert.equal((await req('GET','/api/orders/track/'+y.trackingNumber,undefined,b.token)).parcelDescription,y.parcelDescription);
assert.equal((await list(ad.token)).length,8);assert.equal((await inv()).availableKits,10);
const html=fs.readFileSync('public/index.html','utf8');assert(/id="recQty"[^>]*value="1"/.test(html));const goodsInput=html.match(/<input\b[^>]*\bid="recGoods"[^>]*>/)[0];assert(/type="text"/.test(goodsInput)&&/\brequired\b/.test(goodsInput)&&/maxlength="120"/.test(goodsInput));assert(html.includes("parcelDescription: document.getElementById('recGoods').value.trim()"));assert(html.includes('escapeHtml(order.parcelDescription ||'));assert(html.includes('escapeHtml(l.goods ||'));assert(html.includes('data-shipment-card="${escapeHtml(order.trackingNumber)}"'));assert(html.includes("const order=orderCache.find(o=>o.trackingNumber===data.trackingNumber)"));
console.log('PASS: goods description validation, default quantity 1, Unicode, packaging stock, all authorized roles, cross-account isolation, full delivery, cancellation, legacy data and restart persistence. '+n+' HTTP requests; static UI checks passed.');
}finally{await stop();fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
