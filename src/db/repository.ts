import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { decisionEvaluations, studyTasks, users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = ''
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function listStudyTasksByUid(uid: string) {
  try {
    return await db
      .select({
        id: studyTasks.id,
        courseCode: studyTasks.courseCode,
        title: studyTasks.title,
        category: studyTasks.category,
        urgencyScore: studyTasks.urgencyScore,
        actionRequired: studyTasks.actionRequired,
        completed: studyTasks.completed,
        notes: studyTasks.notes,
        createdAt: studyTasks.createdAt,
      })
      .from(studyTasks)
      .innerJoin(users, eq(studyTasks.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(
        asc(studyTasks.completed),
        desc(studyTasks.urgencyScore),
        desc(studyTasks.createdAt)
      )
      .limit(100);
  } catch (error) {
    console.error('Failed to list study tasks:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function createStudyTaskForUid(
  uid: string,
  email: string,
  displayName: string,
  payload: {
    courseCode?: string;
    title: string;
    category?: string;
    urgencyScore?: number;
    actionRequired?: boolean;
    notes?: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    const inserted = await db
      .insert(studyTasks)
      .values({
        userId: user.id,
        courseCode: (payload.courseCode || 'General').slice(0, 48),
        title: payload.title.slice(0, 240),
        category: (payload.category || 'general').slice(0, 64),
        urgencyScore: Math.max(0, Math.min(3, Math.round(payload.urgencyScore ?? 1))),
        actionRequired: payload.actionRequired !== false,
        completed: false,
        notes: (payload.notes || '').slice(0, 800),
      })
      .returning({
        id: studyTasks.id,
        courseCode: studyTasks.courseCode,
        title: studyTasks.title,
        category: studyTasks.category,
        urgencyScore: studyTasks.urgencyScore,
        actionRequired: studyTasks.actionRequired,
        completed: studyTasks.completed,
        notes: studyTasks.notes,
        createdAt: studyTasks.createdAt,
      });
    return inserted[0];
  } catch (error) {
    console.error('Failed to create study task:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function toggleStudyTaskForUid(
  uid: string,
  taskId: number,
  completed: boolean
) {
  try {
    const [owner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (!owner) return null;

    const updated = await db
      .update(studyTasks)
      .set({ completed })
      .where(and(eq(studyTasks.id, taskId), eq(studyTasks.userId, owner.id)))
      .returning({
        id: studyTasks.id,
        courseCode: studyTasks.courseCode,
        title: studyTasks.title,
        category: studyTasks.category,
        urgencyScore: studyTasks.urgencyScore,
        actionRequired: studyTasks.actionRequired,
        completed: studyTasks.completed,
        notes: studyTasks.notes,
        createdAt: studyTasks.createdAt,
      });
    return updated[0] ?? null;
  } catch (error) {
    console.error('Failed to update study task:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function deleteStudyTaskForUid(uid: string, taskId: number) {
  try {
    const [owner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (!owner) return false;

    const deleted = await db
      .delete(studyTasks)
      .where(and(eq(studyTasks.id, taskId), eq(studyTasks.userId, owner.id)))
      .returning({ id: studyTasks.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete study task:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function listEvaluationsByUid(uid: string, maxRows = 30) {
  try {
    return await db
      .select({
        id: decisionEvaluations.id,
        mode: decisionEvaluations.mode,
        title: decisionEvaluations.title,
        inputExcerpt: decisionEvaluations.inputExcerpt,
        primaryCategory: decisionEvaluations.primaryCategory,
        overallScore: decisionEvaluations.overallScore,
        confidence: decisionEvaluations.confidence,
        answersJson: decisionEvaluations.answersJson,
        createdAt: decisionEvaluations.createdAt,
      })
      .from(decisionEvaluations)
      .innerJoin(users, eq(decisionEvaluations.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(decisionEvaluations.createdAt))
      .limit(maxRows);
  } catch (error) {
    console.error('Failed to list decision evaluations:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function createEvaluationForUid(
  uid: string,
  email: string,
  displayName: string,
  payload: {
    mode: string;
    title: string;
    inputExcerpt: string;
    primaryCategory: string;
    overallScore: number | null;
    confidence: number | null;
    answersJson: unknown;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    const inserted = await db
      .insert(decisionEvaluations)
      .values({
        userId: user.id,
        mode: payload.mode.slice(0, 48),
        title: payload.title.slice(0, 200),
        inputExcerpt: payload.inputExcerpt.slice(0, 500),
        primaryCategory: payload.primaryCategory.slice(0, 80),
        overallScore: payload.overallScore,
        confidence: payload.confidence,
        answersJson: payload.answersJson,
      })
      .returning({
        id: decisionEvaluations.id,
        mode: decisionEvaluations.mode,
        title: decisionEvaluations.title,
        inputExcerpt: decisionEvaluations.inputExcerpt,
        primaryCategory: decisionEvaluations.primaryCategory,
        overallScore: decisionEvaluations.overallScore,
        confidence: decisionEvaluations.confidence,
        answersJson: decisionEvaluations.answersJson,
        createdAt: decisionEvaluations.createdAt,
      });
    return inserted[0];
  } catch (error) {
    console.error('Failed to save decision evaluation:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function deleteEvaluationForUid(
  uid: string,
  evaluationId: number
) {
  try {
    const [owner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (!owner) return false;

    const deleted = await db
      .delete(decisionEvaluations)
      .where(
        and(
          eq(decisionEvaluations.id, evaluationId),
          eq(decisionEvaluations.userId, owner.id)
        )
      )
      .returning({ id: decisionEvaluations.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete evaluation:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}
