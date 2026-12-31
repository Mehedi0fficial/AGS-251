import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, FileQuestion, Loader2, X } from 'lucide-react';
import type { ResourceFileType } from '../types';
import { extractDriveFileId } from '../utils/googleDrive';
import { isSafeHttpUrl } from '../utils/hubLogic';
import { ResourceTypeBadge, downloadResourceItem } from './Icons';
import { RippleButton } from './Ripple';

export interface FilePreviewTarget {
  title: string;
  fileType: ResourceFileType;
  sizeLabel?: string;
  url?: string;
  downloadUrl?: string;
  driveFileId?: string;
  dataContent?: string;
  fileName?: string;
  mimeType?: string;
}

interface FilePreviewModalProps {
  file: FilePreviewTarget | null;
  onClose: () => void;
  onToast?: (msg: string) => void;
}

type PreviewMode =
  | { kind: 'iframe'; src: string; hint?: string }
  | { kind: 'image'; src: string }
  | { kind: 'text'; content: string }
  | { kind: 'video'; src: string }
  | { kind: 'unsupported'; reason: string };

function decodeDataUrlToBlobUrl(dataUrl: string, fallbackMime?: string): { blobUrl: string; mime: string } | null {
  try {
    const match = dataUrl.match(/^data:([^;]+)?(;base64)?,(.*)$/s);
    if (!match) return null;
    const mime = match[1] || fallbackMime || 'application/octet-stream';
    const isBase64 = Boolean(match[2]);
    const payload = match[3] || '';
    const bytes = isBase64
      ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(decodeURIComponent(payload));
    const blob = new Blob([bytes], { type: mime });
    return { blobUrl: URL.createObjectURL(blob), mime };
  } catch {
    return null;
  }
}

function decodeDataUrlToText(dataUrl: string): string | null {
  try {
    const match = dataUrl.match(/^data:([^;]+)?(;base64)?,(.*)$/s);
    if (!match) return null;
    const isBase64 = Boolean(match[2]);
    const payload = match[3] || '';
    if (isBase64) {
      const binary = atob(payload);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}`;
      const embedMatch = u.pathname.match(/^\/(embed|shorts)\/([^/?]+)/);
      if (embedMatch?.[2]) return `https://www.youtube.com/embed/${encodeURIComponent(embedMatch[2])}`;
    }
  } catch {
    return null;
  }
  return null;
}

