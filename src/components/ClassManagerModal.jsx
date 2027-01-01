import { useState, useEffect } from 'react';
import { Plus, Trash2, Pencil, Check, X, School } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';

export default function ClassManagerModal({
  isOpen,
  classes,
  activeClassId,
  authUser,
  onClose,
  onSelectClass,
  onClassesChanged,
  onError,
  onSuccess,
}) {
  const [newName, setNewName] = useState('');
  const [newTeacher, setNewTeacher] = useState(authUser?.fullName || '');
  const [newYear, setNewYear] = useState('2026 - 2027');
  const [newBaseScore, setNewBaseScore] = useState(100);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (isOpen && authUser?.fullName) {
      setNewTeacher((prev) => prev || authUser.fullName);
    }
  }, [isOpen, authUser?.fullName]);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editTeacher, setEditTeacher] = useState('');

  const [deletingCls, setDeletingCls] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) {
      onError?.('Vui lòng nhập tên lớp (ví dụ: 12A30).');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createClass({
        className: newName.trim(),
        teacherName: newTeacher.trim() || authUser?.fullName || '',
        schoolYear: newYear.trim() || '2026 - 2027',
        baseScore: Number(newBaseScore) || 100,
      });
      const created = res?.classInfo || res?.classItem;
      setNewName('');
      onSuccess?.(`Đã tạo lớp "${created?.className || newName.trim()}".`);
      await onClassesChanged?.(created?.id || '');
    } catch (err) {
      onError?.(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (clsId) => {
    if (!editName.trim()) {
      onError?.('Tên lớp không được để trống.');
      return;
    }
    setBusy(true);
    try {
      await api.updateClass(clsId, {
        className: editName.trim(),
        teacherName: editTeacher.trim(),
      });
      setEditingId(null);
      onSuccess?.('Đã cập nhật thông tin lớp.');
      await onClassesChanged?.(activeClassId);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingCls) return;
    setBusy(true);
    try {
      await api.deleteClass(deletingCls.id);
      const deletedId = deletingCls.id;
      setDeletingCls(null);
      onSuccess?.(`Đã xóa lớp "${deletingCls.className}".`);
      await onClassesChanged?.(deletedId === activeClassId ? '' : activeClassId);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quản lý lớp học"
      subtitle="Tạo nhiều lớp khác nhau (10A1, 12A30...) và chuyển đổi dữ liệu nhanh chóng."
      size="lg"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface-elevated border border-line rounded-lg hover:bg-hover cursor-pointer"
        >
          Đóng
        </button>
      }
    >
      <div className="space-y-5">
        {/* Create new class form */}
        <form onSubmit={handleCreate} className="p-4 rounded-xl bg-subtle border border-line space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Plus className="w-4 h-4 text-accent-ink" />
            Tạo lớp học mới
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-1">
              <label htmlFor="cls-new-name" className="block text-xs text-ink-secondary mb-1">
                Tên lớp <span className="text-danger">*</span>
              </label>
              <input
                id="cls-new-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="VD: 12A30"
                className="w-full px-3 py-2 text-sm bg-surface-elevated text-ink placeholder:text-ink-subtle border border-line rounded-lg focus:border-accent"
              />
            </div>
            <div>
              <label htmlFor="cls-new-teacher" className="block text-xs text-ink-secondary mb-1">
                GVCN
              </label>
              <input
                id="cls-new-teacher"
                type="text"
                value={newTeacher}
                onChange={(e) => setNewTeacher(e.target.value)}
                placeholder="VD: Bùi Anh Khoa"
                className="w-full px-3 py-2 text-sm bg-surface-elevated text-ink placeholder:text-ink-subtle border border-line rounded-lg focus:border-accent"
              />
            </div>
            <div>
              <label htmlFor="cls-new-year" className="block text-xs text-ink-secondary mb-1">
                Năm học
              </label>
              <input
                id="cls-new-year"
                type="text"
                value={newYear}
                onChange={(e) => setNewYear(e.target.value)}
                placeholder="2025 - 2026"
                className="w-full px-3 py-2 text-sm bg-surface-elevated text-ink placeholder:text-ink-subtle border border-line rounded-lg focus:border-accent"
              />
            </div>
            <div>
              <label htmlFor="cls-new-base" className="block text-xs text-ink-secondary mb-1">
                Điểm tối đa
              </label>
              <input
                id="cls-new-base"
                type="number"
                min={10}
                max={1000}
                value={newBaseScore}
                onChange={(e) => setNewBaseScore(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface-elevated text-ink border border-line rounded-lg tabular-nums focus:border-accent"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {creating ? 'Đang tạo...' : 'Tạo lớp mới'}
            </button>
          </div>
        </form>

        {/* Class list */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
            Các lớp hiện có ({classes.length})
          </p>
          <div className="border border-line rounded-xl divide-y divide-line-soft overflow-hidden">
            {classes.map((cls) => {
              const isActive = cls.id === activeClassId;
              const isEditing = editingId === cls.id;
              return (
                <div
                  key={cls.id}
                  className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isActive ? 'bg-accent-soft' : 'bg-surface hover:bg-hover/60'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label="Tên lớp"
                        className="px-2.5 py-1.5 text-sm text-ink border border-accent-border rounded-lg bg-surface-elevated focus:border-accent"
                      />
                      <input
                        type="text"
                        value={editTeacher}
                        onChange={(e) => setEditTeacher(e.target.value)}
                        placeholder="Tên giáo viên chủ nhiệm"
                        aria-label="Giáo viên chủ nhiệm"
                        className="px-2.5 py-1.5 text-sm text-ink placeholder:text-ink-subtle border border-line rounded-lg bg-surface-elevated focus:border-accent"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectClass?.(cls.id);
                        onClose?.();
                      }}
                      className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isActive ? 'bg-accent text-white' : 'bg-subtle text-ink-muted'
                        }`}
                      >
                        <School className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink flex items-center gap-2">
                          <span className="truncate">{cls.className}</span>
                          {isActive && (
                            <span className="text-xs font-medium text-accent-ink">Đang chọn</span>
                          )}
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                          {cls.studentCount ?? 0} học sinh · {cls.recordCount ?? 0} bản ghi
                          {cls.teacherName ? ` · GVCN: ${cls.teacherName}` : ''}
                        </p>
                      </div>
                    </button>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveEdit(cls.id)}
                          aria-label="Lưu tên lớp"
                          className="p-1.5 rounded-md bg-accent text-white hover:bg-accent-hover cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Hủy sửa"
                          className="p-1.5 rounded-md border border-line text-ink-secondary hover:bg-hover cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectClass?.(cls.id);
                              onClose?.();
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-accent-ink bg-surface-elevated border border-accent-border rounded-md hover:bg-accent-soft cursor-pointer"
                          >
                            Mở lớp
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(cls.id);
                            setEditName(cls.className);
                            setEditTeacher(cls.teacherName || '');
                          }}
                          aria-label={`Sửa lớp ${cls.className}`}
                          className="p-1.5 rounded-md text-ink-muted hover:text-accent-ink hover:bg-accent-soft cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={classes.length <= 1}
                          onClick={() => setDeletingCls(cls)}
                          title={classes.length <= 1 ? 'Cần giữ lại ít nhất 1 lớp' : 'Xóa lớp'}
                          aria-label={`Xóa lớp ${cls.className}`}
                          className="p-1.5 rounded-md text-ink-muted hover:text-danger hover:bg-danger-soft disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Inline delete confirmation */}
        {deletingCls && (
          <div className="p-3.5 rounded-xl bg-danger-soft border border-danger-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-danger leading-relaxed">
              Xóa vĩnh viễn lớp <span className="font-semibold">{deletingCls.className}</span> cùng toàn bộ{' '}
              <span className="font-semibold">{deletingCls.studentCount ?? 0}</span> học sinh và{' '}
              <span className="font-semibold">{deletingCls.recordCount ?? 0}</span> bản ghi?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDeletingCls(null)}
                className="px-3 py-1.5 text-xs font-medium text-ink-secondary bg-surface-elevated border border-line rounded-md hover:bg-hover cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDelete}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 dark:hover:bg-red-600 disabled:opacity-50 cursor-pointer"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
