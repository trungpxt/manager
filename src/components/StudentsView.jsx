import { useState, useMemo, useRef } from 'react';
import {
  Search,
  Download,
  Upload,
  ClipboardPaste,
  UserPlus,
  Pencil,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';
import {
  TEAM_OPTIONS,
  normalizeText,
  parsePastedStudents,
  downloadFileFromUrl,
} from '../utils/formatters.js';

export default function StudentsView({ students, settings, period, onChanged, onError, onSuccess }) {
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [excelOpen, setExcelOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);

  // Student form fields
  const [formData, setFormData] = useState({
    studentCode: '',
    fullName: '',
    team: 'Tổ 1',
    gender: '',
    note: '',
  });
  const [saving, setSaving] = useState(false);

  // Excel import state
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [excelPreview, setExcelPreview] = useState(null);
  const [excelMode, setExcelMode] = useState('skip');
  const [uploadingExcel, setUploadingExcel] = useState(false);

  // Paste state
  const [pasteText, setPasteText] = useState('');
  const [pasteDefaultTeam, setPasteDefaultTeam] = useState('Tổ 1');
  const [pasteMode, setPasteMode] = useState('skip');

  const filtered = useMemo(() => {
    const nq = normalizeText(search);
    return students.filter((s) => {
      if (teamFilter !== 'all' && s.team !== teamFilter) return false;
      if (statusFilter !== 'all' && s.statusCode !== statusFilter) return false;
      if (!nq) return true;
      const hay = normalizeText(`${s.fullName} ${s.studentCode} ${s.team} ${s.note}`);
      return hay.includes(nq);
    });
  }, [students, search, teamFilter, statusFilter]);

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
    setFormData({ studentCode: '', fullName: '', team: 'Tổ 1', gender: 'Nam', note: '' });
    setFormOpen(true);
  };

  const openEditModal = (st) => {
    setEditingStudent(st);
    setFormData({
      studentCode: st.studentCode || '',
      fullName: st.fullName || '',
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

  const handleDownloadTemplate = async () => {
    try {
      await downloadFileFromUrl(api.getTemplateDownloadUrl(), 'mau-danh-sach-hoc-sinh.xlsx');
      onSuccess?.('Đã tải file Excel mẫu (.xlsx).');
    } catch (err) {
      onError?.(err.message);
    }
  };

  const processExcelFile = async (file) => {
    if (!file) return;
    setUploadingExcel(true);
    setExcelPreview(null);
    try {
      const res = await api.previewExcelFile(file);
      setExcelPreview(res);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setUploadingExcel(false);
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!excelPreview?.rows?.length) return;
    setSaving(true);
    try {
      const res = await api.importStudentsBulk(excelPreview.rows, excelMode);
      onSuccess?.(
        `Đã nhập Excel: thêm mới ${res.added}, cập nhật ${res.updated}, bỏ qua ${res.skipped}.`
      );
      setExcelOpen(false);
      setExcelPreview(null);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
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
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Danh sách học sinh
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            Tổng {students.length} học sinh · Điểm tối đa {settings?.baseScore ?? 100}đ ({periodLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            Tải file Excel mẫu (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => {
              setExcelPreview(null);
              setExcelOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-blue-600" />
            Nhập từ Excel
          </button>
          <button
            type="button"
            onClick={() => setPasteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardPaste className="w-4 h-4 text-emerald-600" />
            Dán nhanh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Thêm học sinh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="student-search-input" className="sr-only">
            Tìm kiếm học sinh tiếng Việt không dấu
          </label>
          <input
            id="student-search-input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên (hỗ trợ không dấu), mã HS, ghi chú..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Lọc theo Tổ"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-500"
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
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-500"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="good">Tốt</option>
            <option value="warning">Cần chú ý</option>
            <option value="danger">Báo động</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-slate-500 bg-slate-50/80 border-b border-slate-200">
                <th className="py-3 pl-4 pr-2 w-12">STT</th>
                <th className="py-3 px-2 whitespace-nowrap">Mã HS</th>
                <th className="py-3 px-2">Họ và tên</th>
                <th className="py-3 px-2 whitespace-nowrap">Tổ</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Điểm gốc</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Trừ</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Cộng</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Tổng</th>
                <th className="py-3 px-2 whitespace-nowrap">Trạng thái</th>
                <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center text-sm text-slate-500">
                    {students.length === 0
                      ? 'Danh sách lớp đang trống. Thầy/cô hãy nhập từ Excel, dán nhanh hoặc thêm từng học sinh.'
                      : 'Không có học sinh nào khớp bộ lọc hiện tại.'}
                  </td>
                </tr>
              ) : (
                filtered.map((st, idx) => {
                  const statusColor =
                    st.statusCode === 'good'
                      ? 'text-emerald-700'
                      : st.statusCode === 'warning'
                      ? 'text-amber-700'
                      : 'text-red-700';
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 pl-4 pr-2 text-slate-400 font-mono text-xs tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 font-mono text-xs tabular-nums whitespace-nowrap">
                        {st.studentCode}
                      </td>
                      <td className="py-2.5 px-2">
                        <p className="font-medium text-slate-900">{st.fullName}</p>
                        {(st.gender || st.note) && (
                          <p className="text-xs text-slate-500">
                            {[st.gender, st.note].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-slate-700 whitespace-nowrap">{st.team}</td>
                      <td className="py-2.5 px-2 text-right text-slate-500 font-mono tabular-nums">
                        {st.baseScore}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                          st.penaltyPoints > 0 ? 'text-red-600 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        {st.penaltyPoints > 0 ? `-${st.penaltyPoints}` : '0'}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                          st.bonusPoints > 0 ? 'text-emerald-700 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        {st.bonusPoints > 0 ? `+${st.bonusPoints}` : '0'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-slate-900 font-mono tabular-nums">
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
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(st)}
                            aria-label={`Xóa ${st.fullName}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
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
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="student-form"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang lưu...' : editingStudent ? 'Lưu thay đổi' : 'Thêm học sinh'}
            </button>
          </>
        }
      >
        <form id="student-form" onSubmit={handleSaveStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="st-code" className="block text-xs font-medium text-slate-700 mb-1">
                Mã học sinh (tự sinh nếu trống)
              </label>
              <input
                id="st-code"
                type="text"
                value={formData.studentCode}
                onChange={(e) => setFormData((p) => ({ ...p, studentCode: e.target.value }))}
                placeholder="VD: HS016"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="st-team" className="block text-xs font-medium text-slate-700 mb-1">
                Tổ
              </label>
              <select
                id="st-team"
                value={formData.team}
                onChange={(e) => setFormData((p) => ({ ...p, team: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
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
              <label htmlFor="st-name" className="block text-xs font-medium text-slate-700 mb-1">
                Họ và tên <span className="text-red-600">*</span>
              </label>
              <input
                id="st-name"
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Nguyễn Văn A"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="st-gender" className="block text-xs font-medium text-slate-700 mb-1">
                Giới tính
              </label>
              <select
                id="st-gender"
                value={formData.gender}
                onChange={(e) => setFormData((p) => ({ ...p, gender: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
              >
                <option value="">-- Chọn --</option>
                <option value="Nam">Nam</option>
                <option value="Nữ">Nữ</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="st-note" className="block text-xs font-medium text-slate-700 mb-1">
              Ghi chú
            </label>
            <input
              id="st-note"
              type="text"
              value={formData.note}
              onChange={(e) => setFormData((p) => ({ ...p, note: e.target.value }))}
              placeholder="VD: Tổ trưởng, Lớp phó..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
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
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleDeleteStudent}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              Xóa
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Xóa học sinh <span className="font-semibold text-slate-900">{deleteTarget?.fullName}</span>{' '}
          sẽ đồng thời xóa các bản ghi vi phạm/điểm cộng liên quan. Thầy/cô có chắc chắn không?
        </p>
      </Modal>

      {/* Excel Import Preview Modal */}
      <Modal
        isOpen={excelOpen}
        onClose={() => setExcelOpen(false)}
        title="Nhập danh sách học sinh từ Excel"
        subtitle="Hỗ trợ tệp .xlsx, .xls, .csv. Hệ thống tự động nhận diện tên cột linh hoạt."
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setExcelOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            {excelPreview && (
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmExcelImport}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : `Xác nhận nhập (${excelPreview.validCount} dòng)`}
              </button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer?.files?.[0];
              if (f) processExcelFile(f);
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              dragActive
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) processExcelFile(f);
                e.target.value = '';
              }}
            />
            <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800">
              {uploadingExcel
                ? 'Đang đọc tệp Excel...'
                : 'Kéo thả tệp Excel (.xlsx, .xls, .csv) vào đây'}
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-3">
              Cột nhận diện: Mã HS, Họ và tên, Tổ, Giới tính, Ghi chú (không phân biệt hoa/thường)
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 cursor-pointer"
            >
              Chọn tệp từ máy
            </button>
          </div>

          {excelPreview && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                <p className="text-slate-700">
                  Tệp <span className="font-semibold">{excelPreview.fileName}</span> ·{' '}
                  <span className="font-semibold text-emerald-700">
                    {excelPreview.validCount} dòng hợp lệ
                  </span>
                  {excelPreview.duplicateCount > 0 && (
                    <>
                      {' '}
                      ·{' '}
                      <span className="font-semibold text-amber-700 inline-flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {excelPreview.duplicateCount} dòng trùng tên/mã HS
                      </span>
                    </>
                  )}
                </p>

                {excelPreview.duplicateCount > 0 && (
                  <div className="flex items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="excel-dup-mode"
                        checked={excelMode === 'skip'}
                        onChange={() => setExcelMode('skip')}
                      />
                      Bỏ qua trùng
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="excel-dup-mode"
                        checked={excelMode === 'overwrite'}
                        onChange={() => setExcelMode('overwrite')}
                      />
                      Ghi đè
                    </label>
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 text-left">Dòng</th>
                      <th className="py-2 px-3 text-left">Mã HS</th>
                      <th className="py-2 px-3 text-left">Họ và tên</th>
                      <th className="py-2 px-3 text-left">Tổ</th>
                      <th className="py-2 px-3 text-left">Giới tính</th>
                      <th className="py-2 px-3 text-left">Kiểm tra</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {excelPreview.rows.map((r, i) => (
                      <tr key={i} className={r.isDuplicate ? 'bg-amber-50/70' : 'bg-white'}>
                        <td className="py-2 px-3 font-mono text-slate-400">{r.rowIndex}</td>
                        <td className="py-2 px-3 font-mono">{r.studentCode || '(tự sinh)'}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{r.fullName}</td>
                        <td className="py-2 px-3">{r.team}</td>
                        <td className="py-2 px-3">{r.gender || '—'}</td>
                        <td className="py-2 px-3">
                          {r.isDuplicate ? (
                            <span className="text-amber-700 font-medium">{r.duplicateReason}</span>
                          ) : (
                            <span className="text-emerald-700 font-medium">Hợp lệ</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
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
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving || pastedPreview.length === 0}
              onClick={handleConfirmPasteImport}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang nhập...' : `Thêm ${pastedPreview.length} học sinh`}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="paste-default-team" className="font-medium text-slate-700">
                Tổ mặc định (nếu thiếu):
              </label>
              <select
                id="paste-default-team"
                value={pasteDefaultTeam}
                onChange={(e) => setPasteDefaultTeam(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-white"
              >
                {TEAM_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 text-xs">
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
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-blue-500"
            />
          </div>

          {pastedPreview.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-600">
                Xem trước {pastedPreview.length} học sinh đã tách dòng:
              </p>
              <div className="border border-slate-200 rounded-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                {pastedPreview.map((row, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between px-3 py-2 text-xs ${
                      row.isDuplicate ? 'bg-amber-50/70' : ''
                    }`}
                  >
                    <span className="font-medium text-slate-900">
                      {idx + 1}. {row.fullName}
                      <span className="text-slate-500 font-normal"> · {row.team}</span>
                    </span>
                    {row.isDuplicate ? (
                      <span className="text-amber-700 font-medium">{row.duplicateReason}</span>
                    ) : (
                      <span className="text-emerald-700">Mới</span>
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
