import { useEffect, useState } from 'react';
import { ExternalLink, Paperclip, Plus, X } from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';
import { api, isTauri } from '../lib/tauri';
import type { AttachmentItem } from '../types/models';

interface AttachmentSectionProps {
  targetType: 'event' | 'task';
  targetId: string;
  readOnly?: boolean;
}

export function AttachmentSection({ targetType, targetId, readOnly }: AttachmentSectionProps) {
  const [items, setItems] = useState<AttachmentItem[]>([]);

  const load = () => {
    api.listAttachments(targetType, targetId).then(setItems).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [targetType, targetId]);

  const handleAttach = async () => {
    if (!isTauri()) return;
    const selected = await open({ multiple: false });
    if (!selected || typeof selected !== 'string') return;
    const parts = selected.split(/[\\/]/);
    const fileName = parts[parts.length - 1] || selected;
    await api.addAttachment({
      id: crypto.randomUUID(),
      targetType,
      targetId,
      fileName,
      filePath: selected,
      createdAt: new Date().toISOString(),
    });
    load();
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-muted-foreground)]">
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" /> Tài liệu đính kèm ({items.length})
        </label>
        {!readOnly && (
          <button
            type="button"
            onClick={handleAttach}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] px-2 py-1 text-[11px] font-semibold hover:bg-[var(--color-surface-muted)]"
          >
            <Plus className="h-3 w-3" aria-hidden="true" /> Đính kèm file
          </button>
        )}
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((att) => (
            <div
              key={att.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1 text-[11px]"
            >
              <button
                type="button"
                onClick={() => api.openPathOrUrl(att.filePath).catch(() => {})}
                className="inline-flex items-center gap-1 font-medium text-[var(--color-primary)] hover:underline max-w-[180px] truncate"
                title={att.filePath}
              >
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{att.fileName}</span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  aria-label="Gỡ tệp"
                  onClick={() => api.deleteAttachment(att.id).then(load)}
                  className="text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
