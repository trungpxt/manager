import express from 'express';
import multer from 'multer';
import path from 'path';
import {
  listStudents,
  createStudent,
  updateStudent,
  deleteStudent,
  bulkDeleteStudents,
  bulkUpdateTeam,
  previewExcelUpload,
  bulkImportStudents,
} from '../controllers/studentsController.js';
import {
  listRules,
  createRule,
  updateRule,
  deleteRule,
  updateSettings,
} from '../controllers/rulesController.js';
import {
  listRecords,
  createRecords,
  parseQuickInput,
  updateRecord,
  deleteRecord,
  bulkDeleteRecords,
  undoBatchRecords,
} from '../controllers/recordsController.js';
import {
  getStats,
  getZaloSummary,
  clearDemoData,
  restoreDemoData,
} from '../controllers/statsController.js';
import { exportTemplate, exportReport } from '../controllers/exportController.js';
import {
  getMe,
  registerAccount,
  loginAccount,
  logoutAccount,
} from '../controllers/authController.js';
import {
  listClasses,
  createClass,
  updateClass,
  deleteClass,
} from '../controllers/classesController.js';
import { smartPreviewImport, smartCommitImport } from '../controllers/importController.js';

const router = express.Router();

const ALLOWED_EXCEL_EXTS = new Set(['.xlsx', '.xls', '.csv']);
const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXCEL_EXTS.has(ext)) {
      return cb(new Error('Chỉ chấp nhận tệp .xlsx, .xls hoặc .csv'));
    }
    cb(null, true);
  },
});

const ALLOWED_SMART_EXTS = new Set([
  '.pdf',
  '.xlsx',
  '.xls',
  '.csv',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);
const uploadSmart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_SMART_EXTS.has(ext)) {
      return cb(
        new Error('Chỉ chấp nhận tệp .pdf, .xlsx, .xls, .csv, .docx, .png, .jpg, .jpeg hoặc .webp')
      );
    }
    cb(null, true);
  },
});

// Auth accounts
router.get('/auth/me', getMe);
router.post('/auth/register', registerAccount);
router.post('/auth/login', loginAccount);
router.post('/auth/logout', logoutAccount);

// Classes management
router.get('/classes', listClasses);
router.post('/classes', createClass);
router.put('/classes/:id', updateClass);
router.delete('/classes/:id', deleteClass);

// Unified Smart Import (PDF / Image / Excel / CSV / Word with auto-detection)
router.post('/import/preview', (req, res, next) => {
  uploadSmart.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Lỗi tải tệp lên.' });
    }
    next();
  });
}, smartPreviewImport);
router.post('/import/commit', smartCommitImport);

// Students
router.get('/students', listStudents);
router.post('/students', createStudent);
router.post('/students/bulk-delete', bulkDeleteStudents);
router.post('/students/bulk-team', bulkUpdateTeam);
router.post('/students/preview-excel', (req, res, next) => {
  uploadExcel.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Lỗi tải tệp Excel.' });
    }
    next();
  });
}, previewExcelUpload);
router.post('/students/import', bulkImportStudents);
router.put('/students/:id', updateStudent);
router.delete('/students/:id', deleteStudent);

// Rules & settings
router.get('/rules', listRules);
router.put('/rules/settings', updateSettings);
router.post('/rules', createRule);
router.put('/rules/:id', updateRule);
router.delete('/rules/:id', deleteRule);

// Records
router.get('/records', listRecords);
router.post('/records/parse', parseQuickInput);
router.post('/records/undo-batch', undoBatchRecords);
router.post('/records/bulk-delete', bulkDeleteRecords);
router.post('/records', createRecords);
router.put('/records/:id', updateRecord);
router.delete('/records/:id', deleteRecord);

// Stats & Zalo summary
router.get('/stats', getStats);
router.get('/stats/zalo', getZaloSummary);

// Export Excel
router.get('/export/template', exportTemplate);
router.get('/export/report', exportReport);

// Demo data controls
router.delete('/demo', clearDemoData);
router.post('/demo/restore', restoreDemoData);

export default router;
