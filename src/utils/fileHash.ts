import type { HubItem, Notice, ResourceItem, StorageAccount } from '../types';
import { formatBytes, parseSizeToBytes } from './hubLogic';

/**
 * Computes a lowercase hex SHA-256 hash of a browser File using Web Crypto API.
 * Falls back cleanly to a metadata fingerprint only if subtle crypto is unavailable.
 */
export async function computeFileSha256(file: File): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof file.arrayBuffer === 'function') {
      const buffer = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      const bytes = new Uint8Array(digest);
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  return `meta-${file.name.toLowerCase()}-${file.size}-${file.lastModified}`;
}

export interface DuplicateMatch {
  source: 'resource' | 'hubItem' | 'notice';
  id: string;
  title: string;
  fileType: string;
  sizeLabel: string;
  url: string;
  downloadUrl?: string;
  driveFileId?: string;
  fileName?: string;
  mimeType?: string;
  storageProvider?: 'inline' | 'drive' | 'link';
  storageAccountId?: string;
  storageAccountEmail?: string;
  fileHash?: string;
  sizeBytes?: number;
}

/**
 * Searches active (non-deleted) resources, hub items, and notice attachments for an existing identical SHA-256 hash.
 */
export function findDuplicateFileByHash(
  fileHash: string | undefined,
  resources: ResourceItem[],
  hubItems: HubItem[],
  notices: Notice[]
): DuplicateMatch | null {
  if (!fileHash || fileHash.length < 8) return null;

  for (const r of resources) {
    if (r.deleted) continue;
    if (r.fileHash && r.fileHash === fileHash) {
      return {
        source: 'resource',
        id: r.id,
        title: r.title,
        fileType: r.fileType,
        sizeLabel: r.sizeLabel,
        url: r.url,
        downloadUrl: r.downloadUrl,
        driveFileId: r.driveFileId,
        fileName: r.fileName,
        mimeType: r.mimeType,
        storageProvider: r.storageProvider,
        storageAccountId: r.storageAccountId,
        storageAccountEmail: r.storageAccountEmail,
        fileHash: r.fileHash,
        sizeBytes: r.sizeBytes,
      };
    }
  }

  for (const it of hubItems) {
    if (it.deleted) continue;
    if (it.fileHash && it.fileHash === fileHash) {
      return {
        source: 'hubItem',
        id: it.id,
        title: it.title,
        fileType: it.fileType,
        sizeLabel: it.sizeLabel,
        url: it.url,
        downloadUrl: it.downloadUrl,
        driveFileId: it.driveFileId,
        fileName: it.fileName,
        mimeType: it.mimeType,
        storageProvider: it.storageProvider,
        storageAccountId: it.storageAccountId,
        storageAccountEmail: it.storageAccountEmail,
        fileHash: it.fileHash,
        sizeBytes: it.sizeBytes,
      };
    }
  }

  for (const n of notices) {
    if (n.deleted) continue;
    for (const att of n.attachments || []) {
      if (att.fileHash && att.fileHash === fileHash) {
        return {
          source: 'notice',
          id: att.id,
          title: att.title,
          fileType: att.fileType,
          sizeLabel: att.sizeLabel,
          url: att.url,
          downloadUrl: att.downloadUrl,
          driveFileId: att.driveFileId,
          fileName: att.fileName,
          mimeType: att.mimeType,
          storageProvider: att.storageProvider,
          storageAccountId: att.storageAccountId,
          storageAccountEmail: att.storageAccountEmail,
          fileHash: att.fileHash,
          sizeBytes: att.sizeBytes,
        };
      }
    }
  }

  return null;
}

/**
 * Counts how many non-deleted records still reference a given Google Drive file ID.
 * Used before permanent deletion to avoid removing shared files still in use elsewhere.
 */
export function countActiveDriveReferences(
  driveFileId: string | undefined,
  resources: ResourceItem[],
  hubItems: HubItem[],
  notices: Notice[],
  exclude?: { type: 'resource' | 'hubItem' | 'notice'; id: string }
): number {
  if (!driveFileId) return 0;
  let count = 0;

  for (const r of resources) {
    if (r.deleted) continue;
    if (exclude?.type === 'resource' && r.id === exclude.id) continue;
    if (r.driveFileId === driveFileId) count += 1;
  }
  for (const it of hubItems) {
    if (it.deleted) continue;
    if (exclude?.type === 'hubItem' && it.id === exclude.id) continue;
    if (it.driveFileId === driveFileId) count += 1;
  }
  for (const n of notices) {
    if (n.deleted) continue;
    if (exclude?.type === 'notice' && n.id === exclude.id) continue;
    if ((n.attachments || []).some((a) => a.driveFileId === driveFileId)) {
      count += 1;
    }
  }
  return count;
}

export interface StorageCategoryStat {
  key: 'notices' | 'resources' | 'photos' | 'docbox' | 'notes_questions' | 'other';
  label: string;
  fileCount: number;
  bytes: number;
  downloads: number;
}

