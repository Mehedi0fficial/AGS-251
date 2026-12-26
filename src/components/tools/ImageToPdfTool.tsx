import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  ImagePlus,
  Loader2,
  RotateCw,
  Trash2,
} from 'lucide-react';
import {
  convertImagesToPdf,
  downloadBytes,
  formatFileSize,
  type ImageItemForPdf,
  type PdfOrientationPreset,
  type PdfPageSizePreset,
} from '../../utils/pdfTools';
import { RippleButton } from '../Ripple';

export function ImageToPdfTool() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<ImageItemForPdf[]>([]);
  const [pageSize, setPageSize] = useState<PdfPageSizePreset>('a4');
  const [orientation, setOrientation] = useState<PdfOrientationPreset>('auto');
  const [marginPt, setMarginPt] = useState<number>(24);
  const [filename, setFilename] = useState('images-to-pdf');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const addFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (!incoming.length) {
      setError('Please choose image files (JPG, PNG, WebP, GIF).');
      return;
    }
    setError('');
    const next: ImageItemForPdf[] = incoming.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      rotation: 0,
    }));
    setItems((prev) => [...prev, ...next]);
  };

  const handleInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    setItems((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const rotateItem = (id: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, rotation: (it.rotation + 90) % 360 } : it))
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((it) => it.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    setItems([]);
    setError('');
    setProgress(0);
  };

  const handleConvert = async () => {
    if (!items.length) return;
    setBusy(true);
    setError('');
    setProgress(5);
    try {
      const pdfBytes = await convertImagesToPdf(
        items,
        { pageSize, orientation, marginPt, quality: 0.9 },
        (pct) => setProgress(pct)
      );
      const safeName = (filename.trim() || 'images-to-pdf').replace(/\.pdf$/i, '') + '.pdf';
      downloadBytes(pdfBytes, 'application/pdf', safeName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build PDF.');
    } finally {
      setBusy(false);
    }
  };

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
        className={`cursor-pointer rounded-[20px] border-2 border-dashed p-6 text-center transition-colors ${
          dragging
            ? 'border-[var(--hub-accent)] bg-[var(--hub-accent-soft)]'
            : 'border-[var(--hub-border)] bg-[var(--hub-surface-soft)] hover:border-[var(--hub-accent)]/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleInput}
          className="hidden"
        />
        <ImagePlus className="w-8 h-8 text-[var(--hub-accent)] mx-auto mb-2" />
        <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
          Drop images here, or click to select
        </p>
        <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1">
          JPG, PNG, WebP, or GIF · Converted privately inside your browser
        </p>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
        <label className="block">
          <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Page Size</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(e.target.value as PdfPageSizePreset)}
            className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
          >
            <option value="a4">A4 (Standard)</option>
            <option value="letter">US Letter</option>
            <option value="fit">Fit to Image</option>
          </select>
        </label>

        <label className="block">
          <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Orientation</span>
          <select
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as PdfOrientationPreset)}
            disabled={pageSize === 'fit'}
            className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem] disabled:opacity-50"
          >
            <option value="auto">Auto (Match Image)</option>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>

        <label className="block">
          <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
            Margin ({marginPt} pt)
          </span>
          <input
            type="range"
            min={0}
            max={60}
            step={4}
            value={marginPt}
            onChange={(e) => setMarginPt(Number(e.target.value))}
            className="mt-2.5 w-full accent-[var(--hub-accent)] cursor-pointer"
          />
        </label>

        <label className="block">
          <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Output Filename</span>
          <input
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            placeholder="images-to-pdf"
            className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
          />
        </label>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--hub-red-soft)] border border-[var(--hub-red)]/30 text-[0.8125rem] text-[var(--hub-red)] font-medium">
          {error}
        </div>
      )}

      {/* Selected images list */}
      {items.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
              {items.length} {items.length === 1 ? 'image' : 'images'} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearAll}
                className="cursor-pointer text-[0.75rem] font-semibold text-[var(--hub-red)] hover:underline"
              >
                Clear all
              </button>
              <RippleButton
                disabled={busy}
                onClick={() => void handleConvert()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{busy ? `Building PDF ${progress}%…` : 'Download PDF'}</span>
              </RippleButton>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {items.map((it, idx) => (
              <div
                key={it.id}
                className="rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] p-2 space-y-2"
              >
                <div className="relative aspect-[3/4] rounded-xl bg-white dark:bg-black/30 overflow-hidden flex items-center justify-center">
                  <img
                    src={it.previewUrl}
                    alt={it.file.name}
                    className="max-w-full max-h-full object-contain transition-transform"
                    style={{ transform: `rotate(${it.rotation}deg)` }}
                  />
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold">
                    #{idx + 1}
                  </span>
                </div>
                <div className="text-[0.6875rem] text-[var(--hub-text-muted)] truncate">
                  {it.file.name} · {formatFileSize(it.file.size)}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      title="Move earlier"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      title="Move later"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotateItem(it.id)}
                      title="Rotate 90°"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text)]"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      title="Remove image"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-red-soft)] text-[var(--hub-red)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