function hasOfficeOrPdfExt(target: string): boolean {
  return /\.(pdf|pptx?|docx?|xlsx?|csv|txt)(\?|#|$)/i.test(target);
}

function isImageExt(target: string): boolean {
  return /\.(png|jpe?g|gif|webp|svg|bmp)(\?|#|$)/i.test(target);
}

export function FilePreviewModal({ file, onClose, onToast }: FilePreviewModalProps) {
  const [iframeLoading, setIframeLoading] = useState(true);
  const [blobState, setBlobState] = useState<{ url: string; mime: string } | null>(null);

  useEffect(() => {
    setIframeLoading(true);
  }, [file]);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, onClose]);

  useEffect(() => {
    if (!file?.dataContent) {
      setBlobState(null);
      return;
    }
    const decoded = decodeDataUrlToBlobUrl(file.dataContent, file.mimeType);
    if (!decoded) {
      setBlobState(null);
      return;
    }
    setBlobState({ url: decoded.blobUrl, mime: decoded.mime });
    return () => {
      URL.revokeObjectURL(decoded.blobUrl);
    };
  }, [file?.dataContent, file?.mimeType]);

  const preview: PreviewMode = useMemo(() => {
    if (!file) return { kind: 'unsupported', reason: 'No file selected.' };

    const safeUrl = file.url && isSafeHttpUrl(file.url) ? file.url : '';
    const driveId = file.driveFileId || extractDriveFileId(safeUrl);

    // 1. Google Drive files (best universal preview for PDF, PPTX, DOCX, XLSX, images, video)
    if (driveId) {
      return {
        kind: 'iframe',
        src: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
        hint: 'If Google Drive asks for access, ensure the file is shared as "Anyone with the link".',
      };
    }

    // 2. Inline data URLs (stored directly in Firestore <= 450 KB)
    if (file.dataContent) {
      const mime = (file.mimeType || blobState?.mime || '').toLowerCase();
      const nameHint = (file.fileName || file.title || '').toLowerCase();

      if (mime.startsWith('image/') || file.fileType === 'IMG' || isImageExt(nameHint)) {
        return { kind: 'image', src: file.dataContent };
      }

      if (mime === 'application/pdf' || file.fileType === 'PDF' || nameHint.endsWith('.pdf')) {
        if (blobState?.url) {
          return { kind: 'iframe', src: blobState.url };
        }
        return { kind: 'iframe', src: file.dataContent };
      }

      if (
        mime.startsWith('text/') ||
        mime === 'application/json' ||
        /\.(txt|md|csv|json|log)$/i.test(nameHint)
      ) {
        const text = decodeDataUrlToText(file.dataContent);
        if (text !== null) return { kind: 'text', content: text };
      }

      if (mime.startsWith('video/') || file.fileType === 'VIDEO') {
        if (blobState?.url) return { kind: 'video', src: blobState.url };
      }

      return {
        kind: 'unsupported',
        reason:
          'This file is stored inline as a raw Office document (DOCX/PPTX/XLSX). Download it to open in Microsoft Office or LibreOffice, or upload it to Google Drive for instant browser preview.',
      };
    }

    // 3. External HTTPS URLs
    if (safeUrl) {
      const yt = getYouTubeEmbedUrl(safeUrl);
      if (yt) return { kind: 'iframe', src: yt };

      if (file.fileType === 'IMG' || isImageExt(safeUrl)) {
        return { kind: 'image', src: safeUrl };
      }

      if (file.fileType === 'VIDEO' || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(safeUrl)) {
        return { kind: 'video', src: safeUrl };
      }

      if (
        file.fileType === 'PDF' ||
        file.fileType === 'PPTX' ||
        file.fileType === 'DOCX' ||
        hasOfficeOrPdfExt(safeUrl) ||
        hasOfficeOrPdfExt(file.fileName || '')
      ) {
        return {
          kind: 'iframe',
          src: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(safeUrl)}`,
          hint: 'Preview powered by Google Docs Viewer. Some hosts block embedded previews—use Open or Download if blank.',
        };
      }

      return {
        kind: 'unsupported',
        reason: 'This external link cannot be previewed directly inside the app.',
      };
    }

    return {
      kind: 'unsupported',
      reason: 'No previewable file or link is attached to this item.',
    };
  }, [file, blobState]);

  if (!file) return null;

  const openUrl =
    file.url && isSafeHttpUrl(file.url)
      ? file.url
      : file.downloadUrl && isSafeHttpUrl(file.downloadUrl)
        ? file.downloadUrl
        : '';

  const handleDownload = () => {
    const res = downloadResourceItem({
      title: file.title,
      url: file.url || '',
      downloadUrl: file.downloadUrl,
      driveFileId: file.driveFileId,
      dataContent: file.dataContent,
      fileName: file.fileName,
      mimeType: file.mimeType,
    });
    if (res === 'downloaded') onToast?.(`Downloaded ${file.fileName || file.title}`);
    else if (res === 'opened') onToast?.(`Opened ${file.title}`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-950/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hub-card w-full max-w-5xl h-[86vh] max-h-[820px] rounded-[22px] overflow-hidden flex flex-col border border-[var(--hub-border)] shadow-2xl">
        {/* Header */}
        <header className="px-4 py-3 border-b border-[var(--hub-border)] flex items-center justify-between gap-3 bg-[var(--hub-surface-soft)]/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <ResourceTypeBadge type={file.fileType} size="sm" />
            <div className="min-w-0 flex-1">
              <h2 className="text-[0.9375rem] font-bold text-[var(--hub-text)] truncate leading-tight">
                {file.title}
              </h2>
              <p className="text-[0.7188rem] text-[var(--hub-text-muted)] truncate tabular-nums">
                {file.fileName || file.fileType}
                {file.sizeLabel ? ` · ${file.sizeLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {openUrl && (
              <a
                href={openUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:text-[var(--hub-accent)] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Open</span>
              </a>
            )}
            <RippleButton
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </RippleButton>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="cursor-pointer w-8 h-8 rounded-full flex items-center justify-center text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-text)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Preview Stage */}
        <div className="relative flex-1 min-h-0 bg-[var(--hub-bg)] flex flex-col">
          {preview.kind === 'iframe' && (
            <>
              {iframeLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--hub-bg)]/85 z-10 pointer-events-none">
                  <Loader2 className="w-6 h-6 text-[var(--hub-accent)] animate-spin" />
                  <span className="text-[0.8125rem] font-medium text-[var(--hub-text-muted)]">
                    Loading document preview...
                  </span>
                </div>
              )}
              <iframe
                key={preview.src}
                src={preview.src}
                title={`Preview of ${file.title}`}
                onLoad={() => setIframeLoading(false)}
                allow="autoplay; fullscreen"
                className="w-full flex-1 border-0 bg-white"
              />
              {preview.hint && (
                <div className="px-4 py-1.5 text-[0.7188rem] text-[var(--hub-text-muted)] border-t border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/80 shrink-0 text-center">
                  {preview.hint}
                </div>
              )}
            </>
          )}

          {preview.kind === 'image' && (
            <div className="flex-1 overflow-auto flex items-center justify-center p-4">
              <img
                src={preview.src}
                alt={file.title}
                className="max-w-full max-h-full rounded-xl object-contain shadow-sm"
              />
            </div>
          )}

          {preview.kind === 'video' && (
            <div className="flex-1 flex items-center justify-center p-4 bg-black">
              <video src={preview.src} controls className="max-w-full max-h-full rounded-lg" />
            </div>
          )}

          {preview.kind === 'text' && (
            <div className="flex-1 overflow-auto p-4 sm:p-6">
              <pre className="text-[0.8125rem] leading-relaxed text-[var(--hub-text)] whitespace-pre-wrap break-words font-mono bg-[var(--hub-surface-soft)] p-4 rounded-xl border border-[var(--hub-border)]">
                {preview.content}
              </pre>
            </div>
          )}

          {preview.kind === 'unsupported' && (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 max-w-md mx-auto">
              <span className="w-12 h-12 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] flex items-center justify-center text-[var(--hub-text-muted)] mb-3">
                <FileQuestion className="w-6 h-6" />
              </span>
              <h3 className="text-[1rem] font-bold text-[var(--hub-text)]">Preview not available inline</h3>
              <p className="mt-1.5 text-[0.8438rem] text-[var(--hub-text-muted)] leading-relaxed">
                {preview.reason}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <RippleButton
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
                >
                  <Download className="w-4 h-4" />
                  <span>Download File</span>
                </RippleButton>
                {openUrl && (
                  <a
                    href={openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold hover:text-[var(--hub-accent)]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Open Link</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