export interface StorageAnalytics {
  totalCapacityBytes: number;
  activeUsedBytes: number;
  trashUsedBytes: number;
  remainingBytes: number;
  usedPercent: number;
  activeFileCount: number;
  trashFileCount: number;
  duplicateRefCount: number;
  totalDownloads: number;
  nearLimit: boolean;
  criticalLimit: boolean;
  categories: StorageCategoryStat[];
  topDownloads: Array<{ id: string; title: string; category: string; fileType: string; downloads: number; sizeLabel: string }>;
  accountBreakdown: Array<{ accountId: string; email: string; fileCount: number; bytes: number }>;
}

function estimateBytes(item: {
  sizeBytes?: number;
  sizeLabel?: string;
  fileType?: string;
  url?: string;
  dataContent?: string;
  storageProvider?: string;
}): number {
  if (typeof item.sizeBytes === 'number' && Number.isFinite(item.sizeBytes) && item.sizeBytes > 0) {
    return item.sizeBytes;
  }
  if (item.fileType === 'LINK' && !item.dataContent && !item.storageProvider) {
    return 0;
  }
  const parsed = parseSizeToBytes(item.sizeLabel);
  if (parsed > 0) return parsed;
  if (item.dataContent) {
    return Math.round(item.dataContent.length * 0.75);
  }
  return 0;
}

/**
 * Computes exact storage analytics across notices, resources, and hub items while
 * deduplicating shared files by `driveFileId` or `fileHash` so storage is never double-counted.
 */
