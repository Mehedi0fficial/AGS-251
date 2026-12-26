import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_SWATCHES,
  FONT_SIZE_PRESETS,
  applyApprovedReview,
  buildBackupJson,
  canEditNotice,
  canSoftDeleteNotice,
  computeGlassCssVars,
  declineReview,
  expireDueNotices,
  extractFirstLineTitle,
  filterHomeNotices,
  filterHomeResources,
  formatCountdown,
  formatNoticeCourseLabel,
  getEffectiveThemeMode,
  getNoticeDueAt,
  getToneStyles,
  inferFileType,
  isItemExpired,
  isSafeHttpUrl,
  migrateHubState,
  normalizeUrl,
  parseBackupJson,
  parseBatchCourses,
  parseSizeToBytes,
  resolveAmbientGlow,
  resolveCardRadius,
  resolveCardRadiusPx,
  resolveDefaultNoticeView,
  resolveFontSizePreset,
  resolveGlassBlur,
  resolveGlassBorderStrength,
  resolveGlassOpacity,
  resolveThemeMode,
  resolveUiScale,
  resolveUiStyle,
  searchHub,
  slugifyPageTitle,
  sortFiles,
  sortNoticesPinnedFirst,
} from './hubLogic';
import { createSeedState } from '../data/seedData';
import { buildRouteHash, parseRouteHash } from './hubRouting';
import { buildDriveDownloadUrl, extractDriveFileId } from './googleDrive';
import {
  computeStorageAnalytics,
  countActiveDriveReferences,
  findDuplicateFileByHash,
} from './fileHash';
import { pushRecentlyViewed } from './recentlyViewed';

test('formatCountdown formats active, urgent, and expired states', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatCountdown(undefined, now), null);

  const expired = formatCountdown(new Date(now - 5000).toISOString(), now);
  assert.equal(expired?.expired, true);
  assert.equal(expired?.label, 'Expired');

  const minsLeft = formatCountdown(new Date(now + 125_000).toISOString(), now);
  assert.equal(minsLeft?.expired, false);
  assert.equal(minsLeft?.urgent, true);
  assert.equal(minsLeft?.label, '2:05 left');

  const daysLeft = formatCountdown(new Date(now + 2 * 86400_000 + 3 * 3600_000).toISOString(), now);
  assert.equal(daysLeft?.urgent, false);
  assert.equal(daysLeft?.label, '2d 3h left');
});

test('expireDueNotices moves expired active notices into History automatically', () => {
  const now = Date.now();
  const state = createSeedState(now);
  const dueNotice = {
    ...state.notices[0],
    id: 'due-test',
    archived: false,
    expiresAt: new Date(now - 1000).toISOString(),
  };
  const futureNotice = {
    ...state.notices[1],
    id: 'future-test',
    archived: false,
    expiresAt: new Date(now + 60_000).toISOString(),
  };

  const result = expireDueNotices([dueNotice, futureNotice], now);
  assert.equal(result.newlyExpired.length, 1);
  assert.equal(result.newlyExpired[0].id, 'due-test');
  assert.equal(result.notices[0].archived, true);
  assert.equal(result.notices[0].archivedReason, 'expired');
  assert.equal(result.notices[1].archived, false);
});

test('parseBatchCourses parses Name, Code lines cleanly', () => {
  const input = 'Crop Physiology, 0811-2203\nEntomology - 0813-2211\n\nAgricultural Economics';
  const parsed = parseBatchCourses(input, 'sem-test', 0);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].name, 'Crop Physiology');
  assert.equal(parsed[0].code, '0811-2203');
  assert.equal(parsed[1].name, 'Entomology');
  assert.equal(parsed[1].code, '0813-2211');
  assert.equal(parsed[2].name, 'Agricultural Economics');
  assert.equal(parsed[2].semesterId, 'sem-test');
});

test('searchHub finds matches across courses, notices, resources, tips, and links', () => {
  const state = createSeedState();
  const soilResults = searchHub(state, 'Soil Science');
  assert.ok(soilResults.courses.length >= 1);
  assert.ok(soilResults.notices.length >= 1);
  assert.ok(soilResults.resources.length >= 1);
  assert.ok(soilResults.total >= 3);

  const blcResults = searchHub(state, 'BLC');
  assert.ok(blcResults.links.length >= 1);

  // Seeded useful links contain strictly the 3 requested DIU links
  assert.deepEqual(
    state.links.map((l) => l.name),
    ['DIU Student Portal', 'BLC', 'DIUCOVER Website']
  );
});

