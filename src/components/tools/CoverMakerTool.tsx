import { useRef, useState, type ChangeEvent } from 'react';
import { Download, ImagePlus, Printer, Trash2 } from 'lucide-react';
import { convertCanvasToA4Pdf, downloadBytes } from '../../utils/pdfTools';
import { RippleButton } from '../Ripple';

interface CoverMakerToolProps {
  initialMode?: 'practical' | 'assignment';
}

type CoverTemplate = 'classic' | 'modern' | 'minimal';

const ACCENT_PRESETS = [
  { label: 'DIU Green', value: '#15803d' },
  { label: 'Academic Blue', value: '#1d4ed8' },
  { label: 'Deep Navy', value: '#0f172a' },
  { label: 'Burgundy', value: '#9f1239' },
  { label: 'Teal', value: '#0f766e' },
];

export function CoverMakerTool({ initialMode = 'practical' }: CoverMakerToolProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'practical' | 'assignment'>(initialMode);
  const [template, setTemplate] = useState<CoverTemplate>('classic');
  const [accent, setAccent] = useState('#15803d');
  const [logoUrl, setLogoUrl] = useState<string>('');

  const [university, setUniversity] = useState('Daffodil International University');
  const [department, setDepartment] = useState('Department of Agricultural Science');
  const [semester, setSemester] = useState('Spring 2026');
  const [courseCode, setCourseCode] = useState('AGS 251');
  const [courseTitle, setCourseTitle] = useState('Soil Science & Agronomy');
  const [itemNo, setItemNo] = useState(initialMode === 'assignment' ? 'Assignment - 01' : 'Practical Report - 01');
  const [topicTitle, setTopicTitle] = useState(
    initialMode === 'assignment'
      ? 'Integrated Nutrient Management in Rice Cultivation'
      : 'Determination of Soil Texture & pH in Field Samples'
  );
  const [studentName, setStudentName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [batchSection, setBatchSection] = useState('Batch 251 · Section A');
  const [groupMembers, setGroupMembers] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [teacherDesignation, setTeacherDesignation] = useState('Assistant Professor');
  const [submissionDate, setSubmissionDate] = useState(() =>
    new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
  );

  const switchMode = (next: 'practical' | 'assignment') => {
    setMode(next);
    if (next === 'practical' && itemNo.toLowerCase().includes('assignment')) {
      setItemNo('Practical Report - 01');
    } else if (next === 'assignment' && itemNo.toLowerCase().includes('practical')) {
      setItemNo('Assignment - 01');
    }
  };

  const handleLogo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const renderToCanvas = async (): Promise<HTMLCanvasElement> => {
    const W = 1240;
    const H = 1754;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const serif = 'Georgia, "Times New Roman", "Noto Serif Bengali", serif';
    const sans = 'Inter, "Noto Sans Bengali", Arial, sans-serif';
    const bodyFont = template === 'classic' ? serif : sans;

    // Template framing
    if (template === 'classic') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 8;
      ctx.strokeRect(52, 52, W - 104, H - 104);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(66, 66, W - 132, H - 132);
    } else if (template === 'modern') {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 38);
      ctx.fillRect(0, H - 28, W, 28);
      ctx.fillStyle = `${accent}14`;
      ctx.fillRect(0, 38, W, 360);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(92, 92, 16, H - 184);
    }

    const centerX = template === 'minimal' ? W / 2 + 12 : W / 2;
    let y = template === 'modern' ? 105 : 138;

    // Optional Logo
    if (logoUrl) {
      try {
        const img = new Image();
        img.src = logoUrl;
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej();
        });
        const maxLogo = 148;
        const scale = Math.min(maxLogo / img.width, maxLogo / img.height);
        const lw = img.width * scale;
        const lh = img.height * scale;
        ctx.drawImage(img, centerX - lw / 2, y, lw, lh);
        y += lh + 32;
      } catch {
        // Ignore broken logo
      }
    } else {
      y += 26;
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accent;
    ctx.font = `700 42px ${bodyFont}`;
    ctx.fillText(university || 'University Name', centerX, y, W - 220);
    y += 58;

    ctx.fillStyle = '#334155';
    ctx.font = `600 24px ${bodyFont}`;
    ctx.fillText(department, centerX, y, W - 220);
    y += 38;

    if (semester.trim()) {
      ctx.fillStyle = '#64748b';
      ctx.font = `500 21px ${bodyFont}`;
      ctx.fillText(semester, centerX, y, W - 220);
      y += 40;
    }

    // Divider
    y = Math.max(y + 24, template === 'modern' ? 445 : 460);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centerX - 180, y);
    ctx.lineTo(centerX + 180, y);
    ctx.stroke();
    y += 52;

    // Cover Badge (Practical / Assignment)
    const badgeLabel = mode === 'practical' ? 'PRACTICAL REPORT' : 'ASSIGNMENT COVER PAGE';
    ctx.fillStyle = `${accent}18`;
    ctx.fillRect(centerX - 240, y, 480, 56);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(centerX - 240, y, 480, 56);
    ctx.fillStyle = accent;
    ctx.font = `700 24px ${sans}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, centerX, y + 28);
    y += 100;

    // Course details
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 26px ${bodyFont}`;
    ctx.fillText(`${courseCode}${courseCode && courseTitle ? ' : ' : ''}${courseTitle}`, centerX, y, W - 220);
    y += 66;

    // Item number & topic box
    ctx.fillStyle = '#475569';
    ctx.font = `700 24px ${sans}`;
    ctx.fillText(itemNo, centerX, y, W - 240);
    y += 46;

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 32px ${bodyFont}`;
    const words = (topicTitle || 'Topic / Experiment Title').split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > W - 260 && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    for (const ln of lines.slice(0, 4)) {
      ctx.fillText(ln, centerX, y, W - 240);
      y += 44;
    }

    // Two-column Submitted By / Submitted To card
    const boxY = 1090;
    const leftX = template === 'minimal' ? 148 : 112;
    const boxW = W - leftX - 112;
    const colW = (boxW - 32) / 2;

    const drawInfoBox = (bx: number, title: string, rows: Array<[string, string]>) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(bx, boxY, colW, 340);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, boxY, colW, 340);

      ctx.fillStyle = accent;
      ctx.fillRect(bx, boxY, colW, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 20px ${sans}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, bx + 20, boxY + 24);

      let ry = boxY + 78;
      ctx.textBaseline = 'top';
      for (const [k, v] of rows) {
        if (!v.trim()) continue;
        ctx.fillStyle = '#64748b';
        ctx.font = `600 17px ${sans}`;
        ctx.fillText(k, bx + 20, ry);
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 20px ${bodyFont}`;
        ctx.fillText(v, bx + 20, ry + 24, colW - 40);
        ry += 62;
      }
    };

    drawInfoBox(leftX, 'SUBMITTED BY', [
      ['Name', studentName || '_________________________'],
      ['Student ID', studentId || '_________________________'],
      ['Batch / Section', batchSection],
      ...(groupMembers.trim() ? [['Group Members', groupMembers] as [string, string]] : []),
    ]);

    drawInfoBox(leftX + colW + 32, 'SUBMITTED TO', [
      ['Instructor Name', teacherName || '_________________________'],
      ['Designation', teacherDesignation],
      ['Department', department],
    ]);

    // Submission Date Footer
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = `600 21px ${sans}`;
    ctx.fillText(`Date of Submission: ${submissionDate || '________________'}`, centerX, 1505);

    if (mode === 'practical') {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX - 180, 1610);
      ctx.lineTo(centerX + 180, 1610);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = `600 18px ${sans}`;
      ctx.fillText("Teacher's Signature", centerX, 1622);
    }

    return canvas;
  };

  const handleDownloadPdf = async () => {
    const canvas = await renderToCanvas();
    const bytes = await convertCanvasToA4Pdf(canvas);
    const fname =
      mode === 'practical' ? 'practical-report-cover.pdf' : 'assignment-cover-page.pdf';
    downloadBytes(bytes, 'application/pdf', fname);
  };

  const handlePrint = async () => {
    const canvas = await renderToCanvas();
    const dataUrl = canvas.toDataURL('image/png');
    const win = window.open('', '_blank');
    if (!win) {
      void handleDownloadPdf();
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>${itemNo}</title><style>@page{margin:0}body{margin:0;display:flex;justify-content:center}img{width:100vw;max-width:210mm;height:auto}</style></head><body><img src="${dataUrl}" onload="window.print()"/></body></html>`
    );
    win.document.close();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          <button
            type="button"
            onClick={() => switchMode('practical')}
            className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              mode === 'practical'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
            }`}
          >
            Practical Report Cover
          </button>
          <button
            type="button"
            onClick={() => switchMode('assignment')}
            className={`cursor-pointer px-4 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              mode === 'assignment'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
            }`}
          >
            Assignment Cover Page
          </button>
        </div>

        <div className="flex items-center gap-2">
          <RippleButton
            onClick={() => void handlePrint()}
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
        {/* Form Controls */}
        <div className="space-y-3 p-4 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          {/* Template & Accent */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--hub-border-subtle)]">
            <div className="flex flex-wrap gap-1.5">
              {(['classic', 'modern', 'minimal'] as CoverTemplate[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTemplate(t)}
                  className={`cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-semibold capitalize border transition-colors ${
                    template === t
                      ? 'bg-[var(--hub-accent-soft)] border-[var(--hub-accent)] text-[var(--hub-accent)]'
                      : 'bg-[var(--hub-surface)] border-[var(--hub-border)] text-[var(--hub-text-muted)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {ACCENT_PRESETS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => setAccent(c.value)}
                  className={`cursor-pointer w-6 h-6 rounded-full border-2 transition-transform ${
                    accent === c.value ? 'border-[var(--hub-text)] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block sm:col-span-2">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">University</span>
              <input
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Department</span>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Semester</span>
              <input
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Course Code</span>
              <input
                type="text"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Course Title</span>
              <input
                type="text"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                {mode === 'practical' ? 'Report / Experiment No.' : 'Assignment No.'}
              </span>
              <input
                type="text"
                value={itemNo}
                onChange={(e) => setItemNo(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Submission Date</span>
              <input
                type="text"
                value={submissionDate}
                onChange={(e) => setSubmissionDate(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                {mode === 'practical' ? 'Practical / Experiment Title' : 'Assignment Topic / Title'}
              </span>
              <input
                type="text"
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Student Name</span>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Your full name"
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Student ID</span>
              <input
                type="text"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g. 251-..."
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Batch / Section</span>
              <input
                type="text"
                value={batchSection}
                onChange={(e) => setBatchSection(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">
                Group Members (optional)
              </span>
              <input
                type="text"
                value={groupMembers}
                onChange={(e) => setGroupMembers(e.target.value)}
                placeholder="IDs / names if group work"
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Teacher Name</span>
              <input
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Instructor full name"
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.75rem] font-semibold text-[var(--hub-text)]">Designation</span>
              <input
                type="text"
                value={teacherDesignation}
                onChange={(e) => setTeacherDesignation(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8125rem]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--hub-border-subtle)]">
            <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogo} className="hidden" />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-surface)] border border-[var(--hub-border)] text-[0.75rem] font-semibold text-[var(--hub-text)]"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{logoUrl ? 'Change Logo' : 'Upload University Logo'}</span>
            </button>
            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl('')}
                className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[0.75rem] font-semibold text-[var(--hub-red)] hover:bg-[var(--hub-red-soft)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>

        {/* Live A4 Preview */}
        <div
          className="rounded-2xl border border-[var(--hub-border)] bg-white text-slate-900 shadow-sm aspect-[210/297] overflow-hidden relative flex flex-col justify-between p-5"
          style={{ fontFamily: template === 'classic' ? 'Georgia, serif' : 'Inter, sans-serif' }}
        >
          {template === 'classic' && (
            <>
              <div className="absolute inset-2.5 border-[3px] pointer-events-none" style={{ borderColor: accent }} />
              <div className="absolute inset-4 border border-slate-600 pointer-events-none" />
            </>
          )}
          {template === 'modern' && (
            <>
              <div className="absolute top-0 inset-x-0 h-2.5" style={{ backgroundColor: accent }} />
              <div className="absolute top-2.5 inset-x-0 h-28 opacity-10" style={{ backgroundColor: accent }} />
              <div className="absolute bottom-0 inset-x-0 h-2" style={{ backgroundColor: accent }} />
            </>
          )}
          {template === 'minimal' && (
            <div className="absolute top-5 bottom-5 left-5 w-1.5" style={{ backgroundColor: accent }} />
          )}

          <div className="relative z-10 text-center pt-4 space-y-1">
            {logoUrl && <img src={logoUrl} alt="Logo" className="w-11 h-11 object-contain mx-auto mb-1" />}
            <div className="text-[0.95rem] font-bold leading-tight" style={{ color: accent }}>
              {university || 'University Name'}
            </div>
            <div className="text-[0.65rem] font-semibold text-slate-700">{department}</div>
            {semester && <div className="text-[0.58rem] text-slate-500">{semester}</div>}
          </div>

          <div className="relative z-10 text-center space-y-2 my-auto py-2">
            <div
              className="inline-block px-3 py-1 text-[0.62rem] font-bold tracking-wider border"
              style={{ color: accent, borderColor: accent, backgroundColor: `${accent}14` }}
            >
              {mode === 'practical' ? 'PRACTICAL REPORT' : 'ASSIGNMENT COVER PAGE'}
            </div>
            <div className="text-[0.7rem] font-bold text-slate-900">
              {courseCode}
              {courseCode && courseTitle ? ' : ' : ''}
              {courseTitle}
            </div>
            <div className="text-[0.62rem] font-semibold text-slate-600">{itemNo}</div>
            <div className="text-[0.78rem] font-bold text-slate-900 leading-snug px-2">
              {topicTitle || 'Topic / Experiment Title'}
            </div>
          </div>

          <div className="relative z-10 space-y-3 pb-3">
            <div className="grid grid-cols-2 gap-2 text-[0.55rem]">
              <div className="border border-slate-300 bg-slate-50 overflow-hidden">
                <div className="px-2 py-1 text-white font-bold" style={{ backgroundColor: accent }}>
                  SUBMITTED BY
                </div>
                <div className="p-2 space-y-1">
                  <div><span className="text-slate-500 block">Name</span><strong className="text-slate-900">{studentName || '________'}</strong></div>
                  <div><span className="text-slate-500 block">ID</span><strong className="text-slate-900">{studentId || '________'}</strong></div>
                  <div><span className="text-slate-500 block">Batch</span><strong className="text-slate-900">{batchSection}</strong></div>
                </div>
              </div>
              <div className="border border-slate-300 bg-slate-50 overflow-hidden">
                <div className="px-2 py-1 text-white font-bold" style={{ backgroundColor: accent }}>
                  SUBMITTED TO
                </div>
                <div className="p-2 space-y-1">
                  <div><span className="text-slate-500 block">Instructor</span><strong className="text-slate-900">{teacherName || '________'}</strong></div>
                  <div><span className="text-slate-500 block">Designation</span><strong className="text-slate-900">{teacherDesignation}</strong></div>
                </div>
              </div>
            </div>
            <div className="text-center text-[0.58rem] font-semibold text-slate-600">
              Date of Submission: {submissionDate}
            </div>
            {mode === 'practical' && (
              <div className="pt-2 text-center">
                <div className="w-28 mx-auto border-t border-slate-400 pt-0.5 text-[0.5rem] text-slate-500">
                  Teacher&apos;s Signature
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
