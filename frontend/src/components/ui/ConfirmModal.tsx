import React, { useEffect } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  confirmDisabled?: boolean;
  loading?: boolean;
  onConfirm?: () => void;
  onClose: () => void;
  hideFooter?: boolean;
}

export function ConfirmModal({
  open,
  title,
  description,
  children,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  confirmVariant = 'primary',
  confirmDisabled = false,
  loading = false,
  onConfirm,
  onClose,
  hideFooter = false,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl border border-[#E4EAE5]"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-[18px] font-bold text-[#141A16] tracking-tight">{title}</h3>
        {description && (
          <div className="mt-2 text-[13px] leading-relaxed text-[#58655D]">{description}</div>
        )}
        {children && <div className="mt-4">{children}</div>}
        {!hideFooter && (
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 rounded-xl border border-[#CBD5CE] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#232B26] hover:bg-[#F5F8F6] transition-colors"
            >
              {cancelLabel}
            </button>
            {onConfirm && (
              <button
                type="button"
                onClick={onConfirm}
                disabled={confirmDisabled || loading}
                className={`flex-1 rounded-xl px-4 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:opacity-50 ${
                  confirmVariant === 'danger'
                    ? 'bg-[#C43B31] hover:bg-[#AD3229]'
                    : 'bg-[#145338] hover:bg-[#0F422C]'
                }`}
              >
                {loading ? 'Memproses...' : confirmLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