export function computeStorageAnalytics(params: {
  notices: Notice[];
  resources: ResourceItem[];
  hubItems: HubItem[];
  storageAccounts?: StorageAccount[];
  fallbackLimitMb?: number;
}): StorageAnalytics {
  const { notices, resources, hubItems, storageAccounts = [], fallbackLimitMb = 15360 } = params;

  const seenActiveKeys = new Set<string>();
  const seenTrashKeys = new Set<string>();
  let activeUsedBytes = 0;
  let trashUsedBytes = 0;
  let activeFileCount = 0;
  let trashFileCount = 0;
  let duplicateRefCount = 0;
  let totalDownloads = 0;

  const catMap = new Map<StorageCategoryStat['key'], StorageCategoryStat>([
    ['notices', { key: 'notices', label: 'Notice Attachments', fileCount: 0, bytes: 0, downloads: 0 }],
    ['resources', { key: 'resources', label: 'Academic Resources', fileCount: 0, bytes: 0, downloads: 0 }],
    ['photos', { key: 'photos', label: 'Event Photos', fileCount: 0, bytes: 0, downloads: 0 }],
    ['docbox', { key: 'docbox', label: 'Document Box', fileCount: 0, bytes: 0, downloads: 0 }],
    ['notes_questions', { key: 'notes_questions', label: 'Notes & Question Bank', fileCount: 0, bytes: 0, downloads: 0 }],
    ['other', { key: 'other', label: 'Other Uploads', fileCount: 0, bytes: 0, downloads: 0 }],
  ]);

  const topDownloads: StorageAnalytics['topDownloads'] = [];
  const acctUsage = new Map<string, { accountId: string; email: string; fileCount: number; bytes: number }>();

  const registerFile = (entry: {
    id: string;
    title: string;
    category: StorageCategoryStat['key'];
    fileType: string;
    sizeLabel: string;
    sizeBytes?: number;
    url?: string;
    driveFileId?: string;
    fileHash?: string;
    dataContent?: string;
    storageProvider?: string;
    storageAccountId?: string;
    storageAccountEmail?: string;
    downloadCount?: number;
    deleted?: boolean;
  }) => {
    const isRealFile =
      Boolean(entry.driveFileId) ||
      Boolean(entry.dataContent) ||
      (entry.fileType !== 'LINK' && parseSizeToBytes(entry.sizeLabel) > 0) ||
      (typeof entry.sizeBytes === 'number' && entry.sizeBytes > 0);
    const bytes = estimateBytes(entry);
    const downloads = Math.max(0, Math.round(entry.downloadCount || 0));

    if (!entry.deleted) {
      totalDownloads += downloads;
      if (downloads > 0) {
        topDownloads.push({
          id: entry.id,
          title: entry.title,
          category: catMap.get(entry.category)?.label || 'Other',
          fileType: entry.fileType,
          downloads,
          sizeLabel: entry.sizeLabel || formatBytes(bytes),
        });
      }
    }

    if (!isRealFile && bytes <= 0) return;

    const dedupeKey = entry.driveFileId
      ? `drv:${entry.driveFileId}`
      : entry.fileHash
        ? `sha:${entry.fileHash}`
        : `id:${entry.category}:${entry.id}`;

    const cat = catMap.get(entry.category)!;
    if (entry.deleted) {
      if (seenActiveKeys.has(dedupeKey) || seenTrashKeys.has(dedupeKey)) {
        duplicateRefCount += 1;
        return;
      }
      seenTrashKeys.add(dedupeKey);
      trashFileCount += 1;
      trashUsedBytes += bytes;
      return;
    }

    if (seenActiveKeys.has(dedupeKey)) {
      duplicateRefCount += 1;
      cat.downloads += downloads;
      return;
    }
    seenActiveKeys.add(dedupeKey);
    activeFileCount += 1;
    activeUsedBytes += bytes;
    cat.fileCount += 1;
    cat.bytes += bytes;
    cat.downloads += downloads;

    const acctId = entry.storageAccountId || (entry.storageAccountEmail ? entry.storageAccountEmail : 'default');
    const acctEmail = entry.storageAccountEmail || (entry.storageProvider === 'inline' ? 'Cloud Inline Storage' : 'Primary Google Drive');
    const prev = acctUsage.get(acctId) || { accountId: acctId, email: acctEmail, fileCount: 0, bytes: 0 };
    prev.fileCount += 1;
    prev.bytes += bytes;
    acctUsage.set(acctId, prev);
  };

  for (const r of resources) {
    registerFile({
      id: r.id,
      title: r.title,
      category: 'resources',
      fileType: r.fileType,
      sizeLabel: r.sizeLabel,
      sizeBytes: r.sizeBytes,
      url: r.url,
      driveFileId: r.driveFileId,
      fileHash: r.fileHash,
      dataContent: r.dataContent,
      storageProvider: r.storageProvider,
      storageAccountId: r.storageAccountId,
      storageAccountEmail: r.storageAccountEmail,
      downloadCount: r.downloadCount,
      deleted: r.deleted,
    });
  }

  for (const it of hubItems) {
    const category: StorageCategoryStat['key'] =
      it.kind === 'photo'
        ? 'photos'
        : it.kind === 'docbox'
          ? 'docbox'
          : it.kind === 'note' || it.kind === 'suggestion' || it.kind === 'question'
            ? 'notes_questions'
            : 'other';
    registerFile({
      id: it.id,
      title: it.title,
      category,
      fileType: it.fileType,
      sizeLabel: it.sizeLabel,
      sizeBytes: it.sizeBytes,
      url: it.url,
      driveFileId: it.driveFileId,
      fileHash: it.fileHash,
      dataContent: it.dataContent,
      storageProvider: it.storageProvider,
      storageAccountId: it.storageAccountId,
      storageAccountEmail: it.storageAccountEmail,
      downloadCount: it.downloadCount,
      deleted: it.deleted,
    });
  }

  for (const n of notices) {
    for (const att of n.attachments || []) {
      registerFile({
        id: att.id,
        title: att.title,
        category: 'notices',
        fileType: att.fileType,
        sizeLabel: att.sizeLabel,
        sizeBytes: att.sizeBytes,
        url: att.url,
        driveFileId: att.driveFileId,
        fileHash: att.fileHash,
        dataContent: att.dataContent,
        storageProvider: att.storageProvider,
        storageAccountId: att.storageAccountId,
        storageAccountEmail: att.storageAccountEmail,
        downloadCount: att.downloadCount,
        deleted: n.deleted,
      });
    }
  }

  const connectedQuotaTotal = storageAccounts
    .filter((a) => a.status !== 'disconnected' && a.quotaTotalBytes > 0)
    .reduce((sum, a) => sum + a.quotaTotalBytes, 0);

  const totalCapacityBytes =
    connectedQuotaTotal > 0 ? connectedQuotaTotal : Math.max(100, fallbackLimitMb) * 1024 * 1024;
  const totalCombinedUsed = activeUsedBytes + trashUsedBytes;
  const remainingBytes = Math.max(0, totalCapacityBytes - totalCombinedUsed);
  const usedPercent = Math.min(100, (totalCombinedUsed / totalCapacityBytes) * 100);

  topDownloads.sort((a, b) => b.downloads - a.downloads);

  return {
    totalCapacityBytes,
    activeUsedBytes,
    trashUsedBytes,
    remainingBytes,
    usedPercent,
    activeFileCount,
    trashFileCount,
    duplicateRefCount,
    totalDownloads,
    nearLimit: usedPercent >= 80 && usedPercent < 90,
    criticalLimit: usedPercent >= 90,
    categories: Array.from(catMap.values()),
    topDownloads: topDownloads.slice(0, 10),
    accountBreakdown: Array.from(acctUsage.values()).sort((a, b) => b.bytes - a.bytes),
  };
}

/** Formats storage stats for compact inline section badges (e.g. "12 files · 28.4 MB"). */
export function computeSectionFileStats(
  items: Array<{
    id: string;
    fileType: string;
    sizeLabel?: string;
    sizeBytes?: number;
    driveFileId?: string;
    fileHash?: string;
    dataContent?: string;
    deleted?: boolean;
  }>
): { count: number; bytes: number; label: string } {
  const seen = new Set<string>();
  let count = 0;
  let bytes = 0;

  for (const it of items) {
    if (it.deleted) continue;
    const key = it.driveFileId
      ? `drv:${it.driveFileId}`
      : it.fileHash
        ? `sha:${it.fileHash}`
        : `id:${it.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    count += 1;
    bytes += estimateBytes(it);
  }

  return {
    count,
    bytes,
    label: `${count} ${count === 1 ? 'file' : 'files'}${bytes > 0 ? ` · ${formatBytes(bytes)}` : ''}`,
  };
}
