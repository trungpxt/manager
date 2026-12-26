import path from 'path';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { getDocumentProxy } from 'unpdf';
import { normalizeVietnamese, normalizeTeamName, formatDateISO } from './logic.js';
import { extractTableWithGemini, extractTextTableWithGemini } from './gemini.js';

/**
 * Convert Vietnamese dd/MM/yyyy or Excel serial number to YYYY-MM-DD.
 */
export function parseFlexibleDate(val) {
  if (!val && val !== 0) return formatDateISO(new Date());
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const utcMs = utcDays * 86400 * 1000;
    return formatDateISO(new Date(utcMs));
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dm = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (dm) {
    const day = String(dm[1]).padStart(2, '0');
    const month = String(dm[2]).padStart(2, '0');
    const year = dm[3];
    return `${year}-${month}-${day}`;
  }
  const isoMatch = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[0];
  return formatDateISO(new Date());
}

/**
 * Guess a concise Vietnamese rule category from rule text.
 */
export function inferRuleCategory(ruleName, points = -1) {
  if (Number(points) > 0) return 'Khen thưởng';
  const n = normalizeVietnamese(ruleName);
  if (/(di tre|nghi hoc|vang|bo tiet|diem danh|chuyen can)/.test(n)) return 'Chuyên cần';
  if (/(bai tap|thuoc bai|vo|sach|kiem tra|quay cop|gian lan|hoc tap)/.test(n)) return 'Học tập';
  if (/(dong phuc|phu hieu|khan quang|ao|dep|toc|trang phuc)/.test(n)) return 'Đồng phục';
  return 'Nề nếp';
}

/**
 * Clean joined PDF/table cell text.
 */
