import { useState, useEffect } from 'react';
import {
  LogIn,
  LogOut,
  UserPlus,
  AlertCircle,
  Eye,
  EyeOff,
  UserCheck,
  Cloud,
  UploadCloud,
  Loader2,
} from 'lucide-react';
import Modal from './Modal.jsx';
import {
  signInWithGoogle,
  registerWithEmail,
  loginWithEmail,
  mapAuthErrorToVietnamese,
} from '../firebase.js';
import { provisionNewTeacherWorkspace } from '../services/cloudStore.js';
import {
  hasCustomGuestData,
  getGuestClassesForMigration,
  resetGuestAfterMigration,
} from '../services/guestStore.js';
import { migrateGuestClassesToCloud } from '../services/cloudStore.js';

export default function AuthModal({
  isOpen,
  initialMode = 'login',
  authUser = null,
  classCount = 0,
  onClose,
  onAuthenticated,
  onLogout,
  onDataMigrated,
}) {
  const [mode, setMode] = useState(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [className, setClassName] = useState('');
  const [schoolYear, setSchoolYear] = useState('2026 - 2027');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [hasGuestClasses, setHasGuestClasses] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError('');
      setShowPassword(false);
      setConfirmPassword('');
      setHasGuestClasses(hasCustomGuestData());
    }
  }, [isOpen, initialMode]);

  const handleGoogleSignIn = async () => {
    setError('');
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
      onClose?.();
    } catch (err) {
      setError(mapAuthErrorToVietnamese(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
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
          fullName: fbUser.displayName || fullName.trim() || fbUser.email?.split('@')[0] || 'Giáo viên',
          email: fbUser.email || email.trim(),
          emailVerified: fbUser.emailVerified,
        },
        createdClass,
        mode,
      });
      setPassword('');
      setConfirmPassword('');
      onClose?.();
    } catch (err) {
      setError(mapAuthErrorToVietnamese(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMigrateGuestData = async () => {
    setError('');
    setMigrating(true);
    try {
      const guestClasses = getGuestClassesForMigration();
      if (guestClasses.length === 0) {
        setHasGuestClasses(false);
        return;
      }
      const migratedIds = await migrateGuestClassesToCloud(guestClasses);
      resetGuestAfterMigration();
      setHasGuestClasses(false);
      await onDataMigrated?.(migratedIds[0] || '', guestClasses.length);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Không thể đồng bộ dữ liệu lên tài khoản.');
    } finally {
      setMigrating(false);
    }
  };

  // Logged-in account summary view
  if (authUser) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Tài khoản giáo viên"
        subtitle="Dữ liệu của bạn được lưu vĩnh viễn trên đám mây."
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                onLogout?.();
                onClose?.();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Đăng xuất
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-4 rounded-xl bg-blue-50/70 border border-blue-200">
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{authUser.fullName}</p>
              <p className="text-xs text-slate-600 truncate">{authUser.email}</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            <Cloud className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>
              Đang quản lý <strong>{classCount}</strong> lớp học. Mọi thay đổi được tự động lưu vĩnh viễn
              và đồng bộ khi bạn đăng nhập lại trên thiết bị khác.
            </span>
          </div>

          {hasGuestClasses && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
              <p className="text-xs text-amber-900 leading-relaxed">
                Phát hiện bạn có dữ liệu lớp học đã tạo khi chưa đăng nhập trên máy này. Bạn có muốn
                lưu chúng lên tài khoản để dùng lâu dài không?
              </p>
              <button
                type="button"
                disabled={migrating}
                onClick={handleMigrateGuestData}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
              >
                {migrating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5" />
                )}
                {migrating ? 'Đang đồng bộ...' : 'Lưu dữ liệu khách lên tài khoản'}
              </button>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'register' ? 'Đăng ký tài khoản giáo viên' : 'Đăng nhập tài khoản'}
      subtitle="Đăng nhập để lưu vĩnh viễn lớp học & dữ liệu trên mọi thiết bị."
      size="sm"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Dùng không cần tài khoản
          </button>
          <button
            type="submit"
            form="auth-form"
            disabled={submitting || googleLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            {submitting
              ? 'Đang xử lý...'
              : mode === 'register'
              ? 'Tạo tài khoản'
              : 'Đăng nhập'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Google One-Click Permanent Sign-In */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || submitting}
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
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
          <span>{googleLoading ? 'Đang đăng nhập Google...' : 'Tiếp tục với Google (Nhanh nhất)'}</span>
        </button>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink-0 mx-3 text-[11px] text-slate-400">hoặc dùng Email</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Đăng ký mới
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form id="auth-form" onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-700 mb-1">
                Họ và tên giáo viên <span className="text-red-600">*</span>
              </label>
              <input
                id="auth-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="VD: Bùi Anh Khoa"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1">
              Email đăng nhập <span className="text-red-600">*</span>
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="giaovien@truong.edu.vn"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1">
              Mật khẩu <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'register' ? 6 : 1}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
                className="w-full pl-3 pr-9 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-slate-700 mb-1">
                  Nhập lại mật khẩu <span className="text-red-600">*</span>
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu vừa tạo"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-class" className="block text-xs font-medium text-slate-700 mb-1">
                    Tạo lớp đầu tiên (tùy chọn)
                  </label>
                  <input
                    id="auth-class"
                    type="text"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="VD: 12A30"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="auth-year" className="block text-xs font-medium text-slate-700 mb-1">
                    Năm học
                  </label>
                  <input
                    id="auth-year"
                    type="text"
                    value={schoolYear}
                    onChange={(e) => setSchoolYear(e.target.value)}
                    placeholder="2026 - 2027"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
                  />
                </div>
              </div>
            </>
          )}
        </form>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Chưa có tài khoản vẫn dùng đầy đủ tính năng (dữ liệu lưu tạm trên trình duyệt hiện tại).
          Khi đăng nhập, toàn bộ tài khoản và lớp học được lưu <strong>vĩnh viễn trên đám mây</strong>{' '}
          để mở lại bất kỳ lúc nào.
        </p>
      </div>
    </Modal>
  );
}
