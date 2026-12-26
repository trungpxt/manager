import { readDB, writeDB, createId } from '../data/store.js';
import { DEFAULT_SETTINGS, RULE_CATEGORIES } from '../utils/logic.js';

export function listRules(req, res) {
  const db = readDB(req);
  res.json({
    rules: db.rules,
    settings: db.settings,
    categories: RULE_CATEGORIES,
    hasDemoData: db.hasDemoData,
  });
}

export function createRule(req, res) {
  const db = readDB(req);
  const name = String(req.body?.name || '').trim();
  const points = Number(req.body?.points);
  const category = String(req.body?.category || 'Nề nếp').trim();

  if (!name) {
    return res.status(400).json({ error: 'Tên quy chế/lỗi không được để trống.' });
  }
  if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 100) {
    return res.status(400).json({ error: 'Điểm cộng/trừ phải là số khác 0 (từ -100 đến 100).' });
  }

  const rule = {
    id: createId('rl'),
    name,
    points: Math.round(points * 10) / 10,
    category: RULE_CATEGORIES.includes(category) ? category : category || 'Nề nếp',
  };
  db.rules.push(rule);
  writeDB(db);
  res.status(201).json({ rule });
}

export function updateRule(req, res) {
  const db = readDB(req);
  const { id } = req.params;
  const idx = db.rules.findIndex((r) => r.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy quy chế này.' });
  }

  const existing = db.rules[idx];
  const name = req.body?.name !== undefined ? String(req.body.name).trim() : existing.name;
  const points = req.body?.points !== undefined ? Number(req.body.points) : existing.points;
  const category = req.body?.category !== undefined ? String(req.body.category).trim() : existing.category;

  if (!name) {
    return res.status(400).json({ error: 'Tên quy chế/lỗi không được để trống.' });
  }
  if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 100) {
    return res.status(400).json({ error: 'Điểm cộng/trừ phải là số khác 0 (từ -100 đến 100).' });
  }

  const updated = {
    ...existing,
    name,
    points: Math.round(points * 10) / 10,
    category: category || existing.category,
  };
  db.rules[idx] = updated;
  writeDB(db);
  res.json({ rule: updated });
}

export function deleteRule(req, res) {
  const db = readDB(req);
  const { id } = req.params;
  const idx = db.rules.findIndex((r) => r.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy quy chế này.' });
  }
  const [removed] = db.rules.splice(idx, 1);
  writeDB(db);
  res.json({ deleted: removed });
}

export function updateSettings(req, res) {
  const db = readDB(req);
  const baseScore = Number(req.body?.baseScore ?? db.settings.baseScore ?? DEFAULT_SETTINGS.baseScore);
  const warningThreshold = Number(
    req.body?.warningThreshold ?? db.settings.warningThreshold ?? DEFAULT_SETTINGS.warningThreshold
  );
  const dangerThreshold = Number(
    req.body?.dangerThreshold ?? db.settings.dangerThreshold ?? DEFAULT_SETTINGS.dangerThreshold
  );

  if (!Number.isFinite(baseScore) || baseScore < 10 || baseScore > 1000) {
    return res.status(400).json({ error: 'Điểm gốc mặc định phải từ 10 đến 1000.' });
  }
  if (!Number.isFinite(warningThreshold) || warningThreshold < 0 || warningThreshold > baseScore) {
    return res.status(400).json({ error: 'Ngưỡng cảnh báo phải từ 0 đến điểm gốc.' });
  }
  if (!Number.isFinite(dangerThreshold) || dangerThreshold < 0 || dangerThreshold > warningThreshold) {
    return res.status(400).json({ error: 'Ngưỡng báo động phải nhỏ hơn hoặc bằng ngưỡng cảnh báo.' });
  }

  db.settings = {
    ...db.settings,
    className: String(req.body?.className ?? db.settings.className).trim() || DEFAULT_SETTINGS.className,
    schoolYear: String(req.body?.schoolYear ?? db.settings.schoolYear).trim() || DEFAULT_SETTINGS.schoolYear,
    teacherName: String(req.body?.teacherName ?? db.settings.teacherName).trim(),
    baseScore: Math.round(baseScore),
    warningThreshold: Math.round(warningThreshold),
    dangerThreshold: Math.round(dangerThreshold),
    defaultPeriod: ['week', 'month', 'semester'].includes(req.body?.defaultPeriod)
      ? req.body.defaultPeriod
      : db.settings.defaultPeriod,
  };
  writeDB(db);
  res.json({ settings: db.settings });
}
