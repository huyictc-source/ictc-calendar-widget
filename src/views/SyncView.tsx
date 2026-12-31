import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/tauri';
import type { LicenseStatusResponse, SyncLog, SyncSource } from '../types/models';

interface SyncViewProps {
  license: LicenseStatusResponse | null;
  onRefreshData: () => Promise<void>;
}

export function SyncView({ license, onRefreshData }: SyncViewProps) {
  const [sources, setSources] = useState<SyncSource[]>([]);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Form state for adding a new connector
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<'ictc_api' | 'ictc_ics' | 'ictc_demo' | 'google_ics'>('google_ics');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [authToken, setAuthToken] = useState('');
  const [intervalMin, setIntervalMin] = useState(15);

  const load = async () => {
    const [s, l] = await Promise.all([api.listSyncSources(), api.listSyncLogs()]);
    setSources(s);
    setLogs(l);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!name.trim()) {
      setError('Vui lòng nhập tên kết nối.');
      return;
    }
    try {
      await api.upsertSyncSource({
        id: crypto.randomUUID(),
        name: name.trim(),
        provider,
        endpointUrl: endpointUrl.trim(),
        hasToken: Boolean(authToken.trim()),
        authToken: authToken.trim() || undefined,
        syncIntervalMin: intervalMin,
        enabled: true,
        lastSyncAt: null,
        lastStatus: null,
        lastError: null,
      });
      setName('');
      setEndpointUrl('');
      setAuthToken('');
      setMessage('Đã lưu nguồn đồng bộ (Token đã mã hóa an toàn bằng Windows DPAPI).');
      await load();
    } catch (err) {
      setError(String(err));
    }
  };

  const handleRunSync = async (id: string) => {
    setSyncingId(id);
    setError('');
    setMessage('');
    try {
      const log = await api.runSync(id);
      if (log.status === 'ok') {
        setMessage(log.message);
      } else {
        setError(log.message);
      }
      await load();
      await onRefreshData();
    } catch (err) {
      setError(String(err));
    } finally {
      setSyncingId(null);
    }
  };

  const ent = license?.entitlements;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold">Kết nối Hệ sinh thái ICTC</h1>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Đồng bộ lịch họp, lịch công tác (chỉ đọc) và đầu việc (2 chiều) từ hệ sinh thái ICTC hoặc nguồn iCal (.ics).
          </p>
        </div>
      </div>

      {message && (
        <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
          {error}
        </div>
      )}

      {/* Existing Sources */}
      <div className="card-bento p-5">
        <h2 className="font-heading text-sm font-bold mb-3">Nguồn đồng bộ đang cấu hình</h2>
        <div className="space-y-2.5">
          {sources.map((src) => (
            <div
              key={src.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Cloud className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
                  <span className="font-semibold text-sm">{src.name}</span>
                  <span className="rounded bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--color-primary)]">
                    {src.provider}
                  </span>
                  {src.lastStatus === 'paused_by_plan' && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      <ShieldAlert className="h-3 w-3" /> Tạm dừng theo gói
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-[var(--color-muted-foreground)] truncate">
                  {src.endpointUrl || 'Nguồn cục bộ'} • Chu kỳ {src.syncIntervalMin} phút
                  {src.lastSyncAt && ` • Lần cuối: ${src.lastSyncAt.slice(0, 16).replace('T', ' ')}`}
                </div>
                {src.lastError && (
                  <div className="mt-1 text-xs text-[var(--color-destructive)]">
                    Lỗi gần nhất: {src.lastError}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={syncingId === src.id}
                  onClick={() => handleRunSync(src.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingId === src.id ? 'animate-spin' : ''}`} />
                  <span>{syncingId === src.id ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}</span>
                </button>
                {src.id !== 'ictc-demo-default' && (
                  <button
                    type="button"
                    aria-label="Xóa nguồn"
                    onClick={async () => {
                      await api.deleteSyncSource(src.id);
                      await load();
                    }}
                    className="rounded-md border border-[var(--color-border)] p-1.5 text-[var(--color-destructive)] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add new source */}
      <form
        onSubmit={handleAddSource}
        className="card-bento p-5 space-y-3.5"
      >
        <h2 className="font-heading text-sm font-bold">Thêm cổng kết nối mới</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              Tên kết nối
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Lịch Công Tác ICTC"
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              Loại kết nối
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as SyncSource['provider'])}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
            >
              <option value="google_ics">
                Google Calendar (Gmail — qua link iCal bí mật)
              </option>
              <option value="ictc_api">
                ICTC REST API 2 chiều {!ent?.allowIctcApi ? '(Enterprise)' : ''}
              </option>
              <option value="ictc_ics">
                iCal (.ics) Feed khác {!ent?.allowIcsSync ? '(Pro/Enterprise)' : ''}
              </option>
              <option value="ictc_demo">ICTC Demo / Sandbox (Miễn phí)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
              Chu kỳ đồng bộ (phút)
            </label>
            <select
              value={intervalMin}
              onChange={(e) => setIntervalMin(Number(e.target.value))}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
            >
              <option value={5}>5 phút</option>
              <option value={15}>15 phút</option>
              <option value={30}>30 phút</option>
              <option value={60}>60 phút</option>
            </select>
          </div>
        </div>

        {provider !== 'ictc_demo' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                {provider === 'ictc_api'
                  ? 'Base URL máy chủ ICTC'
                  : provider === 'google_ics'
                    ? 'Link iCal bí mật của Google Calendar (Gmail)'
                    : 'URL file .ics'}
              </label>
              <input
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder={
                  provider === 'ictc_api'
                    ? 'https://schedule.ictc.vn'
                    : provider === 'google_ics'
                      ? 'https://calendar.google.com/calendar/ical/.../private-.../basic.ics'
                      : 'https://schedule.ictc.vn/public/calendar.ics'
                }
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
              />
              {provider === 'google_ics' && (
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  Cách lấy: Mở <strong>calendar.google.com</strong> → Cài đặt lịch → Tích hợp lịch → sao chép <em>Địa chỉ bí mật ở định dạng iCal (.ics)</em>.
                </p>
              )}
            </div>
            {provider === 'ictc_api' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
                  Bearer Token / API Key (mã hóa Windows DPAPI)
                </label>
                <input
                  type="password"
                  value={authToken}
                  onChange={(e) => setAuthToken(e.target.value)}
                  placeholder="Nhập token xác thực ICTC..."
                  className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
                />
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-accent)] hover:bg-[var(--color-accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" /> Lưu nguồn đồng bộ
        </button>
      </form>

      {/* Sync Logs */}
      <div className="card-bento p-5">
        <h2 className="font-heading text-sm font-bold mb-3">Nhật ký đồng bộ gần đây</h2>
        {logs.length === 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Chưa có lượt đồng bộ nào. Bấm "Đồng bộ ngay" ở nguồn ICTC Demo để thử ngay!
          </p>
        ) : (
          <div className="divide-y divide-[var(--color-border)] text-xs">
            {logs.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-2 gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  {l.status === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[var(--color-destructive)] shrink-0" />
                  )}
                  <span className="truncate">{l.message}</span>
                </div>
                <span className="shrink-0 text-[var(--color-muted-foreground)]">
                  {l.finishedAt.slice(0, 19).replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
