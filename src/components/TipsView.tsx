import { useState } from 'react';
import { Lightbulb, Plus } from 'lucide-react';
import type { Course, PastelTone, ThemeMode, TipGuide, UserRole } from '../types';
import { formatShortDate, getToneStyles } from '../utils/hubLogic';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';
import { UnderlineTabs } from './UnderlineTabs';

interface TipsViewProps {
  role: UserRole;
  themeMode: ThemeMode;
  courses: Course[];
  tips: TipGuide[];
  currentSemesterId: string;
  allowStudentContributions?: boolean;
  onOpenTip: (tip: TipGuide) => void;
  onCreateTip: (tip: Omit<TipGuide, 'id' | 'createdAt'>) => void;
  onOpenContribute: (defaultType: 'tip') => void;
}

export function TipsView({
  role,
  themeMode,
  courses,
  tips,
  currentSemesterId,
  allowStudentContributions = true,
  onOpenTip,
  onCreateTip,
  onOpenContribute,
}: TipsViewProps) {
  const [filter, setFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<TipGuide['category']>('Study Tip');
  const [courseId, setCourseId] = useState('');
  const [tone, setTone] = useState<PastelTone>('green');
  const [error, setError] = useState('');

  const filtered =
    filter === 'all'
      ? tips
      : filter === 'tutorial'
      ? tips.filter((t) => t.category === 'Sudden Tutorial')
      : tips.filter((t) => t.courseId === filter);

  const handleCreate = () => {
    if (!title.trim() || !content.trim()) {
      setError('Please enter a title and full tip guide.');
      return;
    }
    onCreateTip({
      semesterId: currentSemesterId,
      courseId: courseId || undefined,
      title: title.trim(),
      summary: summary.trim() || content.trim().slice(0, 110),
      content: content.trim(),
      category,
      tone,
      author: role === 'admin' ? 'Admin (M)' : 'Student',
    });
    setTitle('');
    setSummary('');
    setContent('');
    setCategory('Study Tip');
    setCourseId('');
    setError('');
    setCreateOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.5rem] md:text-[1.625rem] font-bold tracking-tight text-[var(--hub-text)]">
            Tips & Guides
          </h1>
          <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-0.5">
            Course-wise shortcuts, practical lab advice, and quick sudden tutorials.
          </p>
        </div>

        {(role === 'admin' || allowStudentContributions) && (
          <RippleButton
            onClick={() => (role === 'admin' ? setCreateOpen(true) : onOpenContribute('tip'))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{role === 'admin' ? 'Add Tip / Guide' : 'Contribute Tip'}</span>
          </RippleButton>
        )}
      </div>

      <section className="hub-card rounded-[26px] p-[var(--hub-card-pad)]">
        <UnderlineTabs
          ariaLabel="Filter tips by course"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'All Tips', count: tips.length },
            {
              id: 'tutorial',
              label: 'Sudden Tutorials',
              count: tips.filter((t) => t.category === 'Sudden Tutorial').length,
            },
            ...courses
              .filter((c) => c.semesterId === currentSemesterId)
              .map((c) => ({
                id: c.id,
                label: c.shortLabel,
                count: tips.filter((t) => t.courseId === c.id).length,
              })),
          ]}
        />

        {filtered.length === 0 ? (
          <p className="py-12 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
            No tips or guides match this filter yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            {filtered.map((tip, idx) => {
              const tStyle = getToneStyles(tip.tone, themeMode);
              const crs = courses.find((c) => c.id === tip.courseId);
              return (
                <RippleButton
                  key={tip.id}
                  onClick={() => onOpenTip(tip)}
                  style={{
                    backgroundColor: tStyle.bg,
                    borderColor: tStyle.softBorder,
                    boxShadow: 'var(--hub-shadow-card)',
                    ['--stagger' as string]: idx,
                  }}
                  className="hub-stagger hub-card-hover backdrop-blur-xl rounded-[22px] p-5 text-left flex flex-col justify-between border"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-[0.75rem] font-bold"
                        style={{ color: tStyle.text }}
                      >
                        <Lightbulb className="w-4 h-4" />
                        {tip.category}
                      </span>
                      {crs && (
                        <span className="text-[0.7188rem] font-semibold text-[var(--hub-text-muted)] truncate">
                          {crs.shortLabel}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2.5 text-[1.0313rem] font-bold text-[var(--hub-text)] leading-snug">
                      {tip.title}
                    </h2>
                    <p className="mt-1.5 text-[0.8438rem] text-[var(--hub-text-muted)] leading-relaxed line-clamp-2">
                      {tip.summary}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--hub-border)] flex items-center justify-between text-[0.75rem] text-[var(--hub-text-muted)]">
                    <span>By {tip.author}</span>
                    <span className="tabular-nums">{formatShortDate(tip.createdAt)}</span>
                  </div>
                </RippleButton>
              );
            })}
          </div>
        )}
      </section>

      <ModalSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Tip or Sudden Tutorial"
        subtitle="Share concise advice, lab steps, or exam formulas with the batch."
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              onClick={handleCreate}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
            >
              Publish Tip
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Title *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Quick NPK Deficiency Recognition"
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TipGuide['category'])}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="Study Tip">Study Tip</option>
                <option value="Sudden Tutorial">Sudden Tutorial</option>
                <option value="Lab Guide">Lab Guide</option>
                <option value="Exam Prep">Exam Prep</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course</span>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="">General</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortLabel}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Card Color</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as PastelTone)}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="green">Soft Green</option>
                <option value="amber">Soft Amber</option>
                <option value="blue">Soft Blue</option>
                <option value="purple">Soft Purple</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Short Summary</span>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="One-line preview shown on the card..."
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Full Guide *</span>
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write the full steps, formulas, or exam pointers..."
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem] leading-relaxed"
            />
          </label>
          {error && <p className="text-[0.8125rem] text-[var(--hub-red)] font-medium">{error}</p>}
        </div>
      </ModalSheet>
    </div>
  );
}
