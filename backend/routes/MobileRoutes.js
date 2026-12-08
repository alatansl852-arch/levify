const express = require('express');
const router = express.Router();
const db = require('../config/database');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const rules = require('../config/leaveRules');

// ── FILE UPLOAD CONFIG ─────────────────────────────────────────────────────────
const UPLOAD_DIR = 'uploads/leave-attachments/';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    // Accept all common image formats (including iPhone HEIC/HEIF) plus PDF/DOC
    const allowedTypes = /pdf|jpg|jpeg|png|doc|docx|heic|heif|gif|webp|bmp|tiff/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(String(file.mimetype).toLowerCase());
    if (extname || mimetype) return cb(null, true);
    cb(new Error('Only PDF, DOC, or image files (JPG, PNG, HEIC, GIF, WEBP, BMP) are allowed'));
  },
});

const cleanupFiles = (files) => {
  (files || []).forEach((f) => fs.unlink(f.path, () => {}));
};

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: 'Access token required' });
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ success: false, message: 'Invalid or expired token' });
    req.user = user;
    next();
  });
};

// ── HELPER: Get accurate total_leave_availed ───────────────────────────────────
const getAccurateAvailed = async (employeeId, dbAvailed) => {
  const [usedResult] = await db.query(
    `SELECT COALESCE(SUM(days_count), 0) as total_used
     FROM leave_applications
     WHERE employee_id = $1 AND status = 'approved'`,
    [employeeId]
  );
  const liveUsed = parseFloat(usedResult[0]?.total_used) || 0;
  const totalAvailed = Math.max(parseFloat(dbAvailed) || 0, liveUsed);
  if (liveUsed > (parseFloat(dbAvailed) || 0)) {
    await db.query(`UPDATE users SET total_leave_availed = $1 WHERE employee_id = $2`, [liveUsed, employeeId]);
  }
  return totalAvailed;
};

