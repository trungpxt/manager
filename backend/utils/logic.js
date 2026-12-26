/**
 * Pure business logic helpers for "Quản Lý Nề Nếp Lớp Học".
 * Decoupled from Express and React so they can be unit tested directly.
 */

export const TEAMS = ['Tổ 1', 'Tổ 2', 'Tổ 3', 'Tổ 4'];

export const RULE_CATEGORIES = ['Chuyên cần', 'Học tập', 'Nề nếp', 'Đồng phục', 'Khen thưởng'];

export const DEFAULT_SETTINGS = {
  className: 'Lớp 10A1',
  schoolYear: '2026 - 2027',
  teacherName: 'Cô Nguyễn Thu Hà',
  baseScore: 100,
  warningThreshold: 90,
  dangerThreshold: 80,
  defaultPeriod: 'week',
};

/**
 * Strip Vietnamese diacritics and normalize whitespace/casing for fuzzy matching.
 */
export function normalizeVietnamese(input) {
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
 * Extract the given name (tên chính) and short display name from a Vietnamese full name.
 */
export function getGivenName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : '';
}

/**
 * Check if a student matches a diacritic-insensitive search query.
 */
export function matchesStudentQuery(student, query) {
  const q = normalizeVietnamese(query);
  if (!q) return true;
  const hay = [
    student.fullName,
    student.studentCode,
    student.team,
    student.note,
  ]
    .map(normalizeVietnamese)
    .join(' ');
  return hay.includes(q);
}

/**
 * Return local YYYY-MM-DD date string for a Date object (avoiding UTC off-by-one).
 */
export function formatDateISO(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Return start/end date bounds (YYYY-MM-DD, inclusive) for period filter.
 * period: 'week' | 'month' | 'semester' | 'all'
 */
export function getPeriodBounds(period = 'week', referenceDate = new Date()) {
  const ref = new Date(referenceDate);
  ref.setHours(12, 0, 0, 0);

  if (period === 'all') {
    return { start: '0000-01-01', end: '9999-12-31' };
  }

  if (period === 'month') {
    const start = new Date(ref.getFullYear(), ref.getMonth(), 1, 12);
    const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 12);
    return { start: formatDateISO(start), end: formatDateISO(end) };
  }

  if (period === 'semester') {
    // Semester 1: Sep-Jan, Semester 2: Feb-Aug
    const m = ref.getMonth();
    const y = ref.getFullYear();
    if (m >= 8) {
      return { start: `${y}-09-01`, end: `${y + 1}-01-31` };
    }
    if (m === 0) {
      return { start: `${y - 1}-09-01`, end: `${y}-01-31` };
    }
    return { start: `${y}-02-01`, end: `${y}-08-31` };
  }

  // Default: current week (Monday -> Sunday)
  const day = ref.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: formatDateISO(monday), end: formatDateISO(sunday) };
}

/**
 * Filter records by period ('week' | 'month' | 'semester' | 'all') or explicit date range.
 */
export function filterRecordsByPeriod(records, period = 'week', referenceDate = new Date()) {
  if (!Array.isArray(records)) return [];
  const { start, end } = getPeriodBounds(period, referenceDate);
  return records.filter((rec) => {
    const d = String(rec.date || '').slice(0, 10);
    if (!d) return false;
    return d >= start && d <= end;
  });
}

/**
 * Determine student status classification based on score and thresholds.
 */
export function classifyScore(score, settings = DEFAULT_SETTINGS) {
  const warning = Number(settings.warningThreshold ?? 90);
  const danger = Number(settings.dangerThreshold ?? 80);
  if (score >= warning) return { code: 'good', label: 'Tốt' };
  if (score >= danger) return { code: 'warning', label: 'Cần chú ý' };
  return { code: 'danger', label: 'Báo động' };
}

/**
 * Compute per-student score summaries for a given set of filtered records.
 */
