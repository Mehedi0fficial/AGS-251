import type { Course, Notice, PastelTone } from '../types';

export const DEFAULT_PRACTICAL_CATEGORY_TABS = [
  { id: 'Lab Final', label: 'Lab Final', tone: 'blue' as PastelTone },
  { id: 'Note Sub', label: 'Note Sub', tone: 'green' as PastelTone },
  { id: 'Viva', label: 'Viva', tone: 'amber' as PastelTone },
  { id: 'Note Sign', label: 'Note Sign', tone: 'purple' as PastelTone },
];

export const DEFAULT_THEORIES_CATEGORY_TABS = [
  { id: 'Class Test', label: 'Class Test', tone: 'blue' as PastelTone },
  { id: 'Assignment', label: 'Assignment', tone: 'green' as PastelTone },
  { id: 'Presentation', label: 'Presentation', tone: 'amber' as PastelTone },
  { id: 'Midterm', label: 'Midterm', tone: 'purple' as PastelTone },
];

export const DEFAULT_NOTICE_CATEGORY_TABS = DEFAULT_PRACTICAL_CATEGORY_TABS;

export const REFERENCE_COURSES: Array<{
  id: string;
  name: string;
  code: string;
  shortLabel: string;
  tone: PastelTone;
  instructor: string;
}> = [
  {
    id: 'crs-soil-2207',
    name: 'Soil Science',
    code: '0813-2207',
    shortLabel: 'Soil Science',
    tone: 'green',
    instructor: 'Dr. Mahmudul Hasan',
  },
  {
    id: 'crs-agro-2101',
    name: 'Agronomy',
    code: '0811-2101',
    shortLabel: 'Agronomy',
    tone: 'amber',
    instructor: 'Prof. Nasrin Akter',
  },
  {
    id: 'crs-bio-2204',
    name: 'Biochemistry',
    code: '0812-2204',
    shortLabel: 'Biochemistry',
    tone: 'green',
    instructor: 'Dr. Kamal Uddin',
  },
  {
    id: 'crs-os-2301',
    name: 'Operating Systems',
    code: '0613-2301',
    shortLabel: 'Operating Systems',
    tone: 'blue',
    instructor: 'Md. Arif Hossain',
  },
  {
    id: 'crs-path-2209',
    name: 'Plant Pathology',
    code: '0813-2209',
    shortLabel: 'Plant Pathology',
    tone: 'purple',
    instructor: 'Dr. Farhana Rahman',
  },
];

/**
 * Generates sample notices spanning every reference tab (Lab Final, Note Sub,
 * Viva, Note Sign, Universal, Theories, Practical, General) and every course.
 */