test('applyApprovedReview adds contributed link and applies edit requests', () => {
  const state = createSeedState();
  const initialLinks = state.links.length;
  const approvedLinkState = applyApprovedReview(state, 'rev-pending-1');
  assert.equal(approvedLinkState.links.length, initialLinks + 1);
  assert.equal(approvedLinkState.links[0].name, 'SRDI Soil Maps');
  assert.equal(
    approvedLinkState.reviews.find((r) => r.id === 'rev-pending-1')?.status,
    'approved'
  );

  const approvedEditState = applyApprovedReview(approvedLinkState, 'rev-pending-2');
  const updatedNotice = approvedEditState.notices.find((n) => n.id === 'ntc-agro-assign');
  assert.ok(updatedNotice?.body.includes('max 10 pages'));

  const declined = declineReview(state, 'rev-pending-1');
  assert.equal(declined.reviews.find((r) => r.id === 'rev-pending-1')?.status, 'declined');
  assert.equal(declined.links.length, initialLinks);
});

test('inferFileType, normalizeUrl, and JSON backup roundtrip work', () => {
  assert.equal(inferFileType('lecture.pdf'), 'PDF');
  assert.equal(inferFileType('slides.PPTX'), 'PPTX');
  assert.equal(inferFileType('guide.docx'), 'DOCX');
  assert.equal(inferFileType('field-trip.jpg'), 'IMG');
  assert.equal(inferFileType('lab-photo.WEBP'), 'IMG');
  assert.equal(inferFileType('class-rec.mp4'), 'VIDEO');
  assert.equal(inferFileType('https://fao.org'), 'LINK');
  assert.equal(normalizeUrl('diu.edu.bd'), 'https://diu.edu.bd');

  const state = createSeedState();
  const raw = buildBackupJson(state);
  const restored = parseBackupJson(raw);
  assert.ok(restored);
  assert.equal(restored?.courses.length, state.courses.length);
  assert.equal(parseBackupJson('{broken'), null);
});

test('FONT_SIZE_PRESETS scale monotonically and resolveFontSizePreset falls back to default', () => {
  assert.equal(FONT_SIZE_PRESETS.length, 4);
  for (let i = 1; i < FONT_SIZE_PRESETS.length; i++) {
    assert.ok(FONT_SIZE_PRESETS[i].scale > FONT_SIZE_PRESETS[i - 1].scale);
  }
  assert.equal(resolveFontSizePreset('large').scale, 1.08);
  assert.equal(resolveFontSizePreset('xlarge').scale, 1.16);
  assert.equal(resolveFontSizePreset('small').scale, 0.94);
  assert.equal(resolveFontSizePreset('unknown').id, 'default');
  assert.equal(resolveFontSizePreset(undefined).scale, 1);
});

test('resolveThemeMode, getToneStyles, and default seed theme/font work cleanly', () => {
  assert.equal(resolveThemeMode('dark'), 'dark');
  assert.equal(resolveThemeMode('light'), 'light');
  assert.equal(resolveThemeMode(undefined), 'light');
  assert.equal(resolveThemeMode('invalid'), 'light');

  const seed = createSeedState();
  assert.equal(seed.settings.fontFamily, 'system');
  assert.equal(seed.settings.themeMode, 'light');

  const lightBlue = getToneStyles('blue', 'light');
  const darkBlue = getToneStyles('blue', 'dark');
  assert.notEqual(lightBlue.bg, darkBlue.bg);
  assert.notEqual(lightBlue.text, darkBlue.text);
  assert.ok(darkBlue.bg.startsWith('rgba('));
  assert.ok(ACCENT_SWATCHES.blue.softDark.startsWith('rgba('));
});

