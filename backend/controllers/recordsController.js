import { readDB, writeDB, createId } from '../data/store.js';
import {
  filterRecordsByPeriod,
  formatDateISO,
  normalizeVietnamese,
  parseQuickCommand,
} from '../utils/logic.js';

export function listRecords(req, res) {
  const db = readDB(req);
  const {
    period = 'all',
    team = 'all',
    studentId = 'all',
    ruleId = 'all',
    type = 'all',
    dateFrom = '',
    dateTo = '',
    q = '',
  } = req.query;

  let records =
    period && period !== 'all'
      ? filterRecordsByPeriod(db.records, String(period))
      : [...db.records];

  if (team && team !== 'all') {
    const nt = normalizeVietnamese(team);
    records = records.filter((r) => normalizeVietnamese(r.team) === nt);
  }
  if (studentId && studentId !== 'all') {
    records = records.filter((r) => r.studentId === String(studentId));
  }
  if (ruleId && ruleId !== 'all') {
    records = records.filter((r) => r.ruleId === String(ruleId));
  }
  if (type === 'violation') {
    records = records.filter((r) => Number(r.points) < 0);
  } else if (type === 'bonus') {
    records = records.filter((r) => Number(r.points) > 0);
  }
  if (dateFrom) {
    records = records.filter((r) => String(r.date || '').slice(0, 10) >= String(dateFrom));
  }
  if (dateTo) {
    records = records.filter((r) => String(r.date || '').slice(0, 10) <= String(dateTo));
  }
  if (q) {
    const nq = normalizeVietnamese(q);
    records = records.filter((r) => {
      const hay = normalizeVietnamese(`${r.studentName} ${r.team} ${r.ruleName} ${r.note} ${r.category}`);
      return hay.includes(nq);
    });
  }

  records.sort((a, b) => {
    const dCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dCmp !== 0) return dCmp;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });

  res.json({ records, total: db.records.length });
}

export function createRecords(req, res) {
  const db = readDB(req);
  const rawIds = Array.isArray(req.body?.studentIds)
    ? req.body.studentIds
    : req.body?.studentId
    ? [req.body.studentId]
    : [];
  const ruleId = String(req.body?.ruleId || '').trim();
  const note = String(req.body?.note || '').trim().slice(0, 300);
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date || ''))
    ? String(req.body.date)
    : formatDateISO(new Date());

  if (rawIds.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất một học sinh.' });
  }
  const rule = db.rules.find((r) => r.id === ruleId);
  if (!rule) {
    return res.status(404).json({ error: 'Không tìm thấy lỗi/điểm cộng đã chọn.' });
  }

  const nowIso = new Date().toISOString();
  const created = [];

  for (const sid of new Set(rawIds)) {
    const student = db.students.find((s) => s.id === sid);
    if (!student) continue;
    const rec = {
      id: createId('rc'),
      studentId: student.id,
      studentName: student.fullName,
      team: student.team,
      ruleId: rule.id,
      ruleName: rule.name,
      category: rule.category,
      points: rule.points,
      note,
      date: dateStr,
      createdAt: nowIso,
      isDemo: false,
    };
    db.records.unshift(rec);
    created.push(rec);
  }

  if (created.length === 0) {
    return res.status(400).json({ error: 'Không có học sinh hợp lệ được chọn.' });
  }

  writeDB(db);
  res.status(201).json({ records: created, count: created.length });
}

export function parseQuickInput(req, res) {
  const db = readDB(req);
  const text = String(req.body?.text || '');
  const result = parseQuickCommand(text, db.students, db.rules);
  res.json(result);
}

export function updateRecord(req, res) {
  const db = readDB(req);
  const { id } = req.params;
  const idx = db.records.findIndex((r) => r.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy bản ghi này.' });
  }

  const existing = db.records[idx];
  let ruleFields = {
    ruleId: existing.ruleId,
    ruleName: existing.ruleName,
    category: existing.category,
    points: existing.points,
  };

  if (req.body?.ruleId && req.body.ruleId !== existing.ruleId) {
    const nextRule = db.rules.find((r) => r.id === req.body.ruleId);
    if (!nextRule) {
      return res.status(404).json({ error: 'Không tìm thấy quy chế điểm mới.' });
    }
    ruleFields = {
      ruleId: nextRule.id,
      ruleName: nextRule.name,
      category: nextRule.category,
      points: nextRule.points,
    };
  }

  const date =
    req.body?.date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.date))
      ? String(req.body.date)
      : existing.date;
  const note =
    req.body?.note !== undefined ? String(req.body.note).trim().slice(0, 300) : existing.note;

  const updated = {
    ...existing,
    ...ruleFields,
    date,
    note,
  };
  db.records[idx] = updated;
  writeDB(db);
  res.json({ record: updated });
}

export function deleteRecord(req, res) {
  const db = readDB(req);
  const { id } = req.params;
  const idx = db.records.findIndex((r) => r.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy bản ghi này.' });
  }
  const [removed] = db.records.splice(idx, 1);
  writeDB(db);
  res.json({ deleted: removed });
}

export function bulkDeleteRecords(req, res) {
  const db = readDB(req);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  if (ids.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất một bản ghi để xóa.' });
  }
  const idSet = new Set(ids);
  const before = db.records.length;
  db.records = db.records.filter((r) => !idSet.has(r.id));
  const deletedCount = before - db.records.length;
  writeDB(db);
  res.json({ ok: true, deletedCount, total: db.records.length });
}

export function undoBatchRecords(req, res) {
  const db = readDB(req);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  if (ids.length === 0) {
    return res.status(400).json({ error: 'Thiếu danh sách bản ghi cần hoàn tác.' });
  }
  const idSet = new Set(ids);
  const before = db.records.length;
  db.records = db.records.filter((r) => !idSet.has(r.id));
  const removedCount = before - db.records.length;
  writeDB(db);
  res.json({ removedCount });
}
