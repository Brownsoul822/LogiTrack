const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('public/index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const values=['All','Pending','Approved','Processing','Dispatched','Delivered','Cancelled'];
const filter=html.match(/<select id="shipmentStatusFilter"[\s\S]*?<\/select>/)[0];
assert.deepEqual([...filter.matchAll(/<option value="([^"]+)"/g)].map(x=>x[1]),values);assert(filter.includes('value="All" selected'));assert(!html.includes('id="publicTrackPanel"'));
const orders=values.slice(1).map((status,i)=>({trackingNumber:`LT-${i}`,status,trackingLogs:[],packagingService:'self',quantity:1,district:'Kwun Tong'}));
const select={options:values.map(value=>({value})),value:'All'};const feedback={hidden:true,classList:{toggle(){}},textContent:''};const count={textContent:''};const trackInput={value:'',setAttribute(){}};const button={disabled:false};let focused=[],scrolled=[],fetches=[],loadCount=0;
const container={innerHTML:'',querySelectorAll:()=>[]};
const doc={getElementById(id){return ({shipmentStatusFilter:select,shipmentFilterCount:count,trackInput,trackButton:button,trackFeedback:feedback,shipmentsContainer:container})[id]|| (id.startsWith('shipment-')&&container.innerHTML.includes(`id="${id}"`)?{focus:o=>focused.push([id,o]),scrollIntoView:o=>scrolled.push([id,o])}:null);}};
const ctx={document:doc,window:{matchMedia:()=>({matches:false})},STAGES:values.slice(1,-1),session:{role:'customer'},previousOrders:null,driversCache:[],getAuthHeaders:()=>({}),t:x=>x,bi:(x,y)=>x,message:x=>x,escapeHtml:x=>String(x??''),getStatusBadge:()=>'',renderProgressBar:()=>'',materialDescription:()=>'',updateCountdowns:()=>{},logout:()=>{throw Error('unexpected logout')},fetch:async url=>{fetches.push(url);let o=orders.find(o=>o.trackingNumber===decodeURIComponent(url.split('/').pop()).toUpperCase());return {ok:!!o,status:o?200:404,json:async()=>o||{error:'Shipment not found in your workspace.'}};},loadShipments:async()=>{loadCount++;}};
vm.createContext(ctx);
vm.runInContext(script.slice(script.indexOf('    const FILTER_STAGES'),script.indexOf('    let fleetSelection')),ctx);
vm.runInContext(script.slice(script.indexOf('    function renderShipmentList()'),script.indexOf('    function updateCountdowns()')),ctx);
vm.runInContext(script.slice(script.indexOf('    async function trackShipment()'),script.indexOf('    async function loadAdminUsers()')),ctx);
ctx.sample=orders;vm.runInContext('orderCache=sample;renderShipmentList()',ctx);
const cards=()=>[...container.innerHTML.matchAll(/data-shipment-card="([^"]+)"/g)].map(x=>x[1]);
(async()=>{
assert.equal(cards().length,6);assert.equal(select.value,'All');assert.equal(count.textContent,'Showing 6 of 6 shipments');
for(const [i,stage] of values.slice(1).entries()){ctx.changeShipmentFilter(stage);assert.deepEqual(cards(),[`LT-${i}`]);assert.equal(count.textContent,'Showing 1 of 6 shipments');}
ctx.changeShipmentFilter('Pending');trackInput.value='  lt-4 ';await ctx.trackShipment();assert.equal(select.value,'All');assert.equal(cards().length,6);assert(container.innerHTML.includes('shipment-card shipment-highlight'));assert.equal(scrolled.at(-1)[0],'shipment-LT-4');assert.equal(focused.at(-1)[0],'shipment-LT-4');assert.equal(loadCount,1);assert.equal(button.disabled,false);
ctx.changeShipmentFilter('Delivered');trackInput.value='LT-4';await ctx.trackShipment();assert.equal(select.value,'Delivered');assert.deepEqual(cards(),['LT-4']);
const scrollCount=scrolled.length;ctx.renderShipmentList();assert.equal(scrolled.length,scrollCount);trackInput.value='LT-OTHER';await ctx.trackShipment();assert.equal(scrolled.length,scrollCount);assert.match(feedback.textContent,/not found/);assert.equal(select.value,'Delivered');assert.equal(button.disabled,false);
ctx.sample=orders.filter(o=>o.status!=='Cancelled');vm.runInContext('orderCache=sample',ctx);ctx.changeShipmentFilter('Cancelled');assert.deepEqual(cards(),[]);assert.match(container.innerHTML,/No shipments match this status/);assert.match(container.innerHTML,/Show all shipments/);ctx.changeShipmentFilter('All');assert.equal(cards().length,5);
console.log('PASS order navigation VM: default All, six statuses, counts, filtered tracking, authorized lookup failure, focus/scroll, no polling jump, empty filter and reset.');
})().catch(e=>{console.error(e);process.exitCode=1;});
