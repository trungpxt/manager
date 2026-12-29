import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth, OperationType, handleFirestoreError } from '../firebase.js';
import {
  DEFAULT_SETTINGS,
  computeStudentScores,
  computeStats,
  filterRecordsByPeriod,
  matchesStudentQuery,
  normalizeTeamName,
  normalizeVietnamese,
  parseQuickCommand,
  buildZaloSummary,
} from '../../backend/utils/logic.js';
import {
  createId,
  createDefaultRules,
  createDemoClass,
  generateNextStudentCode,
  inferRuleCategory,
} from '../utils/seedData.js';

const PERIOD_LABELS = {
  week: 'tuần này',
  month: 'tháng này',
  semester: 'học kỳ này',
  all: 'tất cả thời gian',
};

const VALID_PERIODS = ['week', 'month', 'semester', 'all'];
const MAX_BATCH_OPS = 400;

function clip(val, max) {
  return String(val ?? '').trim().slice(0, max);
}

function clampNum(val, min, max, fallback = min) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeId(prefix, candidate) {
  const s = String(candidate || '').trim();
  if (/^[a-zA-Z0-9_\-]{1,128}$/.test(s)) return s;
  return createId(prefix);
}

function toIso(ts) {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof ts?.toDate === 'function') return ts.toDate().toISOString();
  return new Date().toISOString();
}

function docToClassSummary(id, data) {
  return {
    id,
    ownerId: data.ownerId,
    className: data.className || 'Lớp học',
    schoolYear: data.schoolYear || DEFAULT_SETTINGS.schoolYear,
    teacherName: data.teacherName || '',
    baseScore: Number(data.baseScore ?? 100),
    warningThreshold: Number(data.warningThreshold ?? 90),
    dangerThreshold: Number(data.dangerThreshold ?? 80),
    defaultPeriod: VALID_PERIODS.includes(data.defaultPeriod) ? data.defaultPeriod : 'week',
    studentCount: Number(data.studentCount ?? 0),
    recordCount: Number(data.recordCount ?? 0),
    hasDemoData: Boolean(data.hasDemoData),
    createdAt: toIso(data.createdAt),
  };
}

function classSettingsFromSummary(summary) {
  return {
    className: summary.className || DEFAULT_SETTINGS.className,
    schoolYear: summary.schoolYear || DEFAULT_SETTINGS.schoolYear,
    teacherName: summary.teacherName || '',
    baseScore: Number(summary.baseScore ?? 100),
    warningThreshold: Number(summary.warningThreshold ?? 90),
    dangerThreshold: Number(summary.dangerThreshold ?? 80),
    defaultPeriod: VALID_PERIODS.includes(summary.defaultPeriod) ? summary.defaultPeriod : 'week',
  };
}

function requireUid() {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }
  return uid;
}

async function commitBatched(ops) {
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(db);
    for (const apply of chunk) apply(batch);
    await batch.commit();
  }
}

// Per-session in-memory cache so tab switches & period changes don't re-read Firestore
let cacheUid = '';
let cachedClasses = []; // array of summary objects
const cacheSub = new Map(); // classId -> { students, rules, records }

export function clearCloudCache() {
  cacheUid = '';
  cachedClasses = [];
  cacheSub.clear();
}

function ensureCacheFor(uid) {
  if (cacheUid !== uid) {
    cacheUid = uid;
    cachedClasses = [];
    cacheSub.clear();
  }
}

async function ensureUserProfile(uid, extra = {}) {
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    const authUser = auth.currentUser;
    const fallbackName = clip(
      extra.fullName || authUser?.displayName || authUser?.email?.split('@')[0] || 'Giáo viên',
      120
    );
    const fallbackEmail = clip(extra.email || authUser?.email || '', 160);

    if (!snap.exists()) {
      const payload = {
        uid,
        fullName: fallbackName || 'Giáo viên',
        email: fallbackEmail,
        activeClassId: clip(extra.activeClassId || '', 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      return payload;
    }

    const existing = snap.data();
    const updates = {};
    if (extra.fullName && extra.fullName !== existing.fullName) {
      updates.fullName = fallbackName;
    }
    if (extra.email && extra.email !== existing.email) {
      updates.email = fallbackEmail;
    }
    if (extra.activeClassId !== undefined && extra.activeClassId !== existing.activeClassId) {
      updates.activeClassId = clip(extra.activeClassId, 128);
    }
    if (Object.keys(updates).length > 0) {
      await updateDoc(userRef, {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...existing, ...updates };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

async function saveActiveClassId(uid, classId) {
  if (!classId) return;
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      activeClassId: clip(classId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical preference sync
  }
}

async function loadClassList(uid) {
  ensureCacheFor(uid);
  const path = 'classrooms';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    cachedClasses = snap.docs
      .map((d) => docToClassSummary(d.id, d.data()))
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return cachedClasses;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function ensureSubcollectionsLoaded(uid, classId, force = false) {
  ensureCacheFor(uid);
  if (!force && cacheSub.has(classId)) {
    return cacheSub.get(classId);
  }

  const studentsPath = `classrooms/${classId}/students`;
  const rulesPath = `classrooms/${classId}/rules`;
  const recordsPath = `classrooms/${classId}/records`;

  try {
    const [stSnap, rlSnap, rcSnap] = await Promise.all([
      getDocs(query(collection(db, studentsPath), where('ownerId', '==', uid), limit(500))),
      getDocs(query(collection(db, rulesPath), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, recordsPath), where('ownerId', '==', uid), limit(2000))),
    ]);

    const bundle = {
      students: stSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          studentCode: x.studentCode || '',
          fullName: x.fullName || '',
          username: x.username || '',
          hasPassword: Boolean(x.hasPassword),
          team: x.team || 'Tổ 1',
          gender: x.gender || '',
          note: x.note || '',
        };
      }),
      rules: rlSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          name: x.name || '',
          points: Number(x.points ?? -1),
          category: x.category || 'Nề nếp',
        };
      }),
      records: rcSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          studentId: x.studentId || '',
          studentName: x.studentName || '',
          team: x.team || '',
          ruleId: x.ruleId || '',
          ruleName: x.ruleName || '',
          category: x.category || '',
          points: Number(x.points ?? 0),
          note: x.note || '',
          date: x.date || '',
          isDemo: Boolean(x.isDemo),
          createdAt: toIso(x.createdAt),
        };
      }),
    };

    cacheSub.set(classId, bundle);
    return bundle;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `classrooms/${classId}`);
  }
}

