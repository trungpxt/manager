import * as XLSX from 'xlsx';
import { readDB } from '../data/store.js';
import {
  computeStudentScores,
  computeStats,
  filterRecordsByPeriod,
  sanitizeSpreadsheetText,
} from '../utils/logic.js';

export function exportTemplate(req, res) {
  const sampleRows = [
    {
      STT: 1,
      'Mã HS': 'HS001',
      'Họ và tên': 'Nguyễn Minh An',
      'Tổ': 'Tổ 1',
      'Giới tính': 'Nam',
      'Ghi chú': 'Tổ trưởng',
    },
    {
      STT: 2,
      'Mã HS': 'HS002',
      'Họ và tên': 'Trần Thị Bảo Bình',
      'Tổ': 'Tổ 2',
      'Giới tính': 'Nữ',
      'Ghi chú': '',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 26 },
    { wch: 10 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Danh sach hoc sinh');

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', 'attachment; filename="mau-danh-sach-hoc-sinh.xlsx"');
  res.send(buffer);
}

export function exportReport(req, res) {
  const db = readDB(req);
  const period = ['week', 'month', 'semester', 'all'].includes(req.query?.period)
    ? String(req.query.period)
    : 'week';

  const periodRecords = filterRecordsByPeriod(db.records, period);
  const scored = computeStudentScores(db.students, periodRecords, db.settings).sort(
    (a, b) => b.totalScore - a.totalScore || a.fullName.localeCompare(b.fullName, 'vi')
  );
  const stats = computeStats(db.students, db.records, db.rules, db.settings, period);

  // Sheet 1: Tổng hợp điểm từng học sinh
  const summaryRows = scored.map((s, idx) => ({
    STT: idx + 1,
    'Mã HS': s.studentCode,
    'Họ và tên': sanitizeSpreadsheetText(s.fullName),
    'Tổ': s.team,
    'Điểm gốc': s.baseScore,
    'Điểm trừ': s.penaltyPoints,
    'Điểm cộng': s.bonusPoints,
    'Điểm tổng': s.totalScore,
    'Lượt vi phạm': s.violationCount,
    'Lượt cộng điểm': s.bonusCount,
    'Xếp loại': s.statusLabel,
  }));

  // Sheet 2: Chi tiết lịch sử
  const sortedRecs = [...periodRecords].sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
  );
  const historyRows = sortedRecs.map((r, idx) => ({
    STT: idx + 1,
    'Ngày': r.date,
    'Họ và tên': sanitizeSpreadsheetText(r.studentName),
    'Tổ': r.team,
    'Nhóm': r.category,
    'Lỗi / Thành tích': sanitizeSpreadsheetText(r.ruleName),
    'Điểm': r.points,
    'Ghi chú': sanitizeSpreadsheetText(r.note || ''),
  }));

  // Sheet 3: Thống kê theo Tổ & Loại lỗi
  const teamSection = stats.teamStats.map((t) => ({
    'Hạng mục': t.team,
    'Số học sinh': t.studentCount,
    'Điểm TB': t.averageScore,
    'Tổng vi phạm': t.violations,
    'Tổng điểm cộng': t.bonuses,
    'Điểm trừ': t.penaltyPoints,
    'Điểm cộng': t.bonusPoints,
  }));

  const ruleAgg = new Map();
  for (const r of periodRecords) {
    const key = r.ruleName || 'Khác';
    if (!ruleAgg.has(key)) {
      ruleAgg.set(key, { name: key, category: r.category, count: 0, totalPoints: 0 });
    }
    const item = ruleAgg.get(key);
    item.count += 1;
    item.totalPoints += Number(r.points) || 0;
  }
  const ruleRows = Array.from(ruleAgg.values())
    .sort((a, b) => b.count - a.count)
    .map((x) => ({
      'Loại lỗi / Khen thưởng': x.name,
      'Nhóm': x.category,
      'Số lượt': x.count,
      'Tổng điểm tác động': x.totalPoints,
    }));

  const wb = XLSX.utils.book_new();

  const ws1 = XLSX.utils.json_to_sheet(
    summaryRows.length > 0 ? summaryRows : [{ 'Thông báo': 'Chưa có dữ liệu học sinh' }]
  );
  ws1['!cols'] = [
    { wch: 6 },
    { wch: 11 },
    { wch: 24 },
    { wch: 9 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 11 },
    { wch: 13 },
    { wch: 15 },
    { wch: 13 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Tong hop diem');

  const ws2 = XLSX.utils.json_to_sheet(
    historyRows.length > 0 ? historyRows : [{ 'Thông báo': 'Chưa có lịch sử ghi nhận trong kỳ này' }]
  );
  ws2['!cols'] = [
    { wch: 6 },
    { wch: 13 },
    { wch: 24 },
    { wch: 9 },
    { wch: 14 },
    { wch: 26 },
    { wch: 9 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, ws2, 'Chi tiet lich su');

  const ws3 = XLSX.utils.json_to_sheet(teamSection.length > 0 ? teamSection : [{ 'Thông báo': 'Chưa có dữ liệu Tổ' }]);
  ws3['!cols'] = [
    { wch: 24 },
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
  ];
  if (ruleRows.length > 0) {
    XLSX.utils.sheet_add_aoa(ws3, [[], ['THỐNG KÊ THEO LOẠI LỖI / KHEN THƯỞNG']], { origin: -1 });
    XLSX.utils.sheet_add_json(ws3, ruleRows, { origin: -1 });
  }
  XLSX.utils.book_append_sheet(wb, ws3, 'Thong ke To va Loi');

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const fileSlug = `bao-cao-ne-nep-${period}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${fileSlug}"`);
  res.send(buffer);
}
