import { formatBytes, inferFileType } from './hubLogic';
import type { ResourceFileType } from '../types';

export interface DriveUploadResult {
  fileId: string;
  fileName: string;
  mimeType: string;
  fileType: ResourceFileType;
  sizeBytes: number;
  sizeLabel: string;
  viewUrl: string;
  downloadUrl: string;
}

export function buildDriveViewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
}

export function buildDriveDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

export function buildDriveThumbnailUrl(fileId: string, width = 1000): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
}

/**
 * Extracts a Google Drive file ID from common share/view/download URL formats.
 */
export function extractDriveFileId(url: string): string | null {
  if (!url) return null;
  const matchFile = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchFile?.[1]) return matchFile[1];
  const matchId = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchId?.[1] && url.includes('drive.google.com')) return matchId[1];
  return null;
}

export interface DriveStorageQuotaInfo {
  email: string;
  displayName: string;
  limitBytes: number;
  usageBytes: number;
  usageInDriveBytes: number;
  usageInTrashBytes: number;
}

/**
 * Fetches real Google Drive storage quota metrics for the authorized OAuth access token.
 */
export async function fetchDriveStorageQuota(accessToken: string): Promise<DriveStorageQuotaInfo> {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) throw new Error('DRIVE_AUTH_EXPIRED');
  if (!res.ok) throw new Error(`Could not fetch Drive storage quota (${res.status}).`);
  const data = (await res.json()) as {
    user?: { emailAddress?: string; displayName?: string };
    storageQuota?: {
      limit?: string;
      usage?: string;
      usageInDrive?: string;
      usageInDriveTrash?: string;
    };
  };
  return {
    email: data.user?.emailAddress || '',
    displayName: data.user?.displayName || data.user?.emailAddress || 'Google Drive',
    limitBytes: Number(data.storageQuota?.limit || 15 * 1024 * 1024 * 1024),
    usageBytes: Number(data.storageQuota?.usage || 0),
    usageInDriveBytes: Number(data.storageQuota?.usageInDrive || 0),
    usageInTrashBytes: Number(data.storageQuota?.usageInDriveTrash || 0),
  };
}

/**
 * Finds or creates a dedicated folder inside the signed-in user's Google Drive.
 */
