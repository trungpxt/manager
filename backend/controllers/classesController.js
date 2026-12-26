import {
  readRootDB,
  writeRootDB,
  createId,
  createDefaultRules,
  getAuthUser,
  getAccessibleClasses,
} from '../data/store.js';
import { DEFAULT_SETTINGS } from '../utils/logic.js';

function summarizeClass(cls) {
  return {
    id: cls.id,
    ownerId: cls.ownerId,
    className: cls.settings?.className || 'Lớp học',
    schoolYear: cls.settings?.schoolYear || DEFAULT_SETTINGS.schoolYear,
    teacherName: cls.settings?.teacherName || '',
    baseScore: cls.settings?.baseScore ?? 100,
    studentCount: (cls.students || []).length,
    recordCount: (cls.records || []).length,
    hasDemoData: Boolean(cls.hasDemoData),
    createdAt: cls.createdAt,
  };
}

export function listClasses(req, res) {
  const root = readRootDB();
  const accessible = getAccessibleClasses(root, req);
  const classes = accessible.map(summarizeClass);
  const user = getAuthUser(root, req);
  const preferredId =
    accessible.find((c) => user && c.ownerId === user.id && c.id === root.activeClassId)?.id ||
    accessible.find((c) => user && c.ownerId === user.id)?.id ||
    accessible.find((c) => c.id === root.activeClassId)?.id ||
    accessible[0]?.id ||
    '';
  res.json({ classes, activeClassId: preferredId });
}

export function createClass(req, res) {
  const root = readRootDB();
  const user = getAuthUser(root, req);
  const className = String(req.body?.className || '').trim();
  const schoolYear = String(req.body?.schoolYear || DEFAULT_SETTINGS.schoolYear).trim();
  const teacherName = String(req.body?.teacherName || user?.fullName || '').trim();
  const baseScore = Number(req.body?.baseScore ?? 100);

  if (!className) {
    return res.status(400).json({ error: 'Vui lòng nhập tên lớp (ví dụ: 12A30).' });
  }
  if (!Number.isFinite(baseScore) || baseScore < 10 || baseScore > 1000) {
    return res.status(400).json({ error: 'Điểm gốc mặc định phải từ 10 đến 1000.' });
  }

  const newClass = {
    id: createId('cls'),
    ownerId: user ? user.id : null,
    settings: {
      ...DEFAULT_SETTINGS,
      className,
      schoolYear: schoolYear || DEFAULT_SETTINGS.schoolYear,
      teacherName,
      baseScore: Math.round(baseScore),
      warningThreshold: Math.min(90, Math.round(baseScore) - 10),
      dangerThreshold: Math.min(80, Math.round(baseScore) - 20),
    },
    hasDemoData: false,
    students: [],
    rules: createDefaultRules(),
    records: [],
    createdAt: new Date().toISOString(),
  };

  root.classes.push(newClass);
  if (!user) {
    root.activeClassId = newClass.id;
  }
  writeRootDB(root);

  res.status(201).json({ classInfo: summarizeClass(newClass) });
}

export function updateClass(req, res) {
  const root = readRootDB();
  const user = getAuthUser(root, req);
  const { id } = req.params;
  const cls = root.classes.find((c) => c.id === id);
  if (!cls) {
    return res.status(404).json({ error: 'Không tìm thấy lớp học.' });
  }
  if (cls.ownerId !== null && (!user || cls.ownerId !== user.id)) {
    return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa lớp này.' });
  }

  if (req.body?.className !== undefined) {
    const nextName = String(req.body.className).trim();
    if (!nextName) return res.status(400).json({ error: 'Tên lớp không được để trống.' });
    cls.settings.className = nextName;
  }
  if (req.body?.schoolYear !== undefined) {
    cls.settings.schoolYear = String(req.body.schoolYear).trim() || DEFAULT_SETTINGS.schoolYear;
  }
  if (req.body?.teacherName !== undefined) {
    cls.settings.teacherName = String(req.body.teacherName).trim();
  }

  writeRootDB(root);
  res.json({ classInfo: summarizeClass(cls) });
}

export function deleteClass(req, res) {
  const root = readRootDB();
  const user = getAuthUser(root, req);
  const { id } = req.params;
  const idx = root.classes.findIndex((c) => c.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy lớp học.' });
  }
  const cls = root.classes[idx];
  if (cls.ownerId !== null && (!user || cls.ownerId !== user.id)) {
    return res.status(403).json({ error: 'Bạn không có quyền xóa lớp này.' });
  }
  const accessible = getAccessibleClasses(root, req);
  if (accessible.length <= 1) {
    return res.status(400).json({ error: 'Cần giữ lại ít nhất một lớp học.' });
  }

  root.classes.splice(idx, 1);
  const remaining = getAccessibleClasses(root, req);
  let nextActiveId =
    remaining.find((c) => user && c.ownerId === user.id)?.id ||
    remaining.find((c) => c.id === root.activeClassId)?.id ||
    remaining[0]?.id ||
    '';
  if (root.activeClassId === id) {
    root.activeClassId = remaining.find((c) => c.ownerId === null)?.id || remaining[0]?.id || root.classes[0]?.id;
    if (!user) {
      nextActiveId = root.activeClassId;
    }
  }
  writeRootDB(root);
  res.json({ ok: true, activeClassId: nextActiveId });
}
