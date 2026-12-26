import { useState, useEffect } from 'react';
import { Copy, Check } from 'lucide-react';
import Modal from './Modal.jsx';

export default function ZaloModal({ isOpen, onClose, initialMessage, loading, onCopied }) {
  const [text, setText] = useState(initialMessage || '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setText(initialMessage || '');
    setCopied(false);
  }, [initialMessage, isOpen]);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        el.remove();
      }
      setCopied(true);
      onCopied?.('Đã sao chép tin nhắn tổng kết Zalo.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onCopied?.('Không thể tự động sao chép. Thầy/cô vui lòng bôi đen và nhấn Ctrl+C.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tin nhắn tổng kết gửi Zalo"
      subtitle="Nội dung đã định dạng lịch sự, thầy/cô có thể chỉnh sửa nhanh trước khi sao chép."
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleCopy}
            disabled={loading || !text}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Đã sao chép' : 'Copy tin nhắn Zalo'}
          </button>
        </>
      }
    >
      {loading ? (
        <div className="h-64 rounded-lg bg-slate-100 animate-pulse" />
      ) : (
        <div className="space-y-2">
          <label htmlFor="zalo-message-box" className="block text-xs font-medium text-slate-600">
            Nội dung tin nhắn
          </label>
          <textarea
            id="zalo-message-box"
            rows={14}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-800 leading-relaxed focus:bg-white focus:border-blue-500 transition-colors"
          />
          <p className="text-xs text-slate-500">
            Gợi ý: Dán trực tiếp vào nhóm phụ huynh Zalo hoặc sổ chủ nhiệm điện tử.
          </p>
        </div>
      )}
    </Modal>
  );
}
