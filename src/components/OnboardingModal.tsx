import { CalendarDays, CheckSquare, CloudCog, LayoutGrid, Sparkles, X } from 'lucide-react';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onLoadDemo: () => Promise<void>;
}

export function OnboardingModal({ open, onClose, onLoadDemo }: OnboardingModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[3px] p-4"
    >
      <div className="animate-fade-in w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-elevated)]">
        <div className="hero-teal-gradient relative px-6 py-6 text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="absolute right-4 top-4 rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-4">
            <img
              src="/app-icon.svg"
              alt="ICTC Calendar Widget"
              className="h-14 w-14 rounded-2xl shadow-lg"
            />
            <div>
              <div className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                <Sparkles className="h-3 w-3" aria-hidden="true" /> Phiên bản thương mại v1.0
              </div>
              <h2 id="onboarding-title" className="mt-1 font-heading text-xl font-bold">
                Chào mừng đến với ICTC Calendar Widget
              </h2>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              {
                icon: CalendarDays,
                title: 'Lịch Vạn Niên & Lịch Tuần',
                desc: 'Dương – Âm lịch Việt Nam chuẩn xác, Can Chi, ngày lễ và nhắc sự kiện lặp lại.',
              },
              {
                icon: CheckSquare,
                title: 'Nhắc Việc & Báo Thức Nổi',
                desc: 'Quản lý đầu việc ưu tiên P1–P4, checklist con và popup báo thức có Snooze.',
              },
              {
                icon: CloudCog,
                title: 'Hệ sinh thái ICTC',
                desc: 'Đồng bộ 2 chiều ICTC REST API (mã hóa DPAPI) & iCal (.ics) tự động chạy nền.',
              },
              {
                icon: LayoutGrid,
                title: '6 Desktop Widgets Kính Mờ',
                desc: 'Ghim Lịch, Việc hôm nay, Sticky Note, Pomodoro, Đếm ngược lên màn hình Windows.',
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3"
                >
                  <Icon className="h-4 w-4 text-[var(--color-primary)] mb-1.5" aria-hidden="true" />
                  <div className="font-heading font-bold text-[var(--color-foreground)]">
                    {f.title}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-muted-foreground)]">
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-xs font-semibold hover:bg-[var(--color-surface-muted)] transition-colors"
            >
              Bắt đầu trống
            </button>
            <button
              type="button"
              onClick={async () => {
                await onLoadDemo();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white shadow-[var(--shadow-xs)] hover:bg-[var(--color-accent-hover)] transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Nạp lịch & việc mẫu ICTC ngay
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