function joinCellFragments(fragments) {
  return fragments
    .map((f) => f.str)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Coordinate-aware deterministic parser for VietSchool / Vietnamese school report PDFs.
 * Reads column header X-boundaries from page 1 and groups wrapped multi-line rows by STT anchors.
 */
export async function parsePdfBuffer(buffer, fileName = '') {
  const uint8 = new Uint8Array(buffer);
  const pdf = await getDocumentProxy(uint8);
  let totalTextLen = 0;

  // Detect column layout from page 1
  const allRows = [];
  let colBounds = null;
  let detectedClass = '';
  let detectedTeacher = '';

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items = content.items
      .filter((it) => typeof it.str === 'string' && it.str.trim() !== '')
      .map((it) => ({
        str: it.str.trim(),
        x: it.transform[4],
        y: it.transform[5],
        w: it.width || 0,
      }));
    totalTextLen += items.reduce((s, it) => s + it.str.length, 0);

    // Find column headers on first page that contains them
    if (!colBounds) {
      const findX = (predicate) => {
        const found = items.find((it) => predicate(normalizeVietnamese(it.str)));
        return found ? found.x : null;
      };
      const xStt = findX((t) => t === 'stt' || t === 'st');
      const xName = findX((t) => t.includes('ho ten') || t.includes('ho va ten'));
      const xClass = findX((t) => t === 'lop');
      const xTeacher = findX((t) => t.includes('chu nhiem'));
      const xRule = findX((t) => t.includes('vi pham') || t.includes('khen thuong'));
      const xDate = findX((t) => t === 'ngay');
      const xHk = findX((t) => t === 'hk');
      const xTd = findX((t) => t === 'td');
      const xNote = findX((t) => t.includes('ghi chu'));

      if (xName !== null && xRule !== null && xDate !== null) {
        // Build left-edge boundaries using observed column positions
        const cStt = xStt ?? 20;
        const cName = xName - 22;
        const cClass = xClass !== null ? xClass - 12 : cName + 68;
        const cTeacher = xTeacher !== null ? xTeacher - 10 : cClass + 36;
        const cRule = Math.min(xRule - 48, 206);
        const cDate = xDate - 16;
        const cHk = xHk !== null ? xHk - 10 : cDate + 52;
        const cTd = xTd !== null ? xTd - 10 : cHk + 32;
        const cNote = xNote !== null ? xNote - 16 : cTd + 30;

        colBounds = {
          headerY: items.find((it) => normalizeVietnamese(it.str).includes('ho ten'))?.y ?? 780,
          sttEnd: Math.max(cStt + 12, Math.min(cName, 40)),
          nameEnd: cClass,
          classEnd: cTeacher,
          teacherEnd: cRule,
          ruleEnd: cDate,
          dateEnd: cHk,
          hkEnd: cTd,
          tdEnd: cNote,
        };
      }
    }

    if (!colBounds) continue;

    // Detect header Y on this specific page (repeats higher on pages 2+)
    const pageHeaderItem = items.find((it) => normalizeVietnamese(it.str).includes('ho ten'));
    const pageHeaderY = pageHeaderItem ? pageHeaderItem.y : null;

    // Filter out page headers, footers ("@VietSchool", "Trang X", "Tổng:")
    const bodyItems = items.filter((it) => {
      if (pageHeaderY !== null && it.y > pageHeaderY - 8) return false;
      const n = normalizeVietnamese(it.str);
      if (n.includes('@vietschool') || /^trang\s*\d+$/.test(n)) return false;
      if (n === 'tong:' || n === 'tong') return false;
      if (n.includes(', ngay') && n.includes('thang') && n.includes('nam')) return false;
      return true;
    });

    // Detect STT anchors (pure integers strictly in STT column x < sttEnd)
    const anchors = bodyItems
      .filter((it) => it.x < colBounds.sttEnd && /^\d{1,4}$/.test(it.str))
      .sort((a, b) => b.y - a.y);

    if (anchors.length === 0) continue;

    // Compute vertical band [yBottom, yTop] for each anchor row using midpoints between adjacent anchors
    for (let i = 0; i < anchors.length; i++) {
      const currY = anchors[i].y;
      const prevY = i > 0 ? anchors[i - 1].y : currY + 35;
      const nextY = i < anchors.length - 1 ? anchors[i + 1].y : -9999;

      // Top boundary stops halfway to previous row (or at page top)
      const yTop = i === 0 ? currY + 26 : (prevY + currY) / 2;
      // Bottom boundary stops halfway to next row; for the last row cap near currY - 30
      const yBottom = i === anchors.length - 1 ? currY - 26 : (currY + nextY) / 2;

      const rowItems = bodyItems
        .filter((it) => it.y <= yTop && it.y > yBottom)
        .sort((a, b) => b.y - a.y || a.x - b.x);

      const cols = {
        name: [],
        cls: [],
        teacher: [],
        rule: [],
        date: [],
        hk: [],
        td: [],
        note: [],
      };

      for (const it of rowItems) {
        if (it.x < colBounds.sttEnd) continue;
        if (it.x < colBounds.nameEnd) cols.name.push(it);
        else if (it.x < colBounds.classEnd) cols.cls.push(it);
        else if (it.x < colBounds.teacherEnd) cols.teacher.push(it);
        else if (it.x < colBounds.ruleEnd) cols.rule.push(it);
        else if (it.x < colBounds.dateEnd) cols.date.push(it);
        else if (it.x < colBounds.hkEnd) cols.hk.push(it);
        else if (it.x < colBounds.tdEnd) cols.td.push(it);
        else cols.note.push(it);
      }

      const studentName = joinCellFragments(cols.name);
      const className = joinCellFragments(cols.cls);
      const teacherName = joinCellFragments(cols.teacher);
      const ruleName = joinCellFragments(cols.rule);
      const dateRaw = joinCellFragments(cols.date);
      const hkRaw = joinCellFragments(cols.hk).replace(/,/g, '.');
      const tdRaw = joinCellFragments(cols.td).replace(/,/g, '.');
      const note = joinCellFragments(cols.note);

      // Guard against footer total rows
      const pointsHK = Number.parseFloat(hkRaw);
      const pointsTD = Number.parseFloat(tdRaw);
      if (!studentName || !ruleName || !Number.isFinite(pointsHK)) continue;
      if (Math.abs(pointsHK) > 50) continue; // skip summary total like -336.00

      if (!detectedClass && className) detectedClass = className;
      if (!detectedTeacher && teacherName) detectedTeacher = teacherName;

      allRows.push({
        stt: Number(anchors[i].str),
        studentName,
        className: className || detectedClass,
        teacherName: teacherName || detectedTeacher,
        ruleName,
        date: parseFlexibleDate(dateRaw),
        dateRaw,
        pointsHK,
        pointsTD: Number.isFinite(pointsTD) ? pointsTD : pointsHK,
        note,
      });
    }
  }

  // If deterministic table parsing succeeded, return immediately!
  if (allRows.length > 0) {
    return {
      source: 'pdf-parser',
      docType: 'violations',
      fileName,
      className: detectedClass,
      teacherName: detectedTeacher,
      violations: allRows,
      students: [],
    };
  }

  // Fallback for scanned PDFs / custom PDF layouts via server-side Gemini multimodal
  if (totalTextLen < 120 || allRows.length === 0) {
    const aiResult = await extractTableWithGemini({
      buffer,
      mimeType: 'application/pdf',
      fileName,
    });
    return normalizeGeminiResult(aiResult, fileName, 'pdf-gemini');
  }

  throw new Error('Không tìm thấy bảng vi phạm hợp lệ trong tệp PDF.');
}

