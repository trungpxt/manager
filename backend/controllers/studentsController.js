import * as XLSX from 'xlsx';
import { readDB, writeDB, createId } from '../data/store.js';
import {
  computeStudentScores,
  filterRecordsByPeriod,
  matchesStudentQuery,
  normalizeVietnamese,
  normalizeTeamName,
  mapExcelHeaders,
} from '../utils/logic.js';

function sanitizeStudent(student) {
  if (!student) return student;
  const { passwordHash, password, ...rest } = student;
  return {
    ...rest,
    hasPassword: Boolean(student.hasPassword || passwordHash || password),
  };
}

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

export function listStudents(req, res) {
  const db = readDB(req);
  const { q = '', team = '', status = '', period = 'week' } = req.query;
  const periodRecords = filterRecordsByPeriod(db.records, String(period));
  let scored = computeStudentScores(db.students.map(sanitizeStudent), periodRecords, db.settings);

  if (q) {
    scored = scored.filter((s) => matchesStudentQuery(s, String(q)));
  }
  if (team && team !== 'all') {
    const normTeam = normalizeVietnamese(team);
    scored = scored.filter((s) => normalizeVietnamese(s.team) === normTeam);
  }
  if (status && status !== 'all') {
    scored = scored.filter((s) => s.statusCode === String(status));
  }

  // Sort by team then given name
  scored.sort((a, b) => {
    const teamCmp = String(a.team || '').localeCompare(String(b.team || ''), 'vi');
    if (teamCmp !== 0) return teamCmp;
    const aParts = String(a.fullName || '').trim().split(/\s+/);
    const bParts = String(b.fullName || '').trim().split(/\s+/);
    const aGiven = aParts[aParts.length - 1] || '';
    const bGiven = bParts[bParts.length - 1] || '';
    return aGiven.localeCompare(bGiven, 'vi') || a.fullName.localeCompare(b.fullName, 'vi');
  });

  res.json({
    students: scored,
    total: db.students.length,
    settings: db.settings,
    hasDemoData: db.hasDemoData,
  });
}

export function createStudent(req, res) {
  const db = readDB(req);
  const fullName = String(req.body?.fullName || '').trim();
  if (!fullName) {
    return res.status(400).json({ error: 'Họ và tên học sinh không được để trống.' });
  }
  const studentCode = String(req.body?.studentCode || '').trim() || generateNextCode(db.students);
  const team = normalizeTeamName(req.body?.team || 'Tổ 1');
  const gender = String(req.body?.gender || '').trim();
  const note = String(req.body?.note || '').trim();
  const username = String(req.body?.username || '').trim();

  const dupCode = db.students.some(
    (s) => s.studentCode && normalizeVietnamese(s.studentCode) === normalizeVietnamese(studentCode)
  );
  if (dupCode) {
    return res.status(409).json({ error: `Mã học sinh "${studentCode}" đã tồn tại.` });
  }

  const newStudent = {
    id: createId('hs'),
    studentCode,
    fullName,
    username,
    hasPassword: false,
    team,
    gender,
    note,
  };
  db.students.push(newStudent);
  writeDB(db);
  res.status(201).json({ student: sanitizeStudent(newStudent) });
}

export function updateStudent(req, res) {
  const db = readDB(req);
  const { id } = req.params;
  const idx = db.students.findIndex((s) => s.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  }

  const existing = db.students[idx];
  const fullName = req.body?.fullName !== undefined ? String(req.body.fullName).trim() : existing.fullName;
  if (!fullName) {
    return res.status(400).json({ error: 'Họ và tên học sinh không được để trống.' });
  }
  const studentCode =
    req.body?.studentCode !== undefined ? String(req.body.studentCode).trim() : existing.studentCode;
  const team = req.body?.team !== undefined ? normalizeTeamName(req.body.team) : existing.team;
  const gender = req.body?.gender !== undefined ? String(req.body.gender).trim() : existing.gender;
  const note = req.body?.note !== undefined ? String(req.body.note).trim() : existing.note;
  const username = req.body?.username !== undefined ? String(req.body.username).trim() : existing.username || '';

  if (studentCode) {
    const dupCode = db.students.some(
      (s) =>
        s.id !== id &&
        s.studentCode &&
        normalizeVietnamese(s.studentCode) === normalizeVietnamese(studentCode)
    );
    if (dupCode) {
      return res.status(409).json({ error: `Mã học sinh "${studentCode}" đã được dùng cho học sinh khác.` });
    }
  }

  const updated = { ...existing, studentCode, fullName, username, team, gender, note };
  db.students[idx] = updated;

  // Keep record snapshots in sync for display consistency
  for (const r of db.records) {
    if (r.studentId === id) {
      r.studentName = updated.fullName;
      r.team = updated.team;
    }
  }

  writeDB(db);
  res.json({ student: sanitizeStudent(updated) });
}

export function deleteStudent(req, res) {
  const db = readDB(req);
  const { id } = req.params;
  const idx = db.students.findIndex((s) => s.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  }

  const [removed] = db.students.splice(idx, 1);
  db.records = db.records.filter((r) => r.studentId !== id);
  writeDB(db);
  res.json({ deleted: sanitizeStudent(removed) });
}

export function bulkDeleteStudents(req, res) {
  const db = readDB(req);
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  if (rawIds.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất một học sinh để xóa.' });
  }
  const idSet = new Set(rawIds);
  const beforeStudents = db.students.length;
  const beforeRecords = db.records.length;

  db.students = db.students.filter((s) => !idSet.has(s.id));
  db.records = db.records.filter((r) => !idSet.has(r.studentId));

  const deletedCount = beforeStudents - db.students.length;
  const deletedRecordsCount = beforeRecords - db.records.length;

  writeDB(db);
  res.json({
    ok: true,
    deletedCount,
    deletedRecordsCount,
    total: db.students.length,
  });
}

