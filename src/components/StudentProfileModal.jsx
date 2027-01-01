import { useEffect, useState } from 'react';
import { Zap, Lock, Loader2, Pencil } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';
import { formatDateVN, formatSignedPoints } from '../utils/formatters.js';

export default function StudentProfileModal({
  student,
  settings,
  onClose,
  onQuickLog,
  onEdit,
}) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!student?.id) {
      setRecords([]);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .getRecords({ studentId: student.id, period: 'all' })
      .then((res) => {
        if (active) setRecords(res.records || []);
      })
      .catch(() => {
        if (active) setRecords([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [student?.id]);

  if (!student) return null;

  const baseScore = settings?.baseScore ?? student.baseScore ?? 100;
  const totalPen = records
    .filter((r) => Number(r.points) < 0)
    .reduce((sum, r) => sum + Math.abs(Number(r.points) || 0), 0);
  const totalBon = records
    .filter((r) => Number(r.points) > 0)
    .reduce((sum, r) => sum + (Number(r.points) || 0), 0);

  return (
    <Modal
      isOpen={Boolean(student)}
      onClose={onClose}
      title={student.fullName}
      subtitle={`${student.studentCode || 'HS'} · ${student.team}${
        student.gender ? ` · ${student.gender}` : ''
      }`}
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              onClose?.();
              onEdit?.(student);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-ink-secondary bg-surface-elevated border border-line rounded-lg hover:bg-hover cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Sửa thông tin
          </button>
          <button
            type="button"
            onClick={() => {
              onClose?.();
              onQuickLog?.([student.id]);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer"
          >
            <Zap className="w-4 h-4" />
            Ghi nhận cho em này
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Account & score summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-subtle border border-line">
            <p className="text-xs text-ink-muted">Điểm hiện tại (kỳ lọc)</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-ink mt-1">
              {student.totalScore}đ
            </p>
            <p className="text-[11px] text-ink-muted mt-0.5">Tối đa {baseScore}đ</p>
          </div>
          <div className="p-3.5 rounded-xl bg-subtle border border-line">
            <p className="text-xs text-ink-muted">Tổng trừ (tất cả)</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-danger mt-1">
              {totalPen > 0 ? `-${Math.round(totalPen * 100) / 100}` : '0'}
            </p>
            <p className="text-[11px] text-ink-muted mt-0.5">
              {records.filter((r) => Number(r.points) < 0).length} lượt vi phạm
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-subtle border border-line">
            <p className="text-xs text-ink-muted">Tổng cộng (tất cả)</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-good mt-1">
              {totalBon > 0 ? `+${Math.round(totalBon * 100) / 100}` : '0'}
            </p>
            <p className="text-[11px] text-ink-muted mt-0.5">
              {records.filter((r) => Number(r.points) > 0).length} lượt khen thưởng
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-subtle border border-line">
            <p className="text-xs text-ink-muted">Xếp loại</p>
            <p
              className={`text-base font-bold mt-2 ${
                student.statusCode === 'good'
                  ? 'text-good'
                  : student.statusCode === 'warning'
                  ? 'text-warn'
                  : 'text-danger'
              }`}
            >
              {student.statusLabel}
            </p>
          </div>
        </div>

        {/* Metadata row (username / password hash status / note) */}
        {(student.username || student.hasPassword || student.note) && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-secondary px-3.5 py-2.5 rounded-lg bg-subtle border border-line">
            {student.username && (
              <span>
                Tên đăng nhập:{' '}
                <strong className="font-mono text-ink">{student.username}</strong>
              </span>
            )}
            {student.hasPassword && (
              <span className="inline-flex items-center gap-1 text-good font-medium">
                <Lock className="w-3.5 h-3.5" />
                Mật khẩu đã mã hóa an toàn
              </span>
            )}
            {student.note && (
              <span>
                Ghi chú: <strong className="text-ink">{student.note}</strong>
              </span>
            )}
          </div>
        )}

        {/* Full ledger */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink-secondary uppercase tracking-wider">
            Lịch sử ghi nhận của {student.fullName} ({records.length} lượt)
          </p>

          {loading ? (
            <div className="py-10 text-center text-sm text-ink-muted flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Đang tải lịch sử...
            </div>
          ) : records.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-ink-muted border border-line rounded-xl bg-subtle">
              Chưa có vi phạm hoặc điểm cộng nào được ghi nhận cho học sinh này.
            </div>
          ) : (
            <div className="border border-line rounded-xl overflow-auto max-h-72 bg-surface">
              <table className="w-full text-xs">
                <thead className="bg-subtle border-b border-line text-ink-secondary sticky top-0">
                  <tr>
                    <th className="py-2 px-3 text-left whitespace-nowrap">Ngày</th>
                    <th className="py-2 px-3 text-left">Nội dung</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Điểm</th>
                    <th className="py-2 px-3 text-left">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {records.map((r) => {
                    const isBonus = Number(r.points) > 0;
                    return (
                      <tr key={r.id} className="hover:bg-hover/60">
                        <td className="py-2 px-3 font-mono whitespace-nowrap text-ink-secondary">
                          {formatDateVN(r.date)}
                        </td>
                        <td className="py-2 px-3">
                          <p className="font-medium text-ink">{r.ruleName}</p>
                          <p className="text-[11px] text-ink-subtle">{r.category}</p>
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap ${
                            isBonus ? 'text-good' : 'text-danger'
                          }`}
                        >
                          {formatSignedPoints(r.points)}
                        </td>
                        <td className="py-2 px-3 text-ink-muted max-w-[180px] truncate">
                          {r.note || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