export function buildSampleReferenceNotices(
  semesterId: string,
  courses: Course[],
  nowMs = Date.now()
): { coursesToEnsure: Course[]; notices: Notice[] } {
  const hrsAgo = (h: number) => new Date(nowMs - h * 3600 * 1000).toISOString();
  const hrsAhead = (h: number) => new Date(nowMs + h * 3600 * 1000).toISOString();

  const findOrEnsure = (ref: (typeof REFERENCE_COURSES)[number]): Course => {
    const found = courses.find(
      (c) =>
        c.id === ref.id ||
        c.name.toLowerCase().includes(ref.name.toLowerCase()) ||
        c.shortLabel.toLowerCase() === ref.shortLabel.toLowerCase()
    );
    if (found) return found;
    return {
      id: ref.id,
      semesterId,
      name: ref.name,
      code: ref.code,
      shortLabel: ref.shortLabel,
      tone: ref.tone,
      instructor: ref.instructor,
      credits: 3,
      description: `${ref.name} course materials, lab sheets, and notices.`,
    };
  };

  const ensured = REFERENCE_COURSES.map(findOrEnsure);
  const existingIds = new Set(courses.map((c) => c.id));
  const coursesToEnsure = ensured.filter((c) => !existingIds.has(c.id));

  const [soil, agro, bio, os, path] = ensured;

  const notices: Notice[] = [
    // Universal (No expiry)
    {
      id: 'ntc-sample-univ-1',
      semesterId,
      title: 'Standard Practical Khata Cover Format',
      body: 'Use the official department cover page template for all practical submissions. Bind notebooks with black tape before final sign-off.',
      scope: 'general',
      categoryTrack: 'general',
      badgeLabel: 'Universal',
      universal: true,
      pinned: true,
      tone: 'amber',
      sourceLabel: 'DIU Academic Office',
      publishedAt: hrsAgo(72),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-univ-2',
      semesterId,
      title: 'Lab Safety Rules & Apron Requirement',
      body: 'Closed-toe shoes and lab aprons are mandatory for all Soil Science, Biochemistry, and Plant Pathology practical sessions.',
      scope: 'general',
      categoryTrack: 'general',
      badgeLabel: 'Universal',
      universal: true,
      tone: 'amber',
      sourceLabel: 'Lab Coordinator',
      publishedAt: hrsAgo(60),
      archived: false,
      deleted: false,
    },
    // Active Deadline Wise notices across Soil Science, Agronomy, Biochemistry, OS, Plant Pathology
    {
      id: 'ntc-sample-soil-sign',
      semesterId,
      title: 'Exp 4 & 5 Data Table Sign-off',
      body: 'Bring notebook during TA hours (2–4 PM) for ink verification of titration readings.',
      scope: 'course',
      courseId: soil.id,
      categoryTrack: 'practical',
      badgeLabel: 'Note Sign',
      tone: soil.tone,
      sourceLabel: soil.name,
      publishedAt: hrsAgo(14),
      deadlineAt: hrsAhead(61),
      expiresAt: hrsAhead(61),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-soil-sub',
      semesterId,
      title: 'Soil Practical Record Submission',
      body: 'Submit bound khata covering bulk density, porosity, and organic carbon tests.',
      scope: 'course',
      courseId: soil.id,
      categoryTrack: 'practical',
      badgeLabel: 'Note Sub',
      tone: soil.tone,
      sourceLabel: soil.name,
      publishedAt: hrsAgo(22),
      deadlineAt: hrsAhead(109),
      expiresAt: hrsAhead(109),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-soil-viva',
      semesterId,
      title: 'Soil Fertility Oral Session',
      body: 'Individual 5-minute discussion on micronutrient deficiency and lime requirements.',
      scope: 'course',
      courseId: soil.id,
      categoryTrack: 'practical',
      badgeLabel: 'Viva',
      tone: soil.tone,
      sourceLabel: soil.name,
      publishedAt: hrsAgo(10),
      deadlineAt: hrsAhead(157),
      expiresAt: hrsAhead(157),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-agro-lab',
      semesterId,
      title: 'Agronomy Seed Purity Lab Final',
      body: 'Practical test on germination calculation, moisture test, and weed seed identification.',
      scope: 'course',
      courseId: agro.id,
      categoryTrack: 'practical',
      badgeLabel: 'Lab Final',
      tone: agro.tone,
      sourceLabel: agro.name,
      publishedAt: hrsAgo(18),
      deadlineAt: hrsAhead(86),
      expiresAt: hrsAhead(86),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-agro-sub',
      semesterId,
      title: 'Scholarship Form Verification Notice',
      body: 'Bring signed transcript photocopy and student ID card to the academic office before 4:00 PM.',
      scope: 'general',
      courseId: agro.id,
      categoryTrack: 'general',
      badgeLabel: 'Note Sub',
      tone: agro.tone,
      sourceLabel: agro.name,
      publishedAt: hrsAgo(10),
      deadlineAt: hrsAhead(96),
      expiresAt: hrsAhead(96),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-bio-viva',
      semesterId,
      title: 'Enzyme Kinetics Theory Viva',
      body: 'Prepare Michaelis-Menten constants and competitive vs non-competitive inhibition examples.',
      scope: 'course',
      courseId: bio.id,
      categoryTrack: 'theories',
      badgeLabel: 'Viva',
      tone: bio.tone,
      sourceLabel: bio.name,
      publishedAt: hrsAgo(8),
      deadlineAt: hrsAhead(140),
      expiresAt: hrsAhead(140),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-os-lab',
      semesterId,
      title: 'OS Process Scheduling Lab Final',
      body: 'Hands-on implementation of Round Robin and SJF scheduling algorithms in Linux terminal.',
      scope: 'course',
      courseId: os.id,
      categoryTrack: 'practical',
      badgeLabel: 'Lab Final',
      tone: os.tone,
      sourceLabel: os.name,
      publishedAt: hrsAgo(6),
      deadlineAt: hrsAhead(52),
      expiresAt: hrsAhead(52),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-os-sign',
      semesterId,
      title: 'Office Hours & Room Change Notice',
      body: 'Thursday consultation hours move permanently to Room 402 starting next week.',
      scope: 'general',
      courseId: os.id,
      categoryTrack: 'theories',
      badgeLabel: 'Note Sign',
      tone: os.tone,
      sourceLabel: os.name,
      publishedAt: hrsAgo(6),
      deadlineAt: hrsAhead(48),
      expiresAt: hrsAhead(48),
      archived: false,
      deleted: false,
    },
    {
      id: 'ntc-sample-path-sub',
      semesterId,
      title: 'Disease Specimen Slide Note Sub',
      body: 'Submit labelled sketches of rice blast, sheath blight, and powdery mildew slides.',
      scope: 'course',
      courseId: path.id,
      categoryTrack: 'theories',
      badgeLabel: 'Note Sub',
      tone: path.tone,
      sourceLabel: path.name,
      publishedAt: hrsAgo(12),
      deadlineAt: hrsAhead(72),
      expiresAt: hrsAhead(72),
      archived: false,
      deleted: false,
    },
    // Overdue sample (unchecked past deadline -> shows in Deadline Wise > History as Overdue)
    {
      id: 'ntc-sample-overdue-1',
      semesterId,
      title: 'Biochemistry Titration Sheet Sign-off',
      body: 'Missed initial sign-off deadline. Contact the lab TA immediately to avoid late penalty.',
      scope: 'course',
      courseId: bio.id,
      categoryTrack: 'practical',
      badgeLabel: 'Note Sign',
      tone: 'red',
      sourceLabel: bio.name,
      publishedAt: hrsAgo(120),
      deadlineAt: hrsAgo(18),
      expiresAt: hrsAgo(18),
      archived: false,
      completed: false,
      deleted: false,
    },
    // Completed sample (shows in Deadline Wise > History as Completed)
    {
      id: 'ntc-sample-done-1',
      semesterId,
      title: 'Agronomy Field Plot Layout Report',
      body: 'Initial field plot sketch and row-spacing sheet already verified and submitted.',
      scope: 'course',
      courseId: agro.id,
      categoryTrack: 'theories',
      badgeLabel: 'Note Sub',
      tone: agro.tone,
      sourceLabel: agro.name,
      publishedAt: hrsAgo(96),
      deadlineAt: hrsAhead(24),
      expiresAt: hrsAhead(24),
      archived: false,
      completed: true,
      completedAt: hrsAgo(12),
      completedBy: 'Student',
      deleted: false,
    },
  ];

  return { coursesToEnsure, notices };
}