// ── MOBILE LOGIN ───────────────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const [users] = await db.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
    if (users.length === 0) return res.status(401).json({ success: false, message: 'Invalid email or password' });

    const user = users[0];
    if (password !== user.password) return res.status(401).json({ success: false, message: 'Invalid email or password' });

    const totalLeaveAvailed = await getAccurateAvailed(user.employee_id, user.total_leave_availed);

    const token = jwt.sign(
      { id: user.id, employee_id: user.employee_id, email: user.email, role: user.role, employee_type: user.employee_type },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        employee_id: user.employee_id,
        email: user.email,
        name: user.full_name,
        role: user.role,
        department: user.department,
        position: user.position,
        employee_type: user.employee_type,
        employment_type: user.employment_type,
        sex: user.sex || null,
        salary_grade: user.salary_grade ?? 'N/A',
        total_leave_credits: parseFloat(user.total_leave_credits) || 0,
        total_leave_availed: totalLeaveAvailed,
        vacation_leave_balance: parseFloat(user.vacation_leave_balance) || 0,
        sick_leave_balance: parseFloat(user.sick_leave_balance) || 0,
        special_privilege_leave_balance: parseFloat(user.special_privilege_leave_balance) || 0,
        forced_leave_balance: parseFloat(user.forced_leave_balance) || 0,
      },
    });
  } catch (error) {
    console.error('❌ Mobile login error:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── GET PROFILE ────────────────────────────────────────────────────────────────
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const [users] = await db.query(
      `SELECT id, employee_id, full_name, email, department, position, sex,
        employee_type, employment_type, role, salary_grade, monthly_salary,
        total_leave_credits, total_leave_availed,
        vacation_leave_balance, sick_leave_balance,
        special_privilege_leave_balance, forced_leave_balance
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    if (users.length === 0) return res.status(404).json({ success: false, message: 'Employee not found' });

    const user = users[0];
    const totalUsed = await getAccurateAvailed(user.employee_id, user.total_leave_availed);

    res.json({
      success: true,
      profile: {
        id: user.id,
        employee_id: user.employee_id,
        name: user.full_name,
        email: user.email,
        department: user.department,
        position: user.position,
        sex: user.sex || null,
        employee_type: user.employee_type,
        employment_type: user.employment_type,
        role: user.role,
        salary_grade: user.salary_grade ?? 'N/A',
        monthly_salary: user.monthly_salary != null ? parseFloat(user.monthly_salary) || null : null,
        total_leave_credits: parseFloat(user.total_leave_credits) || 0,
        total_leave_availed: totalUsed,
        leave_balances: {
          vacation: parseFloat(user.vacation_leave_balance) || 0,
          sick: parseFloat(user.sick_leave_balance) || 0,
          special_privilege: parseFloat(user.special_privilege_leave_balance) || 0,
          forced: parseFloat(user.forced_leave_balance) || 0,
          total_used: totalUsed,
        },
      },
    });
  } catch (error) {
    console.error('❌ Error fetching profile:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── ELIGIBILITY (same rules as the web) ────────────────────────────────────────
router.get('/eligibility', authenticateToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT sex, employee_type, employment_type, monthly_salary FROM users WHERE employee_id = $1',
      [req.user.employee_id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Employee not found' });
    const u = rows[0];
    const monetization = await rules.getMonetizationStatus(db, req.user.employee_id, u.employment_type);
    res.json({
      success: true,
      eligibility: {
        sex: u.sex || null,
        employee_type: u.employee_type || null,
        employment_type: u.employment_type || null,
        is_faculty: rules.isFacultyType(u.employee_type),
        monthly_salary: u.monthly_salary != null ? parseFloat(u.monthly_salary) : null,
        blocked_types: rules.getBlockedKeys({ sex: u.sex, employmentType: u.employment_type }),
        approval_chain: rules.getApprovalChain(u.employee_type),
        monetization_approval_chain: rules.getApprovalChain(u.employee_type, true),
        monetization,
        required_attachments: rules.REQUIRED_ATTACHMENTS,
      },
    });
  } catch (error) {
    console.error('❌ Error fetching eligibility:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── GET MY LEAVES ──────────────────────────────────────────────────────────────
router.get('/my-leaves', authenticateToken, async (req, res) => {
  try {
    const [leaves] = await db.query(
      `SELECT id, application_number, employee_id, leave_type,
        start_date, end_date, days_count, reason, status,
        hr_remarks, ovcaa_remarks, ovcaf_remarks, created_at, updated_at
       FROM leave_applications WHERE employee_id = $1 ORDER BY created_at DESC`,
      [req.user.employee_id]
    );
    res.json({
      success: true,
      leaves: leaves.map((leave) => ({
        id: leave.id,
        application_number: leave.application_number,
        leave_type: leave.leave_type,
        date_from: leave.start_date,
        date_to: leave.end_date,
        days_count: parseFloat(leave.days_count) || 0,
        reason: leave.reason,
        status: leave.status,
        approvals: {
          hr: { remarks: leave.hr_remarks },
          ovcaa: { remarks: leave.ovcaa_remarks },
          ovcaf: { remarks: leave.ovcaf_remarks },
        },
        created_at: leave.created_at,
        updated_at: leave.updated_at,
      })),
      total: leaves.length,
    });
  } catch (error) {
    console.error('❌ Error fetching leaves:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── GET SINGLE LEAVE ───────────────────────────────────────────────────────────
router.get('/leave/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const [leaves] = await db.query(
      'SELECT * FROM leave_applications WHERE id = $1 AND employee_id = $2',
      [id, req.user.employee_id]
    );
    if (leaves.length === 0) return res.status(404).json({ success: false, message: 'Leave application not found' });
    const leave = leaves[0];

    let attachments = [];
    try {
      const [attachmentRows] = await db.query(
        `SELECT id, file_name, file_path, file_size, file_type
         FROM leave_attachments WHERE leave_application_id = $1 ORDER BY id`,
        [id]
      );
      attachments = attachmentRows.map((a) => ({
        id: a.id,
        file_name: a.file_name,
        file_path: a.file_path,
        file_size: parseInt(a.file_size) || 0,
        file_type: a.file_type,
      }));
    } catch (attachmentError) {
      console.error('⚠️ Could not load attachments:', attachmentError.message);
    }

    res.json({
      success: true,
      leave: {
        id: leave.id,
        application_number: leave.application_number,
        leave_type: leave.leave_type,
        date_from: leave.start_date,
        date_to: leave.end_date,
        days_count: parseFloat(leave.days_count) || 0,
        reason: leave.reason,
        leave_details: leave.leave_details || null,
        status: leave.status,
        created_at: leave.created_at,
        updated_at: leave.updated_at,
        approvals: {
          hr: { remarks: leave.hr_remarks || null },
          ovcaa: { remarks: leave.ovcaa_remarks || null },
          ovcaf: { remarks: leave.ovcaf_remarks || null },
        },
        attachments,
      },
    });
  } catch (error) {
    console.error('❌ Error fetching leave:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── APPLY FOR LEAVE (with file upload) ────────────────────────────────────────
router.post('/apply', authenticateToken, upload.array('attachments', 5), async (req, res) => {
  try {
    const employeeId = req.user.employee_id;
    const {
      leave_type, leave_type_key, leave_location, date_from, date_to, days_count, reason,
      monetize_credits, commutation_requested, leave_details,
    } = req.body;

    const monetizeCreditsFlag = monetize_credits === 'true' || monetize_credits === true;
    const commutationRequestedFlag = commutation_requested === 'true' || commutation_requested === true;

    let monetizationVl = monetizeCreditsFlag ? (parseFloat(req.body.monetization_vl_days) || 0) : 0;
    let monetizationSl = monetizeCreditsFlag ? (parseFloat(req.body.monetization_sl_days) || 0) : 0;
    if (monetizeCreditsFlag && monetizationVl + monetizationSl <= 0) {
      monetizationVl = parseFloat(req.body.monetize_days) || 0;
    }
    const monetizationTotal = monetizationVl + monetizationSl;

    const fail = (status, message) => {
      cleanupFiles(req.files);
      return res.status(status).json({ success: false, message });
    };

    if (!leave_type || !date_from || !date_to || !days_count) return fail(400, 'All fields are required');

    const [users] = await db.query(
      `SELECT vacation_leave_balance, sick_leave_balance, special_privilege_leave_balance, forced_leave_balance,
              sex, employee_type, employment_type
       FROM users WHERE employee_id = $1`,
      [employeeId]
    );
    if (users.length === 0) return fail(404, 'Employee not found');

    const user = users[0];
    const key = rules.resolveLeaveKey(leave_type_key, leave_type);

    // ✅ Panel rules
    const eligibilityError = rules.checkEligibility({ key, sex: user.sex, employmentType: user.employment_type });
    if (eligibilityError) return fail(400, eligibilityError);
    const attachmentError = rules.checkAttachments(key, req.files ? req.files.length : 0);
    if (attachmentError) return fail(400, attachmentError);
    if (monetizeCreditsFlag) {
      const monetization = await rules.getMonetizationStatus(db, employeeId, user.employment_type);
      if (!monetization.allowed) return fail(400, monetization.reason);
    }

    const requestedDays = parseFloat(days_count);
    const balanceByKey = {
      vacation: user.vacation_leave_balance,
      sick: user.sick_leave_balance,
      special_privilege: user.special_privilege_leave_balance,
      forced: user.forced_leave_balance,
    };
    const availableBalance = key in balanceByKey ? (parseFloat(balanceByKey[key]) || 0) : requestedDays;

    if (availableBalance < requestedDays) {
      return fail(400, `Insufficient leave balance. Available: ${availableBalance} days, Requested: ${requestedDays} days`);
    }

    if (monetizeCreditsFlag) {
      if (monetizationVl < 0 || monetizationSl < 0 || monetizationTotal <= 0) {
        return fail(400, 'Enter the number of VL or SL days to monetize.');
      }
      const vlBalance = parseFloat(user.vacation_leave_balance) || 0;
      const slBalance = parseFloat(user.sick_leave_balance) || 0;
      if (monetizationVl > vlBalance) return fail(400, `Not enough vacation leave credits. You can monetize at most ${vlBalance.toFixed(2)} VL day(s).`);
      if (monetizationSl > slBalance) return fail(400, `Not enough sick leave credits. You can monetize at most ${slBalance.toFixed(2)} SL day(s).`);
    }

    const leaveLocationValue = ['within_ph', 'abroad'].includes(leave_location) ? leave_location : 'within_ph';
    const applicationNumber = `LA-${Date.now()}-${employeeId}`;

    const [result] = await db.query(
      `INSERT INTO leave_applications
       (application_number, employee_id, leave_type, start_date, end_date,
        days_count, reason, status, current_approver, monetize_credits,
        monetization_days, monetization_vl_days, monetization_sl_days,
        commutation_requested, leave_location, leave_details, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', 'hr', $8, $9, $10, $11, $12, $13, $14, NOW())
       RETURNING *`,
      [
        applicationNumber, employeeId, leave_type, date_from, date_to,
        requestedDays, reason || '', monetizeCreditsFlag,
        monetizationTotal, monetizationVl, monetizationSl,
        commutationRequestedFlag, leaveLocationValue, leave_details || null,
      ]
    );

    const leaveAppId = result[0].id;
    console.log('✅ Leave application created:', applicationNumber, '| key:', key);

    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const normalizedPath = file.path.replace(/\\/g, '/');
        await db.query(
          `INSERT INTO leave_attachments (leave_application_id, file_name, file_path, file_size, file_type) VALUES ($1, $2, $3, $4, $5)`,
          [leaveAppId, file.originalname, normalizedPath, file.size, file.mimetype]
        );
      }
    }

    const [hrUsers] = await db.query("SELECT id FROM users WHERE role = 'hr'");
    for (const hrUser of hrUsers) {
      await db.query(
        `INSERT INTO notifications (user_id, leave_application_id, type, title, message) VALUES ($1, $2, 'leave_submitted', 'New Leave Application', 'A new leave application requires your review')`,
        [hrUser.id, leaveAppId]
      );
    }

    const [empUser] = await db.query('SELECT id FROM users WHERE employee_id = $1', [employeeId]);
    if (empUser && empUser.length > 0) {
      await db.query(
        `INSERT INTO notifications (user_id, leave_application_id, type, title, message) VALUES ($1, $2, 'leave_submitted', 'Leave Application Submitted', $3)`,
        [empUser[0].id, leaveAppId, `Your leave application ${applicationNumber} has been submitted and is awaiting HR review.`]
      );
    }

    res.json({ success: true, message: 'Leave application submitted successfully', application: result[0] });
  } catch (error) {
    console.error('❌ Error creating leave application:', error);
    cleanupFiles(req.files);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── CANCEL LEAVE ───────────────────────────────────────────────────────────────
router.put('/cancel/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const [leaves] = await db.query('SELECT * FROM leave_applications WHERE id = $1 AND employee_id = $2', [id, req.user.employee_id]);
    if (leaves.length === 0) return res.status(404).json({ success: false, message: 'Leave application not found' });
    const leave = leaves[0];
    if (leave.status !== 'pending') {
      return res.status(400).json({ success: false, message: `Cannot cancel application with status: ${leave.status}` });
    }
    const [result] = await db.query(
      `UPDATE leave_applications SET status = 'cancelled', current_approver = NULL, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );
    res.json({ success: true, message: 'Leave application cancelled successfully', application: result[0] });
  } catch (error) {
    console.error('❌ Error cancelling leave:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── STATISTICS ─────────────────────────────────────────────────────────────────
router.get('/statistics', authenticateToken, async (req, res) => {
  try {
    const employeeId = req.user.employee_id;
    const [stats] = await db.query(
      `SELECT COUNT(*) as total,
        COUNT(CASE WHEN status = 'approved' THEN 1 END) as approved,
        COUNT(CASE WHEN status IN ('pending', 'hr_approved', 'ovcaa_approved') THEN 1 END) as pending,
        COUNT(CASE WHEN status LIKE '%rejected%' THEN 1 END) as rejected,
        COALESCE(SUM(CASE WHEN status = 'approved' THEN days_count END), 0) as total_days_used
       FROM leave_applications WHERE employee_id = $1`,
      [employeeId]
    );
    const [userRows] = await db.query(
      `SELECT COALESCE(total_leave_availed, 0) as total_leave_availed FROM users WHERE employee_id = $1`,
      [employeeId]
    );

    const dbAvailed = parseFloat(userRows[0]?.total_leave_availed) || 0;
    const liveUsed = parseFloat(stats[0]?.total_days_used) || 0;
    const totalDaysUsed = Math.max(dbAvailed, liveUsed);
    if (liveUsed > dbAvailed) {
      await db.query(`UPDATE users SET total_leave_availed = $1 WHERE employee_id = $2`, [liveUsed, employeeId]);
    }

    res.json({
      success: true,
      statistics: {
        total: parseInt(stats[0]?.total) || 0,
        approved: parseInt(stats[0]?.approved) || 0,
        pending: parseInt(stats[0]?.pending) || 0,
        rejected: parseInt(stats[0]?.rejected) || 0,
        total_days_used: totalDaysUsed,
        total_leave_availed: totalDaysUsed,
      },
    });
  } catch (error) {
    console.error('❌ Error fetching statistics:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── GET NOTIFICATIONS ──────────────────────────────────────────────────────────
router.get('/notifications', authenticateToken, async (req, res) => {
  try {
    const [notifications] = await db.query(
      `SELECT n.id, n.type, n.title, n.message, n.is_read, n.created_at,
        la.application_number, la.status as leave_status, la.leave_type
       FROM notifications n
       LEFT JOIN leave_applications la ON n.leave_application_id = la.id
       WHERE n.user_id = $1
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    const unreadCount = notifications.filter((n) => !n.is_read).length;
    res.json({
      success: true,
      notifications: notifications.map((n) => ({
        id: n.id, type: n.type, title: n.title, message: n.message, is_read: n.is_read,
        created_at: n.created_at, application_number: n.application_number,
        leave_status: n.leave_status, leave_type: n.leave_type,
      })),
      unread_count: unreadCount,
    });
  } catch (error) {
    console.error('❌ Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── MARK SINGLE NOTIFICATION AS READ ──────────────────────────────────────────
router.put('/notifications/:id/read', authenticateToken, async (req, res) => {
  try {
    await db.query(`UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
    res.json({ success: true, message: 'Notification marked as read' });
  } catch (error) {
    console.error('❌ Error marking notification read:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── MARK ALL NOTIFICATIONS AS READ ────────────────────────────────────────────
router.put('/notifications/read-all', authenticateToken, async (req, res) => {
  try {
    await db.query(`UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false`, [req.user.id]);
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    console.error('❌ Error marking all notifications read:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
});

// ── VERIFY TOKEN ───────────────────────────────────────────────────────────────
router.get('/verify', authenticateToken, async (req, res) => {
  try {
    const [users] = await db.query(
      'SELECT id, employee_id, full_name, email, role, employee_type, employment_type, sex FROM users WHERE id = $1',
      [req.user.id]
    );
    if (users.length === 0) return res.status(401).json({ success: false, message: 'User not found' });
    res.json({ success: true, user: users[0] });
  } catch (error) {
    console.error('❌ Token verification error:', error);
    res.status(401).json({ success: false, message: 'Invalid token' });
  }
});

// ── LOGOUT ─────────────────────────────────────────────────────────────────────
router.post('/logout', authenticateToken, (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

module.exports = router;