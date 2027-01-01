import { useState, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
} from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';
import { formatDateVN, formatSignedPoints } from '../utils/formatters.js';

const SOURCE_LABELS = {
  pdf: 'PDF số (trích xuất bảng chính xác)',
  'pdf-parser': 'PDF số (trích xuất bảng chính xác)',
  pdf_ocr: 'PDF scan / ảnh (nhận diện AI)',
  'pdf-ocr': 'PDF scan / ảnh (nhận diện AI)',
  'gemini-ocr': 'Nhận diện bảng bằng AI',
  image: 'Hình ảnh (nhận diện AI)',
  excel: 'Excel / CSV',
  'excel-parser': 'Excel / CSV',
  word: 'Word (.docx)',
  'word-parser': 'Word (.docx)',
  word_ai: 'Word (nhận diện AI)',
  'word-ai': 'Word (nhận diện AI)',
};

export default function SmartImportModal({
  isOpen,
  activeClassName,
  onClose,
  onImported,
  onError,
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState(null);

  // Import options
  const [targetMode, setTargetMode] = useState('active'); // 'active' | 'create_class'
  const [newClassName, setNewClassName] = useState('');
  const [duplicateMode, setDuplicateMode] = useState('skip');
  const [teamMode, setTeamMode] = useState('distribute');
  const [scoreColumn, setScoreColumn] = useState('hk');
  const [autoCreateStudents, setAutoCreateStudents] = useState(true);

  const resetAll = () => {
    setPreview(null);
    setParsing(false);
    setCommitting(false);
    setTargetMode('active');
    setNewClassName('');
    setDuplicateMode('skip');
    setTeamMode('distribute');
    setScoreColumn('hk');
    setAutoCreateStudents(true);
  };

  const handleClose = () => {
    if (parsing || committing) return;
    resetAll();
    onClose?.();
  };

  const processFile = async (file) => {
    if (!file) return;
    setParsing(true);
    setPreview(null);
    try {
      const res = await api.smartPreviewImport(file);
      setPreview(res);
      if (res.className) {
        setNewClassName(res.className);
        if (
          activeClassName &&
          res.className.toLowerCase() !== activeClassName.toLowerCase()
        ) {
          setTargetMode('create_class');
        }
      }
    } catch (err) {
      onError?.(err.message || 'Không thể đọc tệp này.');
    } finally {
      setParsing(false);
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    if (targetMode === 'create_class' && !newClassName.trim()) {
      onError?.('Vui lòng nhập tên lớp mới.');
      return;
    }

    setCommitting(true);
    try {
      const payload = {
        docType: preview.docType,
        targetMode,
        newClassName: targetMode === 'create_class' ? newClassName.trim() : '',
        teacherName: preview.teacherName || '',
        duplicateMode,
        teamMode,
        scoreColumn,
        autoCreateStudents,
        students: preview.students || [],
        violations: preview.violations || [],
      };
      const res = await api.smartCommitImport(payload);
      onImported?.(res);
      resetAll();
      onClose?.();
    } catch (err) {
      onError?.(err.message || 'Lỗi khi lưu dữ liệu nhập.');
    } finally {
      setCommitting(false);
    }
  };

  const isStudents = preview?.docType === 'students';
  const previewRows = preview
    ? (isStudents ? preview.students : preview.violations).slice(0, 50)
    : [];
  const totalCount = preview
    ? isStudents
      ? preview.students.length
      : preview.violations.length
    : 0;
  const hasAnyPassword = isStudents && preview?.students?.some((s) => s.hasPassword);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Nhập dữ liệu thông minh (Tự nhận diện)"
      subtitle="Một chỗ duy nhất cho PDF (mẫu VietSchool), Excel, Word, CSV hoặc hình ảnh bảng."
      size="xl"
      footer={
        <>
          <button
            type="button"
            disabled={parsing || committing}
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface-elevated border border-line rounded-lg hover:bg-hover cursor-pointer"
          >
            Đóng
          </button>
          {preview && (
            <button
              type="button"
              disabled={committing}
              onClick={handleCommit}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
            >
              {committing && <Loader2 className="w-4 h-4 animate-spin" />}
              {committing
                ? 'Đang nhập...'
                : isStudents
                ? `Xác nhận nhập ${preview.validCount} học sinh`
                : `Xác nhận nhập ${preview.validCount} bản ghi`}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Unified Dropzone */}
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
            if (f) processFile(f);
          }}
          className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
            dragActive
              ? 'border-accent bg-accent-soft'
              : 'border-line bg-subtle hover:border-ink-subtle'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.xlsx,.xls,.csv,.docx,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) processFile(f);
              e.target.value = '';
            }}
          />

          {parsing ? (
            <div className="py-3 space-y-2">
              <Loader2 className="w-7 h-7 text-accent-ink animate-spin mx-auto" />
              <p className="text-sm font-medium text-ink">
                Đang tự động nhận diện loại file và trích xuất bảng...
              </p>
              <p className="text-xs text-ink-muted">
                File ảnh hoặc PDF scan sẽ mất thêm vài giây để nhận diện chữ.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-3 text-ink-subtle mb-2">
                <FileText className="w-6 h-6" />
                <FileSpreadsheet className="w-6 h-6" />
                <ImageIcon className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-ink">
                Kéo thả tệp bất kỳ vào đây hoặc chọn từ máy
              </p>
              <p className="text-xs text-ink-muted mt-1 mb-3">
                Tự phân biệt <strong>Danh sách học sinh</strong> (Excel mẫu, có cột Tên đăng nhập/Mật khẩu)
                và <strong>Thống kê vi phạm / khen thưởng</strong> (PDF VietSchool, Word, Ảnh, Excel)
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-accent-ink bg-surface-elevated border border-accent-border rounded-lg hover:bg-accent-soft cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Chọn tệp (.pdf, .xlsx, .csv, .docx, .png, .jpg)
              </button>
            </>
          )}
        </div>

        {/* Auto-detected Preview */}
        {preview && (
          <div className="space-y-4">
            {/* Summary Strip */}
            <div className="p-4 rounded-xl bg-accent-soft border border-accent-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                  <CheckCircle2 className="w-4 h-4 text-good shrink-0" />
                  <span>
                    Đã nhận diện:{' '}
                    {isStudents ? 'Danh sách học sinh' : 'Thống kê vi phạm & khen thưởng'}
                  </span>
                  <span className="text-xs font-normal text-ink-muted">
                    ({SOURCE_LABELS[preview.source] || preview.source})
                  </span>
                </div>
                <p className="text-xs text-ink-secondary tabular-nums">
                  Tệp <span className="font-medium text-ink">{preview.fileName}</span> ·{' '}
                  <span className="font-semibold text-good">{preview.validCount}</span> dòng hợp lệ
                  {preview.className ? (
                    <>
                      {' '}
                      · Lớp phát hiện: <strong className="text-ink">{preview.className}</strong>
                    </>
                  ) : null}
                  {preview.teacherName ? (
                    <>
                      {' '}
                      · GVCN: <strong className="text-ink">{preview.teacherName}</strong>
                    </>
                  ) : null}
                  {!isStudents && (
                    <>
                      {' '}
                      · Tổng HK:{' '}
                      <strong className="text-danger font-mono">
                        {formatSignedPoints(preview.totalPointsHK)}
                      </strong>
                      {' '}· Tổng TĐ:{' '}
                      <strong className="text-danger font-mono">
                        {formatSignedPoints(preview.totalPointsTD)}
                      </strong>
                    </>
                  )}
                </p>
              </div>
            </div>

            {hasAnyPassword && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-subtle border border-line text-xs text-ink-secondary">
                <Lock className="w-4 h-4 text-good shrink-0 mt-0.5" />
                <span>
                  Phát hiện cột <strong>Mật khẩu</strong> trong file Excel. Để bảo mật, hệ thống sẽ
                  <strong> mã hóa một chiều</strong> (không lưu hoặc hiển thị lại mật khẩu gốc).
                </span>
              </div>
            )}

            {/* Import Options */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 p-4 rounded-xl bg-surface-elevated border border-line">
              {/* Target class */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">Đích nhập dữ liệu</p>
                <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                  <input
                    type="radio"
                    name="target-mode"
                    checked={targetMode === 'active'}
                    onChange={() => setTargetMode('active')}
                    className="accent-accent"
                  />
                  Nhập vào lớp hiện tại ({activeClassName || 'Lớp hiện tại'})
                </label>
                <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                  <input
                    type="radio"
                    name="target-mode"
                    checked={targetMode === 'create_class'}
                    onChange={() => setTargetMode('create_class')}
                    className="accent-accent"
                  />
                  Tạo lớp học mới tự động
                </label>
                {targetMode === 'create_class' && (
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="Tên lớp mới (VD: 12A30)"
                    className="w-full px-3 py-1.5 text-xs text-ink placeholder:text-ink-subtle border border-accent-border rounded-lg bg-accent-soft/50 focus:border-accent"
                  />
                )}
              </div>

              {/* Mode options */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">Tùy chọn xử lý</p>
                {isStudents ? (
                  <div className="flex flex-wrap gap-3 text-xs text-ink-secondary">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="team-mode"
                        checked={teamMode === 'distribute'}
                        onChange={() => setTeamMode('distribute')}
                        className="accent-accent"
                      />
                      Chia đều 4 Tổ (nếu thiếu cột Tổ)
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="team-mode"
                        checked={teamMode === 'single'}
                        onChange={() => setTeamMode('single')}
                        className="accent-accent"
                      />
                      Đặt tất cả vào Tổ 1
                    </label>
                  </div>
                ) : (
                  <div className="space-y-1.5 text-xs text-ink-secondary">
                    <div className="flex flex-wrap gap-3">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="score-col"
                          checked={scoreColumn === 'hk'}
                          onChange={() => setScoreColumn('hk')}
                          className="accent-accent"
                        />
                        Dùng Điểm HK ({formatSignedPoints(preview.totalPointsHK)})
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="score-col"
                          checked={scoreColumn === 'td'}
                          onChange={() => setScoreColumn('td')}
                          className="accent-accent"
                        />
                        Dùng Điểm TĐ ({formatSignedPoints(preview.totalPointsTD)})
                      </label>
                    </div>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoCreateStudents}
                        onChange={(e) => setAutoCreateStudents(e.target.checked)}
                        className="accent-accent"
                      />
                      Tự thêm học sinh chưa có trong lớp ({preview.newStudentCount ?? 0} em mới)
                    </label>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary pt-1">
                  <span className="text-ink-muted">Khi trùng:</span>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="dup-mode"
                      checked={duplicateMode === 'skip'}
                      onChange={() => setDuplicateMode('skip')}
                      className="accent-accent"
                    />
                    Bỏ qua trùng ({preview.duplicateCount ?? 0})
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="dup-mode"
                      checked={duplicateMode === 'overwrite'}
                      onChange={() => setDuplicateMode('overwrite')}
                      className="accent-accent"
                    />
                    {isStudents ? 'Ghi đè thông tin' : 'Vẫn nhập tất cả'}
                  </label>
                </div>
              </div>
            </div>

            {preview.duplicateCount > 0 && targetMode === 'active' && (
              <div className="flex items-center gap-2 text-xs text-warn bg-warn-soft border border-warn-border rounded-lg px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Phát hiện {preview.duplicateCount} dòng trùng với lớp hiện tại. Chọn “Bỏ qua trùng” để tránh trừ điểm 2 lần.
              </div>
            )}

            {/* Preview table */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>
                  Xem trước {previewRows.length} / {totalCount} dòng
                  {totalCount > 50 ? ' (hiển thị 50 dòng đầu, khi xác nhận sẽ nhập đầy đủ)' : ''}
                </span>
              </div>
              <div className="border border-line rounded-xl overflow-auto max-h-72 bg-surface">
                <table className="w-full text-xs">
                  <thead className="bg-subtle border-b border-line text-ink-secondary sticky top-0">
                    {isStudents ? (
                      <tr>
                        <th className="py-2 px-3 text-left">STT</th>
                        <th className="py-2 px-3 text-left">Họ và tên</th>
                        <th className="py-2 px-3 text-left">Tên đăng nhập</th>
                        <th className="py-2 px-3 text-left">Tổ</th>
                        <th className="py-2 px-3 text-left">Mật khẩu</th>
                        <th className="py-2 px-3 text-left">Kiểm tra</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="py-2 px-3 text-left">STT</th>
                        <th className="py-2 px-3 text-left">Họ tên</th>
                        <th className="py-2 px-3 text-left">Vi phạm - Khen thưởng</th>
                        <th className="py-2 px-3 text-left whitespace-nowrap">Ngày</th>
                        <th className="py-2 px-3 text-right whitespace-nowrap">Điểm</th>
                        <th className="py-2 px-3 text-left">Ghi chú</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {isStudents
                      ? previewRows.map((s) => (
                          <tr
                            key={s.index}
                            className={s.isDuplicate && targetMode === 'active' ? 'bg-warn-soft' : 'bg-surface'}
                          >
                            <td className="py-2 px-3 font-mono text-ink-subtle">{s.index}</td>
                            <td className="py-2 px-3 font-medium text-ink">{s.fullName}</td>
                            <td className="py-2 px-3 font-mono text-ink-secondary">{s.username || '—'}</td>
                            <td className="py-2 px-3 text-ink-secondary">{s.team || '(tự chia)'}</td>
                            <td className="py-2 px-3 text-ink-muted">
                              {s.hasPassword ? 'Sẽ mã hóa' : '—'}
                            </td>
                            <td className="py-2 px-3">
                              {s.isDuplicate && targetMode === 'active' ? (
                                <span className="text-warn font-medium">{s.duplicateReason}</span>
                              ) : (
                                <span className="text-good font-medium">Hợp lệ</span>
                              )}
                            </td>
                          </tr>
                        ))
                      : previewRows.map((v) => {
                          const pts = scoreColumn === 'td' ? v.pointsTD : v.pointsHK;
                          const isBonus = Number(pts) > 0;
                          return (
                            <tr
                              key={v.index}
                              className={v.isDuplicate && targetMode === 'active' ? 'bg-warn-soft' : 'bg-surface'}
                            >
                              <td className="py-2 px-3 font-mono text-ink-subtle">{v.index}</td>
                              <td className="py-2 px-3 font-medium text-ink whitespace-nowrap">
                                {v.studentName}
                                {!v.studentMatched && targetMode === 'active' && (
                                  <span className="ml-1 text-[10px] text-accent-ink">(mới)</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-ink-secondary">{v.ruleName}</td>
                              <td className="py-2 px-3 font-mono text-ink-secondary whitespace-nowrap">
                                {formatDateVN(v.date)}
                              </td>
                              <td
                                className={`py-2 px-3 text-right font-mono font-semibold whitespace-nowrap ${
                                  isBonus ? 'text-good' : 'text-danger'
                                }`}
                              >
                                {formatSignedPoints(pts)}
                              </td>
                              <td className="py-2 px-3 text-ink-muted max-w-[180px] truncate">
                                {v.note || '—'}
                              </td>
                            </tr>
                          );
                        })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
