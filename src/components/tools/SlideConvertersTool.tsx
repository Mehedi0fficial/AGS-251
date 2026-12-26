import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
} from 'lucide-react';
import {
  convertPdfToPptx,
  convertPptxToPdf,
  downloadBlob,
  downloadBytes,
  formatFileSize,
  stripExt,
} from '../../utils/pdfTools';
import { RippleButton } from '../Ripple';

interface SlideConvertersToolProps {
  initialDirection?: 'pptx-to-pdf' | 'pdf-to-pptx';
}

export function SlideConvertersTool({
  initialDirection = 'pptx-to-pdf',
}: SlideConvertersToolProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [direction, setDirection] = useState<'pptx-to-pdf' | 'pdf-to-pptx'>(initialDirection);
  const [file, setFile] = useState<File | null>(null);
  const [qualityScale, setQualityScale] = useState<number>(2);
  const [pageRange, setPageRange] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState('');
  const [doneMessage, setDoneMessage] = useState('');

  const switchDirection = (next: 'pptx-to-pdf' | 'pdf-to-pptx') => {
    setDirection(next);
    setFile(null);
    setError('');
    setDoneMessage('');
    setProgress(0);
    setStatusLabel('');
  };

  const acceptFile = (incoming: File) => {
    const ext = incoming.name.split('.').pop()?.toLowerCase() || '';
    if (direction === 'pptx-to-pdf' && ext !== 'pptx') {
      setError('Please select a .pptx PowerPoint file.');
      return;
    }
    if (direction === 'pdf-to-pptx' && ext !== 'pdf') {
      setError('Please select a .pdf file.');
      return;
    }
    setError('');
    setDoneMessage('');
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

  const handleConvert = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setDoneMessage('');
    setProgress(5);
    try {
      if (direction === 'pptx-to-pdf') {
        const res = await convertPptxToPdf(file, (pct, lbl) => {
          setProgress(pct);
          if (lbl) setStatusLabel(lbl);
        });
        downloadBytes(res.bytes, 'application/pdf', `${stripExt(file.name)}.pdf`);
        setDoneMessage(
          `Converted ${res.slideCount} ${res.slideCount === 1 ? 'slide' : 'slides'} to PDF (${formatFileSize(res.bytes.byteLength)}).`
        );
      } else {
        const res = await convertPdfToPptx(
          file,
          { scale: qualityScale, pageRange },
          (pct, lbl) => {
            setProgress(pct);
            if (lbl) setStatusLabel(lbl);
          }
        );
        downloadBlob(res.blob, `${stripExt(file.name)}.pptx`);
        setDoneMessage(
          `Converted ${res.slideCount} PDF ${res.slideCount === 1 ? 'page' : 'pages'} to PPTX (${formatFileSize(res.blob.size)}).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          <button
            type="button"
            onClick={() => switchDirection('pptx-to-pdf')}
            className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              direction === 'pptx-to-pdf'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
            }`}
          >
            PPTX to PDF
          </button>
          <button
            type="button"
            onClick={() => switchDirection('pdf-to-pptx')}
            className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              direction === 'pdf-to-pptx'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
            }`}
          >
            PDF to PPTX
          </button>
        </div>
      </div>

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
          accept={direction === 'pptx-to-pdf' ? '.pptx' : 'application/pdf,.pdf'}
          onChange={handleInput}
          className="hidden"
        />
        <FileUp className="w-8 h-8 text-[var(--hub-accent)] mx-auto mb-2" />
        <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
          {file
            ? `${file.name} (${formatFileSize(file.size)})`
            : direction === 'pptx-to-pdf'
              ? 'Drop a .pptx file here, or click to select'
              : 'Drop a .pdf file here, or click to select'}
        </p>
        <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1">
          {direction === 'pptx-to-pdf'
            ? 'Renders slide text, shapes, backgrounds & embedded images directly in your browser. Complex animations/SmartArt render simplified.'
            : 'Exports each PDF page as a crisp full-slide PowerPoint presentation (.pptx) privately in your browser.'}
        </p>
      </div>

      {direction === 'pdf-to-pptx' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          <label className="block">
            <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
              Slide Sharpness
            </span>
            <select
              value={qualityScale}
              onChange={(e) => setQualityScale(Number(e.target.value))}
              className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
            >
              <option value={1.5}>Standard (smaller file)</option>
              <option value={2}>High Quality (Recommended)</option>
              <option value={2.6}>Ultra Sharp (larger file)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
              Pages (optional, e.g. 1-5, 8)
            </span>
            <input
              type="text"
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
              placeholder="All pages"
              className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
            />
          </label>
        </div>
      )}

      {busy && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[0.75rem] font-semibold text-[var(--hub-text-muted)]">
            <span>{statusLabel || 'Converting…'}</span>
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

      {doneMessage && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300/70 dark:border-emerald-500/35 text-[0.8125rem] text-emerald-800 dark:text-emerald-200 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{doneMessage}</span>
        </div>
      )}

      <div className="flex justify-end">
        <RippleButton
          disabled={!file || busy}
          onClick={() => void handleConvert()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ArrowRightLeft className="w-4 h-4" />
          )}
          <span>
            {busy
              ? 'Converting…'
              : direction === 'pptx-to-pdf'
                ? 'Convert & Download PDF'
                : 'Convert & Download PPTX'}
          </span>
          {!busy && <Download className="w-4 h-4" />}
        </RippleButton>
      </div>
    </div>
  );
}
