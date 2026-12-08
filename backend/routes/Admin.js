const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Every route here is admin-only.
router.use(authenticateToken, requireRole('admin'));

const ROLES = ['employee', 'hr', 'ovcaa', 'ovcaf', 'admin'];
const EMPLOYEE_TYPES = ['teaching', 'non-teaching'];
const EMPLOYMENT_TYPES = ['Permanent', 'Temporary', 'Probationary', 'Contractual'];
const SEXES = ['male', 'female'];

const ACCOUNT_COLUMNS = `
  id, employee_id, email, full_name, department, position, role, sex,
  employee_type, employment_type, salary_grade, monthly_salary,
  vacation_leave_balance, sick_leave_balance,
  special_privilege_leave_balance, forced_leave_balance,
  total_leave_credits, total_leave_availed, created_at, updated_at
`;

const toNumberOrNull = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));

// Validates and normalizes the fields an admin may set. `partial` = update (fields optional).
const buildAccountFields = (body, partial) => {
  const errors = [];
  const f = {};

  const text = (name, required) => {
    if (body[name] === undefined) {
      if (required && !partial) errors.push(`${name.replace('_', ' ')} is required`);
      return;
    }
    const v = String(body[name] ?? '').trim();
    if (required && !v) errors.push(`${name.replace('_', ' ')} is required`);
    f[name] = v || null;
  };

  text('employee_id', true);
  text('full_name', true);
  text('email', true);
  text('department', false);
  text('position', false);
  if (f.email) f.email = f.email.toLowerCase();

  if (body.password !== undefined && String(body.password).trim() !== '') {
    if (String(body.password).length < 6) errors.push('Password must be at least 6 characters');
    f.password = String(body.password);
  } else if (!partial) {
    errors.push('Password is required');
  }

  if (body.role !== undefined) {
    if (!ROLES.includes(body.role)) errors.push('Invalid role');
    f.role = body.role;
  } else if (!partial) {
    f.role = 'employee';
  }

  if (body.sex !== undefined) {
    if (body.sex && !SEXES.includes(body.sex)) errors.push('Sex must be male or female');
    f.sex = body.sex || null;
  }
  if (body.employee_type !== undefined) {
    if (body.employee_type && !EMPLOYEE_TYPES.includes(body.employee_type)) errors.push('Invalid employee type');
    f.employee_type = body.employee_type || null;
  }
  if (body.employment_type !== undefined) {
    if (body.employment_type && !EMPLOYMENT_TYPES.includes(body.employment_type)) errors.push('Invalid employment type');
    f.employment_type = body.employment_type || null;
  }

  ['salary_grade', 'monthly_salary', 'vacation_leave_balance', 'sick_leave_balance',
    'special_privilege_leave_balance', 'forced_leave_balance', 'total_leave_credits'].forEach((name) => {
    if (body[name] !== undefined) f[name] = toNumberOrNull(body[name]);
  });

  return { fields: f, errors };
};

