export const TEAM_OPTIONS = ['Tổ 1', 'Tổ 2', 'Tổ 3', 'Tổ 4'];

export const CATEGORY_OPTIONS = [
  'Chuyên cần',
  'Học tập',
  'Nề nếp',
  'Đồng phục',
  'Khen thưởng',
];

export const PERIOD_OPTIONS = [
  { value: 'week', label: 'Tuần này' },
  { value: 'month', label: 'Tháng này' },
  { value: 'semester', label: 'Học kỳ' },
  { value: 'all', label: 'Tất cả' },
];

export function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateVN(isoDate) {
  if (!isoDate) return '';
  const clean = String(isoDate).slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatTimeVN(isoTimestamp) {
  if (!isoTimestamp) return '';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export function formatSignedPoints(pts) {
  const n = Number(pts) || 0;
  return n > 0 ? `+${n}đ` : `${n}đ`;
}

export function normalizeText(input) {
  if (input === null || input === undefined) return '';
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse pasted spreadsheet text (from Excel/Google Sheets or plain lines).
 * Supports single column (Full Name) or tab-separated columns (Mã HS, Họ và tên, Tổ, Giới tính, Ghi chú).
 */
export function parsePastedStudents(rawText, defaultTeam = 'Tổ 1') {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows = [];
  for (const line of lines) {
    // Skip accidental header row
    const normLine = normalizeText(line);
    if (normLine.startsWith('stt\t') || normLine.startsWith('ma hs\t') || normLine === 'ho va ten' || normLine === 'ho ten') {
      continue;
    }

    const parts = line.split('\t').map((p) => p.trim());
    if (parts.length === 1) {
      // Remove optional leading list numbering like "1. Nguyễn Văn A" or "1) Nguyễn Văn A"
      const cleanedName = parts[0].replace(/^\d+[\.\)\-]\s*/, '').trim();
      if (cleanedName) {
        rows.push({
          studentCode: '',
          fullName: cleanedName,
          team: defaultTeam,
          gender: '',
          note: '',
        });
      }
      continue;
    }

    // Detect if first column is STT (number only)
    let offset = 0;
    if (/^\d+$/.test(parts[0]) && parts.length >= 2) {
      offset = 1;
    }

    const first = parts[offset] || '';
    const second = parts[offset + 1] || '';
    const third = parts[offset + 2] || '';
    const fourth = parts[offset + 3] || '';
    const fifth = parts[offset + 4] || '';

    // Heuristic: if first column looks like a student code (no spaces, has digits)
    const looksLikeCode = /^[A-Za-z0-9_-]{3,12}$/.test(first) && /\d/.test(first) && second.length > 0;
    if (looksLikeCode) {
      rows.push({
        studentCode: first,
        fullName: second,
        team: normalizeTeam(third || defaultTeam),
        gender: fourth,
        note: fifth,
      });
    } else if (first) {
      rows.push({
        studentCode: '',
        fullName: first,
        team: normalizeTeam(second || defaultTeam),
        gender: third,
        note: fourth,
      });
    }
  }
  return rows;
}

function normalizeTeam(val) {
  const s = String(val || '').trim();
  if (!s) return 'Tổ 1';
  if (/^\d+$/.test(s)) return `Tổ ${s}`;
  const m = normalizeText(s).match(/^to\s*(\d+)$/);
  if (m) return `Tổ ${m[1]}`;
  return s;
}

export async function downloadFileFromUrl(url, fallbackName) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Không thể tải tệp từ máy chủ.');
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objUrl;
  link.download = fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
}