export function computeStudentScores(students, records, settings = DEFAULT_SETTINGS) {
  const baseScore = Number(settings.baseScore ?? 100);
  const byStudent = new Map();

  for (const r of records || []) {
    if (!byStudent.has(r.studentId)) {
      byStudent.set(r.studentId, {
        penaltyPoints: 0,
        bonusPoints: 0,
        violationCount: 0,
        bonusCount: 0,
      });
    }
    const agg = byStudent.get(r.studentId);
    const pts = Number(r.points) || 0;
    if (pts < 0) {
      agg.penaltyPoints += Math.abs(pts);
      agg.violationCount += 1;
    } else if (pts > 0) {
      agg.bonusPoints += pts;
      agg.bonusCount += 1;
    }
  }

  return (students || []).map((student) => {
    const agg = byStudent.get(student.id) || {
      penaltyPoints: 0,
      bonusPoints: 0,
      violationCount: 0,
      bonusCount: 0,
    };
    const rawScore = baseScore - agg.penaltyPoints + agg.bonusPoints;
    const totalScore = Math.min(baseScore, rawScore);
    const status = classifyScore(totalScore, settings);
    return {
      ...student,
      baseScore,
      penaltyPoints: agg.penaltyPoints,
      bonusPoints: agg.bonusPoints,
      violationCount: agg.violationCount,
      bonusCount: agg.bonusCount,
      rawScore,
      isCapped: rawScore > baseScore,
      totalScore,
      statusCode: status.code,
      statusLabel: status.label,
    };
  });
}

/**
 * Compute comprehensive dashboard statistics for a given period.
 */
export function computeStats(students, allRecords, rules, settings = DEFAULT_SETTINGS, period = 'week', referenceDate = new Date()) {
  const periodRecords = filterRecordsByPeriod(allRecords, period, referenceDate);
  const scoredStudents = computeStudentScores(students, periodRecords, settings);

  const totalStudents = scoredStudents.length;
  const totalViolations = periodRecords.filter((r) => Number(r.points) < 0).length;
  const totalBonuses = periodRecords.filter((r) => Number(r.points) > 0).length;
  const warningThreshold = Number(settings.warningThreshold ?? 90);
  const belowWarningCount = scoredStudents.filter((s) => s.totalScore < warningThreshold).length;
  const averageScore =
    totalStudents > 0
      ? Math.round((scoredStudents.reduce((sum, s) => sum + s.totalScore, 0) / totalStudents) * 10) / 10
      : Number(settings.baseScore ?? 100);

  // Top rules (violations & bonuses)
  const violationByRule = new Map();
  const bonusByRule = new Map();
  for (const r of periodRecords) {
    const key = r.ruleName || 'Khác';
    if (Number(r.points) < 0) {
      violationByRule.set(key, (violationByRule.get(key) || 0) + 1);
    } else if (Number(r.points) > 0) {
      bonusByRule.set(key, (bonusByRule.get(key) || 0) + 1);
    }
  }
  const topViolations = Array.from(violationByRule.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  const topBonuses = Array.from(bonusByRule.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Team comparison
  const teamNames = Array.from(new Set([...TEAMS, ...scoredStudents.map((s) => s.team).filter(Boolean)]));
  const teamStats = teamNames
    .map((team) => {
      const members = scoredStudents.filter((s) => s.team === team);
      if (members.length === 0) {
        return {
          team,
          studentCount: 0,
          averageScore: 0,
          violations: 0,
          bonuses: 0,
          penaltyPoints: 0,
          bonusPoints: 0,
        };
      }
      const avg = members.reduce((sum, s) => sum + s.totalScore, 0) / members.length;
      const violations = members.reduce((sum, s) => sum + s.violationCount, 0);
      const bonuses = members.reduce((sum, s) => sum + s.bonusCount, 0);
      const penaltyPoints = members.reduce((sum, s) => sum + s.penaltyPoints, 0);
      const bonusPoints = members.reduce((sum, s) => sum + s.bonusPoints, 0);
      return {
        team,
        studentCount: members.length,
        averageScore: Math.round(avg * 10) / 10,
        violations,
        bonuses,
        penaltyPoints,
        bonusPoints,
      };
    })
    .filter((t) => t.studentCount > 0 || TEAMS.includes(t.team));

  // Daily trend (Mon-Sun of current reference week)
  const weekBounds = getPeriodBounds('week', referenceDate);
  const monday = new Date(`${weekBounds.start}T12:00:00`);
  const dayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const weekRecords = filterRecordsByPeriod(allRecords, 'week', referenceDate);
  const dailyTrend = dayLabels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const iso = formatDateISO(d);
    const dayRecs = weekRecords.filter((r) => String(r.date || '').slice(0, 10) === iso);
    return {
      day: label,
      date: iso,
      violations: dayRecs.filter((r) => Number(r.points) < 0).length,
      bonuses: dayRecs.filter((r) => Number(r.points) > 0).length,
    };
  });

  // Top exemplary students (highest score, then most bonus points)
  const exemplaryStudents = [...scoredStudents]
    .sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (b.bonusPoints !== a.bonusPoints) return b.bonusPoints - a.bonusPoints;
      return a.violationCount - b.violationCount;
    })
    .slice(0, 5);

  // Students needing attention (lowest score, then most violations)
  const attentionStudents = [...scoredStudents]
    .filter((s) => s.violationCount > 0 || s.totalScore < warningThreshold)
    .sort((a, b) => {
      if (a.totalScore !== b.totalScore) return a.totalScore - b.totalScore;
      return b.violationCount - a.violationCount;
    })
    .slice(0, 5);

  return {
    period,
    bounds: getPeriodBounds(period, referenceDate),
    kpis: {
      totalStudents,
      totalViolations,
      totalBonuses,
      belowWarningCount,
      averageScore,
      warningThreshold,
    },
    topViolations,
    topBonuses,
    teamStats,
    dailyTrend,
    exemplaryStudents,
    attentionStudents,
    totalRules: (rules || []).length,
    periodRecordCount: periodRecords.length,
  };
}