// GET /api/admin/accounts?search=&role=
router.get('/accounts', async (req, res) => {
  try {
    const { search = '', role = '' } = req.query;
    const params = [];
    const where = [];
    if (role && ROLES.includes(role)) {
      params.push(role);
      where.push(`role = $${params.length}`);
    }
    if (search) {
      params.push(`%${String(search).toLowerCase()}%`);
      const p = `$${params.length}`;
      where.push(`(LOWER(full_name) LIKE ${p} OR LOWER(email) LIKE ${p} OR LOWER(employee_id) LIKE ${p} OR LOWER(COALESCE(department,'')) LIKE ${p})`);
    }
    const [accounts] = await db.query(
      `SELECT ${ACCOUNT_COLUMNS} FROM users ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY role, full_name`,
      params
    );
    res.json({ success: true, accounts, count: accounts.length });
  } catch (error) {
    console.error('❌ Admin list error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/admin/accounts — create
router.post('/accounts', async (req, res) => {
  try {
    const { fields, errors } = buildAccountFields(req.body, false);
    if (errors.length) return res.status(400).json({ success: false, message: errors.join('. ') });

    const [dupes] = await db.query(
      'SELECT id FROM users WHERE LOWER(email) = $1 OR employee_id = $2',
      [fields.email, fields.employee_id]
    );
    if (dupes.length) return res.status(409).json({ success: false, message: 'Email or employee ID is already used by another account' });

    // Sensible defaults for a new employee
    const defaults = {
      vacation_leave_balance: 0, sick_leave_balance: 0,
      special_privilege_leave_balance: 3, forced_leave_balance: 5,
      salary_grade: 0, total_leave_credits: 0, total_leave_availed: 0,
    };
    const data = { ...defaults, ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) };
    Object.keys(defaults).forEach((k) => { if (data[k] === null) data[k] = defaults[k]; });

    const cols = Object.keys(data);
    const placeholders = cols.map((_, i) => `$${i + 1}`);
    const quoted = cols.map((c) => (c === 'position' ? '"position"' : c));

    const [rows] = await db.query(
      `INSERT INTO users (${quoted.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${ACCOUNT_COLUMNS}`,
      cols.map((c) => data[c])
    );
    console.log('✅ Admin created account:', rows[0].email);
    res.json({ success: true, message: 'Account created', account: rows[0] });
  } catch (error) {
    console.error('❌ Admin create error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/admin/accounts/:id — update (password only changes if provided)
router.put('/accounts/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { fields, errors } = buildAccountFields(req.body, true);
    if (errors.length) return res.status(400).json({ success: false, message: errors.join('. ') });

    if (id === req.dbUser.id && fields.role && fields.role !== 'admin') {
      return res.status(400).json({ success: false, message: 'You cannot remove your own admin role' });
    }

    if (fields.email || fields.employee_id) {
      const [dupes] = await db.query(
        'SELECT id FROM users WHERE (LOWER(email) = $1 OR employee_id = $2) AND id <> $3',
        [fields.email || '', fields.employee_id || '', id]
      );
      if (dupes.length) return res.status(409).json({ success: false, message: 'Email or employee ID is already used by another account' });
    }

    const cols = Object.keys(fields);
    if (!cols.length) return res.status(400).json({ success: false, message: 'Nothing to update' });

    // If the employee ID changes, keep their leave records linked.
    let oldEmployeeId = null;
    if (fields.employee_id) {
      const [cur] = await db.query('SELECT employee_id FROM users WHERE id = $1', [id]);
      if (!cur.length) return res.status(404).json({ success: false, message: 'Account not found' });
      if (cur[0].employee_id !== fields.employee_id) oldEmployeeId = cur[0].employee_id;
    }

    const sets = cols.map((c, i) => `${c === 'position' ? '"position"' : c} = $${i + 1}`);
    const [rows] = await db.query(
      `UPDATE users SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${cols.length + 1} RETURNING ${ACCOUNT_COLUMNS}`,
      [...cols.map((c) => fields[c]), id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Account not found' });

    if (oldEmployeeId) {
      await db.query('UPDATE leave_applications SET employee_id = $1 WHERE employee_id = $2', [fields.employee_id, oldEmployeeId]);
      await db.query('UPDATE faculty_documents SET employee_id = $1 WHERE employee_id = $2', [fields.employee_id, oldEmployeeId]);
    }

    res.json({ success: true, message: 'Account updated', account: rows[0] });
  } catch (error) {
    console.error('❌ Admin update error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/admin/accounts/:id
// Leave applications are kept as records; notifications of the user are removed.
router.delete('/accounts/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (id === req.dbUser.id) return res.status(400).json({ success: false, message: 'You cannot delete your own account' });

    const [target] = await db.query('SELECT id, role, email FROM users WHERE id = $1', [id]);
    if (!target.length) return res.status(404).json({ success: false, message: 'Account not found' });

    const [approvals] = await db.query('SELECT COUNT(*) AS c FROM approval_history WHERE approver_id = $1', [id]);
    if (parseInt(approvals[0].c) > 0) {
      return res.status(409).json({
        success: false,
        message: 'This account has signed approvals in the leave history, so it cannot be deleted. Change its role or password instead.',
      });
    }

    await db.query('DELETE FROM notifications WHERE user_id = $1', [id]);
    await db.query('DELETE FROM users WHERE id = $1', [id]);
    console.log('🗑️ Admin deleted account:', target[0].email);
    res.json({ success: true, message: 'Account deleted' });
  } catch (error) {
    console.error('❌ Admin delete error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/admin/summary — counts for the admin dashboard
router.get('/summary', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        COUNT(*) FILTER (WHERE role = 'employee') AS employees,
        COUNT(*) FILTER (WHERE role = 'employee' AND employee_type = 'teaching') AS faculty,
        COUNT(*) FILTER (WHERE role = 'employee' AND employee_type = 'non-teaching') AS staff,
        COUNT(*) FILTER (WHERE role IN ('hr', 'ovcaa', 'ovcaf')) AS approvers,
        COUNT(*) FILTER (WHERE role = 'admin') AS admins,
        COUNT(*) FILTER (WHERE role = 'employee' AND sex IS NULL) AS missing_sex
      FROM users
    `);
    const r = rows[0];
    res.json({
      success: true,
      summary: Object.fromEntries(Object.entries(r).map(([k, v]) => [k, parseInt(v) || 0])),
    });
  } catch (error) {
    console.error('❌ Admin summary error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;