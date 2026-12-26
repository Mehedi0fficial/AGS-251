import { useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  Copy,
  GraduationCap,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { Course, HubItem, ThemeMode, UserRole } from '../types';
import { getToneStyles } from '../utils/hubLogic';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';
import { UnderlineTabs } from './UnderlineTabs';

interface TeachersViewProps {
  role: UserRole;
  themeMode: ThemeMode;
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  currentSemesterId: string;
  courses: Course[];
  items: HubItem[];
  onCreateItem: (item: Omit<HubItem, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateItem?: (item: HubItem) => Promise<void>;
  onDeleteItem: (item: HubItem) => Promise<void>;
  onAddGlobalCourse?: (name: string) => Promise<string | null>;
  onToast: (msg: string) => void;
}

function getInitials(name: string): string {
  const cleaned = name
    .replace(/\b(Dr|Prof|Professor|Mr|Mrs|Ms|Md|Engr)\.?/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'T';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TeachersView({
  role,
  themeMode,
  authUser,
  currentSemesterId,
  courses,
  items,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onAddGlobalCourse,
  onToast,
}: TeachersViewProps) {
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<HubItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('Department of Agricultural Science');
  const [courseId, setCourseId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [officeRoom, setOfficeRoom] = useState('');
  const [officeHours, setOfficeHours] = useState('');
  const [notes, setNotes] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [addingCourse, setAddingCourse] = useState(false);
  const [error, setError] = useState('');

  const semCourses = useMemo(
    () => courses.filter((c) => c.semesterId === currentSemesterId),
    [courses, currentSemesterId]
  );

  const teachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((i) => !i.deleted && i.kind === 'teacher')
      .filter((i) => {
        if (courseFilter === 'general') return !i.courseId;
        if (courseFilter !== 'all') return i.courseId === courseFilter;
        return true;
      })
      .filter((i) => {
        if (!q) return true;
        const crs = courses.find((c) => c.id === i.courseId);
        return [
          i.title,
          i.designation,
          i.department,
          i.email,
          i.phone,
          i.officeRoom,
          i.description,
          crs?.name,
          crs?.code,
        ]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q));
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [items, courseFilter, search, courses]);

  const resetForm = () => {
    setEditingItem(null);
    setName('');
    setDesignation('');
    setDepartment('Department of Agricultural Science');
    setCourseId(courseFilter !== 'all' && courseFilter !== 'general' ? courseFilter : '');
    setEmail('');
    setPhone('');
    setOfficeRoom('');
    setOfficeHours('');
    setNotes('');
    setContributorName(authUser?.displayName || '');
    setStudentId('');
    setError('');
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (item: HubItem) => {
    setEditingItem(item);
    setName(item.title);
    setDesignation(item.designation || '');
    setDepartment(item.department || '');
    setCourseId(item.courseId || '');
    setEmail(item.email || '');
    setPhone(item.phone || '');
    setOfficeRoom(item.officeRoom || '');
    setOfficeHours(item.officeHours || '');
    setNotes(item.description || '');
    setContributorName(item.uploaderName || '');
    setStudentId(item.studentId || '');
    setError('');
    setModalOpen(true);
  };

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onToast(`${label} copied.`);
    } catch {
      onToast(`Could not copy ${label.toLowerCase()}.`);
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Please enter the teacher name.');
      return;
    }
    if (!designation.trim()) {
      setError('Please enter the teacher designation (e.g., Assistant Professor).');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const safeContributor =
        contributorName.trim() ||
        authUser?.displayName ||
        (role === 'admin' ? 'Admin' : 'Student');

      if (editingItem && onUpdateItem) {
        await onUpdateItem({
          ...editingItem,
          courseId: courseId || undefined,
          title: name.trim(),
          designation: designation.trim(),
          department: department.trim() || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          officeRoom: officeRoom.trim() || undefined,
          officeHours: officeHours.trim() || undefined,
          description: notes.trim(),
          uploaderName: safeContributor,
          studentId: studentId.trim() || undefined,
        });
        onToast(`Updated "${name.trim()}".`);
      } else {
        await onCreateItem({
          kind: 'teacher',
          semesterId: currentSemesterId,
          courseId: courseId || undefined,
          title: name.trim(),
          description: notes.trim(),
          fileType: 'LINK',
          sizeLabel: 'Profile',
          url: '',
          designation: designation.trim(),
          department: department.trim() || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          officeRoom: officeRoom.trim() || undefined,
          officeHours: officeHours.trim() || undefined,
          uploaderName: safeContributor,
          uploaderEmail: authUser?.email || undefined,
          uploaderUid: authUser?.uid || 'guest',
          studentId: studentId.trim() || undefined,
          deleted: false,
        });
        onToast(`Added "${name.trim()}" to Teachers Directory.`);
      }
      setModalOpen(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save teacher details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.4375rem] md:text-[1.5625rem] font-bold tracking-tight text-[var(--hub-text)]">
            Teachers Directory
          </h1>
          <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-0.5">
            Faculty designations, contact numbers, emails, and office hours — open for students to contribute and keep updated.
          </p>
        </div>

        <RippleButton
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Teacher</span>
        </RippleButton>
      </div>

      <section className="hub-card p-[var(--hub-card-pad)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-[var(--hub-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teacher, designation, room, course..."
              aria-label="Search teachers"
              className="w-full pl-9 pr-3.5 py-2 glass-input rounded-xl text-[0.8438rem] focus:outline-none focus:ring-2 focus:ring-[var(--hub-accent)]/30"
            />
          </div>
          <span className="text-[0.7813rem] font-semibold text-[var(--hub-text-muted)] tabular-nums">
            {teachers.length} {teachers.length === 1 ? 'teacher' : 'teachers'}
          </span>
        </div>

        <UnderlineTabs
          ariaLabel="Filter teachers by course"
          value={courseFilter}
          onChange={setCourseFilter}
          options={[
            { id: 'all', label: 'All Teachers', count: items.filter((i) => !i.deleted && i.kind === 'teacher').length },
            { id: 'general', label: 'General', count: items.filter((i) => !i.deleted && i.kind === 'teacher' && !i.courseId).length },
            ...semCourses.map((c) => ({
              id: c.id,
              label: c.shortLabel,
              count: items.filter((i) => !i.deleted && i.kind === 'teacher' && i.courseId === c.id).length,
            })),
          ]}
        />

        {teachers.length === 0 ? (
          <div className="py-12 text-center">
            <GraduationCap className="w-8 h-8 mx-auto text-[var(--hub-text-muted)]/50 mb-2" />
            <p className="text-[0.9063rem] font-semibold text-[var(--hub-text)]">
              No teacher details listed yet
            </p>
            <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">
              Students and Admin can add faculty designations, emails, phone numbers, and room details.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--hub-border)]">
            {teachers.map((t) => {
              const course = courses.find((c) => c.id === t.courseId);
              const tone = getToneStyles(course?.tone || 'blue', themeMode);
              const canManage =
                role === 'admin' || (Boolean(authUser?.uid) && t.uploaderUid === authUser?.uid);

              return (
                <li
                  key={t.id}
                  className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-[0.8125rem] shrink-0 border"
                      style={{
                        backgroundColor: tone.bg,
                        color: tone.text,
                        borderColor: tone.softBorder,
                      }}
                    >
                      {getInitials(t.title)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h2 className="text-[0.9375rem] font-bold text-[var(--hub-text)] leading-snug">
                          {t.title}
                        </h2>
                        {t.designation && (
                          <span className="text-[0.7813rem] font-semibold text-[var(--hub-accent)]">
                            {t.designation}
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.7813rem] text-[var(--hub-text-muted)]">
                        {course && (
                          <span className="font-semibold text-[var(--hub-text)]/80">
                            {course.name} ({course.code})
                          </span>
                        )}
                        {course && t.department && <span aria-hidden="true">·</span>}
                        {t.department && <span>{t.department}</span>}
                        {t.officeRoom && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="w-3 h-3 shrink-0" />
                              {t.officeRoom}
                            </span>
                          </>
                        )}
                        {t.officeHours && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 shrink-0" />
                              {t.officeHours}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7813rem]">
                        {t.email && (
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <Mail className="w-3.5 h-3.5 text-[var(--hub-text-muted)] shrink-0" />
                            <a
                              href={`mailto:${t.email}`}
                              className="text-[var(--hub-accent)] hover:underline truncate max-w-[230px]"
                            >
                              {t.email}
                            </a>
                            <button
                              type="button"
                              aria-label={`Copy email for ${t.title}`}
                              onClick={() => void handleCopy(t.email!, 'Email')}
                              className="cursor-pointer p-0.5 rounded text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)]"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </span>
                        )}
                        {t.phone && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="w-3.5 h-3.5 text-[var(--hub-text-muted)] shrink-0" />
                            <a
                              href={`tel:${t.phone}`}
                              className="text-[var(--hub-text)] hover:text-[var(--hub-accent)] font-medium"
                            >
                              {t.phone}
                            </a>
                            <button
                              type="button"
                              aria-label={`Copy phone for ${t.title}`}
                              onClick={() => void handleCopy(t.phone!, 'Phone number')}
                              className="cursor-pointer p-0.5 rounded text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)]"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[0.7188rem] text-[var(--hub-text-muted)]">
                          <UserRound className="w-3 h-3 shrink-0" />
                          Added by {t.uploaderName}
                        </span>
                      </div>

                      {t.description && (
                        <p className="mt-1 text-[0.7813rem] text-[var(--hub-text-muted)] leading-relaxed">
                          {t.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0 self-end md:self-center">
                      {onUpdateItem && (
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          aria-label={`Edit ${t.title}`}
                          className="cursor-pointer p-2 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-accent-soft)] hover:text-[var(--hub-accent)] transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteItem(t)}
                        aria-label={`Delete ${t.title}`}
                        className="cursor-pointer p-2 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Add / Edit Teacher Modal */}
      <ModalSheet
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          resetForm();
        }}
        title={editingItem ? 'Edit Teacher Details' : 'Contribute Teacher Details'}
        subtitle="No login required — share accurate faculty designations and contact details for classmates."
        footer={
          <div className="flex justify-end gap-2">
            <RippleButton
              onClick={() => {
                setModalOpen(false);
                resetForm();
              }}
              className="px-4 py-2 rounded-full text-[0.8125rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              disabled={saving}
              onClick={() => void handleSubmit()}
              className="px-5 py-2 rounded-full text-[0.8125rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Teacher'}
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {/* Section 1: Name */}
          <div className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/60 p-3.5 space-y-3">
            <h3 className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--hub-accent)]">
              1. Name
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Full Name *</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Dr. Rahman Hossain"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Designation *</span>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g., Assistant Professor"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>
          </div>

          {/* Section 2: Course */}
          <div className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/60 p-3.5 space-y-3">
            <h3 className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--hub-accent)]">
              2. Course
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Assigned Course</span>
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                >
                  <option value="">General / Multiple Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </label>
              {onAddGlobalCourse && (
                <div className="block">
                  <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                    Or Add New Course (syncs everywhere)
                  </span>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      type="text"
                      value={newCourseName}
                      onChange={(e) => setNewCourseName(e.target.value)}
                      placeholder="e.g., Soil Microbiology"
                      className="flex-1 min-w-0 px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                    />
                    <button
                      type="button"
                      disabled={addingCourse || !newCourseName.trim()}
                      onClick={async () => {
                        if (!newCourseName.trim()) return;
                        setAddingCourse(true);
                        try {
                          const createdId = await onAddGlobalCourse(newCourseName.trim());
                          if (createdId) {
                            setCourseId(createdId);
                            setNewCourseName('');
                          }
                        } finally {
                          setAddingCourse(false);
                        }
                      }}
                      className="cursor-pointer px-3 py-2 rounded-xl bg-[var(--hub-accent)] text-white text-[0.7813rem] font-semibold disabled:opacity-40 whitespace-nowrap"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Details */}
          <div className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/60 p-3.5 space-y-3">
            <h3 className="text-[0.75rem] font-bold uppercase tracking-wider text-[var(--hub-accent)]">
              3. Details
            </h3>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Department</span>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Department of Agricultural Science"
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teacher@diu.edu.bd"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Phone Number</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Office Room</span>
                <input
                  type="text"
                  value={officeRoom}
                  onChange={(e) => setOfficeRoom(e.target.value)}
                  placeholder="e.g., AB4-512"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
              <label className="block">
                <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Counseling / Office Hours</span>
                <input
                  type="text"
                  value={officeHours}
                  onChange={(e) => setOfficeHours(e.target.value)}
                  placeholder="e.g., Sun–Tue, 10 AM – 1 PM"
                  className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Additional Notes</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Lab group, preferred contact method, etc."
                className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
              />
            </label>

            {!authUser && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Your Name</span>
                  <input
                    type="text"
                    value={contributorName}
                    onChange={(e) => setContributorName(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                  />
                </label>
                <label className="block">
                  <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Student ID</span>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
                  />
                </label>
              </div>
            )}
          </div>

          {error && <p className="text-[0.8125rem] text-[var(--hub-red)] font-medium">{error}</p>}
        </div>
      </ModalSheet>
    </div>
  );
}