/**
 * Parse Excel/CSV file and auto-detect whether it contains a student roster
 * (e.g. Họ và tên | Tên đăng nhập | Mật khẩu | Lớp) OR a violation report table.
 */
export function parseExcelBuffer(buffer, fileName = '') {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Tệp Excel không có trang dữ liệu nào.');
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new Error('Tệp Excel trống hoặc không có dòng dữ liệu hợp lệ.');
  }

  const sampleKeys = Object.keys(rawRows[0] || {}).map((k) =>
    normalizeVietnamese(k).replace(/[^a-z0-9\s]/g, '')
  );

  const isViolationSheet = sampleKeys.some((k) =>
    ['vi pham', 'vi pham khen thuong', 'diem hk', 'diem td', 'loi', 'thanh tich', 'noi dung vi pham'].some(
      (kw) => k.includes(kw)
    )
  );

  if (isViolationSheet) {
    let detectedClass = '';
    let detectedTeacher = '';
    const violations = [];

    for (const row of rawRows) {
      let studentName = '';
      let className = '';
      let teacherName = '';
      let ruleName = '';
      let dateRaw = '';
      let pointsHK = NaN;
      let pointsTD = NaN;
      let note = '';

      for (const [rawKey, rawVal] of Object.entries(row)) {
        const key = normalizeVietnamese(rawKey).replace(/[^a-z0-9\s]/g, '');
        const val = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
        if (!key) continue;

        if (key.includes('ho va ten') || key.includes('ho ten') || key === 'ten hoc sinh' || key === 'ten') {
          studentName = val;
        } else if (key === 'lop' || key === 'class') {
          className = val;
        } else if (key.includes('chu nhiem') || key.includes('giao vien')) {
          teacherName = val;
        } else if (
          key.includes('vi pham') ||
          key.includes('khen thuong') ||
          key.includes('noi dung') ||
          key === 'loi'
        ) {
          ruleName = val;
        } else if (key.includes('ngay') || key === 'date') {
          dateRaw = rawVal;
        } else if (key.includes('diem hk') || key === 'diem') {
          pointsHK = Number.parseFloat(String(val).replace(/,/g, '.'));
        } else if (key.includes('diem td')) {
          pointsTD = Number.parseFloat(String(val).replace(/,/g, '.'));
        } else if (key.includes('ghi chu') || key.includes('note')) {
          note = val;
        }
      }

      if (!studentName || !ruleName) continue;
      if (normalizeVietnamese(studentName).includes('tong')) continue;
      if (!Number.isFinite(pointsHK) && Number.isFinite(pointsTD)) pointsHK = pointsTD;
      if (!Number.isFinite(pointsHK)) pointsHK = -1;
      if (!Number.isFinite(pointsTD)) pointsTD = pointsHK;

      if (!detectedClass && className) detectedClass = className;
      if (!detectedTeacher && teacherName) detectedTeacher = teacherName;

      violations.push({
        studentName,
        className: className || detectedClass,
        teacherName: teacherName || detectedTeacher,
        ruleName,
        date: parseFlexibleDate(dateRaw),
        pointsHK,
        pointsTD,
        note,
      });
    }

    if (violations.length === 0) {
      throw new Error('Không đọc được dòng vi phạm/khen thưởng hợp lệ nào từ tệp Excel.');
    }

    return {
      source: 'excel-parser',
      docType: 'violations',
      fileName,
      className: detectedClass,
      teacherName: detectedTeacher,
      violations,
      students: [],
    };
  }

  // Otherwise treat as student roster (matching DanhSach_12A30.xlsx AND our template)
  let detectedClass = '';
  const students = [];

  for (const row of rawRows) {
    let studentCode = '';
    let fullName = '';
    let username = '';
    let password = '';
    let className = '';
    let team = '';
    let gender = '';
    let note = '';

    for (const [rawKey, rawVal] of Object.entries(row)) {
      const key = normalizeVietnamese(rawKey).replace(/[^a-z0-9\s]/g, '');
      const val = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
      if (!key) continue;

      if (['ma hs', 'mahs', 'ma hoc sinh', 'code', 'id', 'mssv', 'mhs'].includes(key)) {
        studentCode = val;
      } else if (['ho va ten', 'ho ten', 'ten hoc sinh', 'ten hs', 'hoten', 'full name', 'name'].includes(key)) {
        fullName = val;
      } else if (['ten dang nhap', 'username', 'tai khoan', 'user', 'email'].includes(key)) {
        username = val;
      } else if (['mat khau', 'password', 'pass', 'mk'].includes(key)) {
        password = val;
      } else if (['lop', 'class', 'ten lop'].includes(key)) {
        className = val;
      } else if (['to', 'nhom', 'team', 'group'].includes(key)) {
        team = val ? normalizeTeamName(val) : '';
      } else if (['gioi tinh', 'gioitinh', 'gender', 'phai', 'sex'].includes(key)) {
        gender = val;
      } else if (['ghi chu', 'ghichu', 'note', 'notes', 'mo ta'].includes(key)) {
        note = val;
      }
    }

    if (!fullName) continue;
    if (!detectedClass && className) detectedClass = className;

    students.push({
      studentCode,
      fullName,
      username,
      password,
      className: className || detectedClass,
      team,
      gender,
      note,
    });
  }

  if (students.length === 0) {
    throw new Error('Không tìm thấy cột "Họ và tên" hoặc tất cả các dòng đều trống.');
  }

  return {
    source: 'excel-parser',
    docType: 'students',
    fileName,
    className: detectedClass,
    teacherName: '',
    students,
    violations: [],
  };
}