test('notice attachments are seeded, searchable, and Home tab filters return all matching items', () => {
  const seed = createSeedState();
  const active = seed.notices.filter((n) => !n.archived);

  // Seeded midterm notice carries PDF, DOCX, and PPTX attachments together
  const midterm = active.find((n) => n.id === 'ntc-midterm-2026');
  assert.ok(midterm && (midterm.attachments || []).length >= 3);
  assert.ok(midterm.attachments?.some((a) => a.fileType === 'PDF' && !!a.dataContent));
  assert.ok(midterm.attachments?.some((a) => a.fileType === 'DOCX' && !!a.dataContent));
  assert.ok(midterm.attachments?.some((a) => a.fileType === 'PPTX' && !!a.dataContent));

  // Pinned-first sorting places pinned notices ahead of newer unpinned ones
  const sorted = sortNoticesPinnedFirst(active);
  assert.equal(sorted[0].id, 'ntc-midterm-2026');
  assert.equal(sorted[0].pinned, true);

  // Search matches attachment titles
  const attSearch = searchHub(seed, 'Midterm Routine');
  assert.ok(attSearch.notices.some((n) => n.id === 'ntc-midterm-2026'));

  // Home notice tab filter
  const general = filterHomeNotices(active, 'general');
  const courseWise = filterHomeNotices(active, 'course');
  assert.equal(general.length + courseWise.length, active.length);
  assert.ok(general.every((n) => n.scope === 'general'));
  assert.ok(courseWise.every((n) => n.scope === 'course'));

  // Home resource course tab filter returns ALL files of selected course (no cap)
  const fallResources = seed.resources.filter((r) => r.semesterId === 'sem-fall-2026');
  const allOrdered = filterHomeResources(fallResources, 'all');
  assert.equal(allOrdered.length, fallResources.length);
  assert.equal(allOrdered[0].featured, true);

  const soilFiles = filterHomeResources(fallResources, 'crs-soil-2207');
  assert.equal(soilFiles.length, 2);
  assert.ok(soilFiles.every((r) => r.courseId === 'crs-soil-2207'));

  const generalFiles = filterHomeResources(fallResources, 'general');
  assert.equal(generalFiles.length, 2);
  assert.ok(generalFiles.every((r) => !r.courseId));
});

test('migrateHubState backfills sample notice attachments for v1 states without losing custom edits', () => {
  const seed = createSeedState();
  const legacyV1 = {
    ...seed,
    version: 1,
    notices: seed.notices.map((n) =>
      n.id === 'ntc-midterm-2026'
        ? { ...n, title: 'Custom Midterm Title', attachments: undefined }
        : { ...n, attachments: undefined }
    ),
    resources: seed.resources.filter((r) => r.id !== 'res-soil-lab-manual'),
  };

  const migrated = migrateHubState(legacyV1, seed);
  assert.equal(migrated.version, 2);
  const midterm = migrated.notices.find((n) => n.id === 'ntc-midterm-2026');
  assert.equal(midterm?.title, 'Custom Midterm Title');
  assert.ok(midterm?.attachments?.some((a) => a.fileType === 'PDF'));
  assert.ok(midterm?.attachments?.some((a) => a.fileType === 'DOCX'));
  assert.ok(midterm?.attachments?.some((a) => a.fileType === 'PPTX'));
  assert.ok(migrated.resources.some((r) => r.id === 'res-soil-lab-manual'));

  // Already v2 state with user-removed attachments stays untouched
  const v2Removed = {
    ...migrated,
    notices: migrated.notices.map((n) =>
      n.id === 'ntc-midterm-2026' ? { ...n, attachments: [] } : n
    ),
  };
  const afterSecondLoad = migrateHubState(v2Removed, seed);
  assert.equal(afterSecondLoad.notices.find((n) => n.id === 'ntc-midterm-2026')?.attachments?.length, 0);
});

test('resolveUiStyle and resolveUiScale handle defaults, clamping, rounding, and seed settings', () => {
  assert.equal(resolveUiStyle('apple'), 'apple');
  assert.equal(resolveUiStyle('google'), 'google');
  assert.equal(resolveUiStyle('minimal'), 'minimal');
  assert.equal(resolveUiStyle('soft'), 'soft');
  assert.equal(resolveUiStyle(undefined), 'google');
  assert.equal(resolveUiStyle('unknown'), 'google');

  assert.equal(resolveUiScale(undefined), 90);
  assert.equal(resolveUiScale(Number.NaN), 90);
  assert.equal(resolveUiScale(50), 70);
  assert.equal(resolveUiScale(180), 125);
  assert.equal(resolveUiScale(104.6), 105);
  assert.equal(resolveUiScale(95), 95);

  const seed = createSeedState();
  assert.equal(seed.settings.uiStyle, 'google');
  assert.equal(seed.settings.uiScale, 90);
  assert.equal(seed.settings.density, 'compact');
});

