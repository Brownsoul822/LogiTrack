const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { verifyToken, requireRole } = require('../middleware/auth');

const store = require('../config/local-store');
const {reserved,fleet}=require('../config/fleet');
const SECRET = () => process.env.JWT_SECRET;

// Public registration -> strictly creates 'customer' role
router.post('/register', async (req, res) => {
  try {
    const { name, password } = req.body;
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''; 
    if (typeof name !== 'string' || !name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || !password || Buffer.byteLength(password)>72) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (reserved.includes(email)) return res.status(400).json({error:'Reserved email address.'});
    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ error: 'Email is already registered.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash, role: 'customer' });

    const token = jwt.sign({ id: user._id, role: user.role, name: user.name }, SECRET(), { expiresIn: '1d' });
    res.status(201).json({ message: 'Customer account created.', token, role: user.role, name: user.name, email:user.email, userId: user._id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Standard login
async function login(req,res,staff) {
  try {
    const { password } = req.body;
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (typeof password !== 'string') return res.status(400).json({error:'Invalid email or password.'});
    const user = await User.findOne({ email });
    if (!user || (['customer@logistics.com','customer2@logistics.com'].includes(email) && user.credentialVersion !== 4)) return res.status(400).json({ error: 'Invalid email or password.' });

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return res.status(400).json({ error: 'Invalid email or password.' });

    if (staff ? user.role === 'customer' : user.role !== 'customer') return res.status(403).json({error:'Use the correct customer or staff portal.'});
    const token = jwt.sign({ id: user._id, role: user.role, name: user.name }, SECRET(), { expiresIn: '1d' });
    if(staff) store.audit({id:user._id,role:user.role},'STAFF_LOGIN',user._id);
    res.json({ token, role: user.role, name: user.name, email:user.email, userId: user._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
router.post('/login',(req,res)=>login(req,res,false));
router.post('/staff-login',(req,res)=>login(req,res,true));
router.get('/me', verifyToken, (req,res)=>res.json({userId:req.user.id,name:req.user.name,email:req.user.email,role:req.user.role,mode:'unified',delegated:!!req.user.delegatedBy}));
// Only a directly authenticated admin can authorize a staff demonstration session.
router.post('/demo-session', verifyToken, requireRole('admin'), async (req,res)=>{
  if(req.user.delegatedBy) return res.status(403).json({error:'Direct administrator login required.'});
  const emailMap={operations:'ops@logistics.com',warehouse:'wh@logistics.com',driver:'driver@logistics.com',admin:'admin@logistics.com'};
  if(!Object.hasOwn(emailMap,req.body.role)) return res.status(400).json({error:'Invalid staff role.'});
  const selectedEmail=req.body.role==='driver'&&req.body.email ? req.body.email : emailMap[req.body.role];
  if(req.body.role==='driver'&&!fleet.some(d=>d.email===selectedEmail))return res.status(400).json({error:'Invalid driver account.'});
  const user=await User.findOne({email:selectedEmail,role:req.body.role});
  if(!user) return res.status(404).json({error:'Staff account not found.'});
  const token=jwt.sign({id:user._id,role:user.role,name:user.name,delegatedBy:req.user.id},SECRET(),{expiresIn:'1h'});
  store.audit(req.user,'DEMO_ROLE_SWITCH',user._id,{role:user.role});
  res.json({token,role:user.role,name:user.name,email:user.email,userId:user._id});
});
// Retired manual import: fresh installation seeding remains in server.js.
router.post('/import-starter',verifyToken,requireRole('admin'),(req,res)=>res.status(410).json({error:'Manual demo import is no longer available. Fresh installations seed demo records automatically.'}));
router.get('/audit',verifyToken,requireRole('admin'),(req,res)=>res.json(store.auditList()));

// Admin: list all users
router.get('/users', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-passwordHash').sort({ createdAt: 1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: assign/update staff roles
router.put('/users/:id/role', verifyToken, requireRole('admin'), async (req, res) => {
  try {
    const { role } = req.body;
    const validRoles = ['customer', 'operations', 'warehouse', 'driver', 'admin'];
    if (!validRoles.includes(role)) return res.status(400).json({ error: 'Invalid role.' });

    const target = await User.findOne({_id:req.params.id});
    if (target && reserved.includes(target.email) && target.role !== role) return res.status(400).json({error:'Demo roles are fixed.'});
    if(target?.role==='driver'&&role!=='driver'&&await require('../config/dispatch').driverBusy(target._id))return res.status(409).json({error:'Driver has an active task.'});
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    store.audit(req.user,'ROLE_UPDATED',req.params.id,{from:target.role,to:role});
    res.json({ message: 'User role updated.', user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Operations & Admin: list drivers
router.get('/drivers', verifyToken, requireRole('operations', 'admin'), async (req, res) => {
  try {
    const drivers = await require('../config/dispatch').fleetStatus();
    res.json(drivers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;