import { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Download,
  Upload,
  ClipboardPaste,
  UserPlus,
  Pencil,
  Trash2,
  Zap,
  Lock,
  ArrowRightLeft,
} from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';
import {
  TEAM_OPTIONS,
  normalizeText,
  parsePastedStudents,
} from '../utils/formatters.js';
import { downloadTemplateExcel } from '../utils/excelExport.js';

export default function StudentsView({
  students,
  settings,
  period,
  onChanged,
  onOpenSmartImport,
  onViewProfile,
  onBatchQuickLog,
  onError,
  onSuccess,
}) {
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkTeamTarget, setBulkTeamTarget] = useState('Tổ 1');
  const [pasteOpen, setPasteOpen] = useState(false);

  // Student form fields
  const [formData, setFormData] = useState({
    studentCode: '',
    fullName: '',
    username: '',
    team: 'Tổ 1',
    gender: '',
    note: '',
  });
  const [saving, setSaving] = useState(false);

  // Paste state
  const [pasteText, setPasteText] = useState('');
  const [pasteDefaultTeam, setPasteDefaultTeam] = useState('Tổ 1');
  const [pasteMode, setPasteMode] = useState('skip');

  // Drop stale selections if students list changes
  useEffect(() => {
    const validIds = new Set(students.map((s) => s.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [students]);

  const filtered = useMemo(() => {
    const nq = normalizeText(search);
    return students.filter((s) => {
      if (teamFilter !== 'all' && s.team !== teamFilter) return false;
      if (statusFilter !== 'all' && s.statusCode !== statusFilter) return false;
      if (!nq) return true;
      const hay = normalizeText(`${s.fullName} ${s.studentCode} ${s.username || ''} ${s.team} ${s.note}`);
      return hay.includes(nq);
    });
  }, [students, search, teamFilter, statusFilter]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((s) => selectedIds.includes(s.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const fSet = new Set(filtered.map((s) => s.id));
      setSelectedIds((prev) => prev.filter((id) => !fSet.has(id)));
    } else {
      const ids = filtered.map((s) => s.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectByTeam = (team) => {
    const members = students.filter((s) => s.team === team).map((s) => s.id);
    if (members.length === 0) return;
    const allSel = members.every((id) => selectedIds.includes(id));
    if (allSel) {
      setSelectedIds((prev) => prev.filter((id) => !members.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...members])));
    }
  };

  const pastedPreview = useMemo(() => {
    if (!pasteText.trim()) return [];
    const existingCodes = new Set(students.map((s) => normalizeText(s.studentCode)).filter(Boolean));
    const existingNames = new Set(students.map((s) => normalizeText(s.fullName)).filter(Boolean));
    return parsePastedStudents(pasteText, pasteDefaultTeam).map((row) => {
      const dupCode = row.studentCode && existingCodes.has(normalizeText(row.studentCode));
      const dupName = existingNames.has(normalizeText(row.fullName));
      return {
        ...row,
        isDuplicate: Boolean(dupCode || dupName),
        duplicateReason: [dupCode ? 'Trùng Mã HS' : '', dupName ? 'Trùng tên' : '']
          .filter(Boolean)
          .join(', '),
      };
    });
  }, [pasteText, pasteDefaultTeam, students]);

  const openAddModal = () => {
    setEditingStudent(null);
    setFormData({
      studentCode: '',
      fullName: '',
      username: '',
      team: 'Tổ 1',
      gender: 'Nam',
      note: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (st) => {
    setEditingStudent(st);
    setFormData({
      studentCode: st.studentCode || '',
      fullName: st.fullName || '',
      username: st.username || '',
      team: st.team || 'Tổ 1',
      gender: st.gender || '',
      note: st.note || '',
    });
    setFormOpen(true);
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    if (!formData.fullName.trim()) {
      onError?.('Vui lòng nhập họ và tên học sinh.');
      return;
    }
    setSaving(true);
    try {
      if (editingStudent) {
        await api.updateStudent(editingStudent.id, formData);
        onSuccess?.(`Đã cập nhật thông tin học sinh "${formData.fullName}".`);
      } else {
        await api.createStudent(formData);
        onSuccess?.(`Đã thêm học sinh "${formData.fullName}".`);
      }
      setFormOpen(false);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStudent = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.deleteStudent(deleteTarget.id);
      onSuccess?.(`Đã xóa học sinh "${deleteTarget.fullName}".`);
      setDeleteTarget(null);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setSaving(true);
    try {
      const res = await api.bulkDeleteStudents(selectedIds);
      onSuccess?.(
        `Đã xóa ${res.deletedCount} học sinh (kèm ${res.deletedRecordsCount} bản ghi liên quan).`
      );
      setSelectedIds([]);
      setBulkDeleteOpen(false);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleBulkTeamChange = async () => {
    if (selectedIds.length === 0) return;
    setSaving(true);
    try {
      const res = await api.bulkUpdateTeam(selectedIds, bulkTeamTarget);
      onSuccess?.(`Đã chuyển ${res.updatedCount} học sinh sang ${res.team}.`);
      setSelectedIds([]);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      downloadTemplateExcel();
      onSuccess?.('Đã tải file Excel mẫu (.xlsx).');
    } catch (err) {
      onError?.(err.message);
    }
  };

  const handleConfirmPasteImport = async () => {
    if (pastedPreview.length === 0) {
      onError?.('Chưa có học sinh hợp lệ để nhập.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.importStudentsBulk(pastedPreview, pasteMode);
      onSuccess?.(
        `Đã dán nhanh: thêm mới ${res.added}, cập nhật ${res.updated}, bỏ qua ${res.skipped}.`
      );
      setPasteOpen(false);
      setPasteText('');
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  const periodLabel =
    period === 'week'
      ? 'tuần này'
      : period === 'month'
      ? 'tháng này'
      : period === 'semester'
      ? 'học kỳ'
      : 'tất cả';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
            Danh sách học sinh
          </h1>
          <p className="text-sm text-ink-muted mt-0.5 tabular-nums">
            Tổng {students.length} học sinh · Điểm tối đa {settings?.baseScore ?? 100}đ ({periodLabel}) · Bấm vào tên để xem hồ sơ
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-ink-muted" />
            File mẫu
          </button>
          <button
            type="button"
            onClick={onOpenSmartImport}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-accent-ink bg-accent-soft border border-accent-border rounded-lg hover:brightness-95 dark:hover:brightness-110 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Nhập thông minh
          </button>
          <button
            type="button"
            onClick={() => setPasteOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-good" />
            Dán nhanh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-accent rounded-lg hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Thêm học sinh
          </button>
        </div>
      </div>

      {/* Filters + quick team selection */}
      <div className="bg-surface rounded-xl border border-line p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="student-search-input" className="sr-only">
              Tìm kiếm học sinh tiếng Việt không dấu
            </label>
            <input
              id="student-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên (hỗ trợ không dấu), mã HS, tên đăng nhập..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Lọc theo Tổ"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent"
            >
              <option value="all">Tất cả các Tổ</option>
              {TEAM_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo trạng thái điểm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent"
            >
              <option value="all">Mọi trạng thái</option>
              <option value="good">Tốt</option>
              <option value="warning">Cần chú ý</option>
              <option value="danger">Báo động</option>
            </select>
          </div>
        </div>

        {/* Quick select by team */}
        {students.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-ink-muted mr-1">Chọn nhanh:</span>
            {TEAM_OPTIONS.map((t) => {
              const members = students.filter((s) => s.team === t);
              const allSel =
                members.length > 0 && members.every((s) => selectedIds.includes(s.id));
              return (
                <button
                  key={t}
                  type="button"
                  disabled={members.length === 0}
                  onClick={() => selectByTeam(t)}
                  className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer disabled:opacity-40 ${
                    allSel
                      ? 'bg-accent text-white border-accent font-medium'
                      : 'bg-subtle text-ink-secondary border-line hover:bg-hover hover:text-ink'
                  }`}
                >
                  {t} ({members.length})
                </button>
              );
            })}
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-1 text-danger hover:underline font-medium cursor-pointer"
              >
                Bỏ chọn ({selectedIds.length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-accent-soft border border-accent-border rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <p className="text-sm font-semibold text-accent-ink tabular-nums">
            Đang chọn {selectedIds.length} học sinh
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onBatchQuickLog?.(selectedIds)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              Ghi nhận nhanh ({selectedIds.length} HS)
            </button>

            <div className="inline-flex items-center gap-1 bg-surface border border-line rounded-lg p-1">
              <select
                aria-label="Chọn tổ đích"
                value={bulkTeamTarget}
                onChange={(e) => setBulkTeamTarget(e.target.value)}
                className="px-2 py-1 text-xs bg-transparent text-ink focus:outline-none"
              >
                {TEAM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={saving}
                onClick={handleBulkTeamChange}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink-secondary bg-subtle rounded-md hover:bg-hover cursor-pointer"
              >
                <ArrowRightLeft className="w-3 h-3" />
                Chuyển tổ
              </button>
            </div>

            <button
              type="button"
              onClick={() => setBulkDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-danger bg-surface border border-danger-border rounded-lg hover:bg-danger-soft cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa hàng loạt ({selectedIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-surface rounded-xl border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-ink-muted bg-subtle border-b border-line">
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả học sinh đang hiển thị"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    className="w-4 h-4 rounded border-line accent-accent cursor-pointer"
                  />
                </th>
                <th className="py-3 px-2 w-10 hidden sm:table-cell">STT</th>
                <th className="py-3 px-2 whitespace-nowrap hidden md:table-cell">Mã HS</th>
                <th className="py-3 px-2 min-w-[170px] whitespace-nowrap">Họ và tên</th>
                <th className="py-3 px-2 whitespace-nowrap">Tổ</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Trừ</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Cộng</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Tổng</th>
                <th className="py-3 px-2 whitespace-nowrap">Trạng thái</th>
                <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center text-sm text-ink-muted">
                    {students.length === 0
                      ? 'Danh sách lớp đang trống. Thầy/cô hãy bấm "Nhập file thông minh", dán nhanh hoặc thêm từng học sinh.'
                      : 'Không có học sinh nào khớp bộ lọc hiện tại.'}
                  </td>
                </tr>
              ) : (
                filtered.map((st, idx) => {
                  const checked = selectedIds.includes(st.id);
                  const statusColor =
                    st.statusCode === 'good'
                      ? 'text-good'
                      : st.statusCode === 'warning'
                      ? 'text-warn'
                      : 'text-danger';
                  return (
                    <tr
                      key={st.id}
                      className={`transition-colors ${
                        checked ? 'bg-accent-soft' : 'hover:bg-hover/60'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Chọn học sinh ${st.fullName}`}
                          checked={checked}
                          onChange={() => toggleSelectOne(st.id)}
                          className="w-4 h-4 rounded border-line accent-accent cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-ink-subtle font-mono text-xs tabular-nums hidden sm:table-cell">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2 text-ink-muted font-mono text-xs tabular-nums whitespace-nowrap hidden md:table-cell">
                        {st.studentCode}
                      </td>
                      <td className="py-2.5 px-2 min-w-[170px]">
                        <button
                          type="button"
                          onClick={() => onViewProfile?.(st)}
                          className="text-left font-medium text-ink hover:text-accent-ink hover:underline whitespace-nowrap cursor-pointer"
                        >
                          {st.fullName}
                        </button>
                        {(st.username || st.gender || st.note || st.hasPassword) && (
                          <p className="text-xs text-ink-muted flex flex-wrap items-center gap-x-2">
                            {st.username && <span className="font-mono">{st.username}</span>}
                            {st.hasPassword && (
                              <span
                                title="Mật khẩu đã mã hóa"
                                className="inline-flex items-center gap-0.5 text-good"
                              >
                                <Lock className="w-3 h-3" />
                              </span>
                            )}
                            {st.gender && <span>{st.gender}</span>}
                            {st.note && <span>{st.note}</span>}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-ink-secondary whitespace-nowrap">{st.team}</td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                          st.penaltyPoints > 0 ? 'text-danger font-semibold' : 'text-ink-subtle'
                        }`}
                      >
                        {st.penaltyPoints > 0 ? `-${st.penaltyPoints}` : '0'}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                          st.bonusPoints > 0 ? 'text-good font-semibold' : 'text-ink-subtle'
                        }`}
                      >
                        {st.bonusPoints > 0 ? `+${st.bonusPoints}` : '0'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-ink font-mono tabular-nums">
                        {st.totalScore}đ
                      </td>
                      <td className={`py-2.5 px-2 text-xs font-semibold whitespace-nowrap ${statusColor}`}>
                        {st.statusLabel}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            aria-label={`Sửa ${st.fullName}`}
                            className="p-1.5 rounded-md text-ink-muted hover:text-accent-ink hover:bg-accent-soft transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(st)}
                            aria-label={`Xóa ${st.fullName}`}
                            className="p-1.5 rounded-md text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Student Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingStudent ? 'Cập nhật học sinh' : 'Thêm học sinh mới'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="student-form"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang lưu...' : editingStudent ? 'Lưu thay đổi' : 'Thêm học sinh'}
            </button>
          </>
        }
      >
        <form id="student-form" onSubmit={handleSaveStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="st-code" className="block text-xs font-medium text-ink-secondary mb-1">
                Mã học sinh (tự sinh nếu trống)
              </label>
              <input
                id="st-code"
                type="text"
                value={formData.studentCode}
                onChange={(e) => setFormData((p) => ({ ...p, studentCode: e.target.value }))}
                placeholder="VD: HS016"
                className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
              />
            </div>
            <div>
              <label htmlFor="st-team" className="block text-xs font-medium text-ink-secondary mb-1">
                Tổ
              </label>
              <select
                id="st-team"
                value={formData.team}
                onChange={(e) => setFormData((p) => ({ ...p, team: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
              >
                {TEAM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="st-name" className="block text-xs font-medium text-ink-secondary mb-1">
                Họ và tên <span className="text-danger">*</span>
              </label>
              <input
                id="st-name"
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Nguyễn Văn A"
                className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
              />
            </div>
            <div>
              <label htmlFor="st-gender" className="block text-xs font-medium text-ink-secondary mb-1">
                Giới tính
              </label>
              <select
                id="st-gender"
                value={formData.gender}
                onChange={(e) => setFormData((p) => ({ ...p, gender: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
              >
                <option value="">-- Chọn --</option>
                <option value="Nam">Nam</option>
                <option value="Nữ">Nữ</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="st-username" className="block text-xs font-medium text-ink-secondary mb-1">
                Tên đăng nhập (nếu có)
              </label>
              <input
                id="st-username"
                type="text"
                value={formData.username}
                onChange={(e) => setFormData((p) => ({ ...p, username: e.target.value }))}
                placeholder="VD: buiquocanh1230"
                className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg font-mono focus:bg-surface-elevated focus:border-accent"
              />
            </div>
            <div>
              <label htmlFor="st-note" className="block text-xs font-medium text-ink-secondary mb-1">
                Ghi chú
              </label>
              <input
                id="st-note"
                type="text"
                value={formData.note}
                onChange={(e) => setFormData((p) => ({ ...p, note: e.target.value }))}
                placeholder="VD: Tổ trưởng, Lớp phó..."
                className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Single Delete Confirm Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Xác nhận xóa học sinh"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleDeleteStudent}
              className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 dark:hover:bg-red-600 disabled:opacity-50 cursor-pointer"
            >
              Xóa
            </button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary leading-relaxed">
          Xóa học sinh <span className="font-semibold text-ink">{deleteTarget?.fullName}</span>{' '}
          sẽ đồng thời xóa các bản ghi vi phạm/điểm cộng liên quan. Thầy/cô có chắc chắn không?
        </p>
      </Modal>

      {/* Bulk Delete Confirm Modal */}
      <Modal
        isOpen={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title="Xác nhận xóa hàng loạt học sinh"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(false)}
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleBulkDelete}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 dark:hover:bg-red-600 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang xóa...' : `Xóa ${selectedIds.length} học sinh`}
            </button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary leading-relaxed">
          Thầy/cô sắp xóa <span className="font-semibold text-danger">{selectedIds.length}</span> học sinh đã chọn
          cùng toàn bộ lịch sử vi phạm / khen thưởng của các em này. Thao tác này không thể hoàn tác.
        </p>
      </Modal>

      {/* Paste Quick Import Modal */}
      <Modal
        isOpen={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Dán nhanh danh sách từ Excel / Google Sheets"
        subtitle="Sao chép cột Họ tên (hoặc nhiều cột cách nhau bằng Tab) rồi dán vào ô dưới đây."
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving || pastedPreview.length === 0}
              onClick={handleConfirmPasteImport}
              className="px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang nhập...' : `Thêm ${pastedPreview.length} học sinh`}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="paste-default-team" className="font-medium text-ink-secondary">
                Tổ mặc định (nếu thiếu):
              </label>
              <select
                id="paste-default-team"
                value={pasteDefaultTeam}
                onChange={(e) => setPasteDefaultTeam(e.target.value)}
                className="px-2.5 py-1.5 border border-line rounded-md bg-subtle text-ink"
              >
                {TEAM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 text-xs text-ink-secondary">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="paste-dup-mode"
                  checked={pasteMode === 'skip'}
                  onChange={() => setPasteMode('skip')}
                />
                Bỏ qua trùng
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="paste-dup-mode"
                  checked={pasteMode === 'overwrite'}
                  onChange={() => setPasteMode('overwrite')}
                />
                Ghi đè
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="paste-textarea" className="sr-only">
              Dán danh sách tên học sinh
            </label>
            <textarea
              id="paste-textarea"
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`Nguyễn Hoàng Nam\nTrần Thị Thu Hà\nLê Gia Bảo`}
              className="w-full px-3.5 py-2.5 text-sm border border-line rounded-lg bg-subtle text-ink focus:bg-surface-elevated focus:border-accent"
            />
          </div>

          {pastedPreview.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-ink-secondary">
                Xem trước {pastedPreview.length} học sinh đã tách dòng:
              </p>
              <div className="border border-line rounded-lg max-h-48 overflow-y-auto divide-y divide-line-soft">
                {pastedPreview.map((row, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between px-3 py-2 text-xs ${
                      row.isDuplicate ? 'bg-warn-soft' : ''
                    }`}
                  >
                    <span className="font-medium text-ink">
                      {idx + 1}. {row.fullName}
                      <span className="text-ink-muted font-normal"> · {row.team}</span>
                    </span>
                    {row.isDuplicate ? (
                      <span className="text-warn font-medium">{row.duplicateReason}</span>
                    ) : (
                      <span className="text-good">Mới</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
