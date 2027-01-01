import { useState } from 'react';
import {
  GraduationCap,
  LogIn,
  UserPlus,
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Cloud,
  Zap,
  FileSpreadsheet,
  ShieldCheck,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import {
  FIREBASE_PROJECT_ID,
  signInWithGoogle,
  registerWithEmail,
  loginWithEmail,
  mapAuthErrorToVietnamese,
} from '../firebase.js';
import { provisionNewTeacherWorkspace } from '../services/cloudStore.js';
import ThemeToggle from './ThemeToggle.jsx';

export default function AuthGate({ onAuthenticated, theme = 'light', onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [className, setClassName] = useState('');
  const [schoolYear, setSchoolYear] = useState('2026 - 2027');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [copiedHost, setCopiedHost] = useState(false);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyHost = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
    } catch {
      const el = document.createElement('textarea');
      el.value = currentHost;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
    }
    setCopiedHost(true);
    setTimeout(() => setCopiedHost(false), 2000);
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setErrorCode('');
    setGoogleLoading(true);
    try {
      const fbUser = await signInWithGoogle();
      const { createdClass } = await provisionNewTeacherWorkspace({
        fullName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Giáo viên',
        email: fbUser.email || '',
      });
      onAuthenticated?.({
        user: {
          id: fbUser.uid,
          fullName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Giáo viên',
          email: fbUser.email || '',
          emailVerified: fbUser.emailVerified,
        },
        createdClass,
        mode: 'google',
      });
    } catch (err) {
      setErrorCode(err?.code || '');
      setError(mapAuthErrorToVietnamese(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setErrorCode('');

    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setError('Vui lòng nhập họ và tên giáo viên.');
        return;
      }
      if (password.length < 6) {
        setError('Mật khẩu cần tối thiểu 6 ký tự.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let fbUser;
      let createdClass = null;

      if (mode === 'register') {
        fbUser = await registerWithEmail({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        });
        const ws = await provisionNewTeacherWorkspace({
          fullName: fullName.trim(),
          email: email.trim(),
          initialClassName: className.trim(),
          schoolYear: schoolYear.trim(),
        });
        createdClass = ws.createdClass;
      } else {
        fbUser = await loginWithEmail({
          email: email.trim(),
          password,
        });
        const ws = await provisionNewTeacherWorkspace({
          fullName: fbUser.displayName || '',
          email: fbUser.email || email.trim(),
        });
        createdClass = ws.createdClass;
      }

      onAuthenticated?.({
        user: {
          id: fbUser.uid,
          fullName:
            fbUser.displayName ||
            fullName.trim() ||
            fbUser.email?.split('@')[0] ||
            'Giáo viên',
          email: fbUser.email || email.trim(),
          emailVerified: fbUser.emailVerified,
        },
        createdClass,
        mode,
      });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setErrorCode(err?.code || '');
      setError(mapAuthErrorToVietnamese(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-center px-4 py-14 sm:px-6 lg:px-8 relative transition-colors duration-200">
      {onToggleTheme && (
        <div className="fixed top-4 right-4 z-20">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} showLabel />
        </div>
      )}

      <div className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
        {/* Left / Top Brand & Value Proposition */}
        <section className="lg:col-span-6 space-y-5 text-center lg:text-left">
          <div className="inline-flex items-center gap-3 justify-center lg:justify-start">
            <div className="w-11 h-11 rounded-xl bg-accent text-white flex items-center justify-center shadow-sm shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div className="text-left">
              <p className="text-lg font-bold text-ink tracking-tight leading-tight">
                Quản Lý Nề Nếp Lớp Học
              </p>
              <p className="text-xs text-ink-muted">Dành cho giáo viên chủ nhiệm</p>
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-ink tracking-tight leading-tight text-balance">
            Theo dõi nề nếp nhanh gọn, lưu trữ an toàn trên đám mây
          </h1>

          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-lg mx-auto lg:mx-0">
            Đăng nhập bằng tài khoản giáo viên để bắt đầu quản lý danh sách học sinh, ghi nhận
            vi phạm hoặc điểm cộng theo lô và xuất báo cáo tức thì.
          </p>

          <ul className="hidden sm:grid grid-cols-1 gap-3 pt-1 max-w-md mx-auto lg:mx-0 text-left">
            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent-ink flex items-center justify-center shrink-0 mt-0.5">
                <Cloud className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">Đồng bộ vĩnh viễn mọi thiết bị</p>
                <p className="text-xs text-ink-muted">
                  Dữ liệu lớp học gắn với tài khoản riêng, mở lại bất cứ lúc nào.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-good-soft text-good flex items-center justify-center shrink-0 mt-0.5">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">Ghi nhận siêu tốc & lệnh tự nhiên</p>
                <p className="text-xs text-ink-muted">
                  Chọn nhanh cả tổ hoặc gõ lệnh ngắn để cộng/trừ điểm trong 2 giây.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-subtle text-ink-secondary flex items-center justify-center shrink-0 mt-0.5">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">Nhập PDF/Excel/Word & xuất báo cáo</p>
                <p className="text-xs text-ink-muted">
                  Tự nhận diện bảng thống kê, soạn sẵn tin nhắn Zalo và Excel 3 sheet.
                </p>
              </div>
            </li>
          </ul>
        </section>

        {/* Right / Main Authentication Card */}
        <section className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="bg-surface rounded-2xl border border-line shadow-sm p-5 sm:p-7 space-y-5 transition-colors duration-200">
            <div className="space-y-1 text-center lg:text-left">
              <h2 className="text-lg sm:text-xl font-bold text-ink">
                {mode === 'register' ? 'Tạo tài khoản giáo viên' : 'Đăng nhập để tiếp tục'}
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                Hệ thống yêu cầu đăng nhập tài khoản để bảo vệ dữ liệu lớp học.
              </p>
            </div>

            {/* Google One-Click Sign-In */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || submitting}
              className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-ink bg-surface-elevated border border-line rounded-xl hover:bg-hover disabled:opacity-50 transition-colors cursor-pointer"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
              )}
              <span>
                {googleLoading ? 'Đang đăng nhập Google...' : 'Tiếp tục với Google (Nhanh nhất)'}
              </span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-line" />
              <span className="shrink-0 mx-3 text-xs text-ink-muted">hoặc dùng Email</span>
              <div className="flex-grow border-t border-line" />
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-subtle border border-line-soft rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setErrorCode('');
                }}
                className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-surface-elevated text-ink shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setErrorCode('');
                }}
                className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-surface-elevated text-ink shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Đăng ký mới
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-danger-soft border border-danger-border text-xs text-danger leading-relaxed space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>

                {errorCode === 'auth/unauthorized-domain' && FIREBASE_PROJECT_ID && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-danger-border">
                    {currentHost && (
                      <button
                        type="button"
                        onClick={handleCopyHost}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface border border-danger-border text-danger font-semibold hover:bg-hover cursor-pointer"
                      >
                        {copiedHost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedHost ? 'Đã chép tên miền' : `Chép: ${currentHost}`}
                      </button>
                    )}
                    <a
                      href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 dark:hover:bg-red-600"
                    >
                      Mở Authorized domains
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {errorCode === 'auth/operation-not-allowed' && FIREBASE_PROJECT_ID && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-danger-border">
                    <a
                      href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 dark:hover:bg-red-600"
                    >
                      Bật Email/Password trên Firebase
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label htmlFor="gate-fullname" className="block text-xs font-medium text-ink-secondary mb-1">
                    Họ và tên giáo viên <span className="text-danger">*</span>
                  </label>
                  <input
                    id="gate-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="VD: Bùi Anh Khoa"
                    className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl bg-subtle text-ink focus:bg-surface-elevated focus:border-accent"
                  />
                </div>
              )}

              <div>
                <label htmlFor="gate-email" className="block text-xs font-medium text-ink-secondary mb-1">
                  Email đăng nhập <span className="text-danger">*</span>
                </label>
                <input
                  id="gate-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="giaovien@truong.edu.vn"
                  className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl bg-subtle text-ink focus:bg-surface-elevated focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="gate-password" className="block text-xs font-medium text-ink-secondary mb-1">
                  Mật khẩu <span className="text-danger">*</span>
                </label>
                <div className="relative">
                  <input
                    id="gate-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 6 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-line rounded-xl bg-subtle text-ink focus:bg-surface-elevated focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <>
                  <div>
                    <label
                      htmlFor="gate-confirm-password"
                      className="block text-xs font-medium text-ink-secondary mb-1"
                    >
                      Nhập lại mật khẩu <span className="text-danger">*</span>
                    </label>
                    <input
                      id="gate-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu vừa tạo"
                      className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl bg-subtle text-ink focus:bg-surface-elevated focus:border-accent"
                    />
                  </div>

                  <div className="pt-2 border-t border-line-soft grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="gate-class"
                        className="block text-xs font-medium text-ink-secondary mb-1"
                      >
                        Lớp đầu tiên (tùy chọn)
                      </label>
                      <input
                        id="gate-class"
                        type="text"
                        value={className}
                        onChange={(e) => setClassName(e.target.value)}
                        placeholder="VD: 12A30"
                        className="w-full px-3.5 py-2 text-sm border border-line rounded-xl bg-subtle text-ink focus:bg-surface-elevated focus:border-accent"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gate-year"
                        className="block text-xs font-medium text-ink-secondary mb-1"
                      >
                        Năm học
                      </label>
                      <input
                        id="gate-year"
                        type="text"
                        value={schoolYear}
                        onChange={(e) => setSchoolYear(e.target.value)}
                        placeholder="2026 - 2027"
                        className="w-full px-3.5 py-2 text-sm border border-line rounded-xl bg-subtle text-ink focus:bg-surface-elevated focus:border-accent"
                      />
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting || googleLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-accent rounded-xl hover:bg-accent-hover disabled:opacity-50 transition-colors cursor-pointer mt-1"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : mode === 'register' ? (
                  <UserPlus className="w-4 h-4" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                {submitting
                  ? 'Đang xử lý...'
                  : mode === 'register'
                  ? 'Tạo tài khoản & Bắt đầu'
                  : 'Đăng nhập'}
              </button>
            </form>

            <p className="flex items-start gap-2 text-[11px] text-ink-muted leading-relaxed pt-2 border-t border-line-soft">
              <ShieldCheck className="w-4 h-4 text-good shrink-0 mt-0.5" />
              <span>
                Không có chế độ dùng thử. Mỗi giáo viên dùng tài khoản riêng để đảm bảo toàn bộ
                danh sách học sinh và điểm rèn luyện được lưu trữ bảo mật.
              </span>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
