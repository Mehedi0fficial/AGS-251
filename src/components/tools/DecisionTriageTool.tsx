import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Circle,
  ClipboardList,
  FileUp,
  History,
  ListChecks,
  Loader2,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Course } from '../../types';
import { authFetch } from '../../firebase';
import { GoogleSignInButton } from '../GoogleSignInButton';
import { RippleButton } from '../Ripple';

type WorkspaceTab = 'evaluate' | 'tasks' | 'history';
type DecisionMode = 'notice_triage' | 'rubric_grader' | 'custom_decision';

interface FormattedAnswer {
  key: string;
  label: string;
  type: 'noul' | 'choice' | 'score';
  confidence: number;
  noul?: number;
  choice?: string;
  score?: number;
  maxScore?: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
}

interface EvaluationResult {
  mode: DecisionMode;
  model: string;
  primaryCategory: string;
  overallScore: number | null;
  confidence: number | null;
  answers: FormattedAnswer[];
}

interface SavedEvaluationRow {
  id: number;
  mode: DecisionMode;
  title: string;
  inputExcerpt: string;
  primaryCategory: string;
  overallScore: number | null;
  confidence: number | null;
  answersJson: FormattedAnswer[];
  createdAt: string;
}

interface StudyTaskRow {
  id: number;
  courseCode: string;
  title: string;
  category: string;
  urgencyScore: number;
  actionRequired: boolean;
  completed: boolean;
  notes: string;
  createdAt: string;
}

interface CustomQuestionDraft {
  id: string;
  type: 'noul' | 'choice' | 'score';
  instructions: string;
  optionsText: string;
  rubricText: string;
}

interface DecisionTriageToolProps {
  authUser: { uid: string; email: string | null; displayName: string | null } | null;
  onSignIn?: () => Promise<void>;
  courses?: Course[];
  onToast?: (msg: string) => void;
}

