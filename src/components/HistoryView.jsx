import { useState, useMemo, useEffect } from 'react';
import { Search, Pencil, Trash2, Download, RotateCcw, Upload } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';
import {
  TEAM_OPTIONS,
  formatDateVN,
  formatTimeVN,
  formatSignedPoints,
  normalizeText,
} from '../utils/formatters.js';

export default function HistoryView({
  records,
  rules,
  onChanged,
  onExportExcel,
  onOpenSmartImport,
  onSuccess,
  onError,
}) {
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [ruleFilter, setRuleFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ ruleId: '', date: '', note: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const valid = new Set(records.map((r) => r.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [records]);

  const filtered = useMemo(() => {
    const nq = normalizeText(search);
    return records.filter((r) => {
      if (teamFilter !== 'all' && r.team !== teamFilter) return false;
      if (typeFilter === 'violation' && Number(r.points) >= 0) return false;
      if (typeFilter === 'bonus' && Number(r.points) <= 0) return false;
      if (ruleFilter !== 'all' && r.ruleId !== ruleFilter) return false;
      if (dateFrom && String(r.date || '').slice(0, 10) < dateFrom) return false;
      if (dateTo && String(r.date || '').slice(0, 10) > dateTo) return false;
      if (!nq) return true;
      const hay = normalizeText(`${r.studentName} ${r.team} ${r.ruleName} ${r.note} ${r.category}`);
      return hay.includes(nq);
    });
  }, [records, search, teamFilter, typeFilter, ruleFilter, dateFrom, dateTo]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const fSet = new Set(filtered.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !fSet.has(id)));
    } else {
      const ids = filtered.map((r) => r.id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const hasActiveFilter =
    search || teamFilter !== 'all' || typeFilter !== 'all' || ruleFilter !== 'all' || dateFrom || dateTo;

  const resetFilters = () => {
    setSearch('');
    setTeamFilter('all');
    setTypeFilter('all');
    setRuleFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const openEdit = (rec) => {
    setEditTarget(rec);
    setEditForm({
      ruleId: rec.ruleId || '',
      date: String(rec.date || '').slice(0, 10),
      note: rec.note || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await api.updateRecord(editTarget.id, editForm);
      onSuccess?.('Đã cập nhật bản ghi lịch sử.');
      setEditTarget(null);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.deleteRecord(deleteTarget.id);
      onSuccess?.('Đã xóa bản ghi khỏi lịch sử.');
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
      const res = await api.bulkDeleteRecords(selectedIds);
      onSuccess?.(`Đã xóa ${res.deletedCount} bản ghi khỏi lịch sử.`);
      setSelectedIds([]);
      setBulkDeleteOpen(false);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Lịch sử vi phạm & Điểm cộng
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            Đang hiển thị {filtered.length} / {records.length} bản ghi
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSmartImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Nhập thông minh
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất Excel
          </button>
        </div>
      </div>

      {/* Quick type tabs showing counts of bonus & violation entries */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full overflow-x-auto">
          {[
            { key: 'all', label: `Tất cả (${records.length})`, activeCls: 'bg-white text-slate-900 shadow-sm' },
            {
              key: 'bonus',
              label: `Điểm cộng (${records.filter((r) => Number(r.points) > 0).length})`,
              activeCls: 'bg-white text-emerald-700 shadow-sm',
            },
            {
              key: 'violation',
              label: `Vi phạm (${records.filter((r) => Number(r.points) < 0).length})`,
              activeCls: 'bg-white text-red-700 shadow-sm',
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTypeFilter(tab.key)}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                typeFilter === tab.key ? tab.activeCls : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="sm:col-span-2 lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="history-search" className="sr-only">
              Tìm kiếm lịch sử
            </label>
            <input
              id="history-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên HS, lỗi, ghi chú..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-500"
            />
          </div>
          <select
            aria-label="Lọc theo Tổ"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">Mọi Tổ</option>
            {TEAM_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc theo loại ghi nhận"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">Tất cả loại</option>
            <option value="violation">Vi phạm (-)</option>
            <option value="bonus">Điểm cộng (+)</option>
          </select>
          <select
            aria-label="Lọc theo lỗi cụ thể"
            value={ruleFilter}
            onChange={(e) => setRuleFilter(e.target.value)}
            className="sm:col-span-2 lg:col-span-4 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">Tất cả lỗi / khen thưởng</option>
            {rules.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({formatSignedPoints(r.points)})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="date-from" className="text-slate-600 font-medium">
              Từ ngày
            </label>
            <input
              id="date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-slate-50 tabular-nums"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="date-to" className="text-slate-600 font-medium">
              Đến ngày
            </label>
            <input
              id="date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-md bg-slate-50 tabular-nums"
            />
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-red-50/80 border border-red-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-red-900 tabular-nums">
            Đang chọn {selectedIds.length} bản ghi lịch sử
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Bỏ chọn
            </button>
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa hàng loạt ({selectedIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-slate-500 bg-slate-50/80 border-b border-slate-200">
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả bản ghi đang hiển thị"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-2 whitespace-nowrap">Ngày giờ</th>
                <th className="py-3 px-2">Họ và tên</th>
                <th className="py-3 px-2 whitespace-nowrap">Tổ</th>
                <th className="py-3 px-2 min-w-[210px]">Lỗi / Thành tích</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Điểm</th>
                <th className="py-3 px-2">Ghi chú</th>
                <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-sm text-slate-500">
                    Chưa có bản ghi lịch sử nào phù hợp. Thử đổi bộ lọc thời gian sang “Tất cả” hoặc nhập file thống kê.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const isBonus = Number(rec.points) > 0;
                  const checked = selectedIds.includes(rec.id);
                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        checked ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Chọn bản ghi ${rec.studentName} ${rec.ruleName}`}
                          checked={checked}
                          onChange={() => toggleSelectOne(rec.id)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap tabular-nums">
                        <p className="text-slate-900 text-xs font-mono font-medium">
                          {formatDateVN(rec.date)}
                        </p>
                        <p className="text-slate-400 text-xs font-mono">
                          {formatTimeVN(rec.createdAt)}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 font-medium text-slate-900 whitespace-nowrap">
                        {rec.studentName}
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">{rec.team}</td>
                      <td className="py-2.5 px-2">
                        <p className="text-slate-900 font-medium">{rec.ruleName}</p>
                        <p className="text-xs text-slate-500">{rec.category}</p>
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-bold font-mono tabular-nums whitespace-nowrap ${
                          isBonus ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatSignedPoints(rec.points)}
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 max-w-xs truncate">
                        {rec.note || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(rec)}
                            aria-label={`Sửa bản ghi ${rec.studentName}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            aria-label={`Xóa bản ghi ${rec.studentName}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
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

      {/* Edit Record Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Sửa bản ghi nề nếp"
        subtitle={editTarget ? `${editTarget.studentName} · ${editTarget.team}` : ''}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="edit-record-form"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </>
        }
      >
        <form id="edit-record-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="ed-rule" className="block text-xs font-medium text-slate-700 mb-1">
              Lỗi / Thành tích
            </label>
            <select
              id="ed-rule"
              value={editForm.ruleId}
              onChange={(e) => setEditForm((p) => ({ ...p, ruleId: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
            >
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({formatSignedPoints(r.points)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ed-date" className="block text-xs font-medium text-slate-700 mb-1">
              Ngày ghi nhận
            </label>
            <input
              id="ed-date"
              type="date"
              value={editForm.date}
              onChange={(e) => setEditForm((p) => ({ ...p, date: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums focus:border-blue-500"
            />
          </div>
          <div>
            <label htmlFor="ed-note" className="block text-xs font-medium text-slate-700 mb-1">
              Ghi chú
            </label>
            <input
              id="ed-note"
              type="text"
              value={editForm.note}
              onChange={(e) => setEditForm((p) => ({ ...p, note: e.target.value }))}
              placeholder="Thêm ghi chú nếu cần..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
            />
          </div>
        </form>
      </Modal>

      {/* Single Delete Record Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Xác nhận xóa bản ghi"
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
              onClick={handleDelete}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              Xóa
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Xóa bản ghi <span className="font-semibold text-slate-900">{deleteTarget?.ruleName}</span>{' '}
          của <span className="font-semibold text-slate-900">{deleteTarget?.studentName}</span> ngày{' '}
          {formatDateVN(deleteTarget?.date)}? Điểm của học sinh sẽ được tự động tính lại.
        </p>
      </Modal>

      {/* Bulk Delete Records Modal */}
      <Modal
        isOpen={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title="Xác nhận xóa hàng loạt bản ghi"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleBulkDelete}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Đang xóa...' : `Xóa ${selectedIds.length} bản ghi`}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Thầy/cô sắp xóa <span className="font-semibold text-red-700">{selectedIds.length}</span> bản ghi lịch sử đã chọn.
          Điểm của các học sinh liên quan sẽ tự động được tính lại.
        </p>
      </Modal>
    </div>
  );
}