test('parseRouteHash and buildRouteHash map tabs, courses, custom pages, files, share, and notice pages accurately', () => {
  assert.deepEqual(parseRouteHash(''), { tab: 'home', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/'), { tab: 'home', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/notices'), { tab: 'notices', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/files'), { tab: 'files', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/share'), { tab: 'share', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/notes'), { tab: 'notes', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/questions'), { tab: 'questions', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/recordings'), { tab: 'recordings', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/docbox'), { tab: 'docbox', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/photos'), { tab: 'photos', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/teachers'), { tab: 'teachers', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/tools'), { tab: 'tools', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/notice/ntc-123'), {
    tab: 'notice',
    courseId: null,
    pageSlug: null,
    noticeId: 'ntc-123',
  });
  assert.deepEqual(parseRouteHash('#/notice'), { tab: 'notices', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/courses'), { tab: 'courses', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/courses/crs-soil-2207'), {
    tab: 'courses',
    courseId: 'crs-soil-2207',
    pageSlug: null,
    noticeId: null,
  });
  assert.deepEqual(parseRouteHash('#/page/Academic-Guide'), {
    tab: 'page',
    courseId: null,
    pageSlug: 'academic-guide',
    noticeId: null,
  });
  assert.deepEqual(parseRouteHash('#/page'), { tab: 'home', courseId: null, pageSlug: null, noticeId: null });
  assert.deepEqual(parseRouteHash('#/unknown-page'), { tab: 'home', courseId: null, pageSlug: null, noticeId: null });

  assert.equal(buildRouteHash('home'), '#/');
  assert.equal(buildRouteHash('notices'), '#/notices');
  assert.equal(buildRouteHash('files'), '#/files');
  assert.equal(buildRouteHash('share'), '#/share');
  assert.equal(buildRouteHash('notes'), '#/notes');
  assert.equal(buildRouteHash('questions'), '#/questions');
  assert.equal(buildRouteHash('recordings'), '#/recordings');
  assert.equal(buildRouteHash('docbox'), '#/docbox');
  assert.equal(buildRouteHash('photos'), '#/photos');
  assert.equal(buildRouteHash('teachers'), '#/teachers');
  assert.equal(buildRouteHash('tools'), '#/tools');
  assert.equal(buildRouteHash('notice', null, null, 'ntc-123'), '#/notice/ntc-123');
  assert.equal(buildRouteHash('courses', 'crs-soil-2207'), '#/courses/crs-soil-2207');
  assert.equal(buildRouteHash('page', null, 'academic-guide'), '#/page/academic-guide');
  assert.equal(buildRouteHash('settings'), '#/settings');

  const now = 1_700_000_000_000;
  assert.equal(isItemExpired(undefined, now), false);
  assert.equal(isItemExpired(new Date(now - 1000).toISOString(), now), true);
  assert.equal(isItemExpired(new Date(now + 10_000).toISOString(), now), false);
  assert.equal(isItemExpired('not-a-date', now), false);
});

