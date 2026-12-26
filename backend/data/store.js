import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { DEFAULT_SETTINGS, formatDateISO, getPeriodBounds } from '../utils/logic.js';
import { extractTokenFromRequest, hashSessionToken } from '../utils/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.resolve(__dirname, 'db.json');

export function createId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

export function createDefaultRules() {
  return [
    { id: 'rl_01', name: 'Đi trễ', points: -2, category: 'Chuyên cần' },
    { id: 'rl_02', name: 'Nghỉ không phép', points: -5, category: 'Chuyên cần' },
    { id: 'rl_03', name: 'Nói chuyện riêng', points: -2, category: 'Nề nếp' },
    { id: 'rl_13', name: 'Vô lễ với giáo viên', points: -10, category: 'Nề nếp' },
    { id: 'rl_04', name: 'Ngủ gật', points: -3, category: 'Nề nếp' },
    { id: 'rl_05', name: 'Dùng điện thoại trong giờ', points: -5, category: 'Nề nếp' },
    { id: 'rl_14', name: 'Xả rác bừa bãi', points: -2, category: 'Nề nếp' },
    { id: 'rl_15', name: 'Không làm bài tập', points: -3, category: 'Học tập' },
    { id: 'rl_06', name: 'Quên vở/bài tập', points: -3, category: 'Học tập' },
    { id: 'rl_07', name: 'Không thuộc bài', points: -4, category: 'Học tập' },
    { id: 'rl_16', name: 'Quay cóp / Gian lận', points: -5, category: 'Học tập' },
    { id: 'rl_08', name: 'Không đồng phục', points: -2, category: 'Đồng phục' },
    { id: 'rl_09', name: 'Phát biểu tốt', points: 2, category: 'Khen thưởng' },
    { id: 'rl_10', name: 'Giúp đỡ bạn', points: 2, category: 'Khen thưởng' },
    { id: 'rl_11', name: 'Điểm kiểm tra cao', points: 3, category: 'Khen thưởng' },
    { id: 'rl_12', name: 'Hoàn thành trực nhật tốt', points: 2, category: 'Khen thưởng' },
    { id: 'rl_17', name: 'Nhặt được của rơi trả lại', points: 5, category: 'Khen thưởng' },
    { id: 'rl_18', name: 'Tiến bộ trong học tập', points: 3, category: 'Khen thưởng' },
  ];
}

/**
 * Create realistic Vietnamese seed class anchored to the current week.
 */
