import { useState, useEffect } from 'react';
import {
  LogOut,
  AlertCircle,
  UserCheck,
  Cloud,
  UploadCloud,
  Loader2,
} from 'lucide-react';
import Modal from './Modal.jsx';
import {
  hasCustomGuestData,
  getGuestClassesForMigration,
  resetGuestAfterMigration,
} from '../services/guestStore.js';
import { migrateGuestClassesToCloud } from '../services/cloudStore.js';

export default function AuthModal({
  isOpen,
  authUser = null,
  classCount = 0,
  onClose,
  onLogout,
  onDataMigrated,
}) {
  const [migrating, setMigrating] = useState(false);
  const [hasLegacyData, setHasLegacyData] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setError('');
      setHasLegacyData(hasCustomGuestData());
    }
  }, [isOpen]);

  if (!authUser) return null;

  const handleMigrateLegacyData = async () => {
    setError('');
    setMigrating(true);
    try {
      const legacyClasses = getGuestClassesForMigration();
      if (legacyClasses.length === 0) {
        setHasLegacyData(false);
        return;
      }
      const migratedIds = await migrateGuestClassesToCloud(legacyClasses);
      resetGuestAfterMigration();
      setHasLegacyData(false);
      await onDataMigrated?.(migratedIds[0] || '', legacyClasses.length);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Không thể đồng bộ dữ liệu cũ lên tài khoản.');
    } finally {
      setMigrating(false);
    }
  };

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
            className="px-4 py-2 text-sm font-medium text-ink-secondary bg-surface-elevated border border-line rounded-lg hover:bg-hover cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => {
              onLogout?.();
              onClose?.();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 dark:hover:bg-red-600 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Đăng xuất
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-4 rounded-xl bg-accent-soft border border-accent-border">
          <div className="w-10 h-10 rounded-full bg-accent text-white flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink truncate">{authUser.fullName}</p>
            <p className="text-xs text-ink-secondary truncate">{authUser.email}</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-good-soft border border-good-border text-xs text-good">
          <Cloud className="w-4 h-4 shrink-0 mt-0.5 text-good" />
          <span>
            Đang quản lý <strong>{classCount}</strong> lớp học. Mọi thay đổi được tự động lưu vĩnh viễn
            và đồng bộ khi bạn đăng nhập lại trên thiết bị khác.
          </span>
        </div>

        {hasLegacyData && (
          <div className="p-3.5 rounded-xl bg-warn-soft border border-warn-border space-y-2.5">
            <p className="text-xs text-warn leading-relaxed">
              Phát hiện dữ liệu lớp học cũ từng lưu trên trình duyệt này. Bạn có muốn chuyển chúng
              vào tài khoản đám mây không?
            </p>
            <button
              type="button"
              disabled={migrating}
              onClick={handleMigrateLegacyData}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 dark:hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
            >
              {migrating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UploadCloud className="w-3.5 h-3.5" />
              )}
              {migrating ? 'Đang đồng bộ...' : 'Chuyển dữ liệu cũ lên tài khoản'}
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-danger-soft border border-danger-border text-xs text-danger">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