/**
 * Parse Word (.docx) files via mammoth HTML table extraction, falling back to Gemini if needed.
 */
export async function parseWordBuffer(buffer, fileName = '') {
  const htmlResult = await mammoth.convertToHtml({ buffer });
  const html = htmlResult.value || '';

  // Extract rows from HTML <tr> tags
  const trMatches = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const tableRows = trMatches.map((tr) => {
    const cells = tr.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || [];
    return cells.map((cell) =>
      cell
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim()
    );
  });

  if (tableRows.length >= 2) {
    const headerRow = tableRows[0].map((c) => normalizeVietnamese(c).replace(/[^a-z0-9\s]/g, ''));
    const dataRows = tableRows.slice(1).map((row) => {
      const obj = {};
      headerRow.forEach((h, i) => {
        obj[tableRows[0][i] || `col${i}`] = row[i] || '';
      });
      return obj;
    });

    const isViolation = headerRow.some((k) =>
      ['vi pham', 'khen thuong', 'diem hk', 'diem td', 'loi'].some((kw) => k.includes(kw))
    );
    const isStudent = headerRow.some((k) =>
      ['ho ten', 'ho va ten', 'ten dang nhap', 'ma hs'].some((kw) => k.includes(kw))
    );

    if (isViolation || isStudent) {
      // Reuse Excel parser on synthesized sheet!
      const ws = XLSX.utils.json_to_sheet(dataRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
      const fakeBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      const parsed = parseExcelBuffer(fakeBuf, fileName);
      return { ...parsed, source: 'word-table-parser' };
    }
  }

  // Fallback to Gemini text extraction for irregular Word documents
  const rawResult = await mammoth.extractRawText({ buffer });
  if (!rawResult.value || !rawResult.value.trim()) {
    throw new Error('Tệp Word trống hoặc không có nội dung đọc được.');
  }
  const aiResult = await extractTextTableWithGemini(rawResult.value, fileName);
  return normalizeGeminiResult(aiResult, fileName, 'word-gemini');
}

function normalizeGeminiResult(aiResult, fileName, source) {
  const docType = aiResult?.docType === 'students' ? 'students' : 'violations';
  const students = Array.isArray(aiResult?.students)
    ? aiResult.students
        .filter((s) => s?.fullName?.trim())
        .map((s) => ({
          studentCode: String(s.studentCode || '').trim(),
          fullName: String(s.fullName || '').trim(),
          username: String(s.username || '').trim(),
          password: String(s.password || '').trim(),
          className: String(s.className || aiResult.className || '').trim(),
          team: s.team ? normalizeTeamName(s.team) : '',
          gender: String(s.gender || '').trim(),
          note: String(s.note || '').trim(),
        }))
    : [];

  const violations = Array.isArray(aiResult?.violations)
    ? aiResult.violations
        .filter((v) => v?.studentName?.trim() && v?.ruleName?.trim())
        .map((v) => ({
          studentName: String(v.studentName || '').trim(),
          className: String(v.className || aiResult.className || '').trim(),
          teacherName: String(v.teacherName || aiResult.teacherName || '').trim(),
          ruleName: String(v.ruleName || '').trim(),
          date: parseFlexibleDate(v.date),
          pointsHK: Number.isFinite(Number(v.pointsHK)) ? Number(v.pointsHK) : -1,
          pointsTD: Number.isFinite(Number(v.pointsTD))
            ? Number(v.pointsTD)
            : Number.isFinite(Number(v.pointsHK))
            ? Number(v.pointsHK)
            : -1,
          note: String(v.note || '').trim(),
        }))
    : [];

  return {
    source,
    docType,
    fileName,
    className: String(aiResult?.className || '').trim(),
    teacherName: String(aiResult?.teacherName || '').trim(),
    students,
    violations,
  };
}

/**
 * Unified auto-detecting entry point for PDF, Excel, CSV, Word (.docx), and Images (.png/.jpg/.webp).
 */
export async function parseUploadedDocument(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (ext === '.pdf' || mime === 'application/pdf') {
    return parsePdfBuffer(file.buffer, file.originalname);
  }
  if (['.xlsx', '.xls', '.csv'].includes(ext)) {
    return parseExcelBuffer(file.buffer, file.originalname);
  }
  if (ext === '.docx') {
    return parseWordBuffer(file.buffer, file.originalname);
  }
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext) || mime.startsWith('image/')) {
    const resolvedMime = mime.startsWith('image/')
      ? mime
      : ext === '.png'
      ? 'image/png'
      : ext === '.webp'
      ? 'image/webp'
      : 'image/jpeg';
    const aiResult = await extractTableWithGemini({
      buffer: file.buffer,
      mimeType: resolvedMime,
      fileName: file.originalname,
    });
    return normalizeGeminiResult(aiResult, file.originalname, 'image-gemini');
  }

  throw new Error('Định dạng tệp chưa được hỗ trợ. Vui lòng chọn PDF, Excel (.xlsx/.xls/.csv), Word (.docx) hoặc ảnh (.png/.jpg/.webp).');
}
