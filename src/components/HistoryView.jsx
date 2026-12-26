import { useState, useMemo } from 'react';
import { Search, Pencil, Trash2, Download, RotateCcw } from 'lucide-react';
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
  onSuccess,
  onError,
}) {
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [ruleFilter, setRuleFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ ruleId: '', date: '', note: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Lịch sử vi phạm & Điểm cộng
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            Đang hiển thị {filtered.length} / {records.length} bản ghi
          </p>
        </div>
        <button
          type="button"
          onClick={onExportExcel}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Xuất báo cáo Excel
        </button>
      </div>

      {/* Quick type tabs showing counts of bonus & violation entries */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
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
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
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
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-4 relative">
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
            className="md:col-span-2 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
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
            className="md:col-span-2 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">Tất cả loại</option>
            <option value="violation">Vi phạm (-)</option>
            <option value="bonus">Điểm cộng (+)</option>
          </select>
          <select
            aria-label="Lọc theo lỗi cụ thể"
            value={ruleFilter}
            onChange={(e) => setRuleFilter(e.target.value)}
            className="md:col-span-4 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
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

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-slate-500 bg-slate-50/80 border-b border-slate-200">
                <th className="py-3 pl-4 pr-2 whitespace-nowrap">Ngày giờ</th>
                <th className="py-3 px-2">Họ và tên</th>
                <th className="py-3 px-2 whitespace-nowrap">Tổ</th>
                <th className="py-3 px-2">Lỗi / Thành tích</th>
                <th className="py-3 px-2 text-right whitespace-nowrap">Điểm</th>
                <th className="py-3 px-2">Ghi chú</th>
                <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-sm text-slate-500">
                    Chưa có bản ghi lịch sử nào phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const isBonus = Number(rec.points) > 0;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 pl-4 pr-2 whitespace-nowrap tabular-nums">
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

      {/* Delete Record Modal */}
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
    </div>
  );
}
