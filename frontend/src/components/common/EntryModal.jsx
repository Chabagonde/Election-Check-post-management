import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function EntryModal({
  open,
  title,
  subtitle = '',
  icon: Icon = null,
  onClose,
  maxWidthClass = 'max-w-5xl',
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-sm border-2 border-[#4E342E] bg-[#F5EFE6] shadow-2xl`}
      >
        {/* Crisp Rectangular Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#D7C9BA] bg-[#4E342E] px-4 py-3 text-white sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-[#C8B29A]/50 bg-[#3E2723] text-white">
                <Icon className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <h2 className="truncate text-sm font-bold tracking-wide sm:text-base">{title}</h2>
              {subtitle && (
                <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#E6D5C3]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-sm border border-[#C8B29A]/60 bg-[#3E2723] text-white transition-colors hover:bg-[#5D4037]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Existing Form Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">{children}</div>
      </div>
    </div>
  );
}