export async function ensureDriveFolder(
  accessToken: string,
  folderName = 'DIU Course Hub Uploads'
): Promise<{ id: string; name: string }> {
  const safeName = folderName.trim().replace(/'/g, "\\'") || 'DIU Course Hub Uploads';
  const query = encodeURIComponent(
    `mimeType='application/vnd.google-apps.folder' and name='${safeName}' and trashed=false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (searchRes.status === 401) {
    throw new Error('DRIVE_AUTH_EXPIRED');
  }
  if (!searchRes.ok) {
    throw new Error(`Could not search Google Drive folders (${searchRes.status}).`);
  }
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0];
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName.trim() || 'DIU Course Hub Uploads',
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (createRes.status === 401) {
    throw new Error('DRIVE_AUTH_EXPIRED');
  }
  if (!createRes.ok) {
    throw new Error(`Could not create Google Drive folder (${createRes.status}).`);
  }
  return (await createRes.json()) as { id: string; name: string };
}

/**
 * Sets anyone-with-link reader permission on a Drive file so students can
 * view and download directly from the website without logging in.
 */
async function makeDriveFilePublicReadable(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
  if (!res.ok) {
    // Non-fatal: workspace policies sometimes restrict public link creation
    console.warn('Could not set public link permission on Drive file:', res.status);
  }
}

/**
 * Uploads any large file directly to Google Drive using Resumable Upload API
 * with live upload progress updates (0..100).
 */
export async function uploadFileToDrive(
  accessToken: string,
  file: File,
  options?: {
    folderId?: string;
    folderName?: string;
    onProgress?: (percent: number) => void;
  }
): Promise<DriveUploadResult> {
  let targetFolderId = options?.folderId;
  if (!targetFolderId) {
    const folder = await ensureDriveFolder(accessToken, options?.folderName || 'DIU Course Hub Uploads');
    targetFolderId = folder.id;
  }

  const mimeType = file.type || 'application/octet-stream';
  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType,
  };
  if (targetFolderId) {
    metadata.parents = [targetFolderId];
  }

  // Step 1: Initiate resumable upload session
  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify(metadata),
    }
  );

  if (initRes.status === 401) {
    throw new Error('DRIVE_AUTH_EXPIRED');
  }
  if (!initRes.ok) {
    throw new Error(`Google Drive upload start failed (${initRes.status}).`);
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('Google Drive did not return an upload session URL.');
  }

  // Step 2: PUT file blob via XMLHttpRequest for live progress reporting
  const uploaded = await new Promise<{ id: string; name?: string; mimeType?: string; size?: string }>(
    (resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);
      xhr.setRequestHeader('Content-Type', mimeType);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && options?.onProgress) {
          options.onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as {
              id: string;
              name?: string;
              mimeType?: string;
              size?: string;
            };
            resolve(parsed);
          } catch {
            reject(new Error('Invalid response from Google Drive upload.'));
          }
        } else if (xhr.status === 401) {
          reject(new Error('DRIVE_AUTH_EXPIRED'));
        } else {
          reject(new Error(`Google Drive upload failed (${xhr.status}).`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading to Google Drive.'));
      xhr.send(file);
    }
  );

  // Step 3: Make viewable/downloadable by visitors with the link
  await makeDriveFilePublicReadable(accessToken, uploaded.id);
  if (options?.onProgress) options.onProgress(100);

  const inferred = inferFileType(file.name);
  return {
    fileId: uploaded.id,
    fileName: uploaded.name || file.name,
    mimeType: uploaded.mimeType || mimeType,
    fileType: inferred === 'LINK' ? 'PDF' : inferred,
    sizeBytes: file.size,
    sizeLabel: formatBytes(file.size),
    viewUrl: buildDriveViewUrl(uploaded.id),
    downloadUrl: buildDriveDownloadUrl(uploaded.id),
  };
}

/**
 * Deletes a file from the signed-in user's Google Drive.
 * Call ONLY after explicit user confirmation dialog.
 */
export async function deleteFileFromDrive(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) {
    throw new Error('DRIVE_AUTH_EXPIRED');
  }
  if (!res.ok && res.status !== 404) {
    throw new Error(`Could not delete Google Drive file (${res.status}).`);
  }
}

/**
 * Optional public upload bridge: uploads a student's file via the Admin's own
 * deployed Google Apps Script Web App URL directly into the Admin's Drive folder.
 */
export async function uploadStudentFileViaBridge(
  endpointUrl: string,
  file: File,
  meta: { studentName: string; studentId?: string }
): Promise<DriveUploadResult> {
  const safeEndpoint = endpointUrl.trim();
  if (!safeEndpoint.startsWith('https://')) {
    throw new Error('Upload endpoint must use HTTPS.');
  }

  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = typeof reader.result === 'string' ? reader.result : '';
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error('Could not read file for upload.'));
    reader.readAsDataURL(file);
  });

  let res: Response;
  try {
    res = await fetch(safeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataBase64: base64,
        studentName: meta.studentName,
        studentId: meta.studentId || '',
      }),
    });
  } catch {
    throw new Error(
      'Upload bridge is unreachable right now. Without login, files up to 450 KB upload directly — for larger files (150 MB+), paste a share link or sign in with Google.'
    );
  }
  if (!res.ok) {
    throw new Error(
      res.status === 403 || res.status === 401
        ? 'Admin upload bridge denied access (403). Without login, files up to 450 KB upload directly — for larger files (150 MB+), paste a share link.'
        : `Upload bridge returned error ${res.status}. Without login, files up to 450 KB upload directly — paste a share link for larger files.`
    );
  }
  let data: {
    ok?: boolean;
    fileId?: string;
    viewUrl?: string;
    downloadUrl?: string;
    error?: string;
  };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    throw new Error(
      'Upload bridge returned an invalid response. Without login, files up to 450 KB upload directly — paste a share link for larger files.'
    );
  }
  if (!data.ok || !data.fileId) {
    throw new Error(
      data.error || 'Upload bridge could not save the file. Try a file under 450 KB or paste a share link.'
    );
  }
  const inferred = inferFileType(file.name);
  return {
    fileId: data.fileId,
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    fileType: inferred === 'LINK' ? 'PDF' : inferred,
    sizeBytes: file.size,
    sizeLabel: formatBytes(file.size),
    viewUrl: data.viewUrl || buildDriveViewUrl(data.fileId),
    downloadUrl: data.downloadUrl || buildDriveDownloadUrl(data.fileId),
  };
}

/**
 * Deletes a file via the Admin's optional Apps Script Web App bridge (for bridged Document Box files).
 */
export async function deleteFileViaBridge(
  endpointUrl: string,
  fileId: string
): Promise<void> {
  const safeEndpoint = endpointUrl.trim();
  if (!safeEndpoint.startsWith('https://')) {
    throw new Error('Upload endpoint must use HTTPS.');
  }
  let res: Response;
  try {
    res = await fetch(safeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'delete', fileId }),
    });
  } catch {
    throw new Error('Could not reach the Admin upload bridge to delete the remote file.');
  }
  if (!res.ok) {
    throw new Error(`Drive bridge delete returned ${res.status}.`);
  }
  let data: { ok?: boolean; error?: string };
  try {
    data = (await res.json()) as { ok?: boolean; error?: string };
  } catch {
    throw new Error('Drive bridge returned an invalid delete response.');
  }
  if (!data.ok) {
    throw new Error(data.error || 'Drive bridge could not delete file.');
  }
}

export interface BridgeCheckResult {
  ok: boolean;
  status: number;
  message: string;
}

/**
 * Tests the Admin's Google Apps Script Web App upload bridge URL.
 * Sends a lightweight POST { action: 'ping' } and diagnoses common deployment issues.
 */
export async function checkUploadBridge(endpointUrl: string): Promise<BridgeCheckResult> {
  const safeEndpoint = endpointUrl.trim();
  if (!safeEndpoint) {
    return {
      ok: false,
      status: 0,
      message: 'No bridge URL entered yet. Paste your deployed Apps Script Web App URL first.',
    };
  }
  if (!safeEndpoint.startsWith('https://')) {
    return {
      ok: false,
      status: 0,
      message: 'Bridge URL must start with https://',
    };
  }

  let res: Response;
  try {
    res = await fetch(safeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping' }),
    });
  } catch {
    return {
      ok: false,
      status: 0,
      message:
        'Could not reach the bridge (CORS/network error). Check that the Web App is deployed with "Who has access: Anyone" and uses the latest /exec URL.',
    };
  }

  const text = await res.text();
  if (
    /Script function not found:\s*doPost/i.test(text) ||
    text.includes('找不到以下指令碼函式：doPost')
  ) {
    return {
      ok: false,
      status: res.status,
      message:
        'Bridge URL is live, but missing the doPost() function. Paste the setup script below, save it, then Deploy → Manage deployments → Edit → New version → Deploy.',
    };
  }

  if (res.status === 403 || res.status === 401) {
    return {
      ok: false,
      status: res.status,
      message:
        'Access denied (HTTP ' +
        res.status +
        '). Set "Who has access" to "Anyone" in Apps Script and deploy a New version.',
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      message: `Bridge returned HTTP ${res.status}. Verify the Web App deployment and URL.`,
    };
  }

  try {
    const data = JSON.parse(text) as { ok?: boolean; service?: string; error?: string };
    if (data.ok) {
      return {
        ok: true,
        status: res.status,
        message: `Bridge is working!${data.service ? ` (${data.service})` : ''} No-login large uploads are ready.`,
      };
    }
    if (data.error && /base64|between 1 byte/i.test(data.error)) {
      // Older version of the script responded with JSON (it works, just lacks ping handling)
      return {
        ok: true,
        status: res.status,
        message:
          'Bridge is reachable and doPost() is active! (Update the script with the latest template if you want a clean ping check.)',
      };
    }
    return {
      ok: false,
      status: res.status,
      message: data.error || 'Bridge responded, but reported an error.',
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      message:
        'Bridge returned HTML instead of JSON. Make sure the script contains doPost(e), is saved, and is deployed as a Web App with access set to Anyone.',
    };
  }
}

/** Ready-to-paste Google Apps Script so the Admin can accept large student/projector uploads (and optional deletes) into their own Drive. */
export const APPS_SCRIPT_BRIDGE_TEMPLATE = `// Paste into https://script.google.com -> New Project -> Save
// Deploy -> New deployment -> Web App (Execute as: Me | Who has access: Anyone)
// When updating an existing script: Deploy -> Manage deployments -> Edit -> New version -> Deploy
const FOLDER_NAME = 'Agricultural Science 251 Uploads';
const MAX_BYTES = 25 * 1024 * 1024; // 25 MB limit per upload

function doGet() {
  return json({ ok: true, service: 'AG251 Drive Bridge' });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'ping') {
      return json({ ok: true, service: 'AG251 Drive Bridge' });
    }
    if (body.action === 'delete' && body.fileId) {
      const f = DriveApp.getFileById(body.fileId);
      f.setTrashed(true);
      return json({ ok: true, deleted: true });
    }
    const bytes = Utilities.base64Decode(body.dataBase64 || '');
    if (!bytes.length || bytes.length > MAX_BYTES) {
      return json({ ok: false, error: 'File must be between 1 byte and 25 MB.' });
    }
    const folders = DriveApp.getFoldersByName(FOLDER_NAME);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(FOLDER_NAME);
    const prefix = [body.studentName, body.studentId].filter(Boolean).join('_').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeName = (prefix ? prefix + '__' : '') + (body.fileName || 'upload.bin');
    const blob = Utilities.newBlob(bytes, body.mimeType || 'application/octet-stream', safeName);
    const file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const id = file.getId();
    return json({
      ok: true,
      fileId: id,
      viewUrl: 'https://drive.google.com/file/d/' + id + '/view',
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + id
    });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export function dataUrlToFile(dataUrl: string, fileName: string, mimeType?: string): File {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : '';
  const body = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const detectedMime =
    mimeType ||
    header.match(/^data:([^;]+)/i)?.[1] ||
    'application/octet-stream';
  const isBase64 = /;base64/i.test(header);
  const raw = isBase64 ? atob(body) : decodeURIComponent(body);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return new File([bytes], fileName || 'shared-file', { type: detectedMime });
}
