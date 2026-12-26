import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  FilePlus2,
  Loader2,
  RotateCw,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  buildPdfFromOrganizedPages,
  downloadBytes,
  loadPdfSourceWithThumbs,
  parsePageRanges,
  type OrganizedPageItem,
  type PdfSourceFile,
} from '../../utils/pdfTools';
import { RippleButton } from '../Ripple';

export function PdfOrganizerTool() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [sources, setSources] = useState<PdfSourceFile[]>([]);
  const [pages, setPages] = useState<OrganizedPageItem[]>([]);
  const [splitRange, setSplitRange] = useState('');
  const [outputName, setOutputName] = useState('organized-pdf');
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const addPdfFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!incoming.length) {
      setError('Please select one or more PDF files.');
      return;
    }
    setError('');
    setLoadingFiles(true);
    try {
      const addedSources: PdfSourceFile[] = [];
      const addedPages: OrganizedPageItem[] = [];
      for (const file of incoming) {
        const sid = `src-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const loaded = await loadPdfSourceWithThumbs(file, sid, 220);
        addedSources.push(loaded.source);
        addedPages.push(...loaded.pages);
      }
      setSources((prev) => [...prev, ...addedSources]);
      setPages((prev) => [...prev, ...addedPages]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read PDF file.');
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) void addPdfFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) void addPdfFiles(e.dataTransfer.files);
  };

  const movePage = (idx: number, delta: -1 | 1) => {
    setPages((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const rotatePage = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const toggleSelect = (id: string) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p)));
  };

  const deletePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const clearAll = () => {
    setSources([]);
    setPages([]);
    setSplitRange('');
    setError('');
  };

  const selectedCount = pages.filter((p) => p.selected).length;

  const exportPages = async (targetPages: OrganizedPageItem[], suffix: string) => {
    if (!targetPages.length) {
      setError('No pages selected to export.');
      return;
    }
    setExporting(true);
    setError('');
    try {
      const bytes = await buildPdfFromOrganizedPages(sources, targetPages);
      const base = (outputName.trim() || 'organized-pdf').replace(/\.pdf$/i, '');
      downloadBytes(bytes, 'application/pdf', `${base}${suffix}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PDF.');
    } finally {
      setExporting(false);
    }
  };

  const handleExtractRange = () => {
    if (!pages.length) return;
    const indices = parsePageRanges(splitRange, pages.length);
    if (!indices.length) {
      setError(`Enter a valid page range between 1 and ${pages.length} (e.g. 1-3, 5).`);
      return;
    }
    void exportPages(
      indices.map((i) => pages[i]),
      '-split'
    );
  };

  return (
    <div className="space-y-4">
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
          accept="application/pdf,.pdf"
          multiple
          onChange={handleInput}
          className="hidden"
        />
        {loadingFiles ? (
          <Loader2 className="w-8 h-8 text-[var(--hub-accent)] mx-auto mb-2 animate-spin" />
        ) : (
          <FilePlus2 className="w-8 h-8 text-[var(--hub-accent)] mx-auto mb-2" />
        )}
        <p className="text-[0.9375rem] font-bold text-[var(--hub-text)]">
          {loadingFiles
            ? 'Loading PDF pages & thumbnails…'
            : sources.length
              ? 'Add more PDFs to merge'
              : 'Drop PDF files here, or click to select'}
        </p>
        <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1">
          Merge multiple PDFs, reorder/rotate/delete pages, or split by range or selection.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[var(--hub-red-soft)] border border-[var(--hub-red)]/30 text-[0.8125rem] text-[var(--hub-red)] font-medium">
          {error}
        </div>
      )}

      {pages.length > 0 && (
        <>
          {/* Actions Bar */}
          <div className="p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
                {sources.length} {sources.length === 1 ? 'file' : 'files'} · {pages.length} total pages
                {selectedCount > 0 && ` · ${selectedCount} selected`}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setPages((prev) => {
                      const allSel = prev.every((p) => p.selected);
                      return prev.map((p) => ({ ...p, selected: !allSel }));
                    })
                  }
                  className="cursor-pointer text-[0.75rem] font-semibold text-[var(--hub-accent)] hover:underline"
                >
                  {pages.every((p) => p.selected) ? 'Unselect all' : 'Select all'}
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  className="cursor-pointer text-[0.75rem] font-semibold text-[var(--hub-red)] hover:underline"
                >
                  Clear all
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                  Output Filename
                </span>
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                  Split / Extract Range (optional, e.g. 1-3, 5)
                </span>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={splitRange}
                    onChange={(e) => setSplitRange(e.target.value)}
                    placeholder={`1-${Math.min(3, pages.length)}`}
                    className="flex-1 min-w-0 px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
                  />
                  <RippleButton
                    disabled={exporting || !splitRange.trim()}
                    onClick={handleExtractRange}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--hub-surface)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.7813rem] font-semibold hover:border-[var(--hub-accent)]/60 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    <span>Extract Range</span>
                  </RippleButton>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {selectedCount > 0 && (
                <RippleButton
                  disabled={exporting}
                  onClick={() =>
                    void exportPages(
                      pages.filter((p) => p.selected),
                      '-selected'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.8125rem] font-semibold hover:brightness-95 disabled:opacity-60"
                >
                  <Scissors className="w-4 h-4" />
                  <span>Export Selected ({selectedCount})</span>
                </RippleButton>
              )}
              <RippleButton
                disabled={exporting}
                onClick={() => void exportPages(pages, '')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>Export Merged PDF ({pages.length} pp)</span>
              </RippleButton>
            </div>
          </div>

          {/* Thumbnail Organizer Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {pages.map((pg, idx) => (
              <div
                key={pg.id}
                className={`rounded-2xl border p-2 space-y-1.5 transition-colors ${
                  pg.selected
                    ? 'bg-[var(--hub-accent-soft)] border-[var(--hub-accent)]'
                    : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)]'
                }`}
              >
                <div
                  onClick={() => toggleSelect(pg.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSelect(pg.id);
                    }
                  }}
                  className="cursor-pointer relative aspect-[3/4] rounded-xl bg-white overflow-hidden flex items-center justify-center"
                >
                  {pg.thumbUrl ? (
                    <img
                      src={pg.thumbUrl}
                      alt={`Page ${idx + 1}`}
                      className="max-w-full max-h-full object-contain transition-transform"
                      style={{ transform: `rotate(${pg.rotation}deg)` }}
                    />
                  ) : (
                    <span className="text-[0.75rem] text-slate-500">Page {idx + 1}</span>
                  )}
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold">
                    {idx + 1}
                  </span>
                  <span
                    className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center border ${
                      pg.selected
                        ? 'bg-[var(--hub-accent)] border-[var(--hub-accent)] text-white'
                        : 'bg-white/85 border-slate-300 text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                </div>

                <div className="text-[10px] text-[var(--hub-text-muted)] truncate">
                  {pg.sourceName} · p.{pg.pageIndex + 1}
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePage(idx, -1)}
                      title="Move left"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text)] disabled:opacity-30"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      onClick={() => movePage(idx, 1)}
                      title="Move right"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text)] disabled:opacity-30"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotatePage(pg.id)}
                      title="Rotate 90°"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text)]"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePage(pg.id)}
                      title="Delete page"
                      className="cursor-pointer p-1 rounded-lg hover:bg-[var(--hub-red-soft)] text-[var(--hub-red)]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
