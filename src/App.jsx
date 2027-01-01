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
  Upload,
  LogOut,
  Settings2,
  UserCheck,
  Cloud,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import { api, setApiActiveClassId } from './services/api.js';
import { subscribeAuth, logoutFirebase } from './firebase.js';
import { PERIOD_OPTIONS } from './utils/formatters.js';
import { downloadReportExcel } from './utils/excelExport.js';
import { useTheme } from './utils/useTheme.js';
import AuthGate from './components/AuthGate.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import DashboardView from './components/DashboardView.jsx';
import QuickLogView from './components/QuickLogView.jsx';
import StudentsView from './components/StudentsView.jsx';
import RulesView from './components/RulesView.jsx';
import HistoryView from './components/HistoryView.jsx';
import ZaloModal from './components/ZaloModal.jsx';
import AuthModal from './components/AuthModal.jsx';
import ClassManagerModal from './components/ClassManagerModal.jsx';
import SmartImportModal from './components/SmartImportModal.jsx';
import StudentProfileModal from './components/StudentProfileModal.jsx';
import Toast from './components/Toast.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'quicklog', label: 'Ghi nhận nhanh', shortLabel: 'Ghi nhanh', icon: Zap },
  { id: 'students', label: 'Học sinh', shortLabel: 'Học sinh', icon: Users },
  { id: 'rules', label: 'Quy chế điểm', shortLabel: 'Quy chế', icon: SlidersHorizontal },
  { id: 'history', label: 'Lịch sử', shortLabel: 'Lịch sử', icon: History },
];

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [activeView, setActiveView] = useState('dashboard');
  const [period, setPeriod] = useState('week');

  // Auth & multi-class state
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState(null);
  const [classes, setClasses] = useState([]);
  const [activeClassId, setActiveClassId] = useState('');

  // Class data
  const [students, setStudents] = useState([]);
  const [rules, setRules] = useState([]);
  const [settings, setSettings] = useState(null);
  const [records, setRecords] = useState([]);
  const [stats, setStats] = useState(null);

  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [preselectedStudentIds, setPreselectedStudentIds] = useState([]);

  // Modals
  const [zaloOpen, setZaloOpen] = useState(false);
  const [zaloLoading, setZaloLoading] = useState(false);
  const [zaloMessage, setZaloMessage] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [classManagerOpen, setClassManagerOpen] = useState(false);
  const [smartImportOpen, setSmartImportOpen] = useState(false);
  const [profileStudent, setProfileStudent] = useState(null);

  // Toast with undo support
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((payload) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const next =
      typeof payload === 'string'
        ? { type: 'success', message: payload, undoIds: null }
        : {
            type: payload.type || 'success',
            message: payload.message,
            undoIds: payload.undoIds || null,
          };
    setToast(next);
    const duration = next.undoIds?.length ? 7000 : 4500;
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, duration);
  }, []);

  const formatUserError = useCallback((rawMsg) => {
    const str = String(rawMsg || 'Đã xảy ra lỗi.');
    if (str.includes('Quota exceeded')) {
      return 'Đã vượt hạn mức lưu trữ hôm nay. Hạn mức sẽ tự đặt lại vào ngày mai.';
    }
    if (str.startsWith('{') && str.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(str);
        if (String(parsed.error || '').toLowerCase().includes('permission')) {
          return 'Không có quyền truy cập dữ liệu này. Vui lòng đăng nhập lại.';
        }
        return parsed.error || 'Không thể lưu hoặc tải dữ liệu đám mây.';
      } catch {
        return 'Không thể lưu hoặc tải dữ liệu đám mây.';
      }
    }
    return str;
  }, []);

  const showError = useCallback(
    (msg) => showToast({ type: 'error', message: formatUserError(msg) }),
    [showToast, formatUserError]
  );

  const loadClassData = useCallback(
    async (targetPeriod = period, targetClassId = activeClassId) => {
      if (targetClassId !== undefined) {
        setApiActiveClassId(targetClassId);
      }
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
        setApiError(formatUserError(err.message || 'Không thể tải dữ liệu.'));
      } finally {
        setLoading(false);
      }
    },
    [period, activeClassId, formatUserError]
  );

  const refreshClasses = useCallback(
    async (preferClassId = '') => {
      try {
        const res = await api.getClasses();
        const list = res.classes || [];
        setClasses(list);
        let nextId = preferClassId || res.activeClassId || list[0]?.id || '';
        if (nextId && !list.some((c) => c.id === nextId)) {
          nextId = list[0]?.id || '';
        }
        setActiveClassId(nextId);
        setApiActiveClassId(nextId);
        return nextId;
      } catch (err) {
        setApiError(err.message || 'Không thể tải danh sách lớp.');
        return '';
      }
    },
    []
  );

  // Initial bootstrap: subscribe to Firebase Auth; only load classroom data when signed in
  useEffect(() => {
    let mounted = true;
    const unsubscribe = subscribeAuth(async (fbUser) => {
      if (!mounted) return;
      api.clearCache();
      if (fbUser) {
        setLoading(true);
        setAuthUser({
          id: fbUser.uid,
          fullName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Giáo viên',
          email: fbUser.email || '',
          emailVerified: fbUser.emailVerified,
        });
        setAuthReady(true);
        const nextId = await refreshClasses('');
        if (!mounted) return;
        await loadClassData(period, nextId);
      } else {
        setAuthUser(null);
        setClasses([]);
        setActiveClassId('');
        setApiActiveClassId('');
        setStudents([]);
        setRules([]);
        setRecords([]);
        setSettings(null);
        setStats(null);
        setApiError('');
        setLoading(false);
        setAuthReady(true);
      }
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reload when signed-in user changes period after boot
  const didBootRef = useRef(false);
  useEffect(() => {
    if (!authReady || !authUser) return;
    if (!didBootRef.current) {
      didBootRef.current = true;
      return;
    }
    loadClassData(period, activeClassId);
  }, [authReady, authUser, period, activeClassId, loadClassData]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleSelectClass = async (classId) => {
    if (!classId || classId === activeClassId) return;
    setActiveClassId(classId);
    await api.persistActiveClass(classId);
    await loadClassData(period, classId);
    const cls = classes.find((c) => c.id === classId);
    if (cls) {
      showToast(`Đã chuyển sang lớp ${cls.className}.`);
    }
  };

  const handleAuthenticated = async ({ user, createdClass, mode }) => {
    api.clearCache();
    setLoading(true);
    setAuthUser(user || null);
    setActiveView('dashboard');
    didBootRef.current = true;
    const nextId = await refreshClasses(createdClass?.id || '');
    await loadClassData(period, nextId);
    showToast(
      mode === 'register'
        ? `Đăng ký thành công! Xin chào ${user?.fullName || ''}. Dữ liệu đã được lưu đám mây.`
        : `Đăng nhập thành công! Xin chào ${user?.fullName || ''}.`
    );
  };

  const handleLogout = async () => {
    try {
      await logoutFirebase();
    } catch {
      // Ignore sign-out error
    }
    api.clearCache();
    didBootRef.current = false;
    setAuthUser(null);
    setAuthOpen(false);
    setClassManagerOpen(false);
    setSmartImportOpen(false);
    setZaloOpen(false);
    setProfileStudent(null);
    setActiveView('dashboard');
    setClasses([]);
    setActiveClassId('');
    setApiActiveClassId('');
    setStudents([]);
    setRules([]);
    setRecords([]);
    setSettings(null);
    setStats(null);
    setApiError('');
    showToast({ type: 'info', message: 'Đã đăng xuất khỏi tài khoản.' });
  };

  const handleDataMigrated = async (firstClassId, count) => {
    const nextId = await refreshClasses(firstClassId || '');
    await loadClassData(period, nextId);
    showToast(`Đã lưu ${count} lớp học từ chế độ khách lên tài khoản đám mây.`);
  };

  const handleClassesChanged = async (preferClassId) => {
    const nextId = await refreshClasses(preferClassId || '');
    await loadClassData(period, nextId);
  };

  const handleSmartImported = async (res) => {
    const targetClassId = res.targetClassId || activeClassId;
    // Historical violation PDFs (like VietSchool Sep-Dec) show immediately under 'all'
    const nextPeriod = res.docType === 'violations' ? 'all' : period;
    await refreshClasses(targetClassId);
    setPeriod(nextPeriod);
    setActiveClassId(targetClassId);
    setApiActiveClassId(targetClassId);
    await loadClassData(nextPeriod, targetClassId);

    if (res.docType === 'students') {
      showToast(
        `Đã nhập danh sách vào lớp ${res.targetClassName}: thêm ${res.added}, cập nhật ${res.updated}, bỏ qua ${res.skipped}.`
      );
      setActiveView('students');
    } else {
      showToast(
        `Đã nhập ${res.addedRecords} bản ghi vào lớp ${res.targetClassName}` +
          (res.createdStudents ? ` (tự tạo ${res.createdStudents} HS mới)` : '') +
          (res.skippedDuplicates ? `, bỏ qua ${res.skippedDuplicates} trùng` : '') +
          '.'
      );
      setActiveView('history');
    }
  };

  const handleUndoBatch = async (undoIds) => {
    if (!undoIds?.length) return;
    try {
      await api.undoBatchRecords(undoIds);
      showToast({ type: 'info', message: `Đã hoàn tác ${undoIds.length} bản ghi vừa tạo.` });
      await loadClassData(period, activeClassId);
    } catch (err) {
      showError(err.message);
    }
  };

  const handleRecordsCreated = async ({ message, undoIds }) => {
    showToast({ type: 'success', message, undoIds });
    await refreshClasses(activeClassId);
    await loadClassData(period, activeClassId);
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
      const snap = await api.getActiveClassSnapshot();
      const clsSlug = (snap?.settings?.className || settings?.className || 'lop').replace(
        /[^a-zA-Z0-9_-]/g,
        ''
      );
      const fileName = `bao-cao-${clsSlug}-${period}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      downloadReportExcel(snap, period, fileName);
      showToast('Đã xuất báo cáo Excel 3 sheet (.xlsx).');
    } catch (err) {
      showError(err.message);
    }
  };

  const handleClearDemo = async () => {
    try {
      const res = await api.clearDemoData();
      showToast(res.message || 'Đã xóa dữ liệu mẫu.');
      await refreshClasses(activeClassId);
      await loadClassData(period, activeClassId);
    } catch (err) {
      showError(err.message);
    }
  };

  const handleRestoreDemo = async () => {
    try {
      const res = await api.restoreDemoData();
      showToast(res.message || 'Đã khôi phục dữ liệu mẫu.');
      await refreshClasses(activeClassId);
      await loadClassData(period, activeClassId);
    } catch (err) {
      showError(err.message);
    }
  };

  const handleBatchQuickLog = (ids) => {
    setPreselectedStudentIds(ids);
    setActiveView('quicklog');
  };

  const clearPreselected = useCallback(() => {
    setPreselectedStudentIds([]);
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-6 text-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-accent text-white flex items-center justify-center shadow-sm">
          <GraduationCap className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-ink-secondary">
          <Loader2 className="w-4 h-4 animate-spin text-accent-ink" />
          <span>Đang kiểm tra phiên đăng nhập...</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <>
        <AuthGate onAuthenticated={handleAuthenticated} theme={theme} onToggleTheme={toggleTheme} />
        <Toast toast={toast} onDismiss={() => setToast(null)} onUndo={handleUndoBatch} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-canvas text-ink overflow-x-clip transition-colors duration-200">
      {/* Desktop & Tablet Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-56 lg:w-64 bg-surface border-r border-line shrink-0 sticky top-0 h-screen transition-colors duration-200">
        <div className="h-16 px-4 lg:px-5 flex items-center gap-2.5 border-b border-line">
          <div className="w-8 h-8 rounded-lg bg-accent text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <span className="font-bold text-ink text-sm tracking-tight whitespace-nowrap truncate">
            Nề Nếp Lớp Học
          </span>
        </div>

        {/* Class Switcher */}
        <div className="p-3 border-b border-line-soft space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted uppercase tracking-wider px-1">
            <span>Lớp đang quản lý</span>
            <button
              type="button"
              onClick={() => setClassManagerOpen(true)}
              title="Quản lý / Tạo lớp mới"
              className="inline-flex items-center gap-1 text-accent-ink hover:underline normal-case font-medium cursor-pointer"
            >
              <Settings2 className="w-3 h-3" />
              Quản lý lớp
            </button>
          </div>
          <select
            aria-label="Chọn lớp học"
            value={activeClassId}
            onChange={(e) => handleSelectClass(e.target.value)}
            className="w-full px-3 py-2 text-sm font-semibold bg-subtle border border-line rounded-lg text-ink focus:bg-surface-elevated focus:border-accent"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.className} ({cls.studentCount ?? 0} HS)
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Điều hướng chính">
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
                    ? 'bg-accent-soft text-accent-ink'
                    : 'text-ink-secondary hover:bg-hover hover:text-ink'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-accent-ink' : 'text-ink-subtle'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-line-soft">
            <button
              type="button"
              onClick={() => setSmartImportOpen(true)}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-accent-ink bg-accent-soft border border-accent-border hover:brightness-95 dark:hover:brightness-110 transition-all whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Nhập file thông minh</span>
            </button>
          </div>
        </nav>

        {/* Account footer */}
        <div className="p-3.5 lg:p-4 border-t border-line">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="w-full text-left min-w-0 rounded-lg hover:bg-hover p-1 -m-1 transition-colors cursor-pointer"
            >
              <p className="text-xs font-semibold text-ink truncate">{authUser.fullName}</p>
              <p className="text-[11px] text-ink-muted truncate">{authUser.email}</p>
              <p className="inline-flex items-center gap-1 text-[10px] font-medium text-good mt-0.5">
                <Cloud className="w-3 h-3 shrink-0" />
                Đã lưu đám mây vĩnh viễn
              </p>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary bg-subtle border border-line rounded-lg hover:bg-hover hover:text-ink transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (clean, never truncates title on 390px phone or 768px tablet) */}
        <header className="h-14 md:h-16 bg-surface border-b border-line sticky top-0 z-30 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3 transition-colors duration-200">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setClassManagerOpen(true)}
              aria-label="Quản lý / chuyển lớp học"
              className="md:hidden inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-lg bg-accent-soft border border-accent-border text-accent-ink shrink-0 max-w-[132px] cursor-pointer"
            >
              <span className="w-5 h-5 rounded-md bg-accent text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-semibold truncate">
                {settings?.className || 'Lớp học'}
              </span>
              <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
            </button>

            <span className="hidden md:inline font-semibold text-sm lg:text-base text-ink whitespace-nowrap truncate">
              {NAV_ITEMS.find((n) => n.id === activeView)?.label}
            </span>
            <span className="hidden xl:inline text-xs text-ink-muted whitespace-nowrap truncate">
              · {settings?.className || 'Lớp học'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Theme toggle (always accessible on every screen) */}
            <ThemeToggle theme={theme} onToggle={toggleTheme} className="p-1.5 sm:p-2" />

            {/* Mobile quick actions */}
            <button
              type="button"
              onClick={() => setSmartImportOpen(true)}
              aria-label="Nhập file thông minh"
              className="md:hidden p-1.5 rounded-lg text-accent-ink bg-accent-soft border border-accent-border shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              aria-label={`Tài khoản ${authUser.fullName}`}
              className="md:hidden p-1.5 rounded-lg border shrink-0 cursor-pointer text-good bg-good-soft border-good-border"
            >
              <UserCheck className="w-4 h-4" />
            </button>

            {/* Compact select on mobile & portrait tablet so title never clips */}
            <select
              aria-label="Chọn khoảng thời gian"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="lg:hidden px-2 py-1.5 text-xs font-medium bg-subtle border border-line rounded-lg text-ink"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Segmented control on desktop / landscape tablet */}
            <div className="hidden lg:flex items-center gap-1 p-1 bg-subtle border border-line-soft rounded-lg">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriod(opt.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    period === opt.value
                      ? 'bg-surface-elevated text-ink shadow-sm'
                      : 'text-ink-secondary hover:text-ink'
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
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 lg:px-3.5 lg:py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover whitespace-nowrap shrink-0 transition-colors cursor-pointer"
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
            <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-xl bg-danger-soft border border-danger-border text-sm text-danger">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={() => loadClassData(period, activeClassId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-danger bg-surface border border-danger-border rounded-lg hover:bg-hover self-start sm:self-auto cursor-pointer"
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
              theme={theme}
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
              preselectedStudentIds={preselectedStudentIds}
              onClearPreselected={clearPreselected}
              onRecordsCreated={handleRecordsCreated}
              onRecordDeleted={async (rec) => {
                try {
                  await api.deleteRecord(rec.id);
                  showToast({
                    type: 'info',
                    message: `Đã xóa bản ghi "${rec.ruleName}" của ${rec.studentName}.`,
                  });
                  await refreshClasses(activeClassId);
                  await loadClassData(period, activeClassId);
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
              onChanged={async () => {
                await refreshClasses(activeClassId);
                await loadClassData(period, activeClassId);
              }}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onViewProfile={(st) => setProfileStudent(st)}
              onBatchQuickLog={handleBatchQuickLog}
              onError={showError}
              onSuccess={showToast}
            />
          )}

          {activeView === 'rules' && (
            <RulesView
              rules={rules}
              settings={settings}
              onChanged={async () => {
                await refreshClasses(activeClassId);
                await loadClassData(period, activeClassId);
              }}
              onError={showError}
              onSuccess={showToast}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              records={records}
              rules={rules}
              onChanged={async () => {
                await refreshClasses(activeClassId);
                await loadClassData(period, activeClassId);
              }}
              onExportExcel={handleExportExcel}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onError={showError}
              onSuccess={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-[60px] pb-[env(safe-area-inset-bottom)] bg-surface border-t border-line grid grid-cols-5 transition-colors duration-200"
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
                active ? 'text-accent-ink' : 'text-ink-muted'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <ZaloModal
        isOpen={zaloOpen}
        onClose={() => setZaloOpen(false)}
        initialMessage={zaloMessage}
        loading={zaloLoading}
        onCopied={(msg) => showToast(msg)}
      />

      <AuthModal
        isOpen={authOpen}
        authUser={authUser}
        classCount={classes.length}
        onClose={() => setAuthOpen(false)}
        onLogout={handleLogout}
        onDataMigrated={handleDataMigrated}
      />

      <ClassManagerModal
        isOpen={classManagerOpen}
        classes={classes}
        activeClassId={activeClassId}
        authUser={authUser}
        onClose={() => setClassManagerOpen(false)}
        onSelectClass={handleSelectClass}
        onClassesChanged={handleClassesChanged}
        onError={showError}
        onSuccess={showToast}
      />

      <SmartImportModal
        isOpen={smartImportOpen}
        activeClassName={settings?.className || ''}
        onClose={() => setSmartImportOpen(false)}
        onImported={handleSmartImported}
        onError={showError}
      />

      <StudentProfileModal
        student={profileStudent}
        settings={settings}
        onClose={() => setProfileStudent(null)}
        onQuickLog={handleBatchQuickLog}
        onEdit={() => setActiveView('students')}
      />

      {/* Undo Toast */}
      <Toast toast={toast} onDismiss={() => setToast(null)} onUndo={handleUndoBatch} />
    </div>
  );
}