export function bulkUpdateTeam(req, res) {
  const db = readDB(req);
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  const team = normalizeTeamName(req.body?.team || 'Tổ 1');
  if (rawIds.length === 0) {
    return res.status(400).json({ error: 'Vui lòng chọn ít nhất một học sinh.' });
  }
  const idSet = new Set(rawIds);
  let updatedCount = 0;

  for (const s of db.students) {
    if (idSet.has(s.id)) {
      s.team = team;
      updatedCount += 1;
    }
  }
  for (const r of db.records) {
    if (idSet.has(r.studentId)) {
      r.team = team;
    }
  }

  writeDB(db);
  res.json({ ok: true, updatedCount, team });
}

/**
 * Parse uploaded Excel/CSV buffer with flexible Vietnamese header matching and duplicate analysis.
 */
export function previewExcelUpload(req, res) {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Chưa chọn tệp Excel hoặc CSV.' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return res.status(400).json({ error: 'Tệp Excel không có trang dữ liệu nào.' });
    }

    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return res.status(400).json({ error: 'Tệp Excel trống hoặc không có dòng dữ liệu hợp lệ.' });
    }

    const db = readDB(req);
    const existingCodes = new Set(
      db.students.map((s) => normalizeVietnamese(s.studentCode)).filter(Boolean)
    );
    const existingNames = new Set(
      db.students.map((s) => normalizeVietnamese(s.fullName)).filter(Boolean)
    );

    const preview = [];
    const seenBatchCodes = new Set();
    const seenBatchNames = new Set();

    rawRows.forEach((rawRow, i) => {
      const mapped = mapExcelHeaders(rawRow);
      if (!mapped.fullName) {
        return; // skip blank lines silently
      }
      const normCode = normalizeVietnamese(mapped.studentCode);
      const normName = normalizeVietnamese(mapped.fullName);
      const dupReasons = [];
      if (normCode && (existingCodes.has(normCode) || seenBatchCodes.has(normCode))) {
        dupReasons.push('Trùng Mã HS');
      }
      if (existingNames.has(normName) || seenBatchNames.has(normName)) {
        dupReasons.push('Trùng họ tên');
      }

      if (normCode) seenBatchCodes.add(normCode);
      seenBatchNames.add(normName);

      preview.push({
        rowIndex: i + 2,
        ...mapped,
        isDuplicate: dupReasons.length > 0,
        duplicateReason: dupReasons.join(', '),
      });
    });

    if (preview.length === 0) {
      return res.status(400).json({
        error: 'Không tìm thấy cột "Họ và tên" hoặc tất cả các dòng đều trống. Hãy dùng file mẫu để kiểm tra định dạng.',
      });
    }

    const duplicateCount = preview.filter((p) => p.isDuplicate).length;
    res.json({
      fileName: req.file.originalname,
      sheetName: firstSheetName,
      rows: preview,
      validCount: preview.length,
      duplicateCount,
    });
  } catch {
    res.status(400).json({
      error: 'Không thể đọc tệp Excel. Vui lòng kiểm tra định dạng (.xlsx, .xls, .csv).',
    });
  }
}

/**
 * Commit bulk students from Excel preview or quick paste.
 * mode: 'skip' | 'overwrite'
 */
export function bulkImportStudents(req, res) {
  const db = readDB(req);
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const mode = req.body?.mode === 'overwrite' ? 'overwrite' : 'skip';

  if (rows.length === 0) {
    return res.status(400).json({ error: 'Không có dữ liệu học sinh để nhập.' });
  }
  if (rows.length > 500) {
    return res.status(400).json({ error: 'Mỗi lần nhập tối đa 500 học sinh.' });
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of rows) {
    const fullName = String(row?.fullName || '').trim();
    if (!fullName) {
      skipped += 1;
      continue;
    }
    const rawCode = String(row?.studentCode || '').trim();
    const team = normalizeTeamName(row?.team || 'Tổ 1');
    const gender = String(row?.gender || '').trim();
    const note = String(row?.note || '').trim();

    const existingIdx = db.students.findIndex((s) => {
      const codeMatch = rawCode && s.studentCode && normalizeVietnamese(s.studentCode) === normalizeVietnamese(rawCode);
      const nameMatch = normalizeVietnamese(s.fullName) === normalizeVietnamese(fullName);
      return codeMatch || nameMatch;
    });

    if (existingIdx !== -1) {
      if (mode === 'overwrite') {
        const current = db.students[existingIdx];
        db.students[existingIdx] = {
          ...current,
          studentCode: rawCode || current.studentCode,
          fullName,
          team,
          gender: gender || current.gender,
          note: note !== '' ? note : current.note,
        };
        for (const r of db.records) {
          if (r.studentId === current.id) {
            r.studentName = fullName;
            r.team = team;
          }
        }
        updated += 1;
      } else {
        skipped += 1;
      }
      continue;
    }

    db.students.push({
      id: createId('hs'),
      studentCode: rawCode || generateNextCode(db.students),
      fullName,
      username: '',
      hasPassword: false,
      team,
      gender,
      note,
    });
    added += 1;
  }

  db.hasDemoData = false;
  writeDB(db);
  res.json({ added, updated, skipped, total: db.students.length });
}