/**
 * Smart Quick Input parser.
 * Understands Vietnamese natural commands such as:
 * - "An, Bình, Chi đi trễ"
 * - "Tổ 2 nói chuyện riêng"
 * - "Minh phát biểu tốt ghi chú làm bài khó"
 * - "nguyen van an quen vo"
 */
export function parseQuickCommand(rawInput, students = [], rules = []) {
  const input = String(rawInput || '').trim();
  if (!input) {
    return { ok: false, error: 'Vui lòng nhập lệnh ghi nhận nhanh.' };
  }

  let commandText = input;
  let note = '';

  // Extract optional note after "ghi chú:" / "ghi chu:" / "-" / "|"
  const noteMatch = commandText.match(/(?:\bghi\s*ch[uú]\s*:?|\|)\s*(.+)$/i);
  if (noteMatch) {
    note = noteMatch[1].trim();
    commandText = commandText.slice(0, noteMatch.index).trim();
  }

  const normalizedCommand = normalizeVietnamese(commandText)
    .replace(/\bko\b/g, 'khong')
    .replace(/\bk\b/g, 'khong');
  if (!normalizedCommand) {
    return { ok: false, error: 'Không tìm thấy nội dung lệnh hợp lệ.' };
  }

  // Find the best matching rule (longest normalized phrase or highest token overlap)
  let matchedRule = null;
  let ruleScore = 0;
  let ruleMatchSpan = null;

  for (const rule of rules) {
    const normRule = normalizeVietnamese(rule.name);
    if (!normRule) continue;

    // Exact substring match gets highest priority
    const idx = normalizedCommand.indexOf(normRule);
    if (idx !== -1) {
      const score = 100 + normRule.length;
      if (score > ruleScore) {
        ruleScore = score;
        matchedRule = rule;
        ruleMatchSpan = { start: idx, end: idx + normRule.length };
      }
      continue;
    }

    // Token overlap fallback (e.g., "quên vở" matches "Quên vở/bài tập")
    const ruleTokens = normRule.split(/[\s/,()-]+/).filter((t) => t.length >= 2);
    if (ruleTokens.length === 0) continue;
    const matchedTokens = ruleTokens.filter((tok) => normalizedCommand.includes(tok));
    const ratio = matchedTokens.length / ruleTokens.length;
    if (matchedTokens.length >= 2 || ratio >= 0.6) {
      const score = ratio * 60 + matchedTokens.length * 10;
      if (score > ruleScore) {
        ruleScore = score;
        matchedRule = rule;
        // Estimate earliest matched token index to split target text
        const firstIdx = Math.min(
          ...matchedTokens.map((t) => {
            const p = normalizedCommand.indexOf(t);
            return p === -1 ? Infinity : p;
          })
        );
        ruleMatchSpan = Number.isFinite(firstIdx)
          ? { start: firstIdx, end: normalizedCommand.length }
          : null;
      }
    }
  }

  // Isolate the target (student/team) segment by removing matched rule segment
  let targetSegment = normalizedCommand;
  if (ruleMatchSpan) {
    const before = normalizedCommand.slice(0, ruleMatchSpan.start).trim();
    const after = normalizedCommand.slice(ruleMatchSpan.end).trim();
    targetSegment = before || after;
  }

  targetSegment = targetSegment.replace(/^[,;\s]+|[,;\s]+$/g, '');

  const matchedStudentMap = new Map();
  const matchedTeams = [];

  // 1. Check team references like "to 2", "tổ 1, tổ 3"
  const teamRegex = /\bto\s*(\d+)\b/g;
  let teamMatch;
  while ((teamMatch = teamRegex.exec(targetSegment)) !== null) {
    const teamLabel = `Tổ ${teamMatch[1]}`;
    const normTeam = normalizeVietnamese(teamLabel);
    const members = students.filter((s) => normalizeVietnamese(s.team) === normTeam);
    if (members.length > 0) {
      matchedTeams.push(teamLabel);
      for (const m of members) matchedStudentMap.set(m.id, m);
    }
  }

  // Remove team tokens so they don't collide with student names
  const cleanedTarget = targetSegment.replace(/\bto\s*\d+\b/g, ' ').trim();

  // 2. Check explicit separators (comma, semicolon, "và")
  const rawTokens = cleanedTarget
    .split(/,|;|\bva\b|\&/)
    .map((t) => t.trim())
    .filter(Boolean);

  const unmatchedTokens = [];

  for (const token of rawTokens) {
    const tokenFound = findStudentsByToken(token, students);
    if (tokenFound.length > 0) {
      for (const s of tokenFound) matchedStudentMap.set(s.id, s);
    } else {
      // Fallback: try scanning individual space-separated words if someone didn't type commas ("An Bình đi trễ")
      const words = token.split(/\s+/).filter((w) => w.length >= 2);
      let anyWordMatched = false;
      for (const w of words) {
        const wMatches = findStudentsByToken(w, students, true);
        if (wMatches.length === 1) {
          matchedStudentMap.set(wMatches[0].id, wMatches[0]);
          anyWordMatched = true;
        }
      }
      if (!anyWordMatched) {
        unmatchedTokens.push(token);
      }
    }
  }

  const matchedStudents = Array.from(matchedStudentMap.values());

  if (matchedStudents.length === 0 && !matchedRule) {
    return {
      ok: false,
      error: 'Không nhận diện được học sinh hoặc lỗi. Ví dụ: "An, Bình đi trễ" hoặc "Tổ 2 nói chuyện riêng".',
    };
  }

  return {
    ok: matchedStudents.length > 0 && Boolean(matchedRule),
    input,
    matchedStudents,
    matchedTeams,
    matchedRule,
    note,
    unmatchedTokens,
    error:
      matchedStudents.length === 0
        ? 'Chưa tìm thấy học sinh phù hợp trong lớp.'
        : !matchedRule
        ? 'Chưa tìm thấy lỗi/điểm cộng phù hợp trong quy chế.'
        : null,
  };
}

