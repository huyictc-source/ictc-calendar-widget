import { useEffect, useState } from 'react';
import {
  Bot,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileText,
  Sparkles,
} from 'lucide-react';
import { save } from '@tauri-apps/plugin-dialog';
import { api, isTauri } from '../lib/tauri';
import type { FreeSlot, TaskItem, WeeklyReportResponse } from '../types/models';

interface AiAssistantViewProps {
  tasks: TaskItem[];
  onRefresh: () => Promise<void>;
  onNotify?: (kind: 'success' | 'error', text: string) => void;
}

export function AiAssistantView({ tasks, onRefresh, onNotify }: AiAssistantViewProps) {
  const [slots, setSlots] = useState<FreeSlot[]>([]);
  const [report, setReport] = useState<WeeklyReportResponse | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  // Optional BYOK / ICTC AI Gateway config (stored locally in session state, never logged)
  const [aiEndpoint, setAiEndpoint] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiModel, setAiModel] = useState('gpt-4o-mini');

  const activeTasks = tasks.filter((t) => t.status !== 'done');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');

  useEffect(() => {
    api.findFreeSlots(60).then(setSlots).catch(() => {});
  }, [tasks]);

  useEffect(() => {
    if (!selectedTaskId && activeTasks.length > 0) {
      setSelectedTaskId(activeTasks[0].id);
    }
  }, [activeTasks, selectedTaskId]);

  const handleGenerateReport = async () => {
    setGenerating(true);
    try {
      const res = await api.generateWeeklyReport(aiEndpoint, aiApiKey, aiModel);
      setReport(res);
      onNotify?.(
        'success',
        res.usedLlm
          ? 'Đã tạo & biên tập báo cáo tuần qua AI Gateway!'
          : 'Đã tổng hợp báo cáo tiến độ tuần ICTC (Offline).',
      );
    } catch (err) {
      onNotify?.('error', String(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleAssignSlot = async (slot: FreeSlot) => {
    const target = activeTasks.find((t) => t.id === selectedTaskId);
    if (!target) {
      onNotify?.('error', 'Chọn một đầu việc cần xếp lịch trước.');
      return;
    }
    try {
      const iso = `${slot.date}T${slot.startTime}:00`;
      await api.upsertTask({
        ...target,
        dueAt: iso,
        remindAt: iso,
        snoozedUntil: null,
        updatedAt: new Date().toISOString(),
      });
      await onRefresh();
      onNotify?.('success', `Đã xếp "${target.title}" vào ${slot.weekdayLabel} ${slot.startTime}.`);
    } catch (err) {
      onNotify?.('error', String(err));
    }
  };

  const handleExportMd = async () => {
    if (!report) return;
    try {
      if (isTauri()) {
        const path = await save({
          defaultPath: `Bao-cao-tuan-ICTC-${new Date().toISOString().slice(0, 10)}.md`,
          filters: [{ name: 'Markdown', extensions: ['md'] }],
        });
        if (!path) return;
        await api.writeTextFile(path, report.markdown);
        onNotify?.('success', 'Đã lưu báo cáo Markdown thành công.');
      } else {
        await navigator.clipboard.writeText(report.markdown);
        onNotify?.('success', 'Đã sao chép báo cáo vào Clipboard.');
      }
    } catch (err) {
      onNotify?.('error', String(err));
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="hero-teal-gradient flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-[var(--shadow-card)]">
            <Bot className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold">Trợ lý AI & Lập lịch thông minh ICTC</h1>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Tự động tìm khung giờ rảnh (0đ chi phí AI) và tổng hợp Báo cáo tiến độ tuần chuẩn hành chính ICTC.
            </p>
          </div>
        </div>
      </div>

      {/* Section 1: Smart Free-Slot Finder */}
      <section className="card-bento p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
            <h2 className="font-heading text-sm font-bold">
              Gợi ý khung giờ trống tối ưu (Smart Free-Slot Finder)
            </h2>
          </div>
          {activeTasks.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--color-muted-foreground)]">Xếp nhanh cho việc:</span>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="max-w-[260px] rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5 text-xs font-medium"
              >
                {activeTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.priority.toUpperCase()}] {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {slots.slice(0, 9).map((s, idx) => (
            <div
              key={`${s.date}-${s.startTime}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2.5 text-xs"
            >
              <div>
                <div className="font-bold text-[var(--color-foreground)]">
                  {s.weekdayLabel} ({s.date.slice(8, 10)}/{s.date.slice(5, 7)})
                </div>
                <div className="mt-0.5 text-[var(--color-primary)] font-semibold">
                  {s.startTime} – {s.endTime} ({s.durationMin} phút)
                </div>
              </div>
              <button
                type="button"
                disabled={activeTasks.length === 0}
                onClick={() => handleAssignSlot(s)}
                className="rounded-lg bg-[var(--color-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-40"
              >
                Xếp lịch
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: ICTC Weekly Progress Report */}
      <section className="card-bento p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
            <h2 className="font-heading text-sm font-bold">
              Tổng hợp Báo cáo tiến độ tuần ICTC
            </h2>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateReport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white shadow-[var(--shadow-xs)] hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{generating ? 'Đang tổng hợp...' : 'Tạo báo cáo tuần ngay'}</span>
          </button>
        </div>

        {/* Optional BYOK AI Gateway */}
        <details className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--color-muted-foreground)]">
            Tùy chọn: Kết nối AI Gateway nội bộ / OpenAI-compatible để biên tập văn phong nâng cao (không bắt buộc)
          </summary>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <input
              type="url"
              value={aiEndpoint}
              onChange={(e) => setAiEndpoint(e.target.value)}
              placeholder="https://api.openai.com/v1/chat/completions"
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5"
            />
            <input
              type="password"
              value={aiApiKey}
              onChange={(e) => setAiApiKey(e.target.value)}
              placeholder="API Key (chỉ giữ trong phiên)"
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5"
            />
            <input
              type="text"
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="Model (VD: gpt-4o-mini)"
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5"
            />
          </div>
        </details>

        {report && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-md bg-[var(--color-primary-soft)] px-2 py-0.5 font-bold text-[var(--color-primary)]">
                  Tuần {report.weekRange}
                </span>
                <span>{report.totalEvents} sự kiện ({report.ictcEvents} ICTC)</span>
                <span>•</span>
                <span>{report.completedTasks} việc xong</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(report.markdown);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-surface-muted)]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportMd}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
                >
                  <Download className="h-3.5 w-3.5" /> Lưu file .md
                </button>
              </div>
            </div>

            <textarea
              rows={13}
              value={report.markdown}
              onChange={(e) => setReport({ ...report, markdown: e.target.value })}
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3.5 font-mono text-xs leading-relaxed"
            />
          </div>
        )}
      </section>
    </div>
  );
}