async function resolveTargetClass(uid, classId) {
  if (cachedClasses.length === 0) {
    await loadClassList(uid);
  }
  const match = cachedClasses.find((c) => c.id === classId) || cachedClasses[0];
  if (!match) {
    throw new Error('Không tìm thấy lớp học. Vui lòng tạo lớp mới.');
  }
  return match;
}

async function syncClassCounters(uid, classId, bundle, extra = {}) {
  const idx = cachedClasses.findIndex((c) => c.id === classId);
  if (idx !== -1) {
    cachedClasses[idx] = {
      ...cachedClasses[idx],
      studentCount: bundle.students.length,
      recordCount: bundle.records.length,
      ...(extra.hasDemoData !== undefined ? { hasDemoData: Boolean(extra.hasDemoData) } : {}),
    };
  }
  const updates = {
    studentCount: clampNum(bundle.students.length, 0, 100000, 0),
    recordCount: clampNum(bundle.records.length, 0, 1000000, 0),
    updatedAt: serverTimestamp(),
  };
  if (extra.hasDemoData !== undefined) {
    updates.hasDemoData = Boolean(extra.hasDemoData);
  }
  try {
    await updateDoc(doc(db, 'classrooms', classId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `classrooms/${classId}`);
  }
}

function buildStudentPayload(uid, st) {
  return {
    ownerId: uid,
    studentCode: clip(st.studentCode, 40),
    fullName: clip(st.fullName, 120) || 'Học sinh',
    username: clip(st.username || '', 80),
    hasPassword: Boolean(st.hasPassword),
    team: clip(normalizeTeamName(st.team || 'Tổ 1'), 40) || 'Tổ 1',
    gender: clip(st.gender || '', 20),
    note: clip(st.note || '', 300),
  };
}

function buildRulePayload(uid, rl) {
  let pts = Math.round((Number(rl.points) || -1) * 100) / 100;
  if (pts === 0) pts = -1;
  pts = clampNum(pts, -1000, 1000, -1);
  return {
    ownerId: uid,
    name: clip(rl.name, 160) || 'Quy chế',
    points: pts,
    category: clip(rl.category || inferRuleCategory(rl.name, pts), 60) || 'Nề nếp',
  };
}

function buildRecordPayload(uid, rec) {
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(rec.date || ''))
    ? String(rec.date)
    : new Date().toISOString().slice(0, 10);
  return {
    ownerId: uid,
    studentId: safeId('hs', rec.studentId),
    studentName: clip(rec.studentName, 120) || 'Học sinh',
    team: clip(rec.team || '', 40),
    ruleId: safeId('rl', rec.ruleId),
    ruleName: clip(rec.ruleName, 160) || 'Ghi nhận',
    category: clip(rec.category || '', 60),
    points: clampNum(Math.round((Number(rec.points) || 0) * 100) / 100, -1000, 1000, 0),
    note: clip(rec.note || '', 500),
    date: dateStr,
    isDemo: Boolean(rec.isDemo),
  };
}

