const jwt = require('jsonwebtoken');
const db = require('../config/database');

// Verifies the Bearer token (same JWT_SECRET as the login routes).
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: 'Access token required' });
  jwt.verify(token, process.env.JWT_SECRET, (err, payload) => {
    if (err) return res.status(403).json({ success: false, message: 'Invalid or expired token' });
    req.user = payload;
    next();
  });
};

// Loads the logged-in user from the DB (the token may not carry every field).
const loadCurrentUser = async (req) => {
  const p = req.user || {};
  let rows = [];
  if (p.id) [rows] = await db.query('SELECT * FROM users WHERE id = $1', [p.id]);
  if (!rows.length && p.employee_id) [rows] = await db.query('SELECT * FROM users WHERE employee_id = $1', [p.employee_id]);
  if (!rows.length && p.email) [rows] = await db.query('SELECT * FROM users WHERE email = $1', [String(p.email).toLowerCase()]);
  return rows[0] || null;
};

// Use after authenticateToken. Sets req.dbUser.
const requireRole = (...roles) => async (req, res, next) => {
  try {
    const user = await loadCurrentUser(req);
    if (!user) return res.status(401).json({ success: false, message: 'User not found' });
    if (roles.length && !roles.includes(user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have access to this page' });
    }
    req.dbUser = user;
    next();
  } catch (error) {
    console.error('❌ Auth error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { authenticateToken, loadCurrentUser, requireRole };