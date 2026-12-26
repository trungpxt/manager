import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVietnamese,
  matchesStudentQuery,
  computeStudentScores,
  computeStats,
  parseQuickCommand,
  mapExcelHeaders,
  buildZaloSummary,
} from './logic.js';

const sampleStudents = [
  { id: 's1', studentCode: 'HS001', fullName: 'Nguyễn Minh An', team: 'Tổ 1', gender: 'Nam', note: '' },
  { id: 's2', studentCode: 'HS002', fullName: 'Trần Thị Bảo Bình', team: 'Tổ 1', gender: 'Nữ', note: '' },
  { id: 's3', studentCode: 'HS003', fullName: 'Lê Hoàng Chi', team: 'Tổ 2', gender: 'Nữ', note: '' },
  { id: 's4', studentCode: 'HS004', fullName: 'Đặng Tuấn Kiệt', team: 'Tổ 2', gender: 'Nam', note: '' },
];

const sampleRules = [
  { id: 'r1', name: 'Đi trễ', points: -2, category: 'Chuyên cần' },
  { id: 'r2', name: 'Nói chuyện riêng', points: -2, category: 'Nề nếp' },
  { id: 'r3', name: 'Quên vở/bài tập', points: -3, category: 'Học tập' },
  { id: 'r4', name: 'Phát biểu tốt', points: 2, category: 'Khen thưởng' },
];

test('normalizeVietnamese removes accents and normalizes đ/Đ', () => {
  assert.equal(normalizeVietnamese('Đặng Tuấn Kiệt'), 'dang tuan kiet');
  assert.equal(normalizeVietnamese('  Nguyễn   Minh  An '), 'nguyen minh an');
});

test('matchesStudentQuery supports accent-insensitive Vietnamese search', () => {
  assert.equal(matchesStudentQuery(sampleStudents[3], 'dang tuan'), true);
  assert.equal(matchesStudentQuery(sampleStudents[3], 'kiet'), true);
  assert.equal(matchesStudentQuery(sampleStudents[0], 'HS001'), true);
  assert.equal(matchesStudentQuery(sampleStudents[0], 'binh'), false);
});

test('computeStudentScores computes base - penalty + bonus and caps at baseScore (100)', () => {
  const records = [
    { id: 'rc1', studentId: 's4', ruleId: 'r1', ruleName: 'Đi trễ', points: -2, date: '2026-12-22' },
    { id: 'rc2', studentId: 's4', ruleId: 'r3', ruleName: 'Quên vở/bài tập', points: -3, date: '2026-12-23' },
    { id: 'rc3', studentId: 's4', ruleId: 'r4', ruleName: 'Phát biểu tốt', points: 2, date: '2026-12-24' },
    // s1 only has bonus points -> must cap at 100
    { id: 'rc4', studentId: 's1', ruleId: 'r4', ruleName: 'Phát biểu tốt', points: 2, date: '2026-12-24' },
    { id: 'rc5', studentId: 's1', ruleId: 'r4', ruleName: 'Phát biểu tốt', points: 5, date: '2026-12-25' },
  ];
  const scored = computeStudentScores(sampleStudents, records, { baseScore: 100, warningThreshold: 95, dangerThreshold: 85 });
  const kiet = scored.find((s) => s.id === 's4');
  assert.equal(kiet.totalScore, 97);
  assert.equal(kiet.penaltyPoints, 5);
  assert.equal(kiet.bonusPoints, 2);
  assert.equal(kiet.violationCount, 2);
  assert.equal(kiet.bonusCount, 1);
  assert.equal(kiet.isCapped, false);
  assert.equal(kiet.statusCode, 'good');

  const an = scored.find((s) => s.id === 's1');
  assert.equal(an.bonusPoints, 7);
  assert.equal(an.bonusCount, 2);
  assert.equal(an.rawScore, 107);
  assert.equal(an.totalScore, 100);
  assert.equal(an.isCapped, true);
});

test('parseQuickCommand handles multi-student names, team references, and Vietnamese shorthand', () => {
  const extendedRules = [
    ...sampleRules,
    { id: 'r5', name: 'Không làm bài tập', points: -3, category: 'Học tập' },
    { id: 'r6', name: 'Vô lễ với giáo viên', points: -10, category: 'Nề nếp' },
  ];
  const res1 = parseQuickCommand('An, Bình đi trễ', sampleStudents, extendedRules);
  assert.equal(res1.ok, true);
  assert.equal(res1.matchedStudents.length, 2);
  assert.equal(res1.matchedRule.id, 'r1');

  const res2 = parseQuickCommand('Tổ 2 nói chuyện riêng ghi chú giờ Văn', sampleStudents, extendedRules);
  assert.equal(res2.ok, true);
  assert.equal(res2.matchedStudents.length, 2);
  assert.deepEqual(res2.matchedTeams, ['Tổ 2']);
  assert.equal(res2.matchedRule.id, 'r2');
  assert.equal(res2.note, 'giờ Văn');

  const res3 = parseQuickCommand('an, kiet quen vo', sampleStudents, extendedRules);
  assert.equal(res3.ok, true);
  assert.equal(res3.matchedStudents.length, 2);
  assert.equal(res3.matchedRule.id, 'r3');

  const res4 = parseQuickCommand('An ko làm bài', sampleStudents, extendedRules);
  assert.equal(res4.ok, true);
  assert.equal(res4.matchedRule.id, 'r5');

  const res5 = parseQuickCommand('Bình vô lễ', sampleStudents, extendedRules);
  assert.equal(res5.ok, true);
  assert.equal(res5.matchedRule.id, 'r6');
});

