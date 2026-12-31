import { Keyboard, X } from 'lucide-react';

const SHORTCUTS = [
  { keys: 'Ctrl + Shift + Space', desc: 'Bật thanh nhập nhanh nổi ở BẤT KỲ phần mềm nào trên Windows' },
  { keys: 'Ctrl + K', desc: 'Nhập nhanh sự kiện / đầu việc bằng tiếng Việt tự nhiên' },
  { keys: 'Alt + 1', desc: 'Mở Lịch Vạn Niên' },
  { keys: 'Alt + 2', desc: 'Mở Nhắc Việc & Checklist' },
  { keys: 'Alt + 3', desc: 'Mở Kết nối Hệ sinh thái ICTC' },
  { keys: 'Alt + 4', desc: 'Mở Kho Desktop Widgets nổi' },
  { keys: 'Alt + 5', desc: 'Mở Cài đặt, Bản quyền & Cập nhật' },
  { keys: '?', desc: 'Mở bảng phím tắt này' },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
    >
      <div className="animate-fade-in w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-elevated)]">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <h2 id="shortcuts-title" className="font-heading text-sm font-bold">
              Phím tắt nhanh
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1 hover:bg-[var(--color-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3 divide-y divide-[var(--color-border)] text-xs">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between py-2.5 gap-3">
              <span className="text-[var(--color-muted-foreground)]">{s.desc}</span>
              <kbd className="shrink-0 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-0.5 font-mono text-[11px] font-bold">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
