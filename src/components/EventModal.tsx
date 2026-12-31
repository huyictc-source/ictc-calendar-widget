import React, { useState } from 'react';
import { Lock, Trash2, X } from 'lucide-react';
import type { CalendarEvent } from '../types/models';
import { AttachmentSection } from './AttachmentSection';

interface EventModalProps {
  initial?: CalendarEvent | null;
  defaultDate: string;
  onClose: () => void;
  onSave: (event: CalendarEvent) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function EventModal({
  initial,
  defaultDate,
  onClose,
  onSave,
  onDelete,
}: EventModalProps) {
  const isReadOnly = Boolean(initial && initial.source !== 'local');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [calendarType, setCalendarType] = useState<'solar' | 'lunar'>(
    initial?.calendarType ?? 'solar',
  );
  const [datePart, setDatePart] = useState(
    initial?.startAt ? initial.startAt.slice(0, 10) : defaultDate,
  );
  const [timePart, setTimePart] = useState(
    initial?.startAt && initial.startAt.length >= 16 ? initial.startAt.slice(11, 16) : '09:00',
  );
  const [lunarDay, setLunarDay] = useState(initial?.lunarDay ?? 15);
  const [lunarMonth, setLunarMonth] = useState(initial?.lunarMonth ?? 1);
  const [lunarLeap, setLunarLeap] = useState(initial?.lunarLeap ?? false);
  const [recurrence, setRecurrence] = useState<CalendarEvent['recurrence']>(
    initial?.recurrence ?? 'none',
  );
  const [remindBeforeMin, setRemindBeforeMin] = useState<number>(
    initial?.remindBeforeMin ?? 15,
  );
  const [location, setLocation] = useState(initial?.location ?? '');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề sự kiện.');
      return;
    }
    try {
      await onSave({
        id: initial?.id ?? crypto.randomUUID(),
        title: title.trim(),
        description: description.trim(),
        startAt: `${datePart}T${timePart}:00`,
        endAt: null,
        allDay: false,
        calendarType,
        lunarDay: calendarType === 'lunar' ? lunarDay : null,
        lunarMonth: calendarType === 'lunar' ? lunarMonth : null,
        lunarLeap: calendarType === 'lunar' ? lunarLeap : false,
        recurrence,
        remindBeforeMin,
        category: initial?.category ?? 'work',
        location: location.trim(),
        source: initial?.source ?? 'local',
        externalId: initial?.externalId ?? null,
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      });
      onClose();
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-heading text-base font-bold">
              {initial ? 'Chi tiết sự kiện' : 'Tạo sự kiện mới'}
            </h2>
            {isReadOnly && (
              <span className="inline-flex items-center gap-1 rounded bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-800">
                <Lock className="h-3 w-3" /> ICTC (Chỉ đọc)
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded p-1 hover:bg-[var(--color-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              Tiêu đề sự kiện
            </label>
            <input
              type="text"
              disabled={isReadOnly}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Họp giao ban đầu tuần..."
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                Loại lịch
              </label>
              <select
                disabled={isReadOnly}
                value={calendarType}
                onChange={(e) => setCalendarType(e.target.value as 'solar' | 'lunar')}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
              >
                <option value="solar">Dương lịch</option>
                <option value="lunar">Âm lịch Việt Nam</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                Lặp lại
              </label>
              <select
                disabled={isReadOnly}
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as CalendarEvent['recurrence'])}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
              >
                <option value="none">Không lặp</option>
                <option value="daily">Hàng ngày</option>
                <option value="weekly">Hàng tuần</option>
                <option value="monthly">Hàng tháng</option>
                <option value="yearly">Hàng năm</option>
              </select>
            </div>
          </div>

          {calendarType === 'solar' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Ngày Dương lịch
                </label>
                <input
                  type="date"
                  disabled={isReadOnly}
                  value={datePart}
                  onChange={(e) => setDatePart(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Giờ bắt đầu
                </label>
                <input
                  type="time"
                  disabled={isReadOnly}
                  value={timePart}
                  onChange={(e) => setTimePart(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Ngày Âm
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  disabled={isReadOnly}
                  value={lunarDay}
                  onChange={(e) => setLunarDay(Number(e.target.value))}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Tháng Âm
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  disabled={isReadOnly}
                  value={lunarMonth}
                  onChange={(e) => setLunarMonth(Number(e.target.value))}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Giờ nhắc
                </label>
                <input
                  type="time"
                  disabled={isReadOnly}
                  value={timePart}
                  onChange={(e) => setTimePart(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm"
                />
              </div>
              <label className="col-span-3 flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={lunarLeap}
                  onChange={(e) => setLunarLeap(e.target.checked)}
                />
                <span>Tháng nhuận</span>
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                Nhắc trước (phút)
              </label>
              <select
                disabled={isReadOnly}
                value={remindBeforeMin}
                onChange={(e) => setRemindBeforeMin(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
              >
                <option value={0}>Đúng giờ</option>
                <option value={5}>Trước 5 phút</option>
                <option value={15}>Trước 15 phút</option>
                <option value={30}>Trước 30 phút</option>
                <option value={60}>Trước 1 giờ</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                Địa điểm
              </label>
              <input
                type="text"
                disabled={isReadOnly}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Phòng họp / Link Teams..."
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              Ghi chú
            </label>
            <textarea
              rows={2}
              disabled={isReadOnly}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>

          {initial && (
            <AttachmentSection
              targetType="event"
              targetId={initial.id}
              readOnly={isReadOnly}
            />
          )}

          {error && <p className="text-xs font-medium text-[var(--color-destructive)]">{error}</p>}

          <div className="flex items-center justify-between pt-2">
            {initial && !isReadOnly && onDelete ? (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(initial.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-destructive)] px-3 py-2 text-xs font-semibold text-[var(--color-destructive)] hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Xóa
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-[var(--color-border)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
              >
                Đóng
              </button>
              {!isReadOnly && (
                <button
                  type="submit"
                  className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]"
                >
                  Lưu sự kiện
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
