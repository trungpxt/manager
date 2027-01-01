import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Save } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';
import { CATEGORY_OPTIONS, formatSignedPoints } from '../utils/formatters.js';

export default function RulesView({ rules, settings, onChanged, onSuccess, onError }) {
  const [settingsForm, setSettingsForm] = useState({
    className: settings?.className || 'Lớp 10A1',
    schoolYear: settings?.schoolYear || '2026 - 2027',
    teacherName: settings?.teacherName || '',
    baseScore: settings?.baseScore ?? 100,
    warningThreshold: settings?.warningThreshold ?? 90,
    dangerThreshold: settings?.dangerThreshold ?? 80,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [ruleForm, setRuleForm] = useState({
    name: '',
    type: 'violation',
    pointsAbs: 2,
    category: 'Nề nếp',
  });
  const [savingRule, setSavingRule] = useState(false);

  useEffect(() => {
    if (settings) {
      setSettingsForm({
        className: settings.className || 'Lớp 10A1',
        schoolYear: settings.schoolYear || '2026 - 2027',
        teacherName: settings.teacherName || '',
        baseScore: settings.baseScore ?? 100,
        warningThreshold: settings.warningThreshold ?? 90,
        dangerThreshold: settings.dangerThreshold ?? 80,
      });
    }
  }, [settings]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.updateSettings({
        ...settingsForm,
        baseScore: Number(settingsForm.baseScore),
        warningThreshold: Number(settingsForm.warningThreshold),
        dangerThreshold: Number(settingsForm.dangerThreshold),
      });
      onSuccess?.('Đã cập nhật cấu hình lớp học và điểm gốc mặc định.');
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const openAddRule = (defaultType = 'violation') => {
    setEditingRule(null);
    setRuleForm({
      name: '',
      type: defaultType,
      pointsAbs: 2,
      category: defaultType === 'bonus' ? 'Khen thưởng' : 'Nề nếp',
    });
    setModalOpen(true);
  };

  const openEditRule = (rule) => {
    setEditingRule(rule);
    setRuleForm({
      name: rule.name,
      type: Number(rule.points) > 0 ? 'bonus' : 'violation',
      pointsAbs: Math.abs(Number(rule.points)),
      category: rule.category || 'Nề nếp',
    });
    setModalOpen(true);
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    const abs = Number(ruleForm.pointsAbs);
    if (!ruleForm.name.trim()) {
      onError?.('Vui lòng nhập tên lỗi hoặc thành tích.');
      return;
    }
    if (!Number.isFinite(abs) || abs <= 0 || abs > 100) {
      onError?.('Số điểm phải nằm trong khoảng từ 1 đến 100.');
      return;
    }
    const signedPoints = ruleForm.type === 'bonus' ? abs : -abs;
    setSavingRule(true);
    try {
      if (editingRule) {
        await api.updateRule(editingRule.id, {
          name: ruleForm.name.trim(),
          points: signedPoints,
          category: ruleForm.category,
        });
        onSuccess?.(`Đã cập nhật quy chế "${ruleForm.name.trim()}".`);
      } else {
        await api.createRule({
          name: ruleForm.name.trim(),
          points: signedPoints,
          category: ruleForm.category,
        });
        onSuccess?.(`Đã thêm quy chế "${ruleForm.name.trim()}".`);
      }
      setModalOpen(false);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async () => {
    if (!deleteTarget) return;
    setSavingRule(true);
    try {
      await api.deleteRule(deleteTarget.id);
      onSuccess?.(`Đã xóa quy chế "${deleteTarget.name}".`);
      setDeleteTarget(null);
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSavingRule(false);
    }
  };

  const violations = rules.filter((r) => Number(r.points) < 0);
  const bonuses = rules.filter((r) => Number(r.points) > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
            Quy chế điểm & Cài đặt lớp
          </h1>
          <p className="text-sm text-ink-muted mt-0.5">
            Tùy chỉnh điểm gốc mặc định và danh mục lỗi vi phạm / điểm cộng áp dụng tự động.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAddRule('violation')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover whitespace-nowrap shrink-0 self-start lg:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Thêm lỗi / điểm cộng
        </button>
      </div>

      {/* Class & Base Score Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-surface rounded-xl border border-line p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Thông tin lớp & Điểm gốc mặc định</h2>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Đang lưu...' : 'Lưu cài đặt'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cfg-class" className="block text-xs font-medium text-ink-secondary mb-1">
              Tên lớp
            </label>
            <input
              id="cfg-class"
              type="text"
              value={settingsForm.className}
              onChange={(e) => setSettingsForm((p) => ({ ...p, className: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="cfg-teacher" className="block text-xs font-medium text-ink-secondary mb-1">
              Giáo viên chủ nhiệm
            </label>
            <input
              id="cfg-teacher"
              type="text"
              value={settingsForm.teacherName}
              onChange={(e) => setSettingsForm((p) => ({ ...p, teacherName: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="cfg-year" className="block text-xs font-medium text-ink-secondary mb-1">
              Năm học
            </label>
            <input
              id="cfg-year"
              type="text"
              value={settingsForm.schoolYear}
              onChange={(e) => setSettingsForm((p) => ({ ...p, schoolYear: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="cfg-base" className="block text-xs font-medium text-ink-secondary mb-1">
              Điểm gốc / Giới hạn tối đa
            </label>
            <input
              id="cfg-base"
              type="number"
              min={10}
              max={1000}
              value={settingsForm.baseScore}
              onChange={(e) => setSettingsForm((p) => ({ ...p, baseScore: e.target.value }))}
              className="w-full px-3 py-2 text-sm font-mono bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="cfg-warn" className="block text-xs font-medium text-ink-secondary mb-1">
              Ngưỡng cần chú ý (&lt; điểm)
            </label>
            <input
              id="cfg-warn"
              type="number"
              min={0}
              max={1000}
              value={settingsForm.warningThreshold}
              onChange={(e) =>
                setSettingsForm((p) => ({ ...p, warningThreshold: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm font-mono bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="cfg-danger" className="block text-xs font-medium text-ink-secondary mb-1">
              Ngưỡng báo động (&lt; điểm)
            </label>
            <input
              id="cfg-danger"
              type="number"
              min={0}
              max={1000}
              value={settingsForm.dangerThreshold}
              onChange={(e) =>
                setSettingsForm((p) => ({ ...p, dangerThreshold: e.target.value }))
              }
              className="w-full px-3 py-2 text-sm font-mono bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent tabular-nums"
            />
          </div>
        </div>
      </form>

      {/* Rules Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Violations */}
        <section className="bg-surface rounded-xl border border-line overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
            <h2 className="text-sm font-semibold text-ink">
              Lỗi vi phạm (trừ điểm) · {violations.length}
            </h2>
            <button
              type="button"
              onClick={() => openAddRule('violation')}
              className="text-xs font-medium text-danger hover:underline cursor-pointer"
            >
              + Thêm lỗi
            </button>
          </div>
          <div className="divide-y divide-line-soft">
            {violations.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-hover/60 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{rule.name}</p>
                  <p className="text-xs text-ink-muted">{rule.category}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold font-mono text-danger tabular-nums">
                    {formatSignedPoints(rule.points)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditRule(rule)}
                    aria-label={`Sửa ${rule.name}`}
                    className="p-1.5 rounded-md text-ink-muted hover:text-accent-ink hover:bg-accent-soft cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(rule)}
                    aria-label={`Xóa ${rule.name}`}
                    className="p-1.5 rounded-md text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bonuses */}
        <section className="bg-surface rounded-xl border border-line overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
            <h2 className="text-sm font-semibold text-ink">
              Khen thưởng (cộng điểm) · {bonuses.length}
            </h2>
            <button
              type="button"
              onClick={() => openAddRule('bonus')}
              className="text-xs font-medium text-good hover:underline cursor-pointer"
            >
              + Thêm điểm cộng
            </button>
          </div>
          <div className="divide-y divide-line-soft">
            {bonuses.map((rule) => (
              <div
                key={rule.id}
                className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-hover/60 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{rule.name}</p>
                  <p className="text-xs text-ink-muted">{rule.category}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold font-mono text-good tabular-nums">
                    {formatSignedPoints(rule.points)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditRule(rule)}
                    aria-label={`Sửa ${rule.name}`}
                    className="p-1.5 rounded-md text-ink-muted hover:text-accent-ink hover:bg-accent-soft cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(rule)}
                    aria-label={`Xóa ${rule.name}`}
                    className="p-1.5 rounded-md text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Add/Edit Rule Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRule ? 'Cập nhật quy chế điểm' : 'Thêm lỗi / điểm cộng mới'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface border border-line rounded-lg hover:bg-hover cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="rule-form"
              disabled={savingRule}
              className="px-4 py-2 text-sm font-medium text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
            >
              {savingRule ? 'Đang lưu...' : 'Lưu quy chế'}
            </button>
          </>
        }
      >
        <form id="rule-form" onSubmit={handleSaveRule} className="space-y-4">
          <div className="flex items-center gap-2 p-1 bg-subtle border border-line-soft rounded-lg">
            <button
              type="button"
              onClick={() =>
                setRuleForm((p) => ({
                  ...p,
                  type: 'violation',
                  category: p.category === 'Khen thưởng' ? 'Nề nếp' : p.category,
                }))
              }
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                ruleForm.type === 'violation'
                  ? 'bg-surface-elevated text-danger shadow-sm'
                  : 'text-ink-secondary'
              }`}
            >
              Lỗi vi phạm (Trừ điểm)
            </button>
            <button
              type="button"
              onClick={() =>
                setRuleForm((p) => ({ ...p, type: 'bonus', category: 'Khen thưởng' }))
              }
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                ruleForm.type === 'bonus'
                  ? 'bg-surface-elevated text-good shadow-sm'
                  : 'text-ink-secondary'
              }`}
            >
              Khen thưởng (Cộng điểm)
            </button>
          </div>

          {/* Quick familiar presets when adding a new rule */}
          {!editingRule && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-ink-muted">Chọn nhanh mẫu quen thuộc:</p>
              <div className="flex flex-wrap gap-1.5">
                {(ruleForm.type === 'violation'
                  ? [
                      { name: 'Nói chuyện riêng', pointsAbs: 2, category: 'Nề nếp' },
                      { name: 'Vô lễ với giáo viên', pointsAbs: 10, category: 'Nề nếp' },
                      { name: 'Không làm bài tập', pointsAbs: 3, category: 'Học tập' },
                      { name: 'Xả rác bừa bãi', pointsAbs: 2, category: 'Nề nếp' },
                      { name: 'Quay cóp / Gian lận', pointsAbs: 5, category: 'Học tập' },
                      { name: 'Bỏ tiết', pointsAbs: 5, category: 'Chuyên cần' },
                    ]
                  : [
                      { name: 'Phát biểu tốt', pointsAbs: 2, category: 'Khen thưởng' },
                      { name: 'Giúp đỡ bạn', pointsAbs: 2, category: 'Khen thưởng' },
                      { name: 'Nhặt được của rơi trả lại', pointsAbs: 5, category: 'Khen thưởng' },
                      { name: 'Tiến bộ trong học tập', pointsAbs: 3, category: 'Khen thưởng' },
                    ]
                ).map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      setRuleForm((p) => ({
                        ...p,
                        name: preset.name,
                        pointsAbs: preset.pointsAbs,
                        category: preset.category,
                      }))
                    }
                    className="px-2.5 py-1 text-xs rounded-md border border-line bg-subtle text-ink-secondary hover:bg-accent-soft hover:border-accent-border hover:text-accent-ink transition-colors cursor-pointer"
                  >
                    {preset.name} ({ruleForm.type === 'bonus' ? '+' : '-'}
                    {preset.pointsAbs}đ)
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="rl-name" className="block text-xs font-medium text-ink-secondary mb-1">
              Tên lỗi / thành tích <span className="text-danger">*</span>
            </label>
            <input
              id="rl-name"
              type="text"
              required
              value={ruleForm.name}
              onChange={(e) => setRuleForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="VD: Không mang sách giáo khoa"
              className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="rl-points" className="block text-xs font-medium text-ink-secondary mb-1">
                Số điểm {ruleForm.type === 'bonus' ? 'cộng' : 'trừ'}
              </label>
              <input
                id="rl-points"
                type="number"
                min={1}
                max={100}
                step="0.5"
                required
                value={ruleForm.pointsAbs}
                onChange={(e) => setRuleForm((p) => ({ ...p, pointsAbs: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="rl-cat" className="block text-xs font-medium text-ink-secondary mb-1">
                Nhóm
              </label>
              <select
                id="rl-cat"
                value={ruleForm.category}
                onChange={(e) => setRuleForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-subtle text-ink border border-line rounded-lg focus:bg-surface-elevated focus:border-accent"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Delete Rule Confirm Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Xác nhận xóa quy chế"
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
              disabled={savingRule}
              onClick={handleDeleteRule}
              className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 dark:hover:bg-red-600 disabled:opacity-50 cursor-pointer"
            >
              Xóa
            </button>
          </>
        }
      >
        <p className="text-sm text-ink-secondary leading-relaxed">
          Bạn có chắc muốn xóa mục <span className="font-semibold text-ink">{deleteTarget?.name}</span>?
          Các bản ghi lịch sử đã tạo trước đó vẫn sẽ được giữ lại.
        </p>
      </Modal>
    </div>
  );
}
