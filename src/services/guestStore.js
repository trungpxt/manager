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

const STORAGE_KEY = 'ne_nep_lop_hoc_guest_v1';

const PERIOD_LABELS = {
  week: 'tuần này',
  month: 'tháng này',
  semester: 'học kỳ này',
  all: 'tất cả thời gian',
};

function readGuestRoot() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.classes) && parsed.classes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to fresh demo seed
  }
  const demo = createDemoClass();
  const root = {
    schemaVersion: 1,
    classes: [demo],
    activeClassId: demo.id,
  };
  writeGuestRoot(root);
  return root;
}

function writeGuestRoot(root) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(root));
  } catch {
    // Ignore storage quota errors
  }
  return root;
}

function resolveClass(root, classId) {
  if (classId) {
    const match = root.classes.find((c) => c.id === classId);
    if (match) return match;
  }
  return root.classes.find((c) => c.id === root.activeClassId) || root.classes[0];
}

function summarizeClass(cls) {
  return {
    id: cls.id,
    ownerId: null,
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

export function hasCustomGuestData() {
  const root = readGuestRoot();
  if (root.classes.length > 1) return true;
  const first = root.classes[0];
  if (!first) return false;
  if (first.id !== 'cls_demo') return true;
  if (!first.hasDemoData && (first.students?.length > 0 || first.records?.length > 0)) return true;
  if ((first.records || []).some((r) => !r.isDemo)) return true;
  return false;
}

export function getGuestClassesForMigration() {
  const root = readGuestRoot();
  return root.classes.filter(
    (c) =>
      c.id !== 'cls_demo' ||
      (!c.hasDemoData && (c.students?.length > 0 || c.records?.length > 0)) ||
      (c.records || []).some((r) => !r.isDemo)
  );
}

export function resetGuestAfterMigration() {
  const demo = createDemoClass();
  writeGuestRoot({
    schemaVersion: 1,
    classes: [demo],
    activeClassId: demo.id,
  });
}

export function createGuestStore() {
  return {
    // Classes
    async getClasses() {
      const root = readGuestRoot();
      const active = resolveClass(root, root.activeClassId);
      return {
        classes: root.classes.map(summarizeClass),
        activeClassId: active?.id || '',
      };
    },

    async createClass(data) {
      const root = readGuestRoot();
      const className = String(data?.className || '').trim();
      const schoolYear = String(data?.schoolYear || DEFAULT_SETTINGS.schoolYear).trim();
      const teacherName = String(data?.teacherName || '').trim();
      const baseScore = Number(data?.baseScore ?? 100);
      if (!className) throw new Error('Vui lòng nhập tên lớp (ví dụ: 12A30).');
      if (!Number.isFinite(baseScore) || baseScore < 10 || baseScore > 1000) {
        throw new Error('Điểm gốc mặc định phải từ 10 đến 1000.');
      }
      const roundedBase = Math.round(baseScore);
      const newClass = {
        id: createId('cls'),
        settings: {
          ...DEFAULT_SETTINGS,
          className,
          schoolYear: schoolYear || DEFAULT_SETTINGS.schoolYear,
          teacherName,
          baseScore: roundedBase,
          warningThreshold: Math.min(90, roundedBase - 10),
          dangerThreshold: Math.min(80, roundedBase - 20),
        },
        hasDemoData: false,
        students: [],
        rules: createDefaultRules(),
        records: [],
        createdAt: new Date().toISOString(),
      };
      root.classes.push(newClass);
      root.activeClassId = newClass.id;
      writeGuestRoot(root);
      return { classInfo: summarizeClass(newClass) };
    },

    async updateClass(id, data) {
      const root = readGuestRoot();
      const cls = root.classes.find((c) => c.id === id);
      if (!cls) throw new Error('Không tìm thấy lớp học.');
      if (data?.className !== undefined) {
        const nextName = String(data.className).trim();
        if (!nextName) throw new Error('Tên lớp không được để trống.');
        cls.settings.className = nextName;
      }
      if (data?.schoolYear !== undefined) {
        cls.settings.schoolYear = String(data.schoolYear).trim() || DEFAULT_SETTINGS.schoolYear;
      }
      if (data?.teacherName !== undefined) {
        cls.settings.teacherName = String(data.teacherName).trim();
      }
      writeGuestRoot(root);
      return { classInfo: summarizeClass(cls) };
    },

    async deleteClass(id) {
      const root = readGuestRoot();
      if (root.classes.length <= 1) throw new Error('Cần giữ lại ít nhất một lớp học.');
      const idx = root.classes.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error('Không tìm thấy lớp học.');
      root.classes.splice(idx, 1);
      if (root.activeClassId === id) {
        root.activeClassId = root.classes[0]?.id || '';
      }
      writeGuestRoot(root);
      return { ok: true, activeClassId: root.activeClassId };
    },

    // Active class snapshot for Excel export
    async getActiveClassSnapshot(classId) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      return {
        settings: cls.settings,
        students: cls.students,
        rules: cls.rules,
        records: cls.records,
      };
    },

    // Students
    async getStudents(classId, params = {}) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const period = params.period || 'week';
      const periodRecords = filterRecordsByPeriod(cls.records, period);
      let scored = computeStudentScores(cls.students, periodRecords, cls.settings);

      if (params.search) {
        scored = scored.filter((s) => matchesStudentQuery(s, params.search));
      }
      if (params.team && params.team !== 'all') {
        scored = scored.filter((s) => s.team === params.team);
      }
      if (params.status && params.status !== 'all') {
        scored = scored.filter((s) => s.statusCode === params.status);
      }
      scored.sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
      return { students: scored, settings: cls.settings, hasDemoData: cls.hasDemoData };
    },

    async createStudent(classId, data) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const fullName = String(data?.fullName || '').trim();
      if (!fullName) throw new Error('Vui lòng nhập họ và tên học sinh.');
      const student = {
        id: createId('hs'),
        studentCode: String(data?.studentCode || '').trim() || generateNextStudentCode(cls.students),
        fullName,
        username: String(data?.username || '').trim(),
        hasPassword: false,
        team: normalizeTeamName(data?.team || 'Tổ 1'),
        gender: String(data?.gender || '').trim(),
        note: String(data?.note || '').trim(),
      };
      cls.students.push(student);
      cls.hasDemoData = false;
      writeGuestRoot(root);
      return { student };
    },

    async updateStudent(classId, id, data) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const idx = cls.students.findIndex((s) => s.id === id);
      if (idx === -1) throw new Error('Không tìm thấy học sinh.');
      const cur = cls.students[idx];
      const next = {
        ...cur,
        studentCode: data.studentCode !== undefined ? String(data.studentCode).trim() : cur.studentCode,
        fullName: data.fullName !== undefined ? String(data.fullName).trim() : cur.fullName,
        team: data.team !== undefined ? normalizeTeamName(data.team) : cur.team,
        gender: data.gender !== undefined ? String(data.gender).trim() : cur.gender,
        note: data.note !== undefined ? String(data.note).trim() : cur.note,
      };
      if (!next.fullName) throw new Error('Họ và tên học sinh không được để trống.');
      cls.students[idx] = next;
      // Sync denormalized student info in records
      for (const r of cls.records) {
        if (r.studentId === id) {
          r.studentName = next.fullName;
          r.team = next.team;
        }
      }
      writeGuestRoot(root);
      return { student: next };
    },

    async deleteStudent(classId, id) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      cls.students = cls.students.filter((s) => s.id !== id);
      cls.records = cls.records.filter((r) => r.studentId !== id);
      writeGuestRoot(root);
      return { ok: true };
    },

    async bulkDeleteStudents(classId, ids = []) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const idSet = new Set(ids);
      const before = cls.students.length;
      cls.students = cls.students.filter((s) => !idSet.has(s.id));
      cls.records = cls.records.filter((r) => !idSet.has(r.studentId));
      writeGuestRoot(root);
      return { ok: true, deletedCount: before - cls.students.length };
    },

    async bulkUpdateTeam(classId, ids = [], team = 'Tổ 1') {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const idSet = new Set(ids);
      const normalized = normalizeTeamName(team);
      let updatedCount = 0;
      for (const s of cls.students) {
        if (idSet.has(s.id)) {
          s.team = normalized;
          updatedCount += 1;
        }
      }
      for (const r of cls.records) {
        if (idSet.has(r.studentId)) r.team = normalized;
      }
      writeGuestRoot(root);
      return { ok: true, updatedCount, team: normalized };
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
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      return { rules: cls.rules, settings: cls.settings };
    },

    async createRule(classId, data) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const name = String(data?.name || '').trim();
      const points = Number(data?.points);
      if (!name) throw new Error('Vui lòng nhập tên quy chế.');
      if (!Number.isFinite(points) || points === 0 || Math.abs(points) > 1000) {
        throw new Error('Điểm cộng/trừ phải khác 0 và trong khoảng -1000 đến 1000.');
      }
      const rule = {
        id: createId('rl'),
        name,
        points: Math.round(points * 100) / 100,
        category: String(data?.category || '').trim() || inferRuleCategory(name, points),
      };
      cls.rules.push(rule);
      writeGuestRoot(root);
      return { rule };
    },

    async updateRule(classId, id, data) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const idx = cls.rules.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error('Không tìm thấy quy chế.');
      const cur = cls.rules[idx];
      const nextPoints = data.points !== undefined ? Number(data.points) : cur.points;
      if (!Number.isFinite(nextPoints) || nextPoints === 0 || Math.abs(nextPoints) > 1000) {
        throw new Error('Điểm cộng/trừ phải khác 0 và trong khoảng -1000 đến 1000.');
      }
      const next = {
        ...cur,
        name: data.name !== undefined ? String(data.name).trim() : cur.name,
        points: Math.round(nextPoints * 100) / 100,
        category: data.category !== undefined ? String(data.category).trim() : cur.category,
      };
      if (!next.name) throw new Error('Tên quy chế không được để trống.');
      cls.rules[idx] = next;
      writeGuestRoot(root);
      return { rule: next };
    },

    async deleteRule(classId, id) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      cls.rules = cls.rules.filter((r) => r.id !== id);
      writeGuestRoot(root);
      return { ok: true };
    },

    async updateSettings(classId, data) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const next = {
        ...cls.settings,
        className: data.className !== undefined ? String(data.className).trim() || cls.settings.className : cls.settings.className,
        schoolYear: data.schoolYear !== undefined ? String(data.schoolYear).trim() : cls.settings.schoolYear,
        teacherName: data.teacherName !== undefined ? String(data.teacherName).trim() : cls.settings.teacherName,
        baseScore: data.baseScore !== undefined ? Math.max(10, Math.min(1000, Math.round(Number(data.baseScore) || 100))) : cls.settings.baseScore,
        warningThreshold: data.warningThreshold !== undefined ? Math.max(0, Math.min(1000, Math.round(Number(data.warningThreshold) || 90))) : cls.settings.warningThreshold,
        dangerThreshold: data.dangerThreshold !== undefined ? Math.max(0, Math.min(1000, Math.round(Number(data.dangerThreshold) || 80))) : cls.settings.dangerThreshold,
      };
      cls.settings = next;
      writeGuestRoot(root);
      return { settings: next };
    },

    // Records
    async getRecords(classId, params = {}) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      let list = filterRecordsByPeriod(cls.records, params.period || 'all');
      if (params.studentId) {
        list = list.filter((r) => r.studentId === params.studentId);
      }
      if (params.type === 'violation') {
        list = list.filter((r) => Number(r.points) < 0);
      } else if (params.type === 'bonus') {
        list = list.filter((r) => Number(r.points) > 0);
      }
      if (params.team && params.team !== 'all') {
        list = list.filter((r) => r.team === params.team);
      }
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
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const studentIds = Array.isArray(data?.studentIds) ? data.studentIds : [];
      const rule = cls.rules.find((r) => r.id === data?.ruleId);
      if (!studentIds.length) throw new Error('Vui lòng chọn ít nhất một học sinh.');
      if (!rule) throw new Error('Không tìm thấy lỗi/điểm cộng đã chọn.');
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(data?.date || ''))
        ? String(data.date)
        : new Date().toISOString().slice(0, 10);
      const note = String(data?.note || '').trim().slice(0, 500);
      const nowIso = new Date().toISOString();
      const created = [];
      for (const sid of studentIds) {
        const st = cls.students.find((s) => s.id === sid);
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
          createdAt: nowIso,
          isDemo: false,
        };
        cls.records.push(rec);
        created.push(rec);
      }
      cls.hasDemoData = false;
      writeGuestRoot(root);
      return { ok: true, records: created, undoIds: created.map((r) => r.id) };
    },

    async parseQuickInput(classId, text) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      return parseQuickCommand(text, cls.students, cls.rules);
    },

    async updateRecord(classId, id, data) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const idx = cls.records.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error('Không tìm thấy bản ghi.');
      const cur = cls.records[idx];
      let nextRule = cur;
      if (data.ruleId && data.ruleId !== cur.ruleId) {
        const found = cls.rules.find((r) => r.id === data.ruleId);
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
        points: data.points !== undefined ? Number(data.points) : nextRule.points,
        note: data.note !== undefined ? String(data.note).trim().slice(0, 500) : cur.note,
        date: data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : cur.date,
      };
      cls.records[idx] = next;
      writeGuestRoot(root);
      return { record: next };
    },

    async deleteRecord(classId, id) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      cls.records = cls.records.filter((r) => r.id !== id);
      writeGuestRoot(root);
      return { ok: true };
    },

    async bulkDeleteRecords(classId, ids = []) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const idSet = new Set(ids);
      const before = cls.records.length;
      cls.records = cls.records.filter((r) => !idSet.has(r.id));
      writeGuestRoot(root);
      return { ok: true, deletedCount: before - cls.records.length };
    },

    async undoBatchRecords(classId, ids = []) {
      return this.bulkDeleteRecords(classId, ids);
    },

    // Smart import commit
    async smartCommitImport(classId, payload = {}) {
      const root = readGuestRoot();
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
        targetClass = {
          id: createId('cls'),
          settings: {
            ...DEFAULT_SETTINGS,
            className: String(newClassName).trim(),
            teacherName: String(teacherName || '').trim(),
          },
          hasDemoData: false,
          students: [],
          rules: createDefaultRules(),
          records: [],
          createdAt: new Date().toISOString(),
        };
        root.classes.push(targetClass);
        root.activeClassId = targetClass.id;
        createdClass = targetClass;
      } else {
        targetClass = resolveClass(root, classId);
      }

      if (docType === 'students') {
        let added = 0;
        let updated = 0;
        let skipped = 0;
        const teams = ['Tổ 1', 'Tổ 2', 'Tổ 3', 'Tổ 4'];

        students.forEach((row, idx) => {
          const fullName = String(row?.fullName || '').trim();
          if (!fullName) {
            skipped += 1;
            return;
          }
          const studentCode = String(row?.studentCode || '').trim();
          const username = String(row?.username || '').trim();
          const hasPassword = Boolean(row?.hasPassword || row?.password);
          const team = row?.team
            ? normalizeTeamName(row.team)
            : teamMode === 'distribute'
            ? teams[idx % 4]
            : 'Tổ 1';
          const gender = String(row?.gender || '').trim();
          const note = String(row?.note || '').trim();

          const existingIdx = targetClass.students.findIndex((s) => {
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
              const cur = targetClass.students[existingIdx];
              targetClass.students[existingIdx] = {
                ...cur,
                studentCode: studentCode || cur.studentCode,
                fullName,
                username: username || cur.username || '',
                hasPassword: Boolean(hasPassword || cur.hasPassword),
                team: row?.team ? team : cur.team,
                gender: gender || cur.gender,
                note: note !== '' ? note : cur.note,
              };
              updated += 1;
            } else {
              skipped += 1;
            }
            return;
          }

          targetClass.students.push({
            id: createId('hs'),
            studentCode: studentCode || generateNextStudentCode(targetClass.students),
            fullName,
            username,
            hasPassword,
            team,
            gender,
            note,
          });
          added += 1;
        });

        targetClass.hasDemoData = false;
        writeGuestRoot(root);
        return {
          ok: true,
          docType: 'students',
          targetClassId: targetClass.id,
          targetClassName: targetClass.settings.className,
          createdNewClass: Boolean(createdClass),
          added,
          updated,
          skipped,
        };
      }

      const existingSig = new Set(
        targetClass.records.map(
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

      for (const row of violations) {
        const studentName = String(row?.studentName || '').trim();
        const ruleName = String(row?.ruleName || '').trim();
        const points =
          scoreColumn === 'td'
            ? Number(row?.pointsTD ?? row?.pointsHK ?? -1)
            : Number(row?.pointsHK ?? row?.pointsTD ?? -1);
        const date = /^\d{4}-\d{2}-\d{2}$/.test(String(row?.date || ''))
          ? String(row.date)
          : new Date().toISOString().slice(0, 10);
        const note = String(row?.note || '').trim().slice(0, 300);

        if (!studentName || !ruleName || !Number.isFinite(points)) continue;

        const sig = `${normalizeVietnamese(studentName)}|${date}|${normalizeVietnamese(ruleName)}|${points}`;
        if (duplicateMode === 'skip' && existingSig.has(sig)) {
          skippedDuplicates += 1;
          continue;
        }

        let student = targetClass.students.find(
          (s) => normalizeVietnamese(s.fullName) === normalizeVietnamese(studentName)
        );
        if (!student) {
          if (!autoCreateStudents) {
            skippedDuplicates += 1;
            continue;
          }
          student = {
            id: createId('hs'),
            studentCode: generateNextStudentCode(targetClass.students),
            fullName: studentName,
            username: '',
            hasPassword: false,
            team: teams[targetClass.students.length % 4],
            gender: '',
            note: '',
          };
          targetClass.students.push(student);
          createdStudents += 1;
        }

        let rule = targetClass.rules.find(
          (r) =>
            normalizeVietnamese(r.name) === normalizeVietnamese(ruleName) &&
            Math.sign(Number(r.points)) === Math.sign(points)
        );
        if (!rule) {
          rule = {
            id: createId('rl'),
            name: ruleName,
            points: Math.round((points || -1) * 100) / 100 || -1,
            category: inferRuleCategory(ruleName, points),
          };
          targetClass.rules.push(rule);
          createdRules += 1;
        }

        targetClass.records.push({
          id: createId('rc'),
          studentId: student.id,
          studentName: student.fullName,
          team: student.team,
          ruleId: rule.id,
          ruleName: rule.name,
          category: rule.category,
          points: Math.round(points * 100) / 100,
          note,
          date,
          createdAt: nowIso,
          isDemo: false,
        });
        existingSig.add(sig);
        addedRecords += 1;
      }

      targetClass.hasDemoData = false;
      writeGuestRoot(root);
      return {
        ok: true,
        docType: 'violations',
        targetClassId: targetClass.id,
        targetClassName: targetClass.settings.className,
        createdNewClass: Boolean(createdClass),
        addedRecords,
        skippedDuplicates,
        createdStudents,
        createdRules,
      };
    },

    // Stats & Zalo
    async getStats(classId, period = 'week') {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const stats = computeStats(cls.students, cls.records, cls.rules, cls.settings, period);
      return { ...stats, settings: cls.settings, hasDemoData: cls.hasDemoData };
    },

    async getZaloSummary(classId, period = 'week') {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const stats = computeStats(cls.students, cls.records, cls.rules, cls.settings, period);
      return {
        message: buildZaloSummary({
          settings: cls.settings,
          stats,
          periodLabel: PERIOD_LABELS[period] || 'tuần này',
        }),
      };
    },

    // Demo
    async clearDemoData(classId) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      cls.students = [];
      cls.records = [];
      cls.hasDemoData = false;
      writeGuestRoot(root);
      return { ok: true, message: 'Đã xóa dữ liệu mẫu. Bạn có thể bắt đầu nhập lớp thật.' };
    },

    async restoreDemoData(classId) {
      const root = readGuestRoot();
      const cls = resolveClass(root, classId);
      const demo = createDemoClass();
      cls.students = demo.students;
      cls.rules = demo.rules;
      cls.records = demo.records;
      cls.settings = { ...cls.settings, ...demo.settings };
      cls.hasDemoData = true;
      writeGuestRoot(root);
      return { ok: true, message: 'Đã khôi phục dữ liệu mẫu 15 học sinh.' };
    },
  };
}