test('slugifyPageTitle, isSafeHttpUrl, normalizeUrl, and extractDriveFileId validate inputs safely', () => {
  assert.equal(slugifyPageTitle('Lab Safety Rules 2026!'), 'lab-safety-rules-2026');
  assert.equal(slugifyPageTitle('  DIU  Course / FAQ  '), 'diu-course-faq');

  assert.equal(isSafeHttpUrl('https://drive.google.com/file/d/abc123/view'), true);
  assert.equal(isSafeHttpUrl('http://diu.edu.bd'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);

  assert.equal(normalizeUrl('javascript:alert(1)'), '');
  assert.equal(normalizeUrl('vbscript:foo'), '');
  assert.equal(normalizeUrl('fao.org/docs'), 'https://fao.org/docs');

  assert.equal(extractDriveFileId('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view?usp=sharing'), '1AbCdEfGhIjKlMnOpQrStUvWx');
  assert.equal(extractDriveFileId('https://drive.google.com/open?id=1ZyXwVuTsRqPoNmLkJiHgFe'), '1ZyXwVuTsRqPoNmLkJiHgFe');
  assert.equal(extractDriveFileId('https://example.com/no-drive-id'), null);
  assert.equal(
    buildDriveDownloadUrl('1AbCdEfGhIjKlMnOpQrStUvWx'),
    'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUvWx'
  );
});

test('applyApprovedReview supports notice, Drive resource, custom page, page edit, and studentId', () => {
  const base = createSeedState();
  const initialNoticeCount = base.notices.length;
  const initialResCount = base.resources.length;
  const initialPageCount = base.pages.length;

  const customReviews = [
    {
      id: 'rv-notice',
      kind: 'contribution' as const,
      entityType: 'notice' as const,
      title: 'Extra Lab Class',
      summary: 'Moved to Lab 3 on Thursday.',
      submittedBy: 'Nadia',
      studentId: '221-15-999',
      submittedByUid: 'guest',
      submittedAt: new Date().toISOString(),
      status: 'pending' as const,
      payload: {
        title: 'Extra Lab Class',
        body: 'Moved to Lab 3 on Thursday.',
      },
    },
    {
      id: 'rv-res',
      kind: 'contribution' as const,
      entityType: 'resource' as const,
      title: 'Soil Lab Video Archive',
      summary: 'Full semester recording',
      submittedBy: 'Tariq',
      studentId: '221-15-432',
      submittedByUid: 'guest',
      submittedAt: new Date().toISOString(),
      status: 'pending' as const,
      payload: {
        title: 'Soil Lab Video Archive',
        description: 'Full semester recording',
        courseId: 'crs-soil-2207',
        url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view',
        downloadUrl: 'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQr',
        driveFileId: '1AbCdEfGhIjKlMnOpQr',
        storageProvider: 'drive' as const,
        fileName: 'soil-lab.mp4',
        sizeLabel: '84.2 MB',
      },
    },
    {
      id: 'rv-page',
      kind: 'contribution' as const,
      entityType: 'page' as const,
      title: 'Field Trip Packing List',
      summary: 'Checklist for field trips',
      submittedBy: 'Rafiq',
      studentId: '221-15-101',
      submittedByUid: 'guest',
      submittedAt: new Date().toISOString(),
      status: 'pending' as const,
      payload: {
        title: 'Field Trip Packing List',
        body: 'Bring boots, notebook, and water bottle.',
        summary: 'Checklist for field trips',
      },
    },
    {
      id: 'rv-page-edit',
      kind: 'edit_request' as const,
      entityType: 'page' as const,
      targetId: base.pages[0].id,
      title: base.pages[0].title,
      summary: 'Updated office hours section.',
      submittedBy: 'Sadia',
      studentId: '221-15-202',
      submittedByUid: 'guest',
      submittedAt: new Date().toISOString(),
      status: 'pending' as const,
      payload: {
        title: base.pages[0].title,
        body: 'Updated office hours section.',
      },
    },
  ];

  let next = { ...base, reviews: [...customReviews, ...base.reviews] };
  next = applyApprovedReview(next, 'rv-notice');
  assert.equal(next.notices.length, initialNoticeCount + 1);
  assert.equal(next.notices[0].title, 'Extra Lab Class');

  next = applyApprovedReview(next, 'rv-res');
  assert.equal(next.resources.length, initialResCount + 1);
  assert.equal(next.resources[0].driveFileId, '1AbCdEfGhIjKlMnOpQr');
  assert.equal(next.resources[0].storageProvider, 'drive');

  next = applyApprovedReview(next, 'rv-page');
  assert.equal(next.pages.length, initialPageCount + 1);
  const newPage = next.pages.find((p) => p.slug === 'field-trip-packing-list');
  assert.ok(newPage);
  assert.equal(newPage?.published, true);

  next = applyApprovedReview(next, 'rv-page-edit');
  const editedPage = next.pages.find((p) => p.id === base.pages[0].id);
  assert.ok(editedPage?.body.includes('Updated office hours section.'));
});

test('parseBackupJson defaults missing pages array and seed keeps welcome banner hidden', () => {
  const seed = createSeedState();
  assert.equal(seed.settings.showWelcomeBanner, false);

  const raw = JSON.parse(buildBackupJson(seed)) as Record<string, unknown>;
  delete raw.pages;
  const restored = parseBackupJson(JSON.stringify(raw));
  assert.ok(restored);
  assert.deepEqual(restored?.pages, []);
});

test('glass customization resolvers clamp bounds and compute CSS variables properly', () => {
  assert.equal(resolveGlassOpacity(undefined), 62);
  assert.equal(resolveGlassOpacity(10), 40);
  assert.equal(resolveGlassOpacity(150), 100);
  assert.equal(resolveGlassBlur(undefined), 22);
  assert.equal(resolveGlassBlur(-5), 0);
  assert.equal(resolveGlassBlur(90), 36);
  assert.equal(resolveGlassBorderStrength(undefined), 100);
  assert.equal(resolveGlassBorderStrength(120), 100);
  assert.equal(resolveGlassBorderStrength(-10), 0);
  assert.equal(resolveAmbientGlow(undefined), 72);
  assert.equal(resolveAmbientGlow(140), 100);
  assert.equal(resolveCardRadius('sharp'), 'sharp');
  assert.equal(resolveCardRadius('pill'), 'pill');
  assert.equal(resolveCardRadius('unknown'), 'rounded');
  assert.equal(resolveCardRadiusPx('sharp'), 14);
  assert.equal(resolveCardRadiusPx('rounded'), 26);
  assert.equal(resolveCardRadiusPx('pill'), 32);
  assert.equal(resolveDefaultNoticeView('timeline'), 'timeline');
  assert.equal(resolveDefaultNoticeView('other'), 'list');

  const appleLight = computeGlassCssVars(
    { glassOpacity: 50, glassBlur: 18, glassBorderStrength: 80, ambientGlow: 60, cardRadius: 'pill' },
    'light',
    'apple'
  );
  assert.equal(appleLight['--hub-card-radius'], '32px');
  assert.equal(appleLight['--hub-glass-blur'], '18px');
  assert.equal(appleLight['--hub-glow-opacity'], '0.60');
  assert.equal(appleLight['--hub-surface'], 'rgba(255, 255, 255, 0.50)');

  const appleDark = computeGlassCssVars(
    { glassOpacity: 70, glassBlur: 24, glassBorderStrength: 50, ambientGlow: 40, cardRadius: 'sharp' },
    'dark',
    'apple'
  );
  assert.equal(appleDark['--hub-card-radius'], '14px');
  assert.equal(appleDark['--hub-surface'], 'rgba(0, 0, 0, 0.86)');
  assert.equal(appleDark['--hub-glow-opacity'], '0');

  const googleFlat = computeGlassCssVars(
    { glassOpacity: 40, glassBlur: 30, ambientGlow: 100, cardRadius: 'rounded' },
    'light',
    'google'
  );
  assert.equal(googleFlat['--hub-glass-blur'], '0px');
  assert.equal(googleFlat['--hub-glow-opacity'], '0');
  assert.equal(googleFlat['--hub-surface'], undefined);

  const minimalVars = computeGlassCssVars({ cardRadius: 'sharp' }, 'light', 'minimal');
  assert.equal(minimalVars['--hub-glass-blur'], '0px');
  assert.equal(minimalVars['--hub-glow-opacity'], '0');
  assert.equal(minimalVars['--hub-card-radius'], '14px');

  const softVars = computeGlassCssVars({ cardRadius: 'pill' }, 'dark', 'soft');
  assert.equal(softVars['--hub-glass-blur'], '0px');
  assert.equal(softVars['--hub-glow-opacity'], '0.35');
  assert.equal(softVars['--hub-card-radius'], '32px');
});

test('notice ownership permissions, course label formatting, and searchHub trash exclusion work', () => {
  const seed = createSeedState();
  const studentNotice = {
    ...seed.notices[0],
    id: 'ntc-own',
    authorUid: 'student-1',
    authorName: 'Rafi Ahmed',
    deleted: false,
  };
  const trashedNotice = {
    ...studentNotice,
    id: 'ntc-trashed',
    title: 'Secret Trashed Notice XYZ',
    deleted: true,
  };

  assert.equal(canEditNotice(studentNotice, 'student-1', false), true);
  assert.equal(canEditNotice(studentNotice, 'student-2', false), false);
  assert.equal(canEditNotice(studentNotice, null, false), false);
  assert.equal(canEditNotice(trashedNotice, 'student-1', false), false);
  assert.equal(canEditNotice(trashedNotice, 'admin-uid', true), true);

  assert.equal(canSoftDeleteNotice(studentNotice, 'student-1', false), true);
  assert.equal(canSoftDeleteNotice(studentNotice, 'student-2', false), false);
  assert.equal(canSoftDeleteNotice(trashedNotice, 'student-1', false), false);
  assert.equal(canSoftDeleteNotice(trashedNotice, 'admin-uid', true), true);

  const courseNotice = seed.notices.find((n) => n.scope === 'course' && n.courseId);
  assert.ok(courseNotice);
  const matchedCourse = seed.courses.find((c) => c.id === courseNotice.courseId);
  assert.ok(matchedCourse);
  assert.equal(formatNoticeCourseLabel(courseNotice, seed.courses, false), matchedCourse.name);
  assert.equal(
    formatNoticeCourseLabel(courseNotice, seed.courses, true),
    `${matchedCourse.name} (${matchedCourse.code})`
  );

  const trashedRes = {
    ...seed.resources[0],
    id: 'res-trashed-xyz',
    title: 'Hidden Trashed Resource QWE',
    deleted: true,
  };
  const withTrash = {
    ...seed,
    notices: [studentNotice, trashedNotice, ...seed.notices],
    resources: [trashedRes, ...seed.resources],
  };
  assert.equal(searchHub(withTrash, 'Secret Trashed Notice XYZ').notices.length, 0);
  assert.equal(searchHub(withTrash, 'Hidden Trashed Resource QWE').resources.length, 0);
  assert.ok(searchHub(withTrash, 'Rafi Ahmed').notices.some((n) => n.id === 'ntc-own'));
});

test('extractFirstLineTitle extracts first non-empty line and truncates cleanly', () => {
  assert.equal(extractFirstLineTitle(''), '');
  assert.equal(extractFirstLineTitle('\n\n   Soil Lab postponed to Sunday\nMore details here'), 'Soil Lab postponed to Sunday');
  const longLine = 'A'.repeat(160);
  const truncated = extractFirstLineTitle(longLine, 50);
  assert.equal(truncated.length, 50);
  assert.ok(truncated.endsWith('…'));
});

test('getNoticeDueAt unifies deadlineAt and expiresAt, and expireDueNotices archives passed deadlines', () => {
  const seed = createSeedState();
  const base = seed.notices[0];
  const pastIso = new Date(Date.now() - 60_000).toISOString();
  const futureIso = new Date(Date.now() + 3_600_000).toISOString();

  assert.equal(getNoticeDueAt({ ...base, deadlineAt: futureIso, expiresAt: undefined }), futureIso);
  assert.equal(getNoticeDueAt({ ...base, deadlineAt: undefined, expiresAt: pastIso }), pastIso);
  assert.equal(getNoticeDueAt({ ...base, deadlineAt: undefined, expiresAt: undefined }), undefined);

  const res = expireDueNotices(
    [{ ...base, id: 'ntc-due-only', archived: false, deadlineAt: pastIso, expiresAt: undefined }],
    Date.now()
  );
  assert.equal(res.newlyExpired.length, 1);
  assert.equal(res.notices[0].archived, true);
  assert.equal(res.notices[0].archivedReason, 'expired');
});

test('parseSizeToBytes and sortFiles order files across all modes', () => {
  assert.equal(parseSizeToBytes('500 B'), 500);
  assert.equal(parseSizeToBytes('120 KB'), 120 * 1024);
  assert.equal(parseSizeToBytes('2.5 MB'), 2.5 * 1024 * 1024);
  assert.equal(parseSizeToBytes('1 GB'), 1024 * 1024 * 1024);
  assert.equal(parseSizeToBytes('External Link'), 0);

  const sample = [
    { id: '1', title: 'Zebra Slides', fileType: 'PPTX', sizeLabel: '4.2 MB', createdAt: '2026-01-02T00:00:00Z' },
    { id: '2', title: 'Alpha Notes', fileType: 'DOCX', sizeLabel: '200 KB', createdAt: '2026-01-03T00:00:00Z' },
    { id: '3', title: 'Beta Sheet', fileType: 'PDF', sizeLabel: '1.1 MB', createdAt: '2026-01-01T00:00:00Z' },
  ];

  assert.deepEqual(sortFiles(sample, 'newest').map((i) => i.id), ['2', '1', '3']);
  assert.deepEqual(sortFiles(sample, 'oldest').map((i) => i.id), ['3', '1', '2']);
  assert.deepEqual(sortFiles(sample, 'name-asc').map((i) => i.id), ['2', '3', '1']);
  assert.deepEqual(sortFiles(sample, 'name-desc').map((i) => i.id), ['1', '3', '2']);
  assert.deepEqual(sortFiles(sample, 'size-desc').map((i) => i.id), ['1', '3', '2']);
  assert.deepEqual(sortFiles(sample, 'type-asc').map((i) => i.id), ['2', '3', '1']);
});

test('getEffectiveThemeMode supports light, dark, and system OS preference', () => {
  assert.equal(resolveThemeMode('system'), 'system');
  assert.equal(getEffectiveThemeMode('light', true), 'light');
  assert.equal(getEffectiveThemeMode('dark', false), 'dark');
  assert.equal(getEffectiveThemeMode('system', true), 'dark');
  assert.equal(getEffectiveThemeMode('system', false), 'light');
});

test('storage analytics deduplicate shared driveFileId/fileHash and separate active vs trash', () => {
  const sharedHash = 'abc123def4567890';
  const resources = [
    {
      id: 'r1',
      semesterId: 'sem1',
      title: 'Soil Slides',
      description: '',
      fileType: 'PDF' as const,
      sizeLabel: '10 MB',
      sizeBytes: 10_000_000,
      driveFileId: 'drv-shared-1',
      fileHash: sharedHash,
      url: 'https://drive.google.com/file/d/drv-shared-1/view',
      uploadedBy: 'Admin',
      uploadedAt: '2026-12-01T00:00:00Z',
      downloadCount: 5,
    },
    {
      id: 'r2',
      semesterId: 'sem1',
      title: 'Trashed Copy',
      description: '',
      fileType: 'PDF' as const,
      sizeLabel: '4 MB',
      sizeBytes: 4_000_000,
      driveFileId: 'drv-trash-only',
      url: 'https://drive.google.com/file/d/drv-trash-only/view',
      uploadedBy: 'Admin',
      uploadedAt: '2026-12-01T00:00:00Z',
      deleted: true,
    },
  ];
  const hubItems = [
    {
      id: 'h1',
      kind: 'docbox' as const,
      semesterId: 'sem1',
      title: 'Same Slides Reused in DocBox',
      description: '',
      fileType: 'PDF' as const,
      sizeLabel: '10 MB',
      sizeBytes: 10_000_000,
      driveFileId: 'drv-shared-1',
      fileHash: sharedHash,
      url: 'https://drive.google.com/file/d/drv-shared-1/view',
      uploaderName: 'Admin',
      uploaderUid: 'admin-1',
      createdAt: '2026-12-02T00:00:00Z',
      downloadCount: 3,
    },
  ];
  const stats = computeStorageAnalytics({
    notices: [],
    resources,
    hubItems,
    fallbackLimitMb: 100,
  });
  assert.equal(stats.activeFileCount, 1);
  assert.equal(stats.activeUsedBytes, 10_000_000);
  assert.equal(stats.trashFileCount, 1);
  assert.equal(stats.trashUsedBytes, 4_000_000);
  assert.equal(stats.duplicateRefCount, 1);
  assert.equal(stats.totalDownloads, 8);

  const dup = findDuplicateFileByHash(sharedHash, resources, hubItems, []);
  assert.equal(dup?.id, 'r1');

  assert.equal(
    countActiveDriveReferences('drv-shared-1', resources, hubItems, [], { type: 'resource', id: 'r1' }),
    1
  );
  assert.equal(
    countActiveDriveReferences('drv-trash-only', resources, hubItems, []),
    0
  );
});

test('pushRecentlyViewed deduplicates and puts newest item first', () => {
  const step1 = pushRecentlyViewed([], {
    id: 'notice:1',
    kind: 'notice',
    title: 'First',
    routeHash: '#/notice/1',
  });
  const step2 = pushRecentlyViewed(step1, {
    id: 'course:2',
    kind: 'course',
    title: 'Second',
    routeHash: '#/courses/2',
  });
  const step3 = pushRecentlyViewed(step2, {
    id: 'notice:1',
    kind: 'notice',
    title: 'First Updated',
    routeHash: '#/notice/1',
  });
  assert.equal(step3.length, 2);
  assert.equal(step3[0].id, 'notice:1');
  assert.equal(step3[0].title, 'First Updated');
  assert.equal(step3[1].id, 'course:2');
});

