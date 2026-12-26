import { readDB, writeDB, createDemoClass } from '../data/store.js';
import { computeStats, buildZaloSummary } from '../utils/logic.js';

const PERIOD_LABELS = {
  week: 'tuần này',
  month: 'tháng này',
  semester: 'học kỳ này',
  all: 'toàn bộ thời gian',
};

export function getStats(req, res) {
  const db = readDB(req);
  const period = ['week', 'month', 'semester', 'all'].includes(req.query?.period)
    ? String(req.query.period)
    : 'week';
  const stats = computeStats(db.students, db.records, db.rules, db.settings, period);
  res.json({
    ...stats,
    settings: db.settings,
    hasDemoData: db.hasDemoData,
  });
}

export function getZaloSummary(req, res) {
  const db = readDB(req);
  const period = ['week', 'month', 'semester', 'all'].includes(req.query?.period)
    ? String(req.query.period)
    : 'week';
  const stats = computeStats(db.students, db.records, db.rules, db.settings, period);
  const message = buildZaloSummary({
    settings: db.settings,
    stats,
    periodLabel: PERIOD_LABELS[period] || 'tuần này',
  });
  res.json({ message, period });
}

export function clearDemoData(req, res) {
  const db = readDB(req);
  // Remove students and records from the active class while preserving customized rules & settings
  db.students = [];
  db.records = [];
  db.hasDemoData = false;
  writeDB(db);
  res.json({
    ok: true,
    message: 'Đã xóa toàn bộ dữ liệu mẫu của lớp hiện tại. Thầy/cô có thể nhập danh sách lớp thật ngay.',
  });
}

export function restoreDemoData(req, res) {
  const db = readDB(req);
  const demo = createDemoClass();
  db.students = demo.students;
  db.rules = demo.rules;
  db.records = demo.records;
  db.hasDemoData = true;
  writeDB(db);
  res.json({
    ok: true,
    message: 'Đã khôi phục 15 học sinh mẫu và dữ liệu minh họa trong tuần cho lớp hiện tại.',
  });
}
