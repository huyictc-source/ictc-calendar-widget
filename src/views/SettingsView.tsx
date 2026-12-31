import React, { useState } from 'react';
import {
  BellRing,
  Download,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { save } from '@tauri-apps/plugin-dialog';
import { api, isTauri } from '../lib/tauri';
import type {
  AppSettings,
  LicenseStatusResponse,
  UpdateCheckResult,
} from '../types/models';

interface SettingsViewProps {
  settings: AppSettings;
  license: LicenseStatusResponse | null;
  onSettingsChanged: (next: AppSettings) => Promise<void>;
  onLicenseChanged: () => Promise<void>;
  onDataRestored: () => Promise<void>;
}

export function SettingsView({
  settings,
  license,
  onSettingsChanged,
  onLicenseChanged,
  onDataRestored,
}: SettingsViewProps) {
  const [licenseInput, setLicenseInput] = useState('');
  const [licMsg, setLicMsg] = useState('');
  const [licErr, setLicErr] = useState('');
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  const [backupMsg, setBackupMsg] = useState('');

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLicMsg('');
    setLicErr('');
    try {
      const res = await api.activateLicense(licenseInput);
      setLicMsg(
        `Kích hoạt thành công gói ${res.state.plan.toUpperCase()} cho ${res.state.holderName}!`,
      );
      setLicenseInput('');
      await onLicenseChanged();
    } catch (err) {
      setLicErr(String(err));
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMsg('');
    try {
      const res = await api.checkUpdate();
      setUpdateResult(res);
      if (!res.available) {
        setUpdateMsg(`Bạn đang dùng phiên bản mới nhất (v${res.currentVersion}).`);
      }
    } catch (err) {
      setUpdateMsg(String(err));
    } finally {
      setCheckingUpdate(false);
    }
  };

  const downloadFile = async (filename: string, content: string, mime: string) => {
    if (isTauri()) {
      const ext = filename.endsWith('.ics') ? 'ics' : 'json';
      const chosen = await save({
        defaultPath: filename,
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      });
      if (!chosen) return false;
      await api.writeTextFile(chosen, content);
      return true;
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  };

  const handleExportJson = async () => {
    try {
      const json = await api.exportBackupJson();
      const ok = await downloadFile(
        `ictc-calendar-backup-${new Date().toISOString().slice(0, 10)}.json`,
        json,
        'application/json',
      );
      if (ok) setBackupMsg('Đã xuất file sao lưu JSON (không chứa token/key bí mật).');
    } catch (err) {
      setBackupMsg(`Lỗi xuất JSON: ${err}`);
    }
  };

  const handleExportIcs = async () => {
    try {
      const ics = await api.exportEventsIcs();
      const ok = await downloadFile(
        `ictc-calendar-${new Date().toISOString().slice(0, 10)}.ics`,
        ics,
        'text/calendar',
      );
      if (ok) setBackupMsg('Đã xuất lịch chuẩn iCal (.ics).');
    } catch (err) {
      setBackupMsg(`Lỗi xuất iCal: ${err}`);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await api.importBackupJson(text);
      setBackupMsg(
        `Đã khôi phục: ${summary.eventsImported} sự kiện, ${summary.tasksImported} việc, ${summary.notesImported} ghi chú (bỏ qua ${summary.skippedDuplicates} trùng lặp).`,
      );
      await onDataRestored();
    } catch (err) {
      setBackupMsg(`Lỗi nhập backup: ${err}`);
    }
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSettingsChanged({ ...settings, customOrgLogo: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="font-heading text-xl font-bold">Cài đặt, Bản quyền & Cập nhật</h1>

      {/* 1. Commercial License Section */}
      <section className="card-bento p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--color-primary)]" />
            <h2 className="font-heading text-base font-bold">Bản quyền thương mại (Ed25519)</h2>
          </div>
          <span className="rounded-full bg-[var(--color-primary)] px-3 py-1 text-xs font-bold uppercase text-[var(--color-on-primary)]">
            Gói {license?.state.plan ?? 'free'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-md bg-[var(--color-background)] p-3 text-xs border border-[var(--color-border)]">
          <div>
            <div className="text-[var(--color-muted-foreground)]">Chủ sở hữu</div>
            <div className="font-semibold mt-0.5">{license?.state.holderName || 'Cá nhân'}</div>
          </div>
          <div>
            <div className="text-[var(--color-muted-foreground)]">Tổ chức / Đơn vị</div>
            <div className="font-semibold mt-0.5">{license?.state.orgName || '—'}</div>
          </div>
          <div>
            <div className="text-[var(--color-muted-foreground)]">Mã thiết bị (Machine ID)</div>
            <div className="font-mono font-semibold mt-0.5">{license?.machineId}</div>
          </div>
        </div>

        <form onSubmit={handleActivate} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[260px]">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]" />
            <input
              type="text"
              value={licenseInput}
              onChange={(e) => setLicenseInput(e.target.value)}
              placeholder="Dán mã bản quyền ICTC.<payload>.<signature>..."
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] py-2 pl-9 pr-3 text-xs font-mono"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]"
          >
            Kích hoạt bản quyền
          </button>
          {license && license.state.plan !== 'free' && (
            <button
              type="button"
              onClick={async () => {
                await api.clearLicense();
                await onLicenseChanged();
              }}
              className="rounded-md border border-[var(--color-border)] px-3 py-2 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
            >
              Hủy kích hoạt
            </button>
          )}
        </form>

        {licMsg && <p className="text-xs font-medium text-emerald-700">{licMsg}</p>}
        {licErr && <p className="text-xs font-medium text-[var(--color-destructive)]">{licErr}</p>}

        {license?.entitlements.allowOrgBranding && (
          <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between text-xs">
            <div>
              <div className="font-semibold">Logo đơn vị (ICTC Enterprise)</div>
              <div className="text-[var(--color-muted-foreground)]">
                Hiển thị logo riêng trên thanh điều hướng chính.
              </div>
            </div>
            <label className="rounded-md border border-[var(--color-border)] px-3 py-1.5 font-medium hover:bg-[var(--color-surface-muted)] cursor-pointer">
              Chọn ảnh PNG/SVG
              <input type="file" accept="image/png,image/svg+xml" onChange={handleLogoFile} className="hidden" />
            </label>
          </div>
        )}
      </section>

      {/* 2. Auto-Updater Section */}
      <section className="card-bento p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-heading text-base font-bold">Cập nhật phiên bản mới (Auto-Update)</h2>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Phiên bản hiện tại: <strong>v1.1.1</strong> • Kênh:{' '}
              <strong>
                {license?.entitlements.enterpriseUpdateChannel ? 'ICTC Enterprise' : 'Stable'}
              </strong>
            </p>
          </div>
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={handleCheckUpdate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>Kiểm tra cập nhật</span>
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--color-muted-foreground)]">
            URL máy chủ cập nhật nội bộ (tùy chọn cho IT Admin — vẫn xác thực chữ ký Ed25519)
          </label>
          <input
            type="url"
            value={settings.updaterEndpoint}
            onChange={(e) => onSettingsChanged({ ...settings, updaterEndpoint: e.target.value })}
            placeholder="https://github.com/huyictc-source/ictc-calendar-widget/releases/latest/download/latest.json"
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-xs"
          />
        </div>

        {updateMsg && <p className="text-xs text-[var(--color-muted-foreground)]">{updateMsg}</p>}
        {updateResult?.available && (
          <div className="rounded-md border border-teal-300 bg-teal-50 p-3 text-xs text-teal-950 flex items-center justify-between">
            <div>
              <div className="font-bold">Có bản cập nhật mới v{updateResult.latestVersion}</div>
              {updateResult.notes && <div className="mt-0.5">{updateResult.notes}</div>}
            </div>
            <button
              type="button"
              onClick={() => api.installUpdate()}
              className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 font-semibold text-white"
            >
              Cập nhật & Khởi động lại
            </button>
          </div>
        )}
      </section>

      {/* 3. System Preferences & Alarm Test */}
      <section className="card-bento p-5 space-y-3 text-sm">
        <h2 className="font-heading text-base font-bold">Hệ thống & Nhắc nhở</h2>
        <div className="space-y-2.5 text-xs">
          <label className="flex items-center justify-between">
            <span>Khởi động cùng Windows (chạy nền khay hệ thống)</span>
            <input
              type="checkbox"
              checked={settings.autostart}
              onChange={(e) => onSettingsChanged({ ...settings, autostart: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Ẩn xuống System Tray khi bấm nút đóng cửa sổ chính</span>
            <input
              type="checkbox"
              checked={settings.minimizeToTray}
              onChange={(e) =>
                onSettingsChanged({ ...settings, minimizeToTray: e.target.checked })
              }
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Phát chuông báo thức khi có nhắc việc</span>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onSettingsChanged({ ...settings, soundEnabled: e.target.checked })}
            />
          </label>
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => api.testAlarm().catch(() => {})}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
          >
            <BellRing className="h-3.5 w-3.5 text-[var(--color-accent)]" /> Thử cửa sổ báo thức nổi
          </button>
        </div>
      </section>

      {/* 4. Backup & Portability */}
      <section className="card-bento p-5 space-y-3">
        <h2 className="font-heading text-base font-bold">Sao lưu & Di chuyển dữ liệu</h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
          >
            <Download className="h-3.5 w-3.5" /> Xuất sao lưu JSON
          </button>
          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs font-medium hover:bg-[var(--color-surface-muted)]"
          >
            <Download className="h-3.5 w-3.5" /> Xuất lịch iCal (.ics)
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] px-3 py-2 text-xs font-medium hover:bg-[var(--color-surface-muted)] cursor-pointer">
            <Upload className="h-3.5 w-3.5" /> Nhập lại JSON Backup
            <input type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
        {backupMsg && <p className="text-xs font-medium text-[var(--color-primary)]">{backupMsg}</p>}
      </section>
    </div>
  );
}
