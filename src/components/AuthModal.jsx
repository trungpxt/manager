import { useState, useEffect } from 'react';
import { LogIn, LogOut, UserPlus, AlertCircle, Eye, EyeOff, UserCheck } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../services/api.js';

export default function AuthModal({
  isOpen,
  initialMode = 'login',
  authUser = null,
  classCount = 0,
  onClose,
  onAuthenticated,
  onLogout,
}) {
  const [mode, setMode] = useState(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [className, setClassName] = useState('');
  const [schoolYear, setSchoolYear] = useState('2025 - 2026');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError('');
      setShowPassword(false);
      setConfirmPassword('');
    }
  }, [isOpen, initialMode]);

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
      const res =
        mode === 'register'
          ? await api.register({
              fullName: fullName.trim(),
              email: email.trim(),
              password,
              className: className.trim(),
              schoolYear: schoolYear.trim(),
            })
          : await api.login({
              email: email.trim(),
              password,
            });

      onAuthenticated?.({
        user: res.user,
        token: res.token,
        createdClass: res.createdClass || (res.createdClassId ? { id: res.createdClassId } : null),
        mode,
      });
      setPassword('');
      setConfirmPassword('');
      onClose?.();
    } catch (err) {
      setError(err.message || 'Không thể xử lý yêu cầu.');
    } finally {
      setSubmitting(false);
    }
  };

  // Logged-in account summary view (allows mobile & desktop teachers to sign out easily)
  if (authUser) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Tài khoản giáo viên"
        subtitle="Bạn đang đăng nhập và có thể tạo các lớp học riêng tư."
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
              <p className="text-xs text-slate-600 truncate">{authUser.email || authUser.username}</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Đang quản lý <strong className="text-slate-900">{classCount}</strong> lớp học. Các lớp
            tạo khi đã đăng nhập sẽ được tách riêng chỉ mình tài khoản của bạn xem và chỉnh sửa.
          </p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'register' ? 'Đăng ký tài khoản giáo viên' : 'Đăng nhập tài khoản'}
      subtitle="Không bắt buộc — bạn vẫn dùng đầy đủ tính năng ở chế độ khách."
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
            disabled={submitting}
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
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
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
                    placeholder="2025 - 2026"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-blue-500"
                  />
                </div>
              </div>
            </>
          )}
        </form>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Chưa có tài khoản vẫn tạo lớp, nhập file PDF/Excel và quản lý nề nếp bình thường. Khi đăng
          ký tài khoản, các lớp mới tạo sẽ tách riêng cho tài khoản của bạn.
        </p>
      </div>
    </Modal>
  );
}
