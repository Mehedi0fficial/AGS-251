import { GoogleGenAI } from '@google/genai';

export type DecisionMode = 'notice_triage' | 'rubric_grader' | 'custom_decision';

export interface CustomQuestionInput {
  key: string;
  type: 'noul' | 'choice' | 'score';
  instructions: string;
  choiceCriteria?: Record<string, string>;
  scoreCriteria?: string[];
  trueDescription?: string;
  falseDescription?: string;
}

export interface EvaluateDecisionRequest {
  mode: DecisionMode;
  text: string;
  title?: string;
  courseContext?: string;
  attachment?: {
    mimeType: string;
    base64Data: string;
  };
  customQuestions?: CustomQuestionInput[];
}

export interface FormattedDecisionAnswer {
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

export interface DecisionEvaluationResponse {
  mode: DecisionMode;
  model: string;
  primaryCategory: string;
  overallScore: number | null;
  confidence: number | null;
  answers: FormattedDecisionAnswer[];
}

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || !apiKey.trim()) {
    throw Object.assign(
      new Error('GEMINI_API_KEY is not configured on the server.'),
      { statusCode: 500 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type QuestionSpecMap = Record<
  string,
  | {
      type: 'noul';
      instructions: string;
      criteria?: { true_description: string; false_description: string };
    }
  | {
      type: 'choice';
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      type: 'score';
      instructions: string;
      criteria: string[];
    }
>;

function buildPresetQuestions(
  mode: DecisionMode,
  customQuestions?: CustomQuestionInput[]
): { questions: QuestionSpecMap; labels: Record<string, string> } {
  if (mode === 'notice_triage') {
    return {
      labels: {
        action_required: 'Student Action Required',
        has_graded_assessment: 'Graded Assessment / Exam',
        is_urgent: 'High Urgency / Imminent Deadline',
        track_scope: 'Notice Track',
        notice_kind: 'Notice Category',
        urgency_level: 'Urgency Rubric (0–3)',
      },
      questions: {
        action_required: {
          type: 'noul',
          instructions:
            'Does this notice require students to complete an action, submit work, attend a session, or register?',
          criteria: {
            true_description:
              'Students must submit, attend, register, prepare, or take a specific action.',
            false_description:
              'Purely informational update, holiday notice, or general announcement with no task.',
          },
        },
        has_graded_assessment: {
          type: 'noul',
          instructions:
            'Does this notice announce or schedule a graded exam, quiz, midterm, final, viva, or evaluated assignment?',
          criteria: {
            true_description:
              'Includes quiz, midterm, final exam, lab test, viva, presentation, or graded assignment.',
            false_description: 'Routine lecture, general circular, or non-graded notice.',
          },
        },
        is_urgent: {
          type: 'noul',
          instructions:
            'Is this notice urgent, time-sensitive, or requiring prompt attention within the next few days?',
          criteria: {
            true_description:
              'Urgent deadline, today/tomorrow event, reschedule, or mandatory immediate notice.',
            false_description: 'Standard long-term announcement or routine notice.',
          },
        },
        track_scope: {
          type: 'choice',
          instructions:
            'Which academic track does this notice primarily belong to?',
          criteria: {
            general: 'Department-wide or general notice not tied to a single theory or lab track.',
            practical: 'Laboratory experiment, practical sheet, field trip, or lab submission.',
            theories: 'Lecture class, theory assignment, midterm, or final theory exam.',
          },
        },
        notice_kind: {
          type: 'choice',
          instructions: 'What specific type of notice is this?',
          criteria: {
            assignment: 'Homework or written assignment submission.',
            class_update: 'Class schedule change, room update, cancellation, or extra class.',
            event: 'Workshop, seminar, tour, or student activity.',
            final: 'Final examination schedule, syllabus, or instructions.',
            lab_report: 'Practical lab report, manual, or lab exam.',
            midterm: 'Midterm examination schedule or instructions.',
            other: 'Anything outside the above notice types.',
            quiz: 'Class test or quiz announcement.',
          },
        },
        urgency_level: {
          type: 'score',
          instructions: 'Rate how urgent this notice is for a student on a 0 to 3 scale.',
          criteria: [
            'Informational only: no deadline or immediate action required.',
            'Routine upcoming: planned class work or event with ample lead time.',
            'Important deadline: graded task or mandatory session approaching soon.',
            'Critical / immediate: imminent deadline, rescheduled exam, or urgent compliance.',
          ],
        },
      },
    };
  }

  if (mode === 'rubric_grader') {
    return {
      labels: {
        ready_for_submission: 'Ready for Submission',
        academic_tone: 'Academic & Scientific Tone',
        clear_structure: 'Clear Section Structure',
        grade_band: 'Estimated Rubric Band',
        clarity_score: 'Clarity & Readability (0–3)',
        completeness_score: 'Completeness & Evidence (0–3)',
        scientific_rigor: 'Technical Accuracy & Rigor (0–3)',
      },
      questions: {
        ready_for_submission: {
          type: 'noul',
          instructions:
            'Is this student draft sufficiently complete and polished to submit as an assignment or practical report?',
          criteria: {
            true_description:
              'Coherent, complete, well-formatted, and ready for submission.',
            false_description:
              'Incomplete notes, missing key sections, or needs noticeable revision.',
          },
        },
        academic_tone: {
          type: 'noul',
          instructions:
            'Does the writing maintain an appropriate academic and scientific tone?',
          criteria: {
            true_description:
              'Objective, formal, precise university-level academic writing.',
            false_description: 'Informal, conversational, fragmented, or overly casual.',
          },
        },
        clear_structure: {
          type: 'noul',
          instructions:
            'Does the submission organize ideas with logical headings, sequence, or clear paragraphs?',
          criteria: {
            true_description: 'Clear logical flow, structure, or well-separated points.',
            false_description: 'Disorganized wall of text or disconnected fragments.',
          },
        },
        grade_band: {
          type: 'choice',
          instructions:
            'Which overall rubric band best matches the quality of this academic draft?',
          criteria: {
            excellent: 'Thorough, accurate, clearly structured, and strong academic quality.',
            good: 'Solid understanding and structure with only minor polish needed.',
            needs_revision: 'Incomplete, unclear, or missing core expected elements.',
            satisfactory: 'Meets baseline requirements but lacks depth or polish.',
          },
        },
        clarity_score: {
          type: 'score',
          instructions: 'Score the clarity and readability of the submission (0 to 3).',
          criteria: [
            'Unclear: hard to follow with major coherence issues.',
            'Basic: understandable in parts but awkwardly phrased.',
            'Clear: readable and coherent across most sections.',
            'Crisp & cohesive: clear, concise, and effortless to read.',
          ],
        },
        completeness_score: {
          type: 'score',
          instructions:
            'Score how complete and well-supported the content is (0 to 3).',
          criteria: [
            'Fragmentary: very sparse or missing core explanation.',
            'Partial: covers basic idea but lacks supporting details.',
            'Substantial: covers main points with adequate support.',
            'Comprehensive: thorough coverage with strong supporting detail.',
          ],
        },
        scientific_rigor: {
          type: 'score',
          instructions:
            'Score the technical/scientific accuracy and analytical rigor (0 to 3).',
          criteria: [
            'Weak: vague or technically imprecise statements.',
            'Developing: generally plausible but lacks technical precision.',
            'Accurate: sound terminology and logical reasoning.',
            'Rigorous: precise terminology, accurate concepts, and strong analysis.',
          ],
        },
      },
    };
  }

  // Custom decision mode
  const questions: QuestionSpecMap = {};
  const labels: Record<string, string> = {};
  const list = (customQuestions || []).slice(0, 20);
  if (list.length === 0) {
    throw Object.assign(
      new Error('At least one question is required for custom decision evaluation.'),
      { statusCode: 400 }
    );
  }

  for (const raw of list) {
    const cleanKey = raw.key
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    const key = cleanKey || `q_${Object.keys(questions).length + 1}`;
    const instructions = raw.instructions.trim();
    if (!instructions) {
      throw Object.assign(
        new Error(`Question "${key}" must include instructions.`),
        { statusCode: 400 }
      );
    }
    labels[key] = instructions;
    if (raw.type === 'noul') {
      questions[key] = {
        type: 'noul',
        instructions,
        ...(raw.trueDescription || raw.falseDescription
          ? {
              criteria: {
                true_description: raw.trueDescription || 'Yes / true.',
                false_description: raw.falseDescription || 'No / false.',
              },
            }
          : {}),
      };
    } else if (raw.type === 'choice') {
      const entries = Object.entries(raw.choiceCriteria || {}).filter(([k]) =>
        k.trim()
      );
      if (entries.length < 2) {
        throw Object.assign(
          new Error(`Choice question "${key}" requires at least 2 options.`),
          { statusCode: 400 }
        );
      }
      questions[key] = {
        type: 'choice',
        instructions,
        criteria: Object.fromEntries(
          entries.map(([k, v]) => [k.trim(), v.trim()])
        ),
      };
    } else {
      const levels = (raw.scoreCriteria || [])
        .map((s) => s.trim())
        .filter(Boolean);
      if (levels.length < 2) {
        throw Object.assign(
          new Error(`Score question "${key}" requires at least 2 rubric levels.`),
          { statusCode: 400 }
        );
      }
      questions[key] = {
        type: 'score',
        instructions,
        criteria: levels,
      };
    }
  }

  return { questions, labels };
}

export async function runGeminiDecisionEvaluation(
  req: EvaluateDecisionRequest
): Promise<DecisionEvaluationResponse> {
  const ai = getDecisionsClient();
  const trimmedText = req.text.trim();
  if (!trimmedText && !req.attachment?.base64Data) {
    throw Object.assign(
      new Error('Provide text or attach a PDF/image for evaluation.'),
      { statusCode: 400 }
    );
  }

  const { questions, labels } = buildPresetQuestions(
    req.mode,
    req.customQuestions
  );

  type InputBlock =
    | { type: 'text'; text: string }
    | {
        type: 'image';
        data: string;
        mime_type: string;
        resolution?: 'low' | 'medium' | 'high';
      }
    | {
        type: 'document';
        data: string;
        mime_type: 'application/pdf';
        resolution?: 'low' | 'medium' | 'high';
      };

  const inputBlocks: InputBlock[] = [];
  if (req.courseContext?.trim() || req.title?.trim()) {
    inputBlocks.push({
      type: 'text',
      text: `${JSON.stringify({
        courseContext: req.courseContext?.trim() || undefined,
        title: req.title?.trim() || undefined,
      })}\n`,
    });
  }
  if (trimmedText) {
    inputBlocks.push({
      type: 'text',
      text: trimmedText,
    });
  }
  if (req.attachment?.base64Data) {
    const mime = req.attachment.mimeType || 'application/pdf';
    if (mime === 'application/pdf') {
      inputBlocks.push({
        type: 'document',
        data: req.attachment.base64Data,
        mime_type: 'application/pdf',
        resolution: 'low',
      });
    } else if (mime.startsWith('image/')) {
      inputBlocks.push({
        type: 'image',
        data: req.attachment.base64Data,
        mime_type: mime,
        resolution: 'medium',
      });
    }
  }

  const result = await ai.decisions.create({
    model: 'gemini-decision-2',
    input: inputBlocks,
    questions,
  });

  if (!result.answers) {
    const reason = result.prompt_feedback
      ? JSON.stringify(result.prompt_feedback)
      : 'No decision answers returned by model.';
    throw Object.assign(
      new Error(`Decision evaluation was blocked or empty: ${reason}`),
      { statusCode: 400 }
    );
  }

  const formatted: FormattedDecisionAnswer[] = [];
  for (const [key, ans] of Object.entries(result.answers)) {
    const label = labels[key] || key;
    if (ans.type === 'noul') {
      formatted.push({
        key,
        label,
        type: 'noul',
        noul: ans.noul ?? 0,
        confidence: ans.confidence ?? 0.5,
      });
    } else if (ans.type === 'choice') {
      formatted.push({
        key,
        label,
        type: 'choice',
        choice: ans.choice ?? '',
        probabilities: ans.probabilities ?? {},
        confidence: ans.confidence ?? 0,
      });
    } else if (ans.type === 'score') {
      const legend = ans.legend ?? {};
      const maxIndex = Math.max(1, Object.keys(legend).length - 1);
      formatted.push({
        key,
        label,
        type: 'score',
        score: ans.score ?? 0,
        maxScore: maxIndex,
        probabilities: ans.probabilities ?? {},
        legend,
        confidence: ans.confidence ?? 0,
      });
    }
  }

  const firstChoice = formatted.find((a) => a.type === 'choice');
  const scoreAnswers = formatted.filter(
    (a) => a.type === 'score' && typeof a.score === 'number'
  );
  const avgScore =
    scoreAnswers.length > 0
      ? scoreAnswers.reduce(
          (acc, a) => acc + (a.score ?? 0) / (a.maxScore || 1),
          0
        ) / scoreAnswers.length
      : null;

  const avgConfidence =
    formatted.length > 0
      ? formatted.reduce((acc, a) => acc + (a.confidence ?? 0), 0) /
        formatted.length
      : null;

  return {
    mode: req.mode,
    model: 'gemini-decision-2',
    primaryCategory: firstChoice?.choice || formatted[0]?.key || '',
    overallScore:
      avgScore !== null ? Number((avgScore * 100).toFixed(1)) : null,
    confidence:
      avgConfidence !== null ? Number(avgConfidence.toFixed(3)) : null,
    answers: formatted,
  };
}