function findStudentsByToken(rawToken, students, strictGivenOrCode = false) {
  const tok = normalizeVietnamese(rawToken);
  if (!tok) return [];

  // Exact student code match
  const codeMatches = students.filter((s) => normalizeVietnamese(s.studentCode) === tok);
  if (codeMatches.length > 0) return codeMatches;

  // Exact full name match
  const exactFull = students.filter((s) => normalizeVietnamese(s.fullName) === tok);
  if (exactFull.length > 0) return exactFull;

  // Given name (last word) match
  const givenMatches = students.filter((s) => normalizeVietnamese(getGivenName(s.fullName)) === tok);
  if (givenMatches.length > 0) return givenMatches;

  if (strictGivenOrCode) return [];

  // Suffix / partial match (e.g., "van an" matches "Nguyễn Văn An")
  const suffixMatches = students.filter((s) => normalizeVietnamese(s.fullName).endsWith(tok));
  if (suffixMatches.length > 0) return suffixMatches;

  return students.filter((s) => normalizeVietnamese(s.fullName).includes(tok));
}

/**
 * Map flexible Excel column headers to canonical student fields.
 */
export function mapExcelHeaders(rowObject) {
  const result = {
    studentCode: '',
    fullName: '',
    team: '',
    gender: '',
    note: '',
  };

  for (const [rawKey, rawVal] of Object.entries(rowObject || {})) {
    const key = normalizeVietnamese(rawKey).replace(/[^a-z0-9\s]/g, '');
    const val = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();

    if (!key) continue;

    if (['ma hs', 'mahs', 'ma hoc sinh', 'code', 'id', 'mssv', 'mhs'].includes(key)) {
      result.studentCode = val;
    } else if (
      ['ho va ten', 'ho ten', 'ten hoc sinh', 'ten hs', 'hoten', 'full name', 'name', 'ten'].includes(key)
    ) {
      if (!result.fullName || key.includes('ho')) {
        result.fullName = val;
      }
    } else if (['to', 'nhom', 'team', 'group'].includes(key)) {
      result.team = normalizeTeamName(val);
    } else if (['gioi tinh', 'gioitinh', 'gender', 'phai', 'sex'].includes(key)) {
      result.gender = val;
    } else if (['ghi chu', 'ghichu', 'note', 'notes', 'mo ta'].includes(key)) {
      result.note = val;
    }
  }

  if (!result.team) result.team = 'Tổ 1';
  if (!result.gender) result.gender = '';
  return result;
}

