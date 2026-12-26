import { useState, useEffect, useCallback, useRef } from 'react';
import {
  LayoutDashboard,
  Zap,
  Users,
  SlidersHorizontal,
  History,
  RefreshCw,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';
import { api } from './services/api.js';
import { PERIOD_OPTIONS, downloadFileFromUrl } from './utils/formatters.js';
import DashboardView from './components/DashboardView.jsx';
import QuickLogView from './components/QuickLogView.jsx';
import StudentsView from './components/StudentsView.jsx';
import RulesView from './components/RulesView.jsx';
import HistoryView from './components/HistoryView.jsx';
import ZaloModal from './components/ZaloModal.jsx';
import Toast from './components/Toast.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'quicklog', label: 'Ghi nhận nhanh', shortLabel: 'Ghi nhanh', icon: Zap },
  { id: 'students', label: 'Học sinh', shortLabel: 'Học sinh', icon: Users },
  { id: 'rules', label: 'Quy chế điểm', shortLabel: 'Quy chế', icon: SlidersHorizontal },
  { id: 'history', label: 'Lịch sử', shortLabel: 'Lịch sử', icon: History },
];

export default function App() {
  const [activeView, setActiveView] = useState('dashboard');
  const [period, setPeriod] = useState('week');

  const [students, setStudents] = useState([]);
  const [rules, setRules] = useState([]);
  const [settings, setSettings] = useState(null);
  const [records, setRecords] = useState([]);
  const [stats, setStats] = useState(null);

  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  // Zalo modal
  const [zaloOpen, setZaloOpen] = useState(false);
  const [zaloLoading, setZaloLoading] = useState(false);
  const [zaloMessage, setZaloMessage] = useState('');

  // Toast with undo support
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((payload) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const next =
      typeof payload === 'string'
        ? { type: 'success', message: payload, undoIds: null }
        : { type: payload.type || 'success', message: payload.message, undoIds: payload.undoIds || null };
    setToast(next);
    const duration = next.undoIds?.length ? 7000 : 4000;
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, duration);
  }, []);

  const showError = useCallback(
    (msg) => showToast({ type: 'error', message: msg || 'Đã xảy ra lỗi.' }),
    [showToast]
  );

  const loadAll = useCallback(
    async (targetPeriod = period) => {
      setApiError('');
      try {
        const [stRes, rlRes, rcRes, statRes] = await Promise.all([
          api.getStudents({ period: targetPeriod }),
          api.getRules(),
          api.getRecords({ period: targetPeriod }),
          api.getStats(targetPeriod),
        ]);
        setStudents(stRes.students || []);
        setRules(rlRes.rules || []);
        setSettings(rlRes.settings || statRes.settings || null);
        setRecords(rcRes.records || []);
        setStats(statRes);
      } catch (err) {
        setApiError(err.message || 'Không thể tải dữ liệu từ máy chủ.');
      } finally {
        setLoading(false);
      }
    },
    [period]
  );

  useEffect(() => {
    loadAll(period);
  }, [period, loadAll]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleUndoBatch = async (undoIds) => {
    if (!undoIds?.length) return;
    try {
      await api.undoBatchRecords(undoIds);
      showToast({ type: 'info', message: `Đã hoàn tác ${undoIds.length} bản ghi vừa tạo.` });
      await loadAll(period);
    } catch (err) {
      showError(err.message);
    }
  };

  const handleRecordsCreated = async ({ message, undoIds }) => {
    showToast({ type: 'success', message, undoIds });
    await loadAll(period);
  };

  const handleOpenZalo = async () => {
    setZaloOpen(true);
    setZaloLoading(true);
    try {
      const res = await api.getZaloSummary(period);
      setZaloMessage(res.message || '');
    } catch (err) {
      showError(err.message);
      setZaloOpen(false);
    } finally {
      setZaloLoading(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      const fileName = `bao-cao-ne-nep-${period}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      await downloadFileFromUrl(api.getReportDownloadUrl(period), fileName);
      showToast('Đã xuất báo cáo Excel 3 sheet (.xlsx).');
    } catch (err) {
      showError(err.message);
    }
  };

  const handleClearDemo = async () => {
    try {
      const res = await api.clearDemoData();
      showToast(res.message || 'Đã xóa dữ liệu mẫu.');
      await loadAll(period);
    } catch (err) {
      showError(err.message);
    }
  };

  const handleRestoreDemo = async () => {
    try {
      const res = await api.restoreDemoData();
      showToast(res.message || 'Đã khôi phục dữ liệu mẫu.');
      await loadAll(period);
    } catch (err) {
      showError(err.message);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#f4f7fb] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 lg:w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <span className="font-bold text-slate-900 text-sm tracking-tight whitespace-nowrap truncate">
            Nề Nếp Lớp Học
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-semibold text-slate-700 truncate">
            {settings?.className || 'Lớp 10A1'}
          </p>
          <p className="truncate">{settings?.teacherName || 'Giáo viên chủ nhiệm'}</p>
          <p className="tabular-nums">Sĩ số: {students.length} học sinh</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (compact, clean 3 zones) */}
        <header className="h-14 md:h-16 bg-white border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <div className="md:hidden w-7 h-7 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            <span className="font-semibold text-sm sm:text-base text-slate-900 truncate whitespace-nowrap">
              {NAV_ITEMS.find((n) => n.id === activeView)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Compact select on mobile to prevent title truncation */}
            <select
              aria-label="Chọn khoảng thời gian"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="sm:hidden px-2.5 py-1.5 text-xs font-medium bg-slate-100 border border-slate-200 rounded-lg text-slate-800"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Segmented control on tablet/desktop */}
            <div className="hidden sm:flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriod(opt.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    period === opt.value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {activeView !== 'quicklog' && (
              <button
                type="button"
                onClick={() => setActiveView('quicklog')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                Ghi nhận nhanh
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 md:pb-8 max-w-[1400px] w-full mx-auto">
          {apiError && (
            <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={() => loadAll(period)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 self-start sm:self-auto cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử lại
              </button>
            </div>
          )}

          {activeView === 'dashboard' && (
            <DashboardView
              stats={stats}
              loading={loading}
              period={period}
              onClearDemo={handleClearDemo}
              onRestoreDemo={handleRestoreDemo}
              onOpenZalo={handleOpenZalo}
              onExportExcel={handleExportExcel}
              onGoQuickLog={() => setActiveView('quicklog')}
              onGoStudents={() => setActiveView('students')}
            />
          )}

          {activeView === 'quicklog' && (
            <QuickLogView
              students={students}
              rules={rules}
              records={records}
              settings={settings}
              onRecordsCreated={handleRecordsCreated}
              onRecordDeleted={async (rec) => {
                try {
                  await api.deleteRecord(rec.id);
                  showToast({ type: 'info', message: `Đã xóa bản ghi "${rec.ruleName}" của ${rec.studentName}.` });
                  await loadAll(period);
                } catch (err) {
                  showError(err.message);
                }
              }}
              onError={showError}
            />
          )}

          {activeView === 'students' && (
            <StudentsView
              students={students}
              settings={settings}
              period={period}
              onChanged={() => loadAll(period)}
              onError={showError}
              onSuccess={showToast}
            />
          )}

          {activeView === 'rules' && (
            <RulesView
              rules={rules}
              settings={settings}
              onChanged={() => loadAll(period)}
              onError={showError}
              onSuccess={showToast}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              records={records}
              rules={rules}
              onChanged={() => loadAll(period)}
              onExportExcel={handleExportExcel}
              onError={showError}
              onSuccess={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (compact <= 60px, fits under 15% cap with top bar) */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-white border-t border-slate-200 grid grid-cols-5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Zalo Summary Modal */}
      <ZaloModal
        isOpen={zaloOpen}
        onClose={() => setZaloOpen(false)}
        initialMessage={zaloMessage}
        loading={zaloLoading}
        onCopied={(msg) => showToast(msg)}
      />

      {/* Undo Toast */}
      <Toast
        toast={toast}
        onDismiss={() => setToast(null)}
        onUndo={handleUndoBatch}
      />
    </div>
  );
}
