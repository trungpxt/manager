import { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Check,
  Zap,
  Calendar,
  FileText,
  X,
  Plus,
  Minus,
  Users,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api.js';
import {
  TEAM_OPTIONS,
  getTodayISO,
  normalizeText,
  formatSignedPoints,
  formatDateVN,
} from '../utils/formatters.js';

const FAMILIAR_VIOLATION_NOTES = [
  'Nói chuyện riêng',
  'Vô lễ với giáo viên',
  'Không làm bài tập',
  'Quên vở / sách',
  'Dùng điện thoại',
  'Đi trễ không phép',
];

const FAMILIAR_BONUS_NOTES = [
  'Phát biểu xây dựng bài',
  'Giúp đỡ bạn bè',
  'Điểm kiểm tra cao',
  'Trực nhật sạch đẹp',
  'Nhặt được của rơi trả lại',
  'Tiến bộ rõ rệt',
];

export default function QuickLogView({
  students,
  rules,
  records = [],
  settings,
  preselectedStudentIds = [],
  onClearPreselected,
  onRecordsCreated,
  onRecordDeleted,
  onError,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [ruleTab, setRuleTab] = useState('all');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Smart quick input state
  const [quickText, setQuickText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedResult, setParsedResult] = useState(null);

  useEffect(() => {
    if (Array.isArray(preselectedStudentIds) && preselectedStudentIds.length > 0) {
      setSelectedIds(preselectedStudentIds);
      onClearPreselected?.();
    }
  }, [preselectedStudentIds, onClearPreselected]);

  const filteredStudents = useMemo(() => {
    const nq = normalizeText(search);
    return students.filter((st) => {
      if (teamFilter !== 'all' && st.team !== teamFilter) return false;
      if (!nq) return true;
      const hay = normalizeText(`${st.fullName} ${st.studentCode} ${st.team}`);
      return hay.includes(nq);
    });
  }, [students, search, teamFilter]);

  const filteredRules = useMemo(() => {
    return rules.filter((r) => {
      if (ruleTab === 'violation') return Number(r.points) < 0;
      if (ruleTab === 'bonus') return Number(r.points) > 0;
      return true;
    });
  }, [rules, ruleTab]);

  const toggleStudent = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectTeamAll = (team) => {
    const teamMemberIds = students.filter((s) => s.team === team).map((s) => s.id);
    if (teamMemberIds.length === 0) return;
    const allSelected = teamMemberIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !teamMemberIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...teamMemberIds])));
    }
  };

  const selectVisibleAll = () => {
    const visibleIds = filteredStudents.map((s) => s.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const handleLogRule = async (rule) => {
    if (selectedIds.length === 0) {
      onError?.('Vui lòng chọn ít nhất một học sinh (hoặc chọn nhanh cả Tổ) trước khi bấm lỗi.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createRecords({
        studentIds: selectedIds,
        ruleId: rule.id,
        date,
        note: note.trim(),
      });
      const count = res.count || res.records?.length || 0;
      const createdIds = (res.records || []).map((r) => r.id);
      const actionText = rule.points > 0 ? 'Cộng' : 'Trừ';
      onRecordsCreated?.({
        message: `${actionText} ${Math.abs(rule.points)}đ (${rule.name}) cho ${count} học sinh.`,
        undoIds: createdIds,
      });
      setNote('');
      setSelectedIds([]);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSmartSubmit = async (e) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    setParsing(true);
    setParsedResult(null);
    try {
      const res = await api.parseQuickInput(quickText.trim());
      setParsedResult(res);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmSmart = async () => {
    if (!parsedResult?.ok) return;
    setSubmitting(true);
    try {
      const studentIds = parsedResult.matchedStudents.map((s) => s.id);
      const rule = parsedResult.matchedRule;
      const finalNote = parsedResult.note || note.trim();
      const res = await api.createRecords({
        studentIds,
        ruleId: rule.id,
        date,
        note: finalNote,
      });
      const createdIds = (res.records || []).map((r) => r.id);
      onRecordsCreated?.({
        message: `Đã ghi nhận "${rule.name}" (${formatSignedPoints(rule.points)}) cho ${res.count} học sinh.`,
        undoIds: createdIds,
      });
      setQuickText('');
      setParsedResult(null);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const removeParsedStudent = (id) => {
    setParsedResult((prev) => {
      if (!prev) return null;
      const next = prev.matchedStudents.filter((s) => s.id !== id);
      return {
        ...prev,
        matchedStudents: next,
        ok: next.length > 0 && Boolean(prev.matchedRule),
      };
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
          Ghi nhận nề nếp siêu tốc
        </h1>
        <p className="text-sm text-ink-muted mt-0.5">
          Gõ 1 dòng lệnh tự nhiên hoặc chọn nhanh học sinh / cả Tổ rồi bấm thẻ lỗi để lưu ngay.
        </p>
      </div>

      {/* Smart Quick Input Bar */}
      <section className="bg-surface rounded-xl border border-line p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Zap className="w-4 h-4 text-accent-ink" />
          Ô nhập lệnh nhanh thông minh
        </div>

        <form onSubmit={handleSmartSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <label htmlFor="smart-quick-input" className="sr-only">
              Nhập lệnh ghi nhận nhanh
            </label>
            <input
              id="smart-quick-input"
              type="text"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder='Ví dụ: "An, Bình, Chi đi trễ" hoặc "Tổ 2 nói chuyện riêng ghi chú giờ Văn"'
              className="w-full px-3.5 py-2.5 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={parsing || !quickText.trim()}
            className="px-5 py-2.5 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {parsing ? 'Đang phân tích...' : 'Phân tích lệnh'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          <span>Thử nhanh:</span>
          {['An, Bình đi trễ', 'Tổ 2 nói chuyện riêng', 'Dũng ko làm bài', 'My phát biểu tốt'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setQuickText(sample)}
              className="text-accent-ink hover:underline font-medium cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {parsedResult && (
          <div
            className={`mt-2 p-3.5 rounded-lg border text-sm ${
              parsedResult.ok
                ? 'bg-accent-soft border-accent-border'
                : 'bg-warn-soft border-warn-border'
            }`}
          >
            {parsedResult.ok ? (
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-ink-secondary">
                    Xác nhận ghi nhận{' '}
                    <span
                      className={`font-semibold ${
                        parsedResult.matchedRule.points > 0
                          ? 'text-good'
                          : 'text-danger'
                      }`}
                    >
                      {parsedResult.matchedRule.name} ({formatSignedPoints(parsedResult.matchedRule.points)})
                    </span>{' '}
                    cho <span className="font-semibold text-ink">{parsedResult.matchedStudents.length}</span> học sinh
                    {parsedResult.note ? ` · Ghi chú: "${parsedResult.note}"` : ''}:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {parsedResult.matchedStudents.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => removeParsedStudent(st.id)}
                        title="Bấm để bỏ học sinh này"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-surface border border-line rounded-md text-ink-secondary hover:border-danger-border hover:text-danger cursor-pointer"
                      >
                        {st.fullName}
                        <span className="text-ink-subtle">({st.team})</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                  {parsedResult.unmatchedTokens?.length > 0 && (
                    <p className="text-xs text-warn">
                      Không tìm thấy: {parsedResult.unmatchedTokens.join(', ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setParsedResult(null)}
                    className="px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSmart}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Xác nhận 1 chạm
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-warn">
                <span>{parsedResult.error || 'Chưa nhận diện đủ thông tin học sinh và lỗi.'}</span>
                <button
                  type="button"
                  onClick={() => setParsedResult(null)}
                  className="text-xs font-medium underline shrink-0 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main Batch Action Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Student Selector */}
        <section className="lg:col-span-6 bg-surface rounded-xl border border-line overflow-hidden">
          <div className="p-4 border-b border-line space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Users className="w-4 h-4 text-ink-muted" />
                1. Chọn học sinh
              </h2>
              <span className="text-xs font-medium text-accent-ink tabular-nums">
                Đã chọn: {selectedIds.length} em
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="quick-student-search" className="sr-only">
                Tìm kiếm học sinh
              </label>
              <input
                id="quick-student-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên không dấu hoặc mã HS..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent"
              />
            </div>

            {/* Quick Team Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              {TEAM_OPTIONS.map((team) => {
                const members = students.filter((s) => s.team === team);
                const allSel =
                  members.length > 0 && members.every((s) => selectedIds.includes(s.id));
                return (
                  <button
                    key={team}
                    type="button"
                    onClick={() => selectTeamAll(team)}
                    disabled={members.length === 0}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                      allSel
                        ? 'bg-accent text-white border-accent'
                        : 'bg-subtle text-ink-secondary border-line hover:bg-hover hover:text-ink'
                    }`}
                  >
                    + {team}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={selectVisibleAll}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-line bg-subtle text-ink-secondary hover:bg-hover hover:text-ink whitespace-nowrap cursor-pointer"
              >
                Tất cả
              </button>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Bỏ chọn
                </button>
              )}
            </div>

            {/* Filter by Team view */}
            <div className="flex items-center gap-1 p-1 bg-subtle border border-line-soft rounded-lg overflow-x-auto">
              <button
                type="button"
                onClick={() => setTeamFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  teamFilter === 'all' ? 'bg-surface-elevated text-ink shadow-sm' : 'text-ink-secondary'
                }`}
              >
                Mọi tổ
              </button>
              {TEAM_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTeamFilter(t)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    teamFilter === t ? 'bg-surface-elevated text-ink shadow-sm' : 'text-ink-secondary'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[420px] overflow-y-auto divide-y divide-line-soft">
            {filteredStudents.length === 0 ? (
              <div className="py-12 px-4 text-center text-sm text-ink-muted">
                {students.length === 0
                  ? 'Chưa có học sinh nào trong lớp.'
                  : 'Không tìm thấy học sinh phù hợp.'}
              </div>
            ) : (
              filteredStudents.map((st) => {
                const checked = selectedIds.includes(st.id);
                const scoreColor =
                  st.statusCode === 'good'
                    ? 'text-good'
                    : st.statusCode === 'warning'
                    ? 'text-warn'
                    : 'text-danger';
                return (
                  <label
                    key={st.id}
                    className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                      checked ? 'bg-accent-soft' : 'hover:bg-hover/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStudent(st.id)}
                      className="w-4 h-4 rounded border-line accent-accent shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink truncate">{st.fullName}</p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        {st.studentCode} · {st.team}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-sm font-semibold font-mono tabular-nums ${scoreColor}`}>
                        {st.totalScore}đ
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Rule Cards */}
        <section className="lg:col-span-6 bg-surface rounded-xl border border-line p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">2. Bấm lỗi / điểm cộng để lưu ngay</h2>
            <div className="flex items-center gap-1 p-1 bg-subtle border border-line-soft rounded-lg">
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'violation', label: 'Vi phạm' },
                { key: 'bonus', label: 'Điểm cộng' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setRuleTab(tab.key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    ruleTab === tab.key ? 'bg-surface-elevated text-ink shadow-sm' : 'text-ink-secondary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date & Optional Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="quick-log-date"
                className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary mb-1"
              >
                <Calendar className="w-3.5 h-3.5" />
                Ngày ghi nhận
              </label>
              <input
                id="quick-log-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="quick-log-note"
                className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary mb-1"
              >
                <FileText className="w-3.5 h-3.5" />
                Ghi chú (không bắt buộc)
              </label>
              <input
                id="quick-log-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Nói chuyện riêng, Vô lễ, Phát biểu tốt..."
                className="w-full px-3 py-2 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent"
              />
            </div>
          </div>

          {/* Familiar quick-pick note chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-ink-muted mr-0.5">Chọn nhanh ghi chú:</span>
            {(ruleTab === 'bonus'
              ? FAMILIAR_BONUS_NOTES
              : ruleTab === 'violation'
              ? FAMILIAR_VIOLATION_NOTES
              : [...FAMILIAR_VIOLATION_NOTES.slice(0, 3), ...FAMILIAR_BONUS_NOTES.slice(0, 3)]
            ).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNote(preset)}
                className={`px-2 py-1 rounded-md border transition-colors cursor-pointer ${
                  note === preset
                    ? 'bg-accent-soft border-accent-border text-accent-ink font-medium'
                    : 'bg-subtle border-line text-ink-secondary hover:bg-hover hover:text-ink'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Action Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5 pt-1">
            {filteredRules.map((rule) => {
              const isBonus = Number(rule.points) > 0;
              return (
                <button
                  key={rule.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleLogRule(rule)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50 ${
                    isBonus
                      ? 'bg-good-soft border-good-border hover:brightness-95 dark:hover:brightness-110'
                      : 'bg-danger-soft border-danger-border hover:brightness-95 dark:hover:brightness-110'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink leading-snug">
                      {rule.name}
                    </p>
                    <p className="text-xs text-ink-muted mt-0.5">{rule.category}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-0.5 text-sm font-bold font-mono tabular-nums shrink-0 ${
                      isBonus ? 'text-good' : 'text-danger'
                    }`}
                  >
                    {isBonus ? (
                      <Plus className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3.5 h-3.5" />
                    )}
                    {Math.abs(rule.points)}đ
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-ink-muted text-center pt-1">
            Điểm tổng của mỗi học sinh luôn giới hạn tối đa{' '}
            <span className="font-semibold text-ink-secondary tabular-nums">
              {settings?.baseScore ?? 100}đ
            </span>{' '}
            (điểm cộng giúp bù lại điểm trừ và ghi nhận khen thưởng).
          </p>
        </section>
      </div>

      {/* Recent logged bonus & violation entries */}
      {records.length > 0 && (
        <section className="bg-surface rounded-xl border border-line overflow-hidden">
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              Ghi nhận gần đây (cộng điểm & vi phạm)
            </h2>
            <span className="text-xs text-ink-muted tabular-nums">
              {Math.min(6, records.length)} lượt mới nhất
            </span>
          </div>
          <div className="divide-y divide-line-soft">
            {records.slice(0, 6).map((rec) => {
              const isBonus = Number(rec.points) > 0;
              return (
                <div
                  key={rec.id}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm hover:bg-hover/60 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink truncate">
                      {rec.studentName}{' '}
                      <span className="text-ink-subtle font-normal">· {rec.team}</span>
                    </p>
                    <p className="text-xs text-ink-muted truncate">
                      {rec.ruleName}
                      {rec.note ? ` · ${rec.note}` : ''} · {formatDateVN(rec.date)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-sm font-bold font-mono tabular-nums ${
                        isBonus ? 'text-good' : 'text-danger'
                      }`}
                    >
                      {formatSignedPoints(rec.points)}
                    </span>
                    {onRecordDeleted && (
                      <button
                        type="button"
                        onClick={() => onRecordDeleted(rec)}
                        aria-label={`Xóa bản ghi ${rec.ruleName} của ${rec.studentName}`}
                        className="p-1.5 rounded-md text-ink-subtle hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
