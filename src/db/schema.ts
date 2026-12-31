import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const studyTasks = pgTable('study_tasks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  courseCode: text('course_code').notNull().default('General'),
  title: text('title').notNull(),
  category: text('category').notNull().default('general'),
  urgencyScore: integer('urgency_score').notNull().default(1),
  actionRequired: boolean('action_required').notNull().default(true),
  completed: boolean('completed').notNull().default(false),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const decisionEvaluations = pgTable('decision_evaluations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  mode: text('mode').notNull(),
  title: text('title').notNull(),
  inputExcerpt: text('input_excerpt').notNull(),
  primaryCategory: text('primary_category').notNull().default(''),
  overallScore: real('overall_score'),
  confidence: real('confidence'),
  answersJson: jsonb('answers_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  studyTasks: many(studyTasks),
  decisionEvaluations: many(decisionEvaluations),
}));

export const studyTasksRelations = relations(studyTasks, ({ one }) => ({
  user: one(users, {
    fields: [studyTasks.userId],
    references: [users.id],
  }),
}));

export const decisionEvaluationsRelations = relations(
  decisionEvaluations,
  ({ one }) => ({
    user: one(users, {
      fields: [decisionEvaluations.userId],
      references: [users.id],
    }),
  })
);
