const jwt = require('jsonwebtoken');
const User=require('../models/User');

async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Access denied. Missing or invalid token.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user=await User.findOne({_id:decoded.id});
    if(!user) return res.status(401).json({error:'Account no longer exists.'});
    if(decoded.role!==user.role)return res.status(401).json({error:'Role changed. Sign in again.'});
    if(decoded.delegatedBy){const admin=await User.findOne({_id:decoded.delegatedBy,role:'admin'});if(!admin||decoded.role!==user.role)return res.status(401).json({error:'Staff authorization revoked.'});}
    req.user={...decoded,role:user.role,name:user.name,email:user.email};
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role permissions.' });
    }
    next();
  };
}

module.exports = { verifyToken, requireRole };