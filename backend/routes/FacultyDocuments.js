const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { isFacultyType } = require('../config/leaveRules');

// Faculty S.O. (Special Order) gallery — each faculty member keeps their own copies.
const UPLOAD_DIR = 'uploads/faculty-documents/';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/\s+/g, '_')}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /pdf|jpg|jpeg|png|heic|heif|webp/;
    const ok = allowed.test(path.extname(file.originalname).toLowerCase()) || allowed.test(String(file.mimetype).toLowerCase());
    if (ok) return cb(null, true);
    cb(new Error('Only images (JPG, PNG, HEIC, WEBP) or PDF files are allowed'));
  },
});

// Only faculty (teaching) employees can use the gallery.
const requireFaculty = (req, res, next) => {
  if (!isFacultyType(req.dbUser.employee_type)) {
    return res.status(403).json({ success: false, message: 'The S.O. gallery is for faculty accounts only' });
  }
  next();
};

router.use(authenticateToken, requireRole('employee'), requireFaculty);

// GET /api/faculty-documents/mine
router.get('/mine', async (req, res) => {
  try {
    const [docs] = await db.query(
      `SELECT id, title, file_name, file_path, file_size, file_type, uploaded_at
       FROM faculty_documents WHERE employee_id = $1 ORDER BY uploaded_at DESC`,
      [req.dbUser.employee_id]
    );
    res.json({ success: true, documents: docs });
  } catch (error) {
    console.error('❌ Faculty documents list error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/faculty-documents  (multipart: files[], title)
router.post('/', upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: 'Choose at least one file to upload' });
    }
    const title = String(req.body.title || '').trim() || null;
    const saved = [];
    for (const file of req.files) {
      const [rows] = await db.query(
        `INSERT INTO faculty_documents (employee_id, title, file_name, file_path, file_size, file_type)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, title, file_name, file_path, file_size, file_type, uploaded_at`,
        [req.dbUser.employee_id, title, file.originalname, file.path.replace(/\\/g, '/'), file.size, file.mimetype]
      );
      saved.push(rows[0]);
    }
    res.json({ success: true, message: `${saved.length} file(s) uploaded`, documents: saved });
  } catch (error) {
    console.error('❌ Faculty documents upload error:', error);
    (req.files || []).forEach((f) => fs.unlink(f.path, () => {}));
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/faculty-documents/:id  { title }
router.put('/:id', async (req, res) => {
  try {
    const [rows] = await db.query(
      `UPDATE faculty_documents SET title = $1 WHERE id = $2 AND employee_id = $3
       RETURNING id, title, file_name, file_path, file_size, file_type, uploaded_at`,
      [String(req.body.title || '').trim() || null, req.params.id, req.dbUser.employee_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'File not found' });
    res.json({ success: true, document: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/faculty-documents/:id
router.delete('/:id', async (req, res) => {
  try {
    const [rows] = await db.query(
      'DELETE FROM faculty_documents WHERE id = $1 AND employee_id = $2 RETURNING file_path',
      [req.params.id, req.dbUser.employee_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'File not found' });
    fs.unlink(rows[0].file_path, () => {});
    res.json({ success: true, message: 'File deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;