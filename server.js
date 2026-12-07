const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const User = require('./models/User');
const Order = require('./models/Order');
const Inventory = require('./models/Inventory');

const app = express();

const fs = require('node:fs');
const store = require('./config/local-store');

async function seedInitialData() {
  try {
    const defaultUsers = [
      { name: 'Demo Customer 1', email: 'customer@logistics.com', role: 'customer' },
      { name: 'Demo Customer 2', email: 'customer2@logistics.com', role: 'customer' },
      { name: 'Operations Staff', email: 'ops@logistics.com', role: 'operations' },
      { name: 'Warehouse Staff', email: 'wh@logistics.com', role: 'warehouse' },
      ...require('./config/fleet').fleet,
      { name: 'System Admin', email: 'admin@logistics.com', role: 'admin' }
    ];
    const credentialFile = path.join(path.dirname(store.file), 'staff-credentials.json');
    const credentials = {};
    for (const u of defaultUsers) {
      const existing = await User.findOne({ email: u.email });
      if(u.role==='driver' && existing && /^driver[2-5]@/.test(u.email) && existing.credentialVersion!==4){console.warn('Existing account collision; not converting '+u.email);continue;}
      // Never unlock a legacy customer record that may contain personal shipments.
      if (u.role === 'customer' && existing && existing.credentialVersion !== 4) {
        console.warn('Legacy demo customer remains locked; register a new customer or use a fresh data folder.');
        continue;
      }
      if (u.role !== 'customer') credentials[u.email] = '123';
      if (existing?.credentialVersion === 4 && existing.role === u.role && (!u.vehicle || existing.vehicle===u.vehicle) && await bcrypt.compare('123', existing.passwordHash)) continue;
      const record = { ...u, passwordHash: await bcrypt.hash('123', 10), credentialVersion: 4 };
      await User.updateOne({ email: u.email }, { $set: record }, { upsert: true });
    }
    // Replace obsolete generated-password files on upgrades; new installs need no file.
    if (fs.existsSync(credentialFile)) fs.writeFileSync(credentialFile, JSON.stringify(credentials, null, 2), { mode: 0o600 });
    await Inventory.updateOne({ itemCode: 'PARCEL-KIT' }, { $setOnInsert: { itemName: 'Standard Parcel Kit', availableKits: 20 } }, { upsert: true });
    if(process.env.LOGITRACK_SKIP_STARTER!=='1'){const result=await require('./config/starter').importStarter();console.log('03ver starter:',result);if(process.env.LOGITRACK_SKIP_FLEET_DEMO!=='1'&&result.imported)console.log('Fleet examples:',await require('./config/fleet-starter').seedFleetExamples());}
    console.log('Local teaching mode. Built-in demo account password: 123. See README.md. Never expose publicly.');
  } catch (err) {
    throw new Error('Seed error: '+err.message);
  }
}

// Loopback-only demo, reject external origins.
app.use((req,res,next)=>{if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.get('host')||''))return res.status(403).json({error:'Local access only.'});if(req.get('origin')&&req.get('origin')!==`http://${req.get('host')}`)return res.status(403).json({error:'Cross-origin request blocked.'});next();});
let pending=Promise.resolve();
app.use((req,res,next)=>{if(!req.path.startsWith('/api/'))return next();let prev=pending,release;pending=new Promise(r=>{release=r;});prev.then(()=>{res.once('finish',release);res.once('close',release);next();});});
app.use(express.json({ limit: '10mb' }));
app.get('/api/health',(req,res)=>res.json({status:'ready',mode:'unified'}));
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');next();});
app.get(['/admin.html','/operations.html','/driver.html','/warehouse.html'],(req,res)=>res.redirect('/index.html'));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/inventory', require('./routes/inventoryRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/warehouse', require('./routes/warehouseRoutes'));
app.use('/api/driver', require('./routes/driverRoutes'));

if(require.main===module){(async()=>{await connectDB();await seedInitialData();await require('./config/packaging').migrateLegacyOrders();await require('./config/inventory').migrate();await require('./config/inventory').sweep();await require('./config/dispatch').dispatchNext();const PORT=Number(process.env.PORT||3000);const server=app.listen(PORT,'127.0.0.1',()=>console.log(`LogiTrack ready: http://localhost:${PORT}/login.html`));setInterval(()=>{const prev=pending;pending=prev.then(()=>require('./config/inventory').sweep()).catch(e=>console.error('Inventory timer:',e.message));},1000).unref();server.on('error',err=>{console.error('Startup failed:',err.message);process.exit(1);});})().catch(err=>{console.error('Startup failed:',err.message);process.exit(1);});}
module.exports={app,seedInitialData};
