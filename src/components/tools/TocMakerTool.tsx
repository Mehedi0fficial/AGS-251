import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowDownAZ,
  Download,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { convertCanvasToA4Pdf, downloadBytes } from '../../utils/pdfTools';
import { RippleButton } from '../Ripple';

interface TocRow {
  id: string;
  sl: string;
  title: string;
  date: string;
  page: string;
  level: 0 | 1 | 2;
}

const DEFAULT_TOC_ROWS: TocRow[] = [
  { id: 'r1', sl: '1', title: 'Introduction & Objective', date: '', page: '1', level: 0 },
  { id: 'r2', sl: '1.1', title: 'Background Study', date: '', page: '2', level: 1 },
  { id: 'r3', sl: '2', title: 'Materials and Methods', date: '', page: '4', level: 0 },
  { id: 'r4', sl: '3', title: 'Observation & Results', date: '', page: '7', level: 0 },
  { id: 'r5', sl: '4', title: 'Discussion & Conclusion', date: '', page: '10', level: 0 },
  { id: 'r6', sl: '5', title: 'References', date: '', page: '12', level: 0 },
];

const DEFAULT_INDEX_ROWS: TocRow[] = [
  { id: 'i1', sl: '01', title: 'Identification of Soil Texture by Feel Method', date: '12 Jan 2026', page: '1–3', level: 0 },
  { id: 'i2', sl: '02', title: 'Determination of Soil pH using pH Meter', date: '19 Jan 2026', page: '4–6', level: 0 },
  { id: 'i3', sl: '03', title: 'Study of Seed Germination Percentage', date: '26 Jan 2026', page: '7–9', level: 0 },
];

