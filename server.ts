import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createEvaluationForUid,
  createStudyTaskForUid,
  deleteEvaluationForUid,
  deleteStudyTaskForUid,
  getOrCreateUser,
  listEvaluationsByUid,
  listStudyTasksByUid,
  toggleStudyTaskForUid,
} from './src/db/repository.ts';
import {
  runGeminiDecisionEvaluation,
  type DecisionMode,
  type EvaluateDecisionRequest,
} from './src/lib/decisions.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT']) || 3000;

app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/decisions/evaluate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' ? req.user!.name : email.split('@')[0] || '';

    const body = req.body as Partial<EvaluateDecisionRequest> & {
      saveHistory?: boolean;
    };
    const mode: DecisionMode =
      body.mode === 'rubric_grader' || body.mode === 'custom_decision'
        ? body.mode
        : 'notice_triage';

    const evaluation = await runGeminiDecisionEvaluation({
      mode,
      text: typeof body.text === 'string' ? body.text : '',
      title: typeof body.title === 'string' ? body.title : undefined,
      courseContext:
        typeof body.courseContext === 'string' ? body.courseContext : undefined,
      attachment:
        body.attachment &&
        typeof body.attachment.base64Data === 'string' &&
        typeof body.attachment.mimeType === 'string'
          ? {
              base64Data: body.attachment.base64Data,
              mimeType: body.attachment.mimeType,
            }
          : undefined,
      customQuestions: Array.isArray(body.customQuestions)
        ? body.customQuestions
        : undefined,
    });

    let savedRecord = null;
    if (body.saveHistory !== false) {
      const titleText =
        (typeof body.title === 'string' && body.title.trim()) ||
        (typeof body.text === 'string' && body.text.trim().split('\n')[0]) ||
        'Untitled evaluation';
      const excerpt =
        (typeof body.text === 'string' && body.text.trim()) ||
        'Attached PDF / Image evaluation';

      savedRecord = await createEvaluationForUid(uid, email, displayName, {
        mode,
        title: titleText.slice(0, 180),
        inputExcerpt: excerpt.slice(0, 480),
        primaryCategory: evaluation.primaryCategory,
        overallScore: evaluation.overallScore,
        confidence: evaluation.confidence,
        answersJson: evaluation.answers,
      });
    }

    res.json({ evaluation, savedRecord });
  } catch (error: unknown) {
    console.error('Decision evaluation error:', error);
    const statusCode =
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof (error as { statusCode?: number }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : typeof error === 'object' &&
            error !== null &&
            'status' in error &&
            typeof (error as { status?: number }).status === 'number'
          ? (error as { status: number }).status
          : 500;
    const message =
      error instanceof Error ? error.message : 'Decision evaluation failed.';
    res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
      error: message,
    });
  }
});

app.get('/api/sql/evaluations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' ? req.user!.name : email.split('@')[0] || '';
    await getOrCreateUser(uid, email, displayName);
    const evaluations = await listEvaluationsByUid(uid);
    res.json({ evaluations });
  } catch (error: unknown) {
    console.error('Failed to fetch evaluations:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to load evaluations.';
    res.status(500).json({ error: message });
  }
});

app.delete(
  '/api/sql/evaluations/:id',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid evaluation ID.' });
        return;
      }
      const deleted = await deleteEvaluationForUid(req.user!.uid, id);
      if (!deleted) {
        res.status(404).json({ error: 'Evaluation not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error('Failed to delete evaluation:', error);
      const message =
        error instanceof Error ? error.message : 'Failed to delete evaluation.';
      res.status(500).json({ error: message });
    }
  }
);

app.get('/api/sql/tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' ? req.user!.name : email.split('@')[0] || '';
    await getOrCreateUser(uid, email, displayName);
    const tasks = await listStudyTasksByUid(uid);
    res.json({ tasks });
  } catch (error: unknown) {
    console.error('Failed to fetch study tasks:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to load study tasks.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/sql/tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' ? req.user!.name : email.split('@')[0] || '';
    const body = req.body as {
      courseCode?: string;
      title?: string;
      category?: string;
      urgencyScore?: number;
      actionRequired?: boolean;
      notes?: string;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }

    const task = await createStudyTaskForUid(uid, email, displayName, {
      courseCode: body.courseCode,
      title,
      category: body.category,
      urgencyScore: body.urgencyScore,
      actionRequired: body.actionRequired,
      notes: body.notes,
    });
    res.status(201).json({ task });
  } catch (error: unknown) {
    console.error('Failed to create study task:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to create study task.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/sql/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }
    const body = req.body as { completed?: boolean };
    if (typeof body.completed !== 'boolean') {
      res.status(400).json({ error: 'completed boolean is required.' });
      return;
    }
    const task = await toggleStudyTaskForUid(req.user!.uid, id, body.completed);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ task });
  } catch (error: unknown) {
    console.error('Failed to update study task:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to update study task.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/sql/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }
    const deleted = await deleteStudyTaskForUid(req.user!.uid, id);
    if (!deleted) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: unknown) {
    console.error('Failed to delete study task:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to delete study task.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
