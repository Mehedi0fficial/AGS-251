import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileDown,
  Loader2,
  Minimize2,
} from 'lucide-react';
import {
  downloadBlob,
  formatFileSize,
  reduceFileSize,
  type SizeReduceResult,
} from '../../utils/pdfTools';
import { RippleButton } from '../Ripple';

const TARGET_PRESETS_MB = [1, 2, 4, 5, 10];

export function SizeReducerTool() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [targetValue, setTargetValue] = useState<string>('4');
  const [unit, setUnit] = useState<'MB' | 'KB'>('MB');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<SizeReduceResult | null>(null);

  const acceptFile = (incoming: File) => {
    const ext = incoming.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'pptx', 'docx'].includes(ext)) {
      setError('Supported formats: .pdf, .pptx, and .docx');
      return;
    }
    setError('');
    setResult(null);
    setFile(incoming);
  };

  const handleInput = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) acceptFile(f);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) acceptFile(f);
  };

  const numericTarget = Number(targetValue);
  const targetBytes =
    Number.isFinite(numericTarget) && numericTarget > 0
      ? numericTarget * (unit === 'MB' ? 1024 * 1024 : 1024)
      : 0;

  const handleCompress = async () => {
    if (!file) return;
    if (targetBytes <= 0) {
      setError('Enter a valid target size greater than 0.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    setProgress(5);
    try {
      const res = await reduceFileSize(file, targetBytes, (pct, lbl) => {
        setProgress(pct);
        if (lbl) setStatusLabel(lbl);
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Compression failed.');
    } finally {
      setBusy(false);
    }
  };

  const savedPct =
    result && result.originalBytes > 0
      ? Math.max(0, Math.round(((result.originalBytes - result.compressedBytes) / result.originalBytes) * 100))
      : 0;

  return (
    <div className="space-y-4">
      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`cursor-pointer rounded-[20px] border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
          dragging
            ? 'border-[var(--hub-accent)] bg-[var(--hub-accent-soft)]'
            : 'border-[var(--hub-border)] bg-[var(--hub-surface-soft)] hover:border-[var(--hub-accent)]/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.pptx,.docx,application/pdf"
          onChange={handleInput}
          className="hidden"
        />
        <FileDown className="w-8 h-8 text-[var(--hub-accent)] mx-auto mb-2" />
        <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
          {file ? `${file.name} (${formatFileSize(file.size)})` : 'Drop PDF, PPTX, or DOCX file here'}
        </p>
        <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1">
          Set any target limit (under 4 MB, 5 MB, 10 MB, or custom) · Compressed privately in your browser
        </p>
      </div>

      {/* Target Size Selector */}
      <div className="p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-3">
        <div>
          <span className="text-[0.7813rem] font-bold text-[var(--hub-text)] block mb-2">
            Quick Target Size Presets
          </span>
          <div className="flex flex-wrap gap-2">
            {TARGET_PRESETS_MB.map((mb) => {
              const active = unit === 'MB' && Number(targetValue) === mb;
              return (
                <button
                  key={mb}
                  type="button"
                  onClick={() => {
                    setUnit('MB');
                    setTargetValue(String(mb));
                    setResult(null);
                  }}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-full text-[0.7813rem] font-semibold border transition-colors ${
                    active
                      ? 'bg-[var(--hub-accent)] text-white border-[var(--hub-accent)]'
                      : 'bg-[var(--hub-surface)] text-[var(--hub-text)] border-[var(--hub-border)] hover:border-[var(--hub-accent)]/60'
                  }`}
                >
                  Under {mb} MB
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-[var(--hub-border-subtle)]">
          <label className="block">
            <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
              Custom Target Size (Under)
            </span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="number"
                min={0.1}
                step={0.1}
                value={targetValue}
                onChange={(e) => {
                  setTargetValue(e.target.value);
                  setResult(null);
                }}
                className="w-28 px-3 py-2 glass-input rounded-xl text-[0.8438rem] tabular-nums"
              />
              <select
                value={unit}
                onChange={(e) => {
                  setUnit(e.target.value as 'MB' | 'KB');
                  setResult(null);
                }}
                className="px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
              >
                <option value="MB">MB</option>
                <option value="KB">KB</option>
              </select>
            </div>
          </label>

          <RippleButton
            disabled={!file || busy || targetBytes <= 0}
            onClick={() => void handleCompress()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-50 ml-auto"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Minimize2 className="w-4 h-4" />}
            <span>{busy ? 'Reducing…' : `Reduce Under ${targetValue || '?'} ${unit}`}</span>
          </RippleButton>
        </div>
      </div>

      {busy && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[var(--hub-text-muted)]">
            <span>{statusLabel || 'Optimizing file…'}</span>
            <span className="tabular-nums">{progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
            <div
              className="h-full bg-[var(--hub-accent)] transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-[var(--hub-red-soft)] border border-[var(--hub-red)]/30 text-[0.8125rem] text-[var(--hub-red)] font-medium">
          {error}
        </div>
      )}

      {result && (
        <div
          className={`p-4 rounded-2xl border space-y-3 ${
            result.hitTarget
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300/70 dark:border-emerald-500/35'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300/70 dark:border-amber-500/35'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              {result.hitTarget ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
                  {formatFileSize(result.originalBytes)} → {formatFileSize(result.compressedBytes)}
                  {savedPct > 0 && (
                    <span className="ml-2 text-[0.75rem] font-bold text-emerald-700 dark:text-emerald-300">
                      (Saved {savedPct}%)
                    </span>
                  )}
                </div>
                <p className="text-[0.7813rem] text-[var(--hub-text-muted)] mt-0.5">
                  {result.note}
                </p>
              </div>
            </div>

            <RippleButton
              onClick={() => downloadBlob(result.blob, result.outputName)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Download {result.outputName}</span>
            </RippleButton>
          </div>
        </div>
      )}
    </div>
  );
}