export async function provisionNewTeacherWorkspace({ fullName, email, initialClassName, schoolYear }) {
  const uid = requireUid();
  const profile = await ensureUserProfile(uid, { fullName, email });
  const classes = await loadClassList(uid);

  let createdClass = null;
  if (initialClassName && String(initialClassName).trim()) {
    const res = await cloudStore.createClass({
      className: String(initialClassName).trim(),
      schoolYear: schoolYear || DEFAULT_SETTINGS.schoolYear,
      teacherName: fullName || profile.fullName || '',
      baseScore: 100,
    });
    createdClass = res.classInfo;
  } else if (classes.length === 0) {
    // Seed a starter demo classroom so new accounts see charts right away
    const demo = createDemoClass();
    const classId = createId('cls');
    const teacherName = clip(fullName || profile.fullName || demo.settings.teacherName, 120);
    const classRef = doc(db, 'classrooms', classId);
    try {
      await setDoc(classRef, {
        ownerId: uid,
        className: clip(demo.settings.className, 80),
        schoolYear: clip(schoolYear || demo.settings.schoolYear, 40),
        teacherName,
        baseScore: 100,
        warningThreshold: 90,
        dangerThreshold: 80,
        defaultPeriod: 'week',
        hasDemoData: true,
        studentCount: demo.students.length,
        recordCount: demo.records.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const ops = [];
      for (const st of demo.students) {
        const ref = doc(db, 'classrooms', classId, 'students', st.id);
        ops.push((b) =>
          b.set(ref, {
            ...buildStudentPayload(uid, st),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const rl of demo.rules) {
        const ref = doc(db, 'classrooms', classId, 'rules', rl.id);
        ops.push((b) =>
          b.set(ref, {
            ...buildRulePayload(uid, rl),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const rc of demo.records) {
        const ref = doc(db, 'classrooms', classId, 'records', rc.id);
        ops.push((b) =>
          b.set(ref, {
            ...buildRecordPayload(uid, rc),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      await commitBatched(ops);
      cacheSub.set(classId, {
        students: demo.students,
        rules: demo.rules,
        records: demo.records,
      });
      await loadClassList(uid);
      await saveActiveClassId(uid, classId);
      createdClass = cachedClasses.find((c) => c.id === classId) || null;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `classrooms/${classId}`);
    }
  }

  return { profile, createdClass };
}

export async function migrateGuestClassesToCloud(guestClasses = []) {
  const uid = requireUid();
  if (!Array.isArray(guestClasses) || guestClasses.length === 0) return [];
  const migratedIds = [];

  for (const gCls of guestClasses) {
    const classId = createId('cls');
    const settings = gCls.settings || DEFAULT_SETTINGS;
    const students = Array.isArray(gCls.students) ? gCls.students : [];
    const rules = Array.isArray(gCls.rules) && gCls.rules.length > 0 ? gCls.rules : createDefaultRules();
    const records = Array.isArray(gCls.records) ? gCls.records : [];

    try {
      await setDoc(doc(db, 'classrooms', classId), {
        ownerId: uid,
        className: clip(settings.className || 'Lớp học', 80),
        schoolYear: clip(settings.schoolYear || DEFAULT_SETTINGS.schoolYear, 40),
        teacherName: clip(settings.teacherName || auth.currentUser?.displayName || '', 120),
        baseScore: clampNum(settings.baseScore, 10, 1000, 100),
        warningThreshold: clampNum(settings.warningThreshold, 0, 1000, 90),
        dangerThreshold: clampNum(settings.dangerThreshold, 0, 1000, 80),
        defaultPeriod: VALID_PERIODS.includes(settings.defaultPeriod) ? settings.defaultPeriod : 'week',
        hasDemoData: Boolean(gCls.hasDemoData),
        studentCount: students.length,
        recordCount: records.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const ops = [];
      for (const st of students) {
        const sid = safeId('hs', st.id);
        const ref = doc(db, 'classrooms', classId, 'students', sid);
        ops.push((b) =>
          b.set(ref, {
            ...buildStudentPayload(uid, st),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const rl of rules) {
        const rid = safeId('rl', rl.id);
        const ref = doc(db, 'classrooms', classId, 'rules', rid);
        ops.push((b) =>
          b.set(ref, {
            ...buildRulePayload(uid, rl),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const rc of records) {
        const recid = safeId('rc', rc.id);
        const ref = doc(db, 'classrooms', classId, 'records', recid);
        ops.push((b) =>
          b.set(ref, {
            ...buildRecordPayload(uid, rc),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      await commitBatched(ops);
      migratedIds.push(classId);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `classrooms/${classId}`);
    }
  }

  await loadClassList(uid);
  if (migratedIds[0]) {
    await saveActiveClassId(uid, migratedIds[0]);
  }
  return migratedIds;
}

export const cloudStore = {
  async getProfile() {
    const uid = requireUid();
    return ensureUserProfile(uid);
  },

  async getClasses() {
    const uid = requireUid();
    const profile = await ensureUserProfile(uid);
    const list = await loadClassList(uid);
    if (list.length === 0) {
      const seeded = await provisionNewTeacherWorkspace({
        fullName: profile?.fullName || auth.currentUser?.displayName || 'Giáo viên',
        email: profile?.email || auth.currentUser?.email || '',
      });
      const refreshed = await loadClassList(uid);
      return {
        classes: refreshed,
        activeClassId: seeded.createdClass?.id || refreshed[0]?.id || '',
      };
    }
    const preferred =
      list.find((c) => c.id === profile?.activeClassId)?.id || list[0]?.id || '';
    return { classes: list, activeClassId: preferred };
  },

  async setActiveClass(classId) {
    const uid = requireUid();
    await saveActiveClassId(uid, classId);
  },

  async createClass(data) {
    const uid = requireUid();
    const className = clip(data?.className, 80);
    if (!className) throw new Error('Vui lòng nhập tên lớp (ví dụ: 12A30).');
    const schoolYear = clip(data?.schoolYear || DEFAULT_SETTINGS.schoolYear, 40);
    const teacherName = clip(data?.teacherName || auth.currentUser?.displayName || '', 120);
    const baseScore = clampNum(Math.round(Number(data?.baseScore ?? 100)), 10, 1000, 100);
    const classId = createId('cls');
    const rules = createDefaultRules();

    try {
      await setDoc(doc(db, 'classrooms', classId), {
        ownerId: uid,
        className,
        schoolYear,
        teacherName,
        baseScore,
        warningThreshold: Math.min(90, baseScore - 10),
        dangerThreshold: Math.min(80, baseScore - 20),
        defaultPeriod: 'week',
        hasDemoData: false,
        studentCount: 0,
        recordCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const ops = rules.map((rl) => (b) => {
        b.set(doc(db, 'classrooms', classId, 'rules', rl.id), {
          ...buildRulePayload(uid, rl),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await commitBatched(ops);

      const summary = {
        id: classId,
        ownerId: uid,
        className,
        schoolYear,
        teacherName,
        baseScore,
        warningThreshold: Math.min(90, baseScore - 10),
        dangerThreshold: Math.min(80, baseScore - 20),
        defaultPeriod: 'week',
        studentCount: 0,
        recordCount: 0,
        hasDemoData: false,
        createdAt: new Date().toISOString(),
      };
      ensureCacheFor(uid);
      cachedClasses.push(summary);
      cacheSub.set(classId, { students: [], rules, records: [] });
      await saveActiveClassId(uid, classId);
      return { classInfo: summary };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classrooms/${classId}`);
    }
  },

  async updateClass(id, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, id);
    const updates = {};
    if (data?.className !== undefined) {
      const nextName = clip(data.className, 80);
      if (!nextName) throw new Error('Tên lớp không được để trống.');
      updates.className = nextName;
    }
    if (data?.schoolYear !== undefined) {
      updates.schoolYear = clip(data.schoolYear || DEFAULT_SETTINGS.schoolYear, 40);
    }
    if (data?.teacherName !== undefined) {
      updates.teacherName = clip(data.teacherName, 120);
    }
    try {
      await updateDoc(doc(db, 'classrooms', cls.id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      const idx = cachedClasses.findIndex((c) => c.id === cls.id);
      if (idx !== -1) cachedClasses[idx] = { ...cachedClasses[idx], ...updates };
      return { classInfo: cachedClasses[idx] || cls };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${cls.id}`);
    }
  },

  async deleteClass(id) {
    const uid = requireUid();
    if (cachedClasses.length <= 1) {
      await loadClassList(uid);
    }
    if (cachedClasses.length <= 1) {
      throw new Error('Cần giữ lại ít nhất một lớp học.');
    }
    try {
      const bundle = await ensureSubcollectionsLoaded(uid, id, true);
      const ops = [
        ...bundle.students.map((s) => (b) => b.delete(doc(db, 'classrooms', id, 'students', s.id))),
        ...bundle.rules.map((r) => (b) => b.delete(doc(db, 'classrooms', id, 'rules', r.id))),
        ...bundle.records.map((r) => (b) => b.delete(doc(db, 'classrooms', id, 'records', r.id))),
      ];
      await commitBatched(ops);
      await deleteDoc(doc(db, 'classrooms', id));
      cachedClasses = cachedClasses.filter((c) => c.id !== id);
      cacheSub.delete(id);
      const nextActiveId = cachedClasses[0]?.id || '';
      if (nextActiveId) await saveActiveClassId(uid, nextActiveId);
      return { ok: true, activeClassId: nextActiveId };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classrooms/${id}`);
    }
  },

  async getActiveClassSnapshot(classId) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    return {
      settings: classSettingsFromSummary(cls),
      students: bundle.students,
      rules: bundle.rules,
      records: bundle.records,
    };
  },

  // Students
  async getStudents(classId, params = {}) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const settings = classSettingsFromSummary(cls);
    const periodRecords = filterRecordsByPeriod(bundle.records, params.period || 'week');
    let scored = computeStudentScores(bundle.students, periodRecords, settings);
    if (params.search) scored = scored.filter((s) => matchesStudentQuery(s, params.search));
    if (params.team && params.team !== 'all') scored = scored.filter((s) => s.team === params.team);
    if (params.status && params.status !== 'all') scored = scored.filter((s) => s.statusCode === params.status);
    scored.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
    return { students: scored, settings, hasDemoData: cls.hasDemoData };
  },

  async createStudent(classId, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const fullName = clip(data?.fullName, 120);
    if (!fullName) throw new Error('Vui lòng nhập họ và tên học sinh.');
    const student = {
      id: createId('hs'),
      studentCode: clip(data?.studentCode, 40) || generateNextStudentCode(bundle.students),
      fullName,
      username: clip(data?.username || '', 80),
      hasPassword: false,
      team: clip(normalizeTeamName(data?.team || 'Tổ 1'), 40),
      gender: clip(data?.gender || '', 20),
      note: clip(data?.note || '', 300),
    };
    try {
      await setDoc(doc(db, 'classrooms', cls.id, 'students', student.id), {
        ...buildStudentPayload(uid, student),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      bundle.students.push(student);
      await syncClassCounters(uid, cls.id, bundle, { hasDemoData: false });
      return { student };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classrooms/${cls.id}/students/${student.id}`);
    }
  },

  async updateStudent(classId, id, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const idx = bundle.students.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Không tìm thấy học sinh.');
    const cur = bundle.students[idx];
    const next = {
      ...cur,
      studentCode: data.studentCode !== undefined ? clip(data.studentCode, 40) : cur.studentCode,
      fullName: data.fullName !== undefined ? clip(data.fullName, 120) : cur.fullName,
      team: data.team !== undefined ? clip(normalizeTeamName(data.team), 40) : cur.team,
      gender: data.gender !== undefined ? clip(data.gender, 20) : cur.gender,
      note: data.note !== undefined ? clip(data.note, 300) : cur.note,
    };
    if (!next.fullName) throw new Error('Họ và tên học sinh không được để trống.');
    try {
      await updateDoc(doc(db, 'classrooms', cls.id, 'students', id), {
        studentCode: next.studentCode,
        fullName: next.fullName,
        username: next.username || '',
        hasPassword: Boolean(next.hasPassword),
        team: next.team,
        gender: next.gender,
        note: next.note,
        updatedAt: serverTimestamp(),
      });
      bundle.students[idx] = next;
      const recOps = [];
      for (const r of bundle.records) {
        if (r.studentId === id && (r.studentName !== next.fullName || r.team !== next.team)) {
          r.studentName = next.fullName;
          r.team = next.team;
          recOps.push((b) =>
            b.update(doc(db, 'classrooms', cls.id, 'records', r.id), {
              studentName: next.fullName,
              team: next.team,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
      if (recOps.length > 0) await commitBatched(recOps);
      return { student: next };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${cls.id}/students/${id}`);
    }
  },

  async deleteStudent(classId, id) {
    return this.bulkDeleteStudents(classId, [id]);
  },

  async bulkDeleteStudents(classId, ids = []) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const idSet = new Set(ids);
    const recsToDelete = bundle.records.filter((r) => idSet.has(r.studentId));
    const ops = [
      ...Array.from(idSet).map((sid) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'students', sid))),
      ...recsToDelete.map((r) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'records', r.id))),
    ];
    try {
      await commitBatched(ops);
      const before = bundle.students.length;
      bundle.students = bundle.students.filter((s) => !idSet.has(s.id));
      bundle.records = bundle.records.filter((r) => !idSet.has(r.studentId));
      await syncClassCounters(uid, cls.id, bundle);
      return { ok: true, deletedCount: before - bundle.students.length };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classrooms/${cls.id}/students`);
    }
  },

  async bulkUpdateTeam(classId, ids = [], team = 'Tổ 1') {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const idSet = new Set(ids);
    const normalized = clip(normalizeTeamName(team), 40);
    const ops = [];
    let updatedCount = 0;
    for (const s of bundle.students) {
      if (idSet.has(s.id)) {
        s.team = normalized;
        updatedCount += 1;
        ops.push((b) =>
          b.update(doc(db, 'classrooms', cls.id, 'students', s.id), {
            team: normalized,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
    for (const r of bundle.records) {
      if (idSet.has(r.studentId)) {
        r.team = normalized;
        ops.push((b) =>
          b.update(doc(db, 'classrooms', cls.id, 'records', r.id), {
            team: normalized,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
    try {
      await commitBatched(ops);
      return { ok: true, updatedCount, team: normalized };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${cls.id}/students`);
    }
  },

  async importStudentsBulk(classId, rows = [], mode = 'skip') {
    return this.smartCommitImport(classId, {
      docType: 'students',
      targetMode: 'active',
      duplicateMode: mode,
      students: rows,
    });
  },

  // Rules & settings
  async getRules(classId) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    return { rules: bundle.rules, settings: classSettingsFromSummary(cls) };
  },

  async createRule(classId, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const name = clip(data?.name, 160);
    const points = Math.round(Number(data?.points) * 100) / 100;
    if (!name) throw new Error('Vui lòng nhập tên quy chế.');
    if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 1000) {
      throw new Error('Điểm cộng/trừ phải khác 0 và trong khoảng -1000 đến 1000.');
    }
    const rule = {
      id: createId('rl'),
      name,
      points,
      category: clip(data?.category || inferRuleCategory(name, points), 60),
    };
    try {
      await setDoc(doc(db, 'classrooms', cls.id, 'rules', rule.id), {
        ...buildRulePayload(uid, rule),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      bundle.rules.push(rule);
      return { rule };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `classrooms/${cls.id}/rules/${rule.id}`);
    }
  },

  async updateRule(classId, id, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const idx = bundle.rules.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('Không tìm thấy quy chế.');
    const cur = bundle.rules[idx];
    const nextPoints = data.points !== undefined ? Math.round(Number(data.points) * 100) / 100 : cur.points;
    if (!Number.isFinite(nextPoints) || nextPoints === 0 || Math.abs(nextPoints) > 1000) {
      throw new Error('Điểm cộng/trừ phải khác 0 và trong khoảng -1000 đến 1000.');
    }
    const next = {
      ...cur,
      name: data.name !== undefined ? clip(data.name, 160) : cur.name,
      points: nextPoints,
      category: data.category !== undefined ? clip(data.category, 60) : cur.category,
    };
    if (!next.name) throw new Error('Tên quy chế không được để trống.');
    try {
      await updateDoc(doc(db, 'classrooms', cls.id, 'rules', id), {
        name: next.name,
        points: next.points,
        category: next.category,
        updatedAt: serverTimestamp(),
      });
      bundle.rules[idx] = next;
      return { rule: next };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${cls.id}/rules/${id}`);
    }
  },

  async deleteRule(classId, id) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    try {
      await deleteDoc(doc(db, 'classrooms', cls.id, 'rules', id));
      bundle.rules = bundle.rules.filter((r) => r.id !== id);
      return { ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classrooms/${cls.id}/rules/${id}`);
    }
  },

  async updateSettings(classId, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const cur = classSettingsFromSummary(cls);
    const next = {
      className: data.className !== undefined ? clip(data.className, 80) || cur.className : cur.className,
      schoolYear: data.schoolYear !== undefined ? clip(data.schoolYear, 40) : cur.schoolYear,
      teacherName: data.teacherName !== undefined ? clip(data.teacherName, 120) : cur.teacherName,
      baseScore: data.baseScore !== undefined ? clampNum(Math.round(Number(data.baseScore) || 100), 10, 1000, 100) : cur.baseScore,
      warningThreshold: data.warningThreshold !== undefined ? clampNum(Math.round(Number(data.warningThreshold) || 90), 0, 1000, 90) : cur.warningThreshold,
      dangerThreshold: data.dangerThreshold !== undefined ? clampNum(Math.round(Number(data.dangerThreshold) || 80), 0, 1000, 80) : cur.dangerThreshold,
      defaultPeriod: VALID_PERIODS.includes(data.defaultPeriod) ? data.defaultPeriod : cur.defaultPeriod,
    };
    try {
      await updateDoc(doc(db, 'classrooms', cls.id), {
        ...next,
        updatedAt: serverTimestamp(),
      });
      const idx = cachedClasses.findIndex((c) => c.id === cls.id);
      if (idx !== -1) cachedClasses[idx] = { ...cachedClasses[idx], ...next };
      return { settings: next };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${cls.id}`);
    }
  },

  // Records
  async getRecords(classId, params = {}) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    let list = filterRecordsByPeriod(bundle.records, params.period || 'all');
    if (params.studentId) list = list.filter((r) => r.studentId === params.studentId);
    if (params.type === 'violation') list = list.filter((r) => Number(r.points) < 0);
    else if (params.type === 'bonus') list = list.filter((r) => Number(r.points) > 0);
    if (params.team && params.team !== 'all') list = list.filter((r) => r.team === params.team);
    if (params.search) {
      const q = normalizeVietnamese(params.search);
      list = list.filter((r) =>
        normalizeVietnamese(`${r.studentName} ${r.ruleName} ${r.note || ''} ${r.team}`).includes(q)
      );
    }
    list = [...list].sort(
      (a, b) =>
        String(b.date || '').localeCompare(String(a.date || '')) ||
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    return { records: list };
  },

  async createRecords(classId, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const studentIds = Array.isArray(data?.studentIds) ? data.studentIds : [];
    const rule = bundle.rules.find((r) => r.id === data?.ruleId);
    if (!studentIds.length) throw new Error('Vui lòng chọn ít nhất một học sinh.');
    if (!rule) throw new Error('Không tìm thấy lỗi/điểm cộng đã chọn.');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(data?.date || ''))
      ? String(data.date)
      : new Date().toISOString().slice(0, 10);
    const note = clip(data?.note || '', 500);
    const nowIso = new Date().toISOString();
    const created = [];
    const ops = [];

    for (const sid of studentIds) {
      const st = bundle.students.find((s) => s.id === sid);
      if (!st) continue;
      const rec = {
        id: createId('rc'),
        studentId: st.id,
        studentName: st.fullName,
        team: st.team,
        ruleId: rule.id,
        ruleName: rule.name,
        category: rule.category,
        points: Number(rule.points),
        note,
        date,
        isDemo: false,
        createdAt: nowIso,
      };
      created.push(rec);
      ops.push((b) =>
        b.set(doc(db, 'classrooms', cls.id, 'records', rec.id), {
          ...buildRecordPayload(uid, rec),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    try {
      await commitBatched(ops);
      bundle.records.push(...created);
      await syncClassCounters(uid, cls.id, bundle, { hasDemoData: false });
      return { ok: true, records: created, undoIds: created.map((r) => r.id) };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `classrooms/${cls.id}/records`);
    }
  },

  async parseQuickInput(classId, text) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    return parseQuickCommand(text, bundle.students, bundle.rules);
  },

  async updateRecord(classId, id, data) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const idx = bundle.records.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('Không tìm thấy bản ghi.');
    const cur = bundle.records[idx];
    let nextRule = cur;
    if (data.ruleId && data.ruleId !== cur.ruleId) {
      const found = bundle.rules.find((r) => r.id === data.ruleId);
      if (found) {
        nextRule = {
          ...cur,
          ruleId: found.id,
          ruleName: found.name,
          category: found.category,
          points: Number(found.points),
        };
      }
    }
    const next = {
      ...nextRule,
      points: data.points !== undefined ? clampNum(Number(data.points), -1000, 1000, cur.points) : nextRule.points,
      note: data.note !== undefined ? clip(data.note, 500) : cur.note,
      date: data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : cur.date,
    };
    try {
      await updateDoc(doc(db, 'classrooms', cls.id, 'records', id), {
        studentId: next.studentId,
        studentName: next.studentName,
        team: next.team,
        ruleId: next.ruleId,
        ruleName: next.ruleName,
        category: next.category,
        points: next.points,
        note: next.note,
        date: next.date,
        isDemo: Boolean(next.isDemo),
        updatedAt: serverTimestamp(),
      });
      bundle.records[idx] = next;
      return { record: next };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `classrooms/${cls.id}/records/${id}`);
    }
  },

  async deleteRecord(classId, id) {
    return this.bulkDeleteRecords(classId, [id]);
  },

  async bulkDeleteRecords(classId, ids = []) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const idSet = new Set(ids);
    const ops = Array.from(idSet).map((rid) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'records', rid)));
    try {
      await commitBatched(ops);
      const before = bundle.records.length;
      bundle.records = bundle.records.filter((r) => !idSet.has(r.id));
      await syncClassCounters(uid, cls.id, bundle);
      return { ok: true, deletedCount: before - bundle.records.length };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classrooms/${cls.id}/records`);
    }
  },

  async undoBatchRecords(classId, ids = []) {
    return this.bulkDeleteRecords(classId, ids);
  },

  // Unified smart import commit directly to Firestore
  async smartCommitImport(classId, payload = {}) {
    const uid = requireUid();
    const {
      docType,
      targetMode = 'active',
      newClassName = '',
      teacherName = '',
      duplicateMode = 'skip',
      teamMode = 'distribute',
      scoreColumn = 'hk',
      autoCreateStudents = true,
      students = [],
      violations = [],
    } = payload;

    let targetClass;
    let createdClass = null;

    if (targetMode === 'create_class' && String(newClassName || '').trim()) {
      const createdRes = await this.createClass({
        className: String(newClassName).trim(),
        teacherName: String(teacherName || auth.currentUser?.displayName || '').trim(),
      });
      targetClass = createdRes.classInfo;
      createdClass = targetClass;
    } else {
      targetClass = await resolveTargetClass(uid, classId);
    }

    const bundle = await ensureSubcollectionsLoaded(uid, targetClass.id);

    if (docType === 'students') {
      let added = 0;
      let updated = 0;
      let skipped = 0;
      const teams = ['Tổ 1', 'Tổ 2', 'Tổ 3', 'Tổ 4'];
      const ops = [];

      students.forEach((row, idx) => {
        const fullName = clip(row?.fullName, 120);
        if (!fullName) {
          skipped += 1;
          return;
        }
        const studentCode = clip(row?.studentCode || '', 40);
        const username = clip(row?.username || '', 80);
        const hasPassword = Boolean(row?.hasPassword || row?.password);
        const team = row?.team
          ? clip(normalizeTeamName(row.team), 40)
          : teamMode === 'distribute'
          ? teams[idx % 4]
          : 'Tổ 1';
        const gender = clip(row?.gender || '', 20);
        const note = clip(row?.note || '', 300);

        const existingIdx = bundle.students.findIndex((s) => {
          if (studentCode && s.studentCode && normalizeVietnamese(s.studentCode) === normalizeVietnamese(studentCode)) {
            return true;
          }
          if (username && s.username && normalizeVietnamese(s.username) === normalizeVietnamese(username)) {
            return true;
          }
          return normalizeVietnamese(s.fullName) === normalizeVietnamese(fullName);
        });

        if (existingIdx !== -1) {
          if (duplicateMode === 'overwrite') {
            const cur = bundle.students[existingIdx];
            const next = {
              ...cur,
              studentCode: studentCode || cur.studentCode,
              fullName,
              username: username || cur.username || '',
              hasPassword: Boolean(hasPassword || cur.hasPassword),
              team: row?.team ? team : cur.team,
              gender: gender || cur.gender,
              note: note !== '' ? note : cur.note,
            };
            bundle.students[existingIdx] = next;
            ops.push((b) =>
              b.update(doc(db, 'classrooms', targetClass.id, 'students', next.id), {
                studentCode: next.studentCode,
                fullName: next.fullName,
                username: next.username,
                hasPassword: next.hasPassword,
                team: next.team,
                gender: next.gender,
                note: next.note,
                updatedAt: serverTimestamp(),
              })
            );
            updated += 1;
          } else {
            skipped += 1;
          }
          return;
        }

        const student = {
          id: createId('hs'),
          studentCode: studentCode || generateNextStudentCode(bundle.students),
          fullName,
          username,
          hasPassword,
          team,
          gender,
          note,
        };
        bundle.students.push(student);
        ops.push((b) =>
          b.set(doc(db, 'classrooms', targetClass.id, 'students', student.id), {
            ...buildStudentPayload(uid, student),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        added += 1;
      });

      try {
        await commitBatched(ops);
        await syncClassCounters(uid, targetClass.id, bundle, { hasDemoData: false });
        return {
          ok: true,
          docType: 'students',
          targetClassId: targetClass.id,
          targetClassName: targetClass.className,
          createdNewClass: Boolean(createdClass),
          added,
          updated,
          skipped,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `classrooms/${targetClass.id}/students`);
      }
    }

    // Violations / rewards import
    const existingSig = new Set(
      bundle.records.map(
        (r) =>
          `${normalizeVietnamese(r.studentName)}|${String(r.date || '').slice(0, 10)}|${normalizeVietnamese(
            r.ruleName
          )}|${Number(r.points)}`
      )
    );

    let addedRecords = 0;
    let skippedDuplicates = 0;
    let createdStudents = 0;
    let createdRules = 0;
    const teams = ['Tổ 1', 'Tổ 2', 'Tổ 3', 'Tổ 4'];
    const nowIso = new Date().toISOString();
    const ops = [];

    for (const row of violations) {
      const studentName = clip(row?.studentName, 120);
      const ruleName = clip(row?.ruleName, 160);
      let points =
        scoreColumn === 'td'
          ? Number(row?.pointsTD ?? row?.pointsHK ?? -1)
          : Number(row?.pointsHK ?? row?.pointsTD ?? -1);
      if (!Number.isFinite(points)) continue;
      points = Math.round(points * 100) / 100;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(row?.date || ''))
        ? String(row.date)
        : new Date().toISOString().slice(0, 10);
      const note = clip(row?.note || '', 500);
      if (!studentName || !ruleName) continue;

      const sig = `${normalizeVietnamese(studentName)}|${date}|${normalizeVietnamese(ruleName)}|${points}`;
      if (duplicateMode === 'skip' && existingSig.has(sig)) {
        skippedDuplicates += 1;
        continue;
      }

      let student = bundle.students.find(
        (s) => normalizeVietnamese(s.fullName) === normalizeVietnamese(studentName)
      );
      if (!student) {
        if (!autoCreateStudents) {
          skippedDuplicates += 1;
          continue;
        }
        student = {
          id: createId('hs'),
          studentCode: generateNextStudentCode(bundle.students),
          fullName: studentName,
          username: '',
          hasPassword: false,
          team: teams[bundle.students.length % 4],
          gender: '',
          note: '',
        };
        bundle.students.push(student);
        ops.push((b) =>
          b.set(doc(db, 'classrooms', targetClass.id, 'students', student.id), {
            ...buildStudentPayload(uid, student),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdStudents += 1;
      }

      let rule = bundle.rules.find(
        (r) =>
          normalizeVietnamese(r.name) === normalizeVietnamese(ruleName) &&
          Math.sign(Number(r.points)) === Math.sign(points)
      );
      if (!rule) {
        rule = {
          id: createId('rl'),
          name: ruleName,
          points: points === 0 ? -1 : points,
          category: inferRuleCategory(ruleName, points),
        };
        bundle.rules.push(rule);
        ops.push((b) =>
          b.set(doc(db, 'classrooms', targetClass.id, 'rules', rule.id), {
            ...buildRulePayload(uid, rule),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdRules += 1;
      }

      const rec = {
        id: createId('rc'),
        studentId: student.id,
        studentName: student.fullName,
        team: student.team,
        ruleId: rule.id,
        ruleName: rule.name,
        category: rule.category,
        points,
        note,
        date,
        isDemo: false,
        createdAt: nowIso,
      };
      bundle.records.push(rec);
      ops.push((b) =>
        b.set(doc(db, 'classrooms', targetClass.id, 'records', rec.id), {
          ...buildRecordPayload(uid, rec),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      existingSig.add(sig);
      addedRecords += 1;
    }

    try {
      await commitBatched(ops);
      await syncClassCounters(uid, targetClass.id, bundle, { hasDemoData: false });
      return {
        ok: true,
        docType: 'violations',
        targetClassId: targetClass.id,
        targetClassName: targetClass.className,
        createdNewClass: Boolean(createdClass),
        addedRecords,
        skippedDuplicates,
        createdStudents,
        createdRules,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `classrooms/${targetClass.id}/records`);
    }
  },

  // Stats & Zalo
  async getStats(classId, period = 'week') {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const settings = classSettingsFromSummary(cls);
    const stats = computeStats(bundle.students, bundle.records, bundle.rules, settings, period);
    return { ...stats, settings, hasDemoData: cls.hasDemoData };
  },

  async getZaloSummary(classId, period = 'week') {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const settings = classSettingsFromSummary(cls);
    const stats = computeStats(bundle.students, bundle.records, bundle.rules, settings, period);
    return {
      message: buildZaloSummary({
        settings,
        stats,
        periodLabel: PERIOD_LABELS[period] || 'tuần này',
      }),
    };
  },

  // Demo data
  async clearDemoData(classId) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const ops = [
      ...bundle.students.map((s) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'students', s.id))),
      ...bundle.records.map((r) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'records', r.id))),
    ];
    try {
      await commitBatched(ops);
      bundle.students = [];
      bundle.records = [];
      await syncClassCounters(uid, cls.id, bundle, { hasDemoData: false });
      return { ok: true, message: 'Đã xóa dữ liệu mẫu. Bạn có thể bắt đầu nhập lớp thật.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `classrooms/${cls.id}`);
    }
  },

  async restoreDemoData(classId) {
    const uid = requireUid();
    const cls = await resolveTargetClass(uid, classId);
    const bundle = await ensureSubcollectionsLoaded(uid, cls.id);
    const demo = createDemoClass();
    const ops = [
      ...bundle.students.map((s) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'students', s.id))),
      ...bundle.records.map((r) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'records', r.id))),
      ...bundle.rules.map((r) => (b) => b.delete(doc(db, 'classrooms', cls.id, 'rules', r.id))),
      ...demo.students.map((st) => (b) =>
        b.set(doc(db, 'classrooms', cls.id, 'students', st.id), {
          ...buildStudentPayload(uid, st),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ),
      ...demo.rules.map((rl) => (b) =>
        b.set(doc(db, 'classrooms', cls.id, 'rules', rl.id), {
          ...buildRulePayload(uid, rl),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ),
      ...demo.records.map((rc) => (b) =>
        b.set(doc(db, 'classrooms', cls.id, 'records', rc.id), {
          ...buildRecordPayload(uid, rc),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ),
    ];
    try {
      await commitBatched(ops);
      bundle.students = demo.students;
      bundle.rules = demo.rules;
      bundle.records = demo.records;
      await syncClassCounters(uid, cls.id, bundle, { hasDemoData: true });
      return { ok: true, message: 'Đã khôi phục dữ liệu mẫu 15 học sinh.' };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `classrooms/${cls.id}`);
    }
  },
};