export function createDemoClass(referenceDate = new Date()) {
  const students = [
    { id: 'hs_01', studentCode: 'HS001', fullName: 'Nguyễn Minh An', team: 'Tổ 1', gender: 'Nam', note: 'Tổ trưởng Tổ 1' },
    { id: 'hs_02', studentCode: 'HS002', fullName: 'Trần Thị Bảo Bình', team: 'Tổ 1', gender: 'Nữ', note: 'Lớp phó học tập' },
    { id: 'hs_03', studentCode: 'HS003', fullName: 'Lê Hoàng Chi', team: 'Tổ 1', gender: 'Nữ', note: '' },
    { id: 'hs_04', studentCode: 'HS004', fullName: 'Phạm Quốc Dũng', team: 'Tổ 1', gender: 'Nam', note: '' },
    { id: 'hs_05', studentCode: 'HS005', fullName: 'Hoàng Gia Huy', team: 'Tổ 2', gender: 'Nam', note: 'Tổ trưởng Tổ 2' },
    { id: 'hs_06', studentCode: 'HS006', fullName: 'Vũ Ngọc Hân', team: 'Tổ 2', gender: 'Nữ', note: '' },
    { id: 'hs_07', studentCode: 'HS007', fullName: 'Đặng Tuấn Kiệt', team: 'Tổ 2', gender: 'Nam', note: 'Cần nhắc nhở giờ giấc' },
    { id: 'hs_08', studentCode: 'HS008', fullName: 'Bùi Phương Linh', team: 'Tổ 2', gender: 'Nữ', note: '' },
    { id: 'hs_09', studentCode: 'HS009', fullName: 'Đỗ Đức Minh', team: 'Tổ 3', gender: 'Nam', note: 'Tổ trưởng Tổ 3' },
    { id: 'hs_10', studentCode: 'HS010', fullName: 'Ngô Thảo My', team: 'Tổ 3', gender: 'Nữ', note: 'Lớp trưởng' },
    { id: 'hs_11', studentCode: 'HS011', fullName: 'Dương Khôi Nguyên', team: 'Tổ 3', gender: 'Nam', note: '' },
    { id: 'hs_12', studentCode: 'HS012', fullName: 'Phan Quỳnh Như', team: 'Tổ 3', gender: 'Nữ', note: '' },
    { id: 'hs_13', studentCode: 'HS013', fullName: 'Lý Thanh Phong', team: 'Tổ 4', gender: 'Nam', note: 'Tổ trưởng Tổ 4' },
    { id: 'hs_14', studentCode: 'HS014', fullName: 'Trương Anh Thư', team: 'Tổ 4', gender: 'Nữ', note: '' },
    { id: 'hs_15', studentCode: 'HS015', fullName: 'Nguyễn Văn Tùng', team: 'Tổ 4', gender: 'Nam', note: 'Hay quên vở bài tập' },
  ];

  const rules = createDefaultRules();
  const { start } = getPeriodBounds('week', referenceDate);
  const monday = new Date(`${start}T08:00:00`);
  const dayDate = (offsetDays, hour = 7, minute = 30) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + offsetDays);
    d.setHours(hour, minute, 0, 0);
    return {
      date: formatDateISO(d),
      createdAt: d.toISOString(),
    };
  };

  const sMap = Object.fromEntries(students.map((s) => [s.id, s]));
  const rMap = Object.fromEntries(rules.map((r) => [r.id, r]));

  const makeRec = (idx, studentId, ruleId, offsetDays, hour, minute, note = '') => {
    const st = sMap[studentId];
    const rl = rMap[ruleId];
    const ts = dayDate(offsetDays, hour, minute);
    return {
      id: `rc_demo_${String(idx).padStart(2, '0')}`,
      studentId: st.id,
      studentName: st.fullName,
      team: st.team,
      ruleId: rl.id,
      ruleName: rl.name,
      category: rl.category,
      points: rl.points,
      note,
      date: ts.date,
      createdAt: ts.createdAt,
      isDemo: true,
    };
  };

  const records = [
    makeRec(1, 'hs_07', 'rl_01', 0, 7, 25, 'Vào lớp trễ 10 phút'),
    makeRec(2, 'hs_15', 'rl_15', 0, 8, 15, 'Không làm bài tập Toán'),
    makeRec(3, 'hs_02', 'rl_09', 0, 9, 10, 'Giải bài khó trên bảng'),
    makeRec(4, 'hs_10', 'rl_12', 0, 11, 20, 'Tổ 3 vệ sinh sạch'),
    makeRec(5, 'hs_04', 'rl_03', 1, 8, 40, 'Nói chuyện giờ Văn'),
    makeRec(6, 'hs_07', 'rl_03', 1, 8, 42, 'Nói chuyện giờ Văn'),
    makeRec(7, 'hs_15', 'rl_08', 1, 7, 15, 'Quên phù hiệu'),
    makeRec(8, 'hs_15', 'rl_04', 1, 10, 5, 'Ngủ gật tiết 4'),
    makeRec(9, 'hs_01', 'rl_09', 1, 9, 30, 'Phát biểu sôi nổi giờ Anh'),
    makeRec(10, 'hs_11', 'rl_01', 2, 7, 22, 'Kẹt xe'),
    makeRec(11, 'hs_07', 'rl_06', 2, 8, 0, 'Quên vở bài tập Lý'),
    makeRec(12, 'hs_15', 'rl_07', 2, 9, 45, 'Chưa thuộc công thức'),
    makeRec(13, 'hs_06', 'rl_10', 2, 10, 15, 'Hỗ trợ bạn chép bài'),
    makeRec(14, 'hs_10', 'rl_11', 2, 11, 0, 'Đạt 9.5 kiểm tra 15 phút'),
    makeRec(15, 'hs_04', 'rl_01', 3, 7, 28, ''),
    makeRec(16, 'hs_07', 'rl_05', 3, 9, 0, 'Xem điện thoại trong giờ'),
    makeRec(17, 'hs_14', 'rl_08', 3, 7, 18, 'Thiếu khăn quàng/cà vạt'),
    makeRec(18, 'hs_08', 'rl_09', 3, 10, 20, 'Xây dựng bài tốt'),
    makeRec(19, 'hs_02', 'rl_10', 3, 11, 10, 'Kèm bạn ôn bài giờ ra chơi'),
    makeRec(27, 'hs_04', 'rl_18', 3, 11, 25, 'Chép bài và làm BTVN đầy đủ hơn'),
    makeRec(20, 'hs_15', 'rl_01', 4, 7, 30, 'Đi trễ lần 1 trong tuần'),
    makeRec(21, 'hs_11', 'rl_03', 4, 8, 50, 'Trao đổi riêng giờ Sinh'),
    makeRec(22, 'hs_07', 'rl_04', 4, 10, 10, 'Ngủ gật tiết cuối'),
    makeRec(23, 'hs_13', 'rl_09', 4, 9, 25, ''),
    makeRec(24, 'hs_09', 'rl_11', 4, 11, 15, 'Đạt 9 điểm kiểm tra Hóa'),
    makeRec(28, 'hs_01', 'rl_17', 4, 10, 45, 'Trả lại ví nhặt ở sân trường'),
    makeRec(25, 'hs_03', 'rl_09', 5, 8, 30, 'Trả lời câu hỏi nhanh'),
    makeRec(26, 'hs_10', 'rl_10', 5, 9, 0, 'Hỗ trợ chuẩn bị sinh hoạt lớp'),
  ];

  return {
    id: 'cls_demo',
    ownerId: null, // accessible in default local mode without login
    settings: { ...DEFAULT_SETTINGS },
    hasDemoData: true,
    students,
    rules,
    records,
    createdAt: new Date().toISOString(),
  };
}