export function TocMakerTool() {
  const [mode, setMode] = useState<'toc' | 'index'>('toc');
  const [heading, setHeading] = useState('Table of Contents');
  const [subtitle, setSubtitle] = useState('Course Report / Practical Notebook');
  const [leaderStyle, setLeaderStyle] = useState<'dotted' | 'solid' | 'none'>('dotted');
  const [fontStyle, setFontStyle] = useState<'serif' | 'sans'>('serif');
  const [showSlCol, setShowSlCol] = useState(true);
  const [showDateCol, setShowDateCol] = useState(false);
  const [rows, setRows] = useState<TocRow[]>(DEFAULT_TOC_ROWS);

  const switchMode = (next: 'toc' | 'index') => {
    setMode(next);
    if (next === 'index') {
      setHeading('INDEX');
      setShowDateCol(true);
      setShowSlCol(true);
      setRows(DEFAULT_INDEX_ROWS);
    } else {
      setHeading('Table of Contents');
      setShowDateCol(false);
      setShowSlCol(true);
      setRows(DEFAULT_TOC_ROWS);
    }
  };

  const updateRow = (id: string, patch: Partial<TocRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const moveRow = (idx: number, delta: -1 | 1) => {
    setPagesOrRows(idx, delta);
  };

  const setPagesOrRows = (idx: number, delta: -1 | 1) => {
    setRows((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}`,
        sl: mode === 'index' ? String(prev.length + 1).padStart(2, '0') : String(prev.length + 1),
        title: '',
        date: '',
        page: '',
        level: 0,
      },
    ]);
  };

  const sortAlphabetically = () => {
    setRows((prev) => [...prev].sort((a, b) => a.title.localeCompare(b.title)));
  };

  const renderToCanvas = (): HTMLCanvasElement => {
    const W = 1240;
    const H = 1754;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const fam =
      fontStyle === 'serif'
        ? 'Georgia, "Times New Roman", "Noto Serif Bengali", serif'
        : 'Inter, "Noto Sans Bengali", Arial, sans-serif';

    // Outer subtle border
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(56, 56, W - 112, H - 112);

    // Title
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 44px ${fam}`;
    ctx.fillText(heading || (mode === 'index' ? 'INDEX' : 'Table of Contents'), W / 2, 118);

    if (subtitle.trim()) {
      ctx.font = `400 22px ${fam}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(subtitle.trim(), W / 2, 180);
    }

    // Header underline
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(110, 232);
    ctx.lineTo(W - 110, 232);
    ctx.stroke();

    let y = 278;

    if (mode === 'index') {
      // Structured bordered table for Practical Index
      const left = 100;
      const right = W - 100;
      const tableW = right - left;
      const slW = showSlCol ? 95 : 0;
      const dateW = showDateCol ? 185 : 0;
      const pageW = 125;
      const signW = 145;
      const titleW = tableW - slW - dateW - pageW - signW;

      const drawCell = (cx: number, cy: number, cw: number, ch: number, txt: string, align: CanvasTextAlign, bold = false) => {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, cy, cw, ch);
        ctx.fillStyle = bold ? '#0f172a' : '#1e293b';
        ctx.font = `${bold ? '700' : '400'} 20px ${fam}`;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        const tx = align === 'center' ? cx + cw / 2 : cx + 14;
        ctx.fillText(txt, tx, cy + ch / 2, cw - 20);
      };

      const rowH = 62;
      let cx = left;
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(left, y, tableW, rowH);
      if (showSlCol) { drawCell(cx, y, slW, rowH, 'Sl. No.', 'center', true); cx += slW; }
      drawCell(cx, y, titleW, rowH, 'Name of the Experiment / Topic', 'left', true); cx += titleW;
      if (showDateCol) { drawCell(cx, y, dateW, rowH, 'Date', 'center', true); cx += dateW; }
      drawCell(cx, y, pageW, rowH, 'Page No.', 'center', true); cx += pageW;
      drawCell(cx, y, signW, rowH, 'Signature', 'center', true);
      y += rowH;

      for (const r of rows) {
        if (y + rowH > H - 110) break;
        let rx = left;
        if (showSlCol) { drawCell(rx, y, slW, rowH, r.sl, 'center'); rx += slW; }
        drawCell(rx, y, titleW, rowH, r.title, 'left'); rx += titleW;
        if (showDateCol) { drawCell(rx, y, dateW, rowH, r.date, 'center'); rx += dateW; }
        drawCell(rx, y, pageW, rowH, r.page, 'center'); rx += pageW;
        drawCell(rx, y, signW, rowH, '', 'center');
        y += rowH;
      }
    } else {
      // Classic Table of Contents with dot leaders
      const left = 110;
      const right = W - 110;
      ctx.textBaseline = 'alphabetic';

      // Column label row
      ctx.fillStyle = '#64748b';
      ctx.font = `700 18px ${fam}`;
      ctx.textAlign = 'left';
      ctx.fillText('TITLE / SECTION', left, y);
      ctx.textAlign = 'right';
      ctx.fillText('PAGE', right, y);
      y += 42;

      for (const r of rows) {
        if (y > H - 110) break;
        const indent = r.level * 40;
        const isTop = r.level === 0;
        ctx.font = `${isTop ? '700' : '400'} ${isTop ? 24 : 21}px ${fam}`;
        ctx.fillStyle = isTop ? '#0f172a' : '#334155';
        const label = showSlCol && r.sl.trim() ? `${r.sl}  ${r.title}` : r.title;
        ctx.textAlign = 'left';
        const startX = left + indent;
        const pageStr = r.page.trim();
        const pageW = pageStr ? ctx.measureText(pageStr).width : 0;
        const maxLabelW = right - startX - pageW - 28;
        ctx.fillText(label, startX, y, Math.max(100, maxLabelW));
        const labelW = Math.min(ctx.measureText(label).width, maxLabelW);

        if (leaderStyle !== 'none' && pageStr) {
          const lineStart = startX + labelW + 14;
          const lineEnd = right - pageW - 14;
          if (lineEnd > lineStart + 10) {
            ctx.save();
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 2;
            if (leaderStyle === 'dotted') ctx.setLineDash([3, 9]);
            ctx.beginPath();
            ctx.moveTo(lineStart, y - 4);
            ctx.lineTo(lineEnd, y - 4);
            ctx.stroke();
            ctx.restore();
          }
        }

        if (pageStr) {
          ctx.textAlign = 'right';
          ctx.fillText(pageStr, right, y);
        }
        y += isTop ? 52 : 44;
      }
    }

    return canvas;
  };

  const handleDownloadPdf = async () => {
    const canvas = renderToCanvas();
    const bytes = await convertCanvasToA4Pdf(canvas);
    downloadBytes(bytes, 'application/pdf', mode === 'index' ? 'index-page.pdf' : 'table-of-contents.pdf');
  };

  const handlePrint = () => {
    const canvas = renderToCanvas();
    const dataUrl = canvas.toDataURL('image/png');
    const win = window.open('', '_blank');
    if (!win) {
      void handleDownloadPdf();
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>${heading}</title><style>@page{margin:0}body{margin:0;display:flex;justify-content:center}img{width:100vw;max-width:210mm;height:auto}</style></head><body><img src="${dataUrl}" onload="window.print()"/></body></html>`
    );
    win.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          {(['toc', 'index'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
                mode === m
                  ? 'bg-[var(--hub-accent)] text-white'
                  : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
              }`}
            >
              {m === 'toc' ? 'Table of Contents' : 'Practical Index Maker'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <RippleButton
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] text-[0.8125rem] font-semibold"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </RippleButton>
          <RippleButton
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </RippleButton>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start">
        {/* Editor */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Heading</span>
              <input
                type="text"
                value={heading}
                onChange={(e) => setHeading(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Subtitle</span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Font</span>
              <select
                value={fontStyle}
                onChange={(e) => setFontStyle(e.target.value as 'serif' | 'sans')}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              >
                <option value="serif">Academic Serif (Times / Georgia)</option>
                <option value="sans">Modern Sans-serif</option>
              </select>
            </label>
            {mode === 'toc' ? (
              <label className="block">
                <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Leader Dots</span>
                <select
                  value={leaderStyle}
                  onChange={(e) => setLeaderStyle(e.target.value as 'dotted' | 'solid' | 'none')}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
                >
                  <option value="dotted">Dotted ( . . . . )</option>
                  <option value="solid">Solid line</option>
                  <option value="none">None</option>
                </select>
              </label>
            ) : (
              <div className="flex flex-wrap items-center gap-4 pt-5">
                <label className="inline-flex items-center gap-1.5 text-[0.7813rem] text-[var(--hub-text)]">
                  <input
                    type="checkbox"
                    checked={showSlCol}
                    onChange={(e) => setShowSlCol(e.target.checked)}
                    className="accent-[var(--hub-accent)]"
                  />
                  <span>Sl. No.</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-[0.7813rem] text-[var(--hub-text)]">
                  <input
                    type="checkbox"
                    checked={showDateCol}
                    onChange={(e) => setShowDateCol(e.target.checked)}
                    className="accent-[var(--hub-accent)]"
                  />
                  <span>Date column</span>
                </label>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
                Entries ({rows.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={sortAlphabetically}
                  className="cursor-pointer inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.75rem] font-semibold text-[var(--hub-text)]"
                >
                  <ArrowDownAZ className="w-3.5 h-3.5" />
                  <span>Sort A–Z</span>
                </button>
                <button
                  type="button"
                  onClick={addRow}
                  className="cursor-pointer inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add row</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {rows.map((r, idx) => (
                <div
                  key={r.id}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]"
                >
                  <input
                    type="text"
                    value={r.sl}
                    onChange={(e) => updateRow(r.id, { sl: e.target.value })}
                    placeholder="No."
                    className="w-14 px-2 py-1.5 glass-input rounded-lg text-[0.7813rem] text-center"
                  />
                  <input
                    type="text"
                    value={r.title}
                    onChange={(e) => updateRow(r.id, { title: e.target.value })}
                    placeholder="Topic / Experiment title"
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 glass-input rounded-lg text-[0.7813rem]"
                  />
                  {mode === 'index' && showDateCol && (
                    <input
                      type="text"
                      value={r.date}
                      onChange={(e) => updateRow(r.id, { date: e.target.value })}
                      placeholder="Date"
                      className="w-28 px-2 py-1.5 glass-input rounded-lg text-[0.7813rem]"
                    />
                  )}
                  <input
                    type="text"
                    value={r.page}
                    onChange={(e) => updateRow(r.id, { page: e.target.value })}
                    placeholder="Pg."
                    className="w-16 px-2 py-1.5 glass-input rounded-lg text-[0.7813rem] text-center"
                  />
                  {mode === 'toc' && (
                    <select
                      value={r.level}
                      onChange={(e) => updateRow(r.id, { level: Number(e.target.value) as 0 | 1 | 2 })}
                      title="Indent level"
                      className="w-16 px-1.5 py-1.5 glass-input rounded-lg text-[0.75rem]"
                    >
                      <option value={0}>L1</option>
                      <option value={1}>L2</option>
                      <option value={2}>L3</option>
                    </select>
                  )}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveRow(idx, -1)}
                      className="cursor-pointer p-1 rounded hover:bg-[var(--hub-hover-tint)] disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === rows.length - 1}
                      onClick={() => moveRow(idx, 1)}
                      className="cursor-pointer p-1 rounded hover:bg-[var(--hub-hover-tint)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((item) => item.id !== r.id))}
                      className="cursor-pointer p-1 rounded hover:bg-[var(--hub-red-soft)] text-[var(--hub-red)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Live A4 Preview */}
        <div className="rounded-2xl border border-[var(--hub-border)] bg-white text-slate-900 p-5 shadow-sm aspect-[210/297] overflow-hidden flex flex-col">
          <div className="border border-slate-300 flex-1 p-4 flex flex-col" style={{ fontFamily: fontStyle === 'serif' ? 'Georgia, serif' : 'Inter, sans-serif' }}>
            <div className="text-center border-b-2 border-slate-900 pb-2 mb-3">
              <div className="text-[1.05rem] font-bold tracking-wide">{heading || (mode === 'index' ? 'INDEX' : 'Table of Contents')}</div>
              {subtitle && <div className="text-[0.65rem] text-slate-600 mt-0.5">{subtitle}</div>}
            </div>
            {mode === 'index' ? (
              <table className="w-full text-[0.58rem] border-collapse">
                <thead>
                  <tr className="bg-slate-100">
                    {showSlCol && <th className="border border-slate-400 px-1 py-1 text-center w-8">Sl.</th>}
                    <th className="border border-slate-400 px-1.5 py-1 text-left">Experiment / Topic</th>
                    {showDateCol && <th className="border border-slate-400 px-1 py-1 text-center w-14">Date</th>}
                    <th className="border border-slate-400 px-1 py-1 text-center w-10">Page</th>
                    <th className="border border-slate-400 px-1 py-1 text-center w-10">Sign</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      {showSlCol && <td className="border border-slate-400 px-1 py-1 text-center">{r.sl}</td>}
                      <td className="border border-slate-400 px-1.5 py-1">{r.title}</td>
                      {showDateCol && <td className="border border-slate-400 px-1 py-1 text-center">{r.date}</td>}
                      <td className="border border-slate-400 px-1 py-1 text-center">{r.page}</td>
                      <td className="border border-slate-400 px-1 py-1" />
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="space-y-1.5 text-[0.65rem]">
                {rows.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-baseline gap-1 ${r.level === 0 ? 'font-bold text-slate-900' : 'text-slate-700'}`}
                    style={{ paddingLeft: `${r.level * 12}px` }}
                  >
                    <span className="shrink-0">
                      {showSlCol && r.sl ? `${r.sl} ` : ''}
                      {r.title || '—'}
                    </span>
                    <span
                      className={`flex-1 min-w-[12px] ${
                        leaderStyle === 'dotted'
                          ? 'border-b border-dotted border-slate-400'
                          : leaderStyle === 'solid'
                            ? 'border-b border-slate-300'
                            : ''
                      }`}
                    />
                    <span className="shrink-0 tabular-nums">{r.page}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
