import {
  readRootDB,
  writeRootDB,
  createId,
  createDefaultRules,
  getAuthUser,
  resolveActiveClass,
} from '../data/store.js';
import { DEFAULT_SETTINGS, normalizeVietnamese, normalizeTeamName } from '../utils/logic.js';
import { parseUploadedDocument, inferRuleCategory } from '../utils/fileParser.js';
import { hashPassword } from '../utils/auth.js';

function generateNextCode(existingStudents) {
  let maxNum = 0;
  for (const s of existingStudents) {
    const m = String(s.studentCode || '').match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `HS${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Step 1: Parse uploaded PDF / Image / Excel / CSV / Word file, auto-detect document type
 * ("students" vs "violations"), and return full preview + duplicate/unmatched warnings.
 */
export async function smartPreviewImport(req, res) {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Vui lòng chọn tệp PDF, Excel, Word hoặc hình ảnh.' });
    }

    const parsed = await parseUploadedDocument(req.file);
    const root = readRootDB();
    const activeCls = resolveActiveClass(root, req);

    const existingNames = new Set(
      activeCls.students.map((s) => normalizeVietnamese(s.fullName))
    );
    const existingCodes = new Set(
      activeCls.students.map((s) => normalizeVietnamese(s.studentCode)).filter(Boolean)
    );
    const existingUsers = new Set(
      activeCls.students.map((s) => normalizeVietnamese(s.username)).filter(Boolean)
    );

    if (parsed.docType === 'students') {
      const previewStudents = parsed.students.map((s, idx) => {
        const dupReasons = [];
        if (s.studentCode && existingCodes.has(normalizeVietnamese(s.studentCode))) {
          dupReasons.push('Trùng Mã HS');
        }
        if (s.username && existingUsers.has(normalizeVietnamese(s.username))) {
          dupReasons.push('Trùng tên đăng nhập');
        }
        if (existingNames.has(normalizeVietnamese(s.fullName))) {
          dupReasons.push('Trùng họ tên');
        }
        return {
          index: idx + 1,
          ...s,
          hasPassword: Boolean(s.password),
          isDuplicate: dupReasons.length > 0,
          duplicateReason: dupReasons.join(', '),
        };
      });

      return res.json({
        source: parsed.source,
        docType: 'students',
        fileName: parsed.fileName,
        className: parsed.className,
        teacherName: parsed.teacherName,
        validCount: previewStudents.length,
        duplicateCount: previewStudents.filter((s) => s.isDuplicate).length,
        students: previewStudents,
        violations: [],
      });
    }

    // Build duplicate signature set for violations inside active class
    const existingSig = new Set(
      activeCls.records.map(
        (r) =>
          `${normalizeVietnamese(r.studentName)}|${String(r.date || '').slice(0, 10)}|${normalizeVietnamese(
            r.ruleName
          )}|${Number(r.points)}`
      )
    );

    const uniqueNewStudents = new Set();
    const previewViolations = parsed.violations.map((v, idx) => {
      const normName = normalizeVietnamese(v.studentName);
      const matched = existingNames.has(normName);
      if (!matched) uniqueNewStudents.add(v.studentName);

      const sig = `${normName}|${v.date}|${normalizeVietnamese(v.ruleName)}|${Number(v.pointsHK)}`;
      const isDuplicate = existingSig.has(sig);

      return {
        index: idx + 1,
        ...v,
        studentMatched: matched,
        isDuplicate,
      };
    });

    const totalHK =
      Math.round(previewViolations.reduce((s, v) => s + (Number(v.pointsHK) || 0), 0) * 100) / 100;
    const totalTD =
      Math.round(previewViolations.reduce((s, v) => s + (Number(v.pointsTD) || 0), 0) * 100) / 100;

    return res.json({
      source: parsed.source,
      docType: 'violations',
      fileName: parsed.fileName,
      className: parsed.className,
      teacherName: parsed.teacherName,
      validCount: previewViolations.length,
      duplicateCount: previewViolations.filter((v) => v.isDuplicate).length,
      newStudentCount: uniqueNewStudents.size,
      newStudentNames: Array.from(uniqueNewStudents).slice(0, 50),
      totalPointsHK: totalHK,
      totalPointsTD: totalTD,
      students: [],
      violations: previewViolations,
    });
  } catch (err) {
    console.error('Smart import preview error:', err);
    return res.status(400).json({
      error: err.message || 'Không thể đọc tệp này. Vui lòng thử lại với định dạng khác.',
    });
  }
}

/**
 * Step 2: Commit previewed rows (students OR violations) into either the active class
 * or a brand-new class created automatically (e.g. "12A30").
 */
export function smartCommitImport(req, res) {
  const root = readRootDB();
  const user = getAuthUser(root, req);
  const {
    docType,
    targetMode = 'active', // 'active' | 'create_class'
    newClassName = '',
    teacherName = '',
    duplicateMode = 'skip', // 'skip' | 'overwrite'
    teamMode = 'distribute', // 'distribute' | 'single'
    scoreColumn = 'hk', // 'hk' | 'td'
    autoCreateStudents = true,
    students = [],
    violations = [],
  } = req.body || {};

  let targetClass;
  let createdClass = null;

  if (targetMode === 'create_class' && String(newClassName || '').trim()) {
    const cleanName = String(newClassName).trim();
    // Reuse existing accessible class with same name? Better create clearly or switch if exact match
    targetClass = {
      id: createId('cls'),
      ownerId: user ? user.id : null,
      settings: {
        ...DEFAULT_SETTINGS,
        className: cleanName,
        teacherName: String(teacherName || user?.fullName || '').trim(),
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
    targetClass = resolveActiveClass(root, req);
  }

  if (docType === 'students') {
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: 'Không có dữ liệu học sinh để nhập.' });
    }
    if (students.length > 1000) {
      return res.status(400).json({ error: 'Mỗi lần nhập tối đa 1000 học sinh.' });
    }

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
      const rawPassword = String(row?.password || '').trim();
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
            passwordHash: rawPassword ? hashPassword(rawPassword) : cur.passwordHash,
            hasPassword: Boolean(rawPassword || cur.hasPassword),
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
        studentCode: studentCode || generateNextCode(targetClass.students),
        fullName,
        username,
        // Never store imported plaintext passwords!
        passwordHash: rawPassword ? hashPassword(rawPassword) : undefined,
        hasPassword: Boolean(rawPassword),
        team,
        gender,
        note,
      });
      added += 1;
    });

    targetClass.hasDemoData = false;
    writeRootDB(root);
    return res.json({
      ok: true,
      docType: 'students',
      targetClassId: targetClass.id,
      targetClassName: targetClass.settings.className,
      createdNewClass: Boolean(createdClass),
      added,
      updated,
      skipped,
    });
  }

  // Commit violations / rewards
  if (!Array.isArray(violations) || violations.length === 0) {
    return res.status(400).json({ error: 'Không có dòng vi phạm/khen thưởng nào để nhập.' });
  }
  if (violations.length > 2000) {
    return res.status(400).json({ error: 'Mỗi lần nhập tối đa 2000 bản ghi.' });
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

    // Duplicate guard
    const sig = `${normalizeVietnamese(studentName)}|${date}|${normalizeVietnamese(ruleName)}|${points}`;
    if (duplicateMode === 'skip' && existingSig.has(sig)) {
      skippedDuplicates += 1;
      continue;
    }

    // Match or auto-create student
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
        studentCode: generateNextCode(targetClass.students),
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

    // Match or auto-create rule
    let rule = targetClass.rules.find(
      (r) =>
        normalizeVietnamese(r.name) === normalizeVietnamese(ruleName) &&
        Math.sign(Number(r.points)) === Math.sign(points)
    );
    if (!rule) {
      rule = {
        id: createId('rl'),
        name: ruleName,
        points: Math.round(points * 100) / 100,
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
  if (teacherName && !targetClass.settings.teacherName) {
    targetClass.settings.teacherName = String(teacherName).trim();
  }
  writeRootDB(root);

  return res.json({
    ok: true,
    docType: 'violations',
    targetClassId: targetClass.id,
    targetClassName: targetClass.settings.className,
    createdNewClass: Boolean(createdClass),
    addedRecords,
    skippedDuplicates,
    createdStudents,
    createdRules,
  });
}