/**
 * Normalize team values like "1", "to 1", "Tổ 1" -> "Tổ 1".
 */
export function normalizeTeamName(val) {
  const s = String(val || '').trim();
  if (!s) return 'Tổ 1';
  if (/^\d+$/.test(s)) return `Tổ ${s}`;
  const norm = normalizeVietnamese(s);
  const m = norm.match(/^to\s*(\d+)$/);
  if (m) return `Tổ ${m[1]}`;
  return s;
}

/**
 * Generate a polite Vietnamese Zalo summary message for parents / homeroom log.
 */
export function buildZaloSummary({ settings, stats, periodLabel = 'tuần này' }) {
  const cls = settings?.className || 'Lớp học';
  const teacher = settings?.teacherName ? ` (${settings.teacherName})` : '';
  const k = stats?.kpis || {};
  const lines = [];

  lines.push(`THÔNG BÁO NỀ NẾP ${cls.toUpperCase()} - ${periodLabel.toUpperCase()}`);
  lines.push(`(Sĩ số: ${k.totalStudents ?? 0} HS · Điểm TB: ${k.averageScore ?? 0}đ)`);
  lines.push('');
  lines.push(`1. Tổng quan:`);
  lines.push(`- Lượt khen thưởng/cộng điểm: ${k.totalBonuses ?? 0} lượt`);
  lines.push(`- Lượt nhắc nhở/vi phạm: ${k.totalViolations ?? 0} lượt`);
  lines.push(`- Số HS dưới ${k.warningThreshold ?? 90} điểm: ${k.belowWarningCount ?? 0} em`);

  if (stats?.topViolations?.length > 0) {
    lines.push('');
    lines.push(`2. Các nội dung cần nhắc nhở nhiều nhất:`);
    stats.topViolations.slice(0, 3).forEach((v) => {
      lines.push(`- ${v.name}: ${v.count} lượt`);
    });
  }

  if (stats?.teamStats?.length > 0) {
    const sortedTeams = [...stats.teamStats].sort((a, b) => b.averageScore - a.averageScore);
    lines.push('');
    lines.push(`3. Thi đua các Tổ (điểm trung bình):`);
    sortedTeams.forEach((t, i) => {
      lines.push(`- Hạng ${i + 1}: ${t.team} (${t.averageScore}đ · ${t.violations} vi phạm · ${t.bonuses} điểm cộng)`);
    });
  }

  if (stats?.exemplaryStudents?.length > 0) {
    lines.push('');
    lines.push(`4. Tuyên dương học sinh gương mẫu:`);
    const names = stats.exemplaryStudents
      .slice(0, 5)
      .map((s) => `${s.fullName} (${s.totalScore}đ)`)
      .join(', ');
    lines.push(names);
  }

  lines.push('');
  lines.push(`Kính mong quý phụ huynh phối hợp nhắc nhở các em duy trì nề nếp tốt hơn trong thời gian tới. Trân trọng cảm ơn!${teacher}`);

  return lines.join('\n');
}

/**
 * Validate plain spreadsheet cell text against formula injection in CSV contexts.
 */
export function sanitizeSpreadsheetText(val) {
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}