const URGENCY_LABELS: Record<number, { label: string; cls: string }> = {
  0: {
    label: 'Info Only',
    cls: 'bg-slate-500/12 text-slate-600 dark:text-slate-300',
  },
  1: {
    label: 'Routine',
    cls: 'bg-blue-500/12 text-blue-600 dark:text-blue-300',
  },
  2: {
    label: 'Important',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  3: {
    label: 'Urgent',
    cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-300',
  },
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function formatPct(val: number): string {
  return `${Math.round(val * 100)}%`;
}

function prettyKey(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

export function DecisionTriageTool({
  authUser,
  onSignIn,
  courses = [],
  onToast,
}: DecisionTriageToolProps) {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('evaluate');
  const [mode, setMode] = useState<DecisionMode>('notice_triage');
  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [inputText, setInputText] = useState('');
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);

  const [customQuestions, setCustomQuestions] = useState<CustomQuestionDraft[]>([
    {
      id: 'q1',
      type: 'noul',
      instructions: 'Is this relevant to an upcoming exam or lab assessment?',
      optionsText: '',
      rubricText: '',
    },
    {
      id: 'q2',
      type: 'choice',
      instructions: 'Which study priority bucket fits this best?',
      optionsText: 'immediate_focus, this_week, reference_material, skip',
      rubricText: '',
    },
    {
      id: 'q3',
      type: 'score',
      instructions: 'Rate how actionable and clear this note is (lowest to highest).',
      optionsText: '',
      rubricText: 'Vague fragment\nBasic outline\nClear & actionable\nReady for revision',
    },
  ]);

  const [evaluating, setEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<EvaluationResult | null>(null);

  const [tasks, setTasks] = useState<StudyTaskRow[]>([]);
  const [history, setHistory] = useState<SavedEvaluationRow[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [listsError, setListsError] = useState('');

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCourse, setNewTaskCourse] = useState('General');
  const [newTaskUrgency, setNewTaskUrgency] = useState(2);
  const [savingTask, setSavingTask] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  const loadWorkspaceLists = useCallback(async () => {
    if (!authUser) return;
    setLoadingLists(true);
    setListsError('');
    try {
      const [tasksRes, evalsRes] = await Promise.all([
        authFetch('/api/sql/tasks'),
        authFetch('/api/sql/evaluations'),
      ]);
      const tasksData = (await tasksRes.json()) as {
        tasks?: StudyTaskRow[];
        error?: string;
      };
      const evalsData = (await evalsRes.json()) as {
        evaluations?: SavedEvaluationRow[];
        error?: string;
      };
      if (!tasksRes.ok) {
        throw new Error(tasksData.error || 'Could not load study tasks.');
      }
      if (!evalsRes.ok) {
        throw new Error(evalsData.error || 'Could not load evaluation history.');
      }
      setTasks(tasksData.tasks || []);
      setHistory(evalsData.evaluations || []);
    } catch (err) {
      setListsError(
        err instanceof Error ? err.message : 'Failed to load saved workspace data.'
      );
    } finally {
      setLoadingLists(false);
    }
  }, [authUser]);

  useEffect(() => {
    if (authUser) {
      void loadWorkspaceLists();
    } else {
      setTasks([]);
      setHistory([]);
    }
  }, [authUser, loadWorkspaceLists]);

  const handleAttachmentPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setErrorMsg('Attachment must be under 12 MB.');
      return;
    }
    if (file.type !== 'application/pdf' && !file.type.startsWith('image/')) {
      setErrorMsg('Only PDF or image attachments (JPG, PNG, WebP) are supported.');
      return;
    }
    try {
      const base64Data = await fileToBase64(file);
      setAttachment({
        name: file.name,
        mimeType: file.type,
        base64Data,
      });
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not read attachment.');
    }
  };

  const handleEvaluate = async () => {
    if (!authUser) {
      if (onSignIn) void onSignIn();
      return;
    }
    if (!inputText.trim() && !attachment) {
      setErrorMsg('Paste text or attach a PDF/image to evaluate.');
      return;
    }
    setEvaluating(true);
    setErrorMsg('');
    try {
      const payload: Record<string, unknown> = {
        mode,
        text: inputText,
        title: title.trim() || undefined,
        courseContext: courseCode.trim() || undefined,
        saveHistory: true,
      };
      if (attachment) {
        payload.attachment = {
          mimeType: attachment.mimeType,
          base64Data: attachment.base64Data,
        };
      }
      if (mode === 'custom_decision') {
        payload.customQuestions = customQuestions.map((q, idx) => {
          if (q.type === 'choice') {
            const opts = q.optionsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            return {
              key: `question_${idx + 1}`,
              type: 'choice',
              instructions: q.instructions,
              choiceCriteria: Object.fromEntries(opts.map((opt) => [opt, ''])),
            };
          }
          if (q.type === 'score') {
            const levels = q.rubricText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean);
            return {
              key: `question_${idx + 1}`,
              type: 'score',
              instructions: q.instructions,
              scoreCriteria: levels,
            };
          }
          return {
            key: `question_${idx + 1}`,
            type: 'noul',
            instructions: q.instructions,
          };
        });
      }

      const res = await authFetch('/api/decisions/evaluate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        evaluation?: EvaluationResult;
        savedRecord?: SavedEvaluationRow | null;
        error?: string;
      };
      if (!res.ok || !data.evaluation) {
        throw new Error(data.error || 'Evaluation request failed.');
      }
      setResult(data.evaluation);
      if (data.savedRecord) {
        setHistory((prev) => [data.savedRecord!, ...prev]);
      }
      onToast?.('Evaluated and saved to your workspace.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleSaveResultAsTask = async () => {
    if (!result) return;
    setSavingTask(true);
    try {
      const urgencyAns = result.answers.find((a) => a.key === 'urgency_level');
      const actionAns = result.answers.find((a) => a.key === 'action_required');
      const kindAns = result.answers.find((a) => a.key === 'notice_kind');
      const urgencyScore =
        urgencyAns && typeof urgencyAns.score === 'number'
          ? Math.max(0, Math.min(3, Math.round(urgencyAns.score)))
          : 2;
      const derivedTitle =
        title.trim() ||
        inputText.trim().split('\n')[0].slice(0, 120) ||
        'Triaged Academic Task';

      const res = await authFetch('/api/sql/tasks', {
        method: 'POST',
        body: JSON.stringify({
          courseCode: courseCode.trim() || 'General',
          title: derivedTitle,
          category: kindAns?.choice || result.primaryCategory || 'general',
          urgencyScore,
          actionRequired: actionAns ? (actionAns.noul ?? 0) >= 0.5 : true,
          notes: inputText.trim().slice(0, 500),
        }),
      });
      const data = (await res.json()) as { task?: StudyTaskRow; error?: string };
      if (!res.ok || !data.task) {
        throw new Error(data.error || 'Could not save study task.');
      }
      setTasks((prev) => [data.task!, ...prev]);
      onToast?.('Added to Study Task Queue!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSavingTask(false);
    }
  };

  const handleAddManualTask = async () => {
    if (!newTaskTitle.trim()) return;
    setSavingTask(true);
    setListsError('');
    try {
      const res = await authFetch('/api/sql/tasks', {
        method: 'POST',
        body: JSON.stringify({
          courseCode: newTaskCourse.trim() || 'General',
          title: newTaskTitle.trim(),
          category: 'study_plan',
          urgencyScore: newTaskUrgency,
          actionRequired: true,
        }),
      });
      const data = (await res.json()) as { task?: StudyTaskRow; error?: string };
      if (!res.ok || !data.task) {
        throw new Error(data.error || 'Failed to add task.');
      }
      setTasks((prev) => [data.task!, ...prev]);
      setNewTaskTitle('');
      onToast?.('Task added.');
    } catch (err) {
      setListsError(err instanceof Error ? err.message : 'Failed to add task.');
    } finally {
      setSavingTask(false);
    }
  };

  const handleToggleTask = async (task: StudyTaskRow) => {
    const nextCompleted = !task.completed;
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted } : t))
    );
    try {
      const res = await authFetch(`/api/sql/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: nextCompleted }),
      });
      if (!res.ok) {
        throw new Error('Could not update task.');
      }
    } catch (err) {
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: task.completed } : t))
      );
      setListsError(err instanceof Error ? err.message : 'Could not update task.');
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    try {
      const res = await authFetch(`/api/sql/tasks/${taskId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete task.');
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setListsError(err instanceof Error ? err.message : 'Could not delete task.');
    }
  };

  const handleDeleteHistory = async (id: number) => {
    try {
      const res = await authFetch(`/api/sql/evaluations/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete evaluation.');
      setHistory((prev) => prev.filter((h) => h.id !== id));
    } catch (err) {
      setListsError(
        err instanceof Error ? err.message : 'Could not delete evaluation.'
      );
    }
  };

  const openCount = useMemo(
    () => tasks.filter((t) => !t.completed).length,
    [tasks]
  );

  if (!authUser) {
    return (
      <div className="py-10 px-4 flex flex-col items-center text-center gap-3">
        <span className="w-12 h-12 rounded-2xl bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] inline-flex items-center justify-center">
          <Scale className="w-6 h-6" />
        </span>
        <h2 className="text-[1.0625rem] font-bold text-[var(--hub-text)]">
          Sign in to use Smart Sort, Score &amp; Decide
        </h2>
        <p className="text-[0.8438rem] text-[var(--hub-text-muted)] max-w-md">
          Evaluate notices, grade assignment drafts against rubrics, and save your prioritized study tasks across sessions.
        </p>
        {onSignIn && <GoogleSignInButton onClick={() => void onSignIn()} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Workspace sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
          <button
            type="button"
            onClick={() => setWorkspaceTab('evaluate')}
            className={`cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              workspaceTab === 'evaluate'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sort &amp; Score</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('tasks')}
            className={`cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              workspaceTab === 'tasks'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>Study Queue</span>
            <span className="px-1.5 py-0.2 rounded-full text-[0.6875rem] bg-black/15 dark:bg-white/15 tabular-nums">
              {openCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('history')}
            className={`cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              workspaceTab === 'history'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Saved Evaluations</span>
            <span className="px-1.5 py-0.2 rounded-full text-[0.6875rem] bg-black/15 dark:bg-white/15 tabular-nums">
              {history.length}
            </span>
          </button>
        </div>
      </div>

      {workspaceTab === 'evaluate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Input Column */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            {/* Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'notice_triage',
                    label: 'Notice Triage',
                    hint: 'Classify & score urgency',
                  },
                  {
                    id: 'rubric_grader',
                    label: 'Rubric Grader',
                    hint: 'Score assignment drafts',
                  },
                  {
                    id: 'custom_decision',
                    label: 'Custom Rules',
                    hint: 'Build your own checks',
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMode(item.id);
                    setErrorMsg('');
                  }}
                  className={`cursor-pointer text-left px-3.5 py-2.5 rounded-2xl border transition-all ${
                    mode === item.id
                      ? 'border-[var(--hub-accent)] bg-[var(--hub-accent-soft)]/55'
                      : 'border-[var(--hub-border)] bg-[var(--hub-surface-soft)] hover:border-[var(--hub-accent)]/40'
                  }`}
                >
                  <div className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
                    {item.label}
                  </div>
                  <div className="text-[0.7188rem] text-[var(--hub-text-muted)]">
                    {item.hint}
                  </div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                  Title <span className="text-[var(--hub-text-muted)] font-normal">(optional)</span>
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Soil Chemistry Lab Report"
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                />
              </label>

              <label className="block">
                <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                  Course <span className="text-[var(--hub-text-muted)] font-normal">(optional)</span>
                </span>
                <select
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  className="mt-1 w-full px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
                >
                  <option value="">General / Unassigned</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.shortLabel || c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-[0.7813rem] font-semibold text-[var(--hub-text)]">
                {mode === 'notice_triage'
                  ? 'Notice, Message, or Syllabus Text'
                  : mode === 'rubric_grader'
                    ? 'Assignment or Practical Report Draft'
                    : 'Input Text or Document'}
              </span>
              <textarea
                rows={6}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  mode === 'notice_triage'
                    ? 'Paste a notice or announcement (e.g., "Soil Science quiz tomorrow at 10 AM in Room 304, bring calculator and lab notebook")...'
                    : mode === 'rubric_grader'
                      ? 'Paste your report abstract, methodology, or essay section to score clarity, completeness, and scientific rigor...'
                      : 'Paste any text you want evaluated against your custom yes/no, category, or rubric checks...'
                }
                className="mt-1 w-full px-3.5 py-2.5 glass-input rounded-2xl text-[0.8438rem] leading-relaxed"
              />
            </label>

            {/* Optional PDF / Image Upload */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
              <div className="min-w-0">
                <div className="text-[0.7813rem] font-semibold text-[var(--hub-text)] truncate">
                  {attachment
                    ? `Attached: ${attachment.name}`
                    : 'Optional: Attach PDF or Screenshot'}
                </div>
                <div className="text-[0.6875rem] text-[var(--hub-text-muted)]">
                  Evaluates both text and multimodal PDF/image content
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {attachment && (
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)]"
                    aria-label="Remove attachment"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <RippleButton
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.7813rem] font-semibold bg-[var(--hub-surface)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>{attachment ? 'Replace' : 'Attach'}</span>
                </RippleButton>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={handleAttachmentPick}
                  className="hidden"
                />
              </div>
            </div>

            {/* Custom Questions Builder */}
            {mode === 'custom_decision' && (
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)]">
                <div className="flex items-center justify-between">
                  <span className="text-[0.8125rem] font-bold text-[var(--hub-text)]">
                    Decision Questions ({customQuestions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomQuestions((prev) => [
                        ...prev,
                        {
                          id: `q_${Date.now()}`,
                          type: 'noul',
                          instructions: '',
                          optionsText: 'option_a, option_b',
                          rubricText: 'Low\nMedium\nHigh',
                        },
                      ])
                    }
                    className="cursor-pointer inline-flex items-center gap-1 text-[0.75rem] font-semibold text-[var(--hub-accent)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add check</span>
                  </button>
                </div>

                {customQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-2.5 rounded-xl bg-[var(--hub-surface)] border border-[var(--hub-border)] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <select
                        value={q.type}
                        onChange={(e) =>
                          setCustomQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? {
                                    ...item,
                                    type: e.target.value as 'noul' | 'choice' | 'score',
                                  }
                                : item
                            )
                          )
                        }
                        className="px-2.5 py-1 rounded-lg glass-input text-[0.75rem] font-semibold"
                      >
                        <option value="noul">Yes / No</option>
                        <option value="choice">Category</option>
                        <option value="score">Rubric Score</option>
                      </select>
                      <span className="text-[0.7188rem] text-[var(--hub-text-muted)] flex-1">
                        Question #{idx + 1}
                      </span>
                      {customQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustomQuestions((prev) =>
                              prev.filter((item) => item.id !== q.id)
                            )
                          }
                          className="cursor-pointer text-[var(--hub-text-muted)] hover:text-[var(--hub-red)]"
                          aria-label="Remove question"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={q.instructions}
                      onChange={(e) =>
                        setCustomQuestions((prev) =>
                          prev.map((item) =>
                            item.id === q.id
                              ? { ...item, instructions: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Write the exact question..."
                      className="w-full px-2.5 py-1.5 glass-input rounded-lg text-[0.7813rem]"
                    />
                    {q.type === 'choice' && (
                      <input
                        type="text"
                        value={q.optionsText}
                        onChange={(e) =>
                          setCustomQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, optionsText: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Comma-separated category IDs (e.g. lab, theory, admin)"
                        className="w-full px-2.5 py-1.5 glass-input rounded-lg text-[0.75rem]"
                      />
                    )}
                    {q.type === 'score' && (
                      <textarea
                        rows={3}
                        value={q.rubricText}
                        onChange={(e) =>
                          setCustomQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, rubricText: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="One rubric level per line (lowest first)..."
                        className="w-full px-2.5 py-1.5 glass-input rounded-lg text-[0.75rem]"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-medium">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <RippleButton
                disabled={evaluating}
                onClick={() => void handleEvaluate()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--hub-accent)] text-white text-[0.875rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-60"
              >
                {evaluating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Scale className="w-4 h-4" />
                )}
                <span>{evaluating ? 'Evaluating...' : 'Run Evaluation'}</span>
              </RippleButton>

              {result && (
                <RippleButton
                  disabled={savingTask}
                  onClick={() => void handleSaveResultAsTask()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.8125rem] font-semibold text-[var(--hub-text)] hover:border-[var(--hub-accent)]"
                >
                  <ClipboardList className="w-4 h-4 text-[var(--hub-accent)]" />
                  <span>{savingTask ? 'Saving...' : 'Save to Study Queue'}</span>
                </RippleButton>
              )}
            </div>
          </div>

          {/* Results Column */}
          <div className="lg:col-span-6">
            {!result ? (
              <div className="h-full min-h-[260px] rounded-2xl border border-dashed border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/45 p-6 flex flex-col items-center justify-center text-center gap-2">
                <Scale className="w-8 h-8 text-[var(--hub-accent)] opacity-75" />
                <p className="text-[0.9375rem] font-semibold text-[var(--hub-text)]">
                  Calibrated probabilities &amp; rubric scores appear here
                </p>
                <p className="text-[0.7813rem] text-[var(--hub-text-muted)] max-w-sm">
                  Evaluate notices for urgency and track routing, or check assignments against structured quality rubrics.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-surface-soft)]/50 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--hub-border-subtle)]">
                  <div>
                    <div className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--hub-accent)]">
                      {result.mode === 'notice_triage'
                        ? 'Notice Triage'
                        : result.mode === 'rubric_grader'
                          ? 'Rubric Evaluation'
                          : 'Custom Evaluation'}
                    </div>
                    <div className="text-[1rem] font-bold text-[var(--hub-text)]">
                      Primary: {prettyKey(result.primaryCategory || 'Evaluated')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {result.overallScore !== null && (
                      <span className="px-3 py-1 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.7813rem] font-bold tabular-nums">
                        Score {result.overallScore}%
                      </span>
                    )}
                    {result.confidence !== null && (
                      <span className="px-3 py-1 rounded-full bg-[var(--hub-surface)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] text-[0.75rem] font-semibold tabular-nums">
                        Conf {formatPct(result.confidence)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  {result.answers.map((ans) => {
                    if (ans.type === 'noul') {
                      const p = ans.noul ?? 0;
                      const isYes = p >= 0.5;
                      return (
                        <div
                          key={ans.key}
                          className="p-3 rounded-xl bg-[var(--hub-surface)] border border-[var(--hub-border)] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                              {ans.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[0.7188rem] font-bold tabular-nums ${
                                isYes
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-500/12 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isYes ? 'Yes' : 'No'} · {formatPct(p)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--hub-accent)] transition-all"
                              style={{ width: `${Math.round(p * 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    }

                    if (ans.type === 'choice') {
                      const sorted = Object.entries(ans.probabilities || {}).sort(
                        ([, a], [, b]) => b - a
                      );
                      return (
                        <div
                          key={ans.key}
                          className="p-3 rounded-xl bg-[var(--hub-surface)] border border-[var(--hub-border)] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                              {ans.label}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.7188rem] font-bold">
                              {prettyKey(ans.choice || '')} ({formatPct(ans.confidence)})
                            </span>
                          </div>
                          <div className="space-y-1">
                            {sorted.slice(0, 4).map(([opt, prob]) => (
                              <div
                                key={opt}
                                className="flex items-center gap-2 text-[0.7188rem]"
                              >
                                <span className="w-28 truncate text-[var(--hub-text-muted)]">
                                  {prettyKey(opt)}
                                </span>
                                <div className="flex-1 h-1.5 rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[var(--hub-accent)]"
                                    style={{ width: `${Math.round(prob * 100)}%` }}
                                  />
                                </div>
                                <span className="w-9 text-right tabular-nums text-[var(--hub-text)] font-medium">
                                  {formatPct(prob)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    const scoreVal = ans.score ?? 0;
                    const maxVal = ans.maxScore || 3;
                    const pct = Math.round((scoreVal / maxVal) * 100);
                    const topLevel = Object.entries(ans.probabilities || {}).sort(
                      ([, a], [, b]) => b - a
                    )[0]?.[0];
                    return (
                      <div
                        key={ans.key}
                        className="p-3 rounded-xl bg-[var(--hub-surface)] border border-[var(--hub-border)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">
                            {ans.label}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[0.7188rem] font-bold tabular-nums">
                            {scoreVal.toFixed(2)} / {maxVal} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--hub-surface-soft)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {topLevel && ans.legend?.[topLevel] && (
                          <div className="text-[0.7188rem] text-[var(--hub-text-muted)]">
                            Top band: {ans.legend[topLevel]}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {workspaceTab === 'tasks' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Add a study task or deadline..."
              className="flex-1 px-3.5 py-2 glass-input rounded-xl text-[0.8438rem]"
            />
            <select
              value={newTaskCourse}
              onChange={(e) => setNewTaskCourse(e.target.value)}
              className="px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
            >
              <option value="General">General</option>
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.shortLabel || c.code}
                </option>
              ))}
            </select>
            <select
              value={newTaskUrgency}
              onChange={(e) => setNewTaskUrgency(Number(e.target.value))}
              className="px-3 py-2 glass-input rounded-xl text-[0.8438rem]"
            >
              <option value={3}>Urgent (3)</option>
              <option value={2}>Important (2)</option>
              <option value={1}>Routine (1)</option>
              <option value={0}>Info (0)</option>
            </select>
            <RippleButton
              disabled={savingTask || !newTaskTitle.trim()}
              onClick={() => void handleAddManualTask()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </RippleButton>
          </div>

          {listsError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-medium">
              {listsError}
            </div>
          )}

          {loadingLists ? (
            <div className="py-8 flex items-center justify-center gap-2 text-[0.8438rem] text-[var(--hub-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading study tasks...</span>
            </div>
          ) : tasks.length === 0 ? (
            <div className="py-10 text-center text-[0.8438rem] text-[var(--hub-text-muted)]">
              No saved study tasks yet. Triage a notice or add a task above.
            </div>
          ) : (
            <ul className="space-y-2">
              {tasks.map((task) => {
                const badge =
                  URGENCY_LABELS[task.urgencyScore] || URGENCY_LABELS[1];
                return (
                  <li
                    key={task.id}
                    className="flex items-start gap-3 p-3.5 rounded-2xl bg-[var(--hub-surface-soft)]/70 border border-[var(--hub-border)]"
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleTask(task)}
                      className="cursor-pointer mt-0.5 text-[var(--hub-accent)] shrink-0"
                      aria-label={
                        task.completed ? 'Mark incomplete' : 'Mark complete'
                      }
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--hub-text-muted)]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[0.875rem] font-semibold ${
                            task.completed
                              ? 'line-through text-[var(--hub-text-muted)]'
                              : 'text-[var(--hub-text)]'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-surface)] border border-[var(--hub-border)] text-[var(--hub-text-muted)]">
                          {task.courseCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      {task.notes && (
                        <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1 line-clamp-2">
                          {task.notes}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTask(task.id)}
                      className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)] shrink-0"
                      aria-label="Delete task"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {workspaceTab === 'history' && (
        <div className="space-y-3">
          {listsError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[var(--hub-red-soft)] text-[var(--hub-red)] text-[0.8125rem] font-medium">
              {listsError}
            </div>
          )}

          {loadingLists ? (
            <div className="py-8 flex items-center justify-center gap-2 text-[0.8438rem] text-[var(--hub-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading evaluation history...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="py-10 text-center text-[0.8438rem] text-[var(--hub-text-muted)]">
              No saved evaluations yet. Run an evaluation in Sort &amp; Score.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-[var(--hub-surface-soft)]/70 border border-[var(--hub-border)] flex items-start justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(item.title);
                      setInputText(item.inputExcerpt);
                      setMode(item.mode);
                      setResult({
                        mode: item.mode,
                        model: 'gemini-decision-2',
                        primaryCategory: item.primaryCategory,
                        overallScore: item.overallScore,
                        confidence: item.confidence,
                        answers: Array.isArray(item.answersJson)
                          ? item.answersJson
                          : [],
                      });
                      setWorkspaceTab('evaluate');
                    }}
                    className="cursor-pointer min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[0.875rem] font-bold text-[var(--hub-text)]">
                        {item.title}
                      </span>
                      {item.primaryCategory && (
                        <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-accent-soft)] text-[var(--hub-accent)]">
                          {prettyKey(item.primaryCategory)}
                        </span>
                      )}
                      {item.overallScore !== null && (
                        <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[var(--hub-surface)] border border-[var(--hub-border)] text-[var(--hub-text-muted)] tabular-nums">
                          {item.overallScore}%
                        </span>
                      )}
                    </div>
                    <p className="text-[0.75rem] text-[var(--hub-text-muted)] mt-1 line-clamp-2">
                      {item.inputExcerpt}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteHistory(item.id)}
                    className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)] shrink-0"
                    aria-label="Delete saved evaluation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