test('mapExcelHeaders maps flexible Vietnamese/English column headers', () => {
  const row = mapExcelHeaders({
    '  Mã HS ': 'HS099',
    'họ và tên': 'Phạm Ngọc Lan',
    'Tổ': '3',
    'Gioi tinh': 'Nữ',
    'Ghi chú': 'Chuyển trường',
  });
  assert.equal(row.studentCode, 'HS099');
  assert.equal(row.fullName, 'Phạm Ngọc Lan');
  assert.equal(row.team, 'Tổ 3');
  assert.equal(row.gender, 'Nữ');
  assert.equal(row.note, 'Chuyển trường');
});

test('computeStats and buildZaloSummary produce expected aggregates including topBonuses', () => {
  const ref = new Date('2026-12-23T12:00:00');
  const records = [
    { id: 'rc1', studentId: 's3', team: 'Tổ 2', ruleName: 'Đi trễ', points: -2, date: '2026-12-21' },
    { id: 'rc2', studentId: 's4', team: 'Tổ 2', ruleName: 'Đi trễ', points: -2, date: '2026-12-22' },
    { id: 'rc3', studentId: 's1', team: 'Tổ 1', ruleName: 'Phát biểu tốt', points: 2, date: '2026-12-23' },
  ];
  const stats = computeStats(sampleStudents, records, sampleRules, { baseScore: 100, warningThreshold: 98, dangerThreshold: 90 }, 'week', ref);
  assert.equal(stats.kpis.totalStudents, 4);
  assert.equal(stats.kpis.totalViolations, 2);
  assert.equal(stats.kpis.totalBonuses, 1);
  assert.equal(stats.topViolations[0].name, 'Đi trễ');
  assert.equal(stats.topViolations[0].count, 2);
  assert.equal(stats.topBonuses[0].name, 'Phát biểu tốt');
  assert.equal(stats.topBonuses[0].count, 1);

  const summary = buildZaloSummary({
    settings: { className: 'Lớp 10A1', teacherName: 'Cô Hà' },
    stats,
    periodLabel: 'tuần này',
  });
  assert.ok(summary.includes('LỚP 10A1'));
  assert.ok(summary.includes('Đi trễ: 2 lượt'));
  assert.ok(summary.includes('Nguyễn Minh An'));
});

test('hashPassword and verifyPassword securely hash and verify passwords', async () => {
  const { hashPassword, verifyPassword } = await import('./auth.js');
  const hashed = hashPassword('123456');
  assert.notEqual(hashed, '123456');
  assert.ok(hashed.includes(':'));
  assert.equal(verifyPassword('123456', hashed), true);
  assert.equal(verifyPassword('wrongpass', hashed), false);
});

test('parseExcelBuffer auto-detects DanhSach_12A30 student roster format with username/password/class', async () => {
  const XLSX = await import('xlsx');
  const { parseExcelBuffer } = await import('./fileParser.js');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([
    { 'Họ và tên': 'Bùi Quốc Anh', 'Tên đăng nhập': 'buiquocanh1230', 'Mật khẩu': "'123456", 'Lớp': '12A30' },
    { 'Họ và tên': 'Trần Lam Vy', 'Tên đăng nhập': 'tranlamvy1230', 'Mật khẩu': "'123456", 'Lớp': '12A30' },
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Danh sach');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const parsed = parseExcelBuffer(buffer, 'DanhSach_12A30.xlsx');
  assert.equal(parsed.docType, 'students');
  assert.equal(parsed.className, '12A30');
  assert.equal(parsed.students.length, 2);
  assert.equal(parsed.students[0].fullName, 'Bùi Quốc Anh');
  assert.equal(parsed.students[0].username, 'buiquocanh1230');
});

test('parsePdfBuffer accurately extracts all 202 VietSchool violation rows summing to -336', async () => {
  const fs = await import('fs');
  const { parsePdfBuffer } = await import('./fileParser.js');
  const pdfPath = 'public/assets/aistudio/Th_ng_k__vi_ph_m_ff65b3b2.pdf';
  if (!fs.existsSync(pdfPath)) return;
  const buf = fs.readFileSync(pdfPath);
  const parsed = await parsePdfBuffer(buf, 'Thong_ke_vi_pham.pdf');
  assert.equal(parsed.docType, 'violations');
  assert.equal(parsed.className, '12A30');
  assert.equal(parsed.teacherName, 'Bùi Anh Khoa');
  assert.equal(parsed.violations.length, 202);
  const sumHK = Math.round(parsed.violations.reduce((s, v) => s + v.pointsHK, 0) * 100) / 100;
  const sumTD = Math.round(parsed.violations.reduce((s, v) => s + v.pointsTD, 0) * 100) / 100;
  assert.equal(sumHK, -336);
  assert.equal(sumTD, -336);
});

