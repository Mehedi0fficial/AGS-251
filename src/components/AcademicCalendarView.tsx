import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventCategory,
  Course,
  Notice,
} from '../types';
import { formatShortDate, generateId, getNoticeDueAt } from '../utils/hubLogic';
import { DuotoneCalendarIcon } from './DuotoneIcons';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';

type CalendarMode = 'month' | 'week' | 'day' | 'agenda';

const CATEGORY_META: Record<
  CalendarEventCategory,
  { label: string; color: string; bg: string }
> = {
  exam: { label: 'Exam', color: '#dc2626', bg: 'rgba(220, 38, 38, 0.14)' },
  deadline: { label: 'Assignment Deadline', color: '#d97706', bg: 'rgba(217, 119, 6, 0.15)' },
  class: { label: 'Class Schedule', color: '#007aff', bg: 'rgba(0, 122, 255, 0.14)' },
  registration: { label: 'Registration', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.14)' },
  holiday: { label: 'Holiday', color: '#16a34a', bg: 'rgba(22, 163, 74, 0.14)' },
  activity: { label: 'Academic Activity', color: '#0891b2', bg: 'rgba(8, 145, 178, 0.14)' },
  other: { label: 'Other', color: '#64748b', bg: 'rgba(100, 116, 139, 0.14)' },
};