export function createDemoData(referenceDate = new Date()) {
  const demoClass = createDemoClass(referenceDate);
  return {
    schemaVersion: 2,
    users: [],
    sessions: {},
    classes: [demoClass],
    activeClassId: demoClass.id,
  };
}

function ensureDataDir() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function migrateLegacyIfNeeded(parsed) {
  if (Array.isArray(parsed.classes) && parsed.classes.length > 0) {
    return {
      schemaVersion: 2,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      classes: parsed.classes.map((cls) => ({
        ...cls,
        ownerId: cls.ownerId ?? null,
        settings: { ...DEFAULT_SETTINGS, ...(cls.settings || {}) },
        hasDemoData: Boolean(cls.hasDemoData),
        students: Array.isArray(cls.students) ? cls.students : [],
        rules: Array.isArray(cls.rules) ? cls.rules : createDefaultRules(),
        records: Array.isArray(cls.records) ? cls.records : [],
      })),
      activeClassId: parsed.activeClassId || parsed.classes[0].id,
    };
  }

  // Upgrade v1 flat JSON into v2 multi-class structure without losing any data
  const migratedClass = {
    id: 'cls_demo',
    ownerId: null,
    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    hasDemoData: Boolean(parsed.hasDemoData),
    students: Array.isArray(parsed.students) ? parsed.students : [],
    rules: Array.isArray(parsed.rules) && parsed.rules.length > 0 ? parsed.rules : createDefaultRules(),
    records: Array.isArray(parsed.records) ? parsed.records : [],
    createdAt: new Date().toISOString(),
  };

  return {
    schemaVersion: 2,
    users: [],
    sessions: {},
    classes: [migratedClass],
    activeClassId: migratedClass.id,
  };
}

export function readRootDB() {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const seeded = createDemoData();
    writeRootDB(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const migrated = migrateLegacyIfNeeded(parsed);
    if (!parsed.classes) {
      writeRootDB(migrated);
    }
    return migrated;
  } catch {
    const fallback = createDemoData();
    writeRootDB(fallback);
    return fallback;
  }
}

export function writeRootDB(root) {
  ensureDataDir();
  const tempPath = `${DB_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(root, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
  return root;
}

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

/**
 * Resolve authenticated user (or null) from request token/cookie.
 * Automatically rejects expired sessions.
 */
export function getAuthUser(root, req) {
  const token = extractTokenFromRequest(req);
  if (!token) return null;
  const hashed = hashSessionToken(token);
  const sess = root.sessions?.[hashed];
  if (!sess) return null;
  const createdMs = Date.parse(sess.createdAt || '');
  if (Number.isFinite(createdMs) && Date.now() - createdMs > SESSION_TTL_MS) {
    return null;
  }
  return root.users.find((u) => u.id === sess.userId) || null;
}

/**
 * Return list of classes accessible to the current request (shared/default + user-owned).
 */
export function getAccessibleClasses(root, req) {
  const user = getAuthUser(root, req);
  return root.classes.filter((cls) => cls.ownerId === null || (user && cls.ownerId === user.id));
}

/**
 * Resolve the target class workspace for a request.
 * Checks `x-class-id` header or `classId` query param, falling back to first accessible class.
 */
export function resolveActiveClass(root, req) {
  const accessible = getAccessibleClasses(root, req);
  const requestedId =
    String(req?.headers?.['x-class-id'] || req?.query?.classId || req?.body?.classId || '').trim();

  if (requestedId) {
    const match = accessible.find((c) => c.id === requestedId);
    if (match) return match;
  }

  // Prefer user's own active class when logged in, otherwise global activeClassId
  const byActive = accessible.find((c) => c.id === root.activeClassId);
  if (byActive) return byActive;
  if (accessible.length > 0) return accessible[0];

  // Ensure workspace always has at least one class
  const demo = createDemoClass();
  root.classes.push(demo);
  root.activeClassId = demo.id;
  writeRootDB(root);
  return demo;
}

/**
 * Backward-compatible helpers so existing controllers operate cleanly on the active class.
 * NOTE: prefer `resolveActiveClass(root, req)` inside multi-class aware controllers.
 */
export function readDB(req = null) {
  const root = readRootDB();
  const cls = resolveActiveClass(root, req);
  return {
    settings: cls.settings,
    hasDemoData: cls.hasDemoData,
    students: cls.students,
    rules: cls.rules,
    records: cls.records,
    _root: root,
    _classId: cls.id,
  };
}

export function writeDB(data) {
  if (data && data._root && data._classId) {
    const root = data._root;
    const idx = root.classes.findIndex((c) => c.id === data._classId);
    if (idx !== -1) {
      root.classes[idx] = {
        ...root.classes[idx],
        settings: data.settings,
        hasDemoData: data.hasDemoData,
        students: data.students,
        rules: data.rules,
        records: data.records,
      };
      writeRootDB(root);
      return data;
    }
  }
  const root = readRootDB();
  const cls = root.classes[0];
  cls.settings = data.settings;
  cls.hasDemoData = data.hasDemoData;
  cls.students = data.students;
  cls.rules = data.rules;
  cls.records = data.records;
  writeRootDB(root);
  return data;
}