interface CombinedCalItem {
  id: string;
  title: string;
  description?: string;
  category: CalendarEventCategory;
  startDate: Date;
  endDate?: Date;
  allDay?: boolean;
  courseId?: string;
  location?: string;
  source: 'event' | 'notice';
  rawEvent?: CalendarEvent;
  rawNotice?: Notice;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function startOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

function toInputDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface AcademicCalendarViewProps {
  events: CalendarEvent[];
  notices: Notice[];
  courses: Course[];
  isAdmin: boolean;
  onUpsertEvent: (ev: CalendarEvent) => Promise<void>;
  onDeleteEvent: (ev: CalendarEvent) => void;
  onOpenNotice: (notice: Notice) => void;
  authorName: string;
}

export function AcademicCalendarView({
  events,
  notices,
  courses,
  isAdmin,
  onUpsertEvent,
  onDeleteEvent,
  onOpenNotice,
  authorName,
}: AcademicCalendarViewProps) {
  const [mode, setMode] = useState<CalendarMode>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const [categoryFilter, setCategoryFilter] = useState<CalendarEventCategory | 'all'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CalendarEventCategory>('exam');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');

  const combinedItems = useMemo<CombinedCalItem[]>(() => {
    const out: CombinedCalItem[] = [];
    for (const ev of events) {
      const sd = new Date(ev.startAt);
      if (Number.isNaN(sd.getTime())) continue;
      out.push({
        id: ev.id,
        title: ev.title,
        description: ev.description,
        category: ev.category,
        startDate: sd,
        endDate: ev.endAt ? new Date(ev.endAt) : undefined,
        allDay: ev.allDay,
        courseId: ev.courseId,
        location: ev.location,
        source: 'event',
        rawEvent: ev,
      });
    }
    // Auto-merge active notices that have a Due date/time
    for (const n of notices) {
      if (n.deleted || n.archived) continue;
      const due = getNoticeDueAt(n);
      if (!due) continue;
      const sd = new Date(due);
      if (Number.isNaN(sd.getTime())) continue;
      out.push({
        id: `ntc-${n.id}`,
        title: n.title,
        description: n.body,
        category: 'deadline',
        startDate: sd,
        courseId: n.courseId,
        source: 'notice',
        rawNotice: n,
      });
    }
    return out
      .filter((it) => categoryFilter === 'all' || it.category === categoryFilter)
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  }, [events, notices, categoryFilter]);

  const monthCells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, idx) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + idx);
      return d;
    });
  }, [cursor]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursor);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const stepCursor = (dir: -1 | 1) => {
    const next = new Date(cursor);
    if (mode === 'month') next.setMonth(next.getMonth() + dir);
    else if (mode === 'week') next.setDate(next.getDate() + 7 * dir);
    else next.setDate(next.getDate() + dir);
    setCursor(next);
  };

  const openCreate = (presetDate?: Date) => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setCategory('exam');
    const base = presetDate || cursor;
    setStartAt(toInputDateTime(new Date(base.getFullYear(), base.getMonth(), base.getDate(), 9, 0).toISOString()));
    setEndAt('');
    setAllDay(false);
    setCourseId('');
    setLocation('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (ev: CalendarEvent) => {
    setEditing(ev);
    setTitle(ev.title);
    setDescription(ev.description || '');
    setCategory(ev.category);
    setStartAt(toInputDateTime(ev.startAt));
    setEndAt(toInputDateTime(ev.endAt));
    setAllDay(Boolean(ev.allDay));
    setCourseId(ev.courseId || '');
    setLocation(ev.location || '');
    setError('');
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!title.trim() || !startAt) {
      setError('Please enter an event title and start date/time.');
      return;
    }
    const startIso = new Date(startAt).toISOString();
    const endIso = endAt ? new Date(endAt).toISOString() : undefined;
    const nowIso = new Date().toISOString();
    await onUpsertEvent({
      id: editing?.id || generateId('cal'),
      title: title.trim(),
      description: description.trim() || undefined,
      category,
      startAt: startIso,
      endAt: endIso,
      allDay: allDay || undefined,
      courseId: courseId || undefined,
      location: location.trim() || undefined,
      createdBy: editing?.createdBy || authorName || 'Admin',
      createdAt: editing?.createdAt || nowIso,
      updatedAt: editing ? nowIso : undefined,
    });
    setModalOpen(false);
  };

  const headerTitle =
    mode === 'month' || mode === 'agenda'
      ? cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : mode === 'week'
        ? `${formatShortDate(weekDays[0].toISOString())} – ${formatShortDate(weekDays[6].toISOString())}`
        : cursor.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const today = new Date();

  const agendaGroups = useMemo(() => {
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const end = new Date(cursor.getFullYear(), cursor.getMonth() + 2, 0, 23, 59, 59);
    const upcoming = combinedItems.filter(
      (it) => it.startDate >= start && it.startDate <= end
    );
    const map = new Map<string, { label: string; items: CombinedCalItem[] }>();
    for (const it of upcoming) {
      const key = it.startDate.toISOString().slice(0, 10);
      const prev = map.get(key) || {
        label: it.startDate.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        items: [],
      };
      prev.items.push(it);
      map.set(key, prev);
    }
    return Array.from(map.values());
  }, [combinedItems, cursor]);

  const renderEventRow = (item: CombinedCalItem) => {
    const meta = CATEGORY_META[item.category];
    const course = courses.find((c) => c.id === item.courseId);
    const timeStr = item.allDay
      ? 'All day'
      : item.startDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

    return (
      <div
        key={item.id}
        className="rounded-[14px] p-3 bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] flex items-start justify-between gap-3"
      >
        <button
          type="button"
          onClick={() => {
            if (item.source === 'notice' && item.rawNotice) onOpenNotice(item.rawNotice);
            else if (isAdmin && item.rawEvent) openEdit(item.rawEvent);
          }}
          className="cursor-pointer flex-1 min-w-0 text-left"
        >
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span
              className="px-2 py-0.5 rounded-full text-[0.6875rem] font-bold"
              style={{ backgroundColor: meta.bg, color: meta.color }}
            >
              {meta.label}
            </span>
            {item.source === 'notice' && (
              <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]">
                Due Notice
              </span>
            )}
            {course && (
              <span className="text-[0.6875rem] font-semibold text-[var(--hub-text-muted)]">
                {course.name}
              </span>
            )}
          </div>
          <div className="text-[0.875rem] font-bold text-[var(--hub-text)]">{item.title}</div>
          <div className="flex flex-wrap items-center gap-3 mt-1 text-[0.75rem] text-[var(--hub-text-muted)]">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {timeStr}
            </span>
            {item.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {item.location}
              </span>
            )}
          </div>
          {item.description && (
            <p className="mt-1 text-[0.7813rem] text-[var(--hub-text-muted)] line-clamp-2">
              {item.description}
            </p>
          )}
        </button>

        {isAdmin && item.source === 'event' && item.rawEvent && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openEdit(item.rawEvent!)}
              aria-label={`Edit ${item.title}`}
              className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)]"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteEvent(item.rawEvent!)}
              aria-label={`Delete ${item.title}`}
              className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3.5">
      <section className="hub-card p-4 sm:p-5 space-y-4">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <DuotoneCalendarIcon className="w-7 h-7 shrink-0" />
            <div>
              <h1 className="text-[1.125rem] font-bold text-[var(--hub-text)]">
                Academic Calendar
              </h1>
              <p className="text-[0.75rem] text-[var(--hub-text-muted)]">
                Synced automatically with active notice due dates
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              {(['month', 'week', 'day', 'agenda'] as CalendarMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-semibold capitalize transition-colors ${
                    mode === m
                      ? 'bg-[var(--hub-accent)] text-white'
                      : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {isAdmin && (
              <RippleButton
                onClick={() => openCreate()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.7813rem] font-semibold hover:bg-[var(--hub-accent-hover)]"
              >
                <Plus className="w-4 h-4" />
                <span>Add Event</span>
              </RippleButton>
            )}
          </div>
        </div>

        {/* Date Navigation & Category Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepCursor(-1)}
              aria-label="Previous"
              className="cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50 text-[var(--hub-text)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date())}
              className="cursor-pointer px-3 py-1 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50 text-[var(--hub-text)]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => stepCursor(1)}
              aria-label="Next"
              className="cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/50 text-[var(--hub-text)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <h2 className="ml-2 text-[0.9688rem] font-bold text-[var(--hub-text)]">
              {headerTitle}
            </h2>
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as CalendarEventCategory | 'all')}
            aria-label="Filter calendar by event type"
            className="glass-input px-3 py-1.5 rounded-full text-[0.75rem] font-semibold"
          >
            <option value="all">All Event Types</option>
            {(Object.keys(CATEGORY_META) as CalendarEventCategory[]).map((k) => (
              <option key={k} value={k}>
                {CATEGORY_META[k].label}
              </option>
            ))}
          </select>
        </div>

        {/* Color Legend */}
        <div className="flex flex-wrap gap-2 text-[0.6875rem] font-semibold">
          {(Object.keys(CATEGORY_META) as CalendarEventCategory[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setCategoryFilter((prev) => (prev === k ? 'all' : k))}
              className={`cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border transition-opacity ${
                categoryFilter === 'all' || categoryFilter === k ? 'opacity-100' : 'opacity-45'
              }`}
              style={{
                backgroundColor: CATEGORY_META[k].bg,
                color: CATEGORY_META[k].color,
                borderColor: 'transparent',
              }}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: CATEGORY_META[k].color }}
              />
              {CATEGORY_META[k].label}
            </button>
          ))}
        </div>

        {/* Calendar Body */}
        {mode === 'month' && (
          <div className="overflow-x-auto">
            <div className="min-w-[600px]">
              <div className="grid grid-cols-7 gap-1 mb-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div
                    key={d}
                    className="text-center text-[0.6875rem] font-bold text-[var(--hub-text-muted)] py-1"
                  >
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((day) => {
                  const inMonth = day.getMonth() === cursor.getMonth();
                  const isToday = sameDay(day, today);
                  const dayItems = combinedItems.filter((it) => sameDay(it.startDate, day));
                  return (
                    <div
                      key={day.toISOString()}
                      onClick={() => {
                        setCursor(day);
                        if (dayItems.length > 0) setMode('day');
                        else if (isAdmin) openCreate(day);
                      }}
                      className={`cursor-pointer min-h-[82px] rounded-[12px] p-1.5 border transition-colors ${
                        isToday
                          ? 'border-[var(--hub-accent)] bg-[var(--hub-accent-soft)]/25'
                          : 'border-[var(--hub-border-subtle)] bg-[var(--hub-surface-soft)]/50 hover:border-[var(--hub-accent)]/40'
                      } ${inMonth ? '' : 'opacity-40'}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`text-[0.7188rem] font-bold tabular-nums w-5 h-5 rounded-full inline-flex items-center justify-center ${
                            isToday ? 'bg-[var(--hub-accent)] text-white' : 'text-[var(--hub-text)]'
                          }`}
                        >
                          {day.getDate()}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {dayItems.slice(0, 3).map((it) => {
                          const meta = CATEGORY_META[it.category];
                          return (
                            <div
                              key={it.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (it.source === 'notice' && it.rawNotice) onOpenNotice(it.rawNotice);
                                else if (isAdmin && it.rawEvent) openEdit(it.rawEvent);
                                else {
                                  setCursor(day);
                                  setMode('day');
                                }
                              }}
                              className="px-1.5 py-0.5 rounded-[5px] text-[0.625rem] font-bold truncate"
                              style={{ backgroundColor: meta.bg, color: meta.color }}
                              title={it.title}
                            >
                              {it.title}
                            </div>
                          );
                        })}
                        {dayItems.length > 3 && (
                          <div className="text-[0.625rem] font-semibold text-[var(--hub-text-muted)] px-1">
                            +{dayItems.length - 3} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {mode === 'week' && (
          <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
            {weekDays.map((day) => {
              const isToday = sameDay(day, today);
              const dayItems = combinedItems.filter((it) => sameDay(it.startDate, day));
              return (
                <div
                  key={day.toISOString()}
                  className={`rounded-[14px] p-2.5 border min-h-[140px] flex flex-col gap-1.5 ${
                    isToday
                      ? 'border-[var(--hub-accent)] bg-[var(--hub-accent-soft)]/20'
                      : 'border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/50'
                  }`}
                >
                  <div className="text-[0.75rem] font-bold text-[var(--hub-text)] border-b border-[var(--hub-border-subtle)] pb-1">
                    {day.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}
                  </div>
                  {dayItems.length === 0 ? (
                    <span className="text-[0.6875rem] text-[var(--hub-text-muted)] italic">No events</span>
                  ) : (
                    dayItems.map((it) => {
                      const meta = CATEGORY_META[it.category];
                      return (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => {
                            if (it.source === 'notice' && it.rawNotice) onOpenNotice(it.rawNotice);
                            else if (isAdmin && it.rawEvent) openEdit(it.rawEvent);
                          }}
                          className="cursor-pointer text-left p-1.5 rounded-[8px] text-[0.7188rem] font-semibold"
                          style={{ backgroundColor: meta.bg, color: meta.color }}
                        >
                          <div className="truncate">{it.title}</div>
                        </button>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        )}

        {mode === 'day' && (
          <div className="space-y-2.5">
            {combinedItems.filter((it) => sameDay(it.startDate, cursor)).length === 0 ? (
              <p className="py-10 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
                No events or due notices on this day.
              </p>
            ) : (
              combinedItems
                .filter((it) => sameDay(it.startDate, cursor))
                .map(renderEventRow)
            )}
          </div>
        )}

        {mode === 'agenda' && (
          <div className="space-y-4">
            {agendaGroups.length === 0 ? (
              <p className="py-10 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
                No upcoming events in this range.
              </p>
            ) : (
              agendaGroups.map((grp) => (
                <div key={grp.label} className="space-y-2">
                  <h3 className="text-[0.7813rem] font-bold text-[var(--hub-accent)] uppercase tracking-wide">
                    {grp.label}
                  </h3>
                  <div className="space-y-2">{grp.items.map(renderEventRow)}</div>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Calendar Event' : 'Add Calendar Event'}
        subtitle="Create exams, deadlines, holidays, or schedules visible to the entire batch."
        footer={
          <div className="flex justify-end gap-2">
            <RippleButton
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-full text-[0.8125rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              onClick={() => void handleSave()}
              className="px-5 py-2 rounded-full text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
            >
              {editing ? 'Save Event' : 'Add Event'}
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-3.5">
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Title *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Soil Science Midterm Exam"
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CalendarEventCategory)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.875rem]"
              >
                {(Object.keys(CATEGORY_META) as CalendarEventCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_META[k].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Course</span>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="">General / All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Start *</span>
              <input
                type="datetime-local"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">End (optional)</span>
              <input
                type="datetime-local"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
                className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
            </label>
          </div>
          <label className="cursor-pointer flex items-center gap-2 text-[0.8125rem] font-semibold text-[var(--hub-text)]">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
              className="w-4 h-4 accent-[var(--hub-accent)]"
            />
            All-day event
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Location (optional)</span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Room 304, AB-4"
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Description</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional details, syllabus scope, or instructions..."
              className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          {error && <p className="text-[0.8125rem] font-medium text-[var(--hub-red)]">{error}</p>}
        </div>
      </ModalSheet>
    </div>
  );
}
