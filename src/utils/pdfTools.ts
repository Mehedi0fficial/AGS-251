import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let pdfjsReadyPromise: Promise<typeof import('pdfjs-dist')> | null = null;

export async function getPdfJs() {
  if (!pdfjsReadyPromise) {
    pdfjsReadyPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      return mod;
    });
  }
  return pdfjsReadyPromise;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadBytes(bytes: Uint8Array, mimeType: string, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  downloadBlob(new Blob([copy], { type: mimeType }), filename);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function stripExt(name: string): string {
  return name.replace(/\.[^/.]+$/, '').trim() || 'document';
}

export function parsePageRanges(input: string, totalPages: number): number[] {
  const trimmed = input.trim();
  if (!trimmed) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const set = new Set<number>();
  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const match = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (match) {
      const start = Math.max(1, Number(match[1]));
      const end = Math.min(totalPages, Number(match[2]));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p += 1) {
        if (p >= 1 && p <= totalPages) set.add(p - 1);
      }
    } else if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p >= 1 && p <= totalPages) set.add(p - 1);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Canvas export failed.'));
        else resolve(blob);
      },
      mime,
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.readAsDataURL(blob);
  });
}

export interface ImageItemForPdf {
  id: string;
  file: File;
  previewUrl: string;
  rotation: number; // 0 | 90 | 180 | 270
}

export type PdfPageSizePreset = 'a4' | 'letter' | 'fit';
export type PdfOrientationPreset = 'auto' | 'portrait' | 'landscape';

export async function convertImagesToPdf(
  items: ImageItemForPdf[],
  options: {
    pageSize: PdfPageSizePreset;
    orientation: PdfOrientationPreset;
    marginPt: number;
    quality?: number;
  },
  onProgress?: (pct: number) => void
): Promise<Uint8Array> {
  if (!items.length) throw new Error('Add at least one image first.');
  const pdf = await PDFDocument.create();
  const q = options.quality ?? 0.9;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const img = await loadHtmlImage(item.previewUrl);
    const rot = ((item.rotation % 360) + 360) % 360;
    const swap = rot === 90 || rot === 270;
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const drawW = swap ? natH : natW;
    const drawH = swap ? natW : natH;

    const canvas = document.createElement('canvas');
    canvas.width = drawW;
    canvas.height = drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize canvas.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, drawW, drawH);
    ctx.translate(drawW / 2, drawH / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(img, -natW / 2, -natH / 2);

    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', q);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const embedded = await pdf.embedJpg(jpgBytes);

    let pageW = 595.28;
    let pageH = 841.89;
    if (options.pageSize === 'letter') {
      pageW = 612;
      pageH = 792;
    } else if (options.pageSize === 'fit') {
      const m = options.marginPt;
      const page = pdf.addPage([drawW * 0.75 + m * 2, drawH * 0.75 + m * 2]);
      page.drawImage(embedded, {
        x: m,
        y: m,
        width: drawW * 0.75,
        height: drawH * 0.75,
      });
      onProgress?.(Math.round(((i + 1) / items.length) * 100));
      continue;
    }

    const isLandscape =
      options.orientation === 'landscape'
        ? true
        : options.orientation === 'portrait'
          ? false
          : drawW > drawH;
    const finalW = isLandscape ? Math.max(pageW, pageH) : Math.min(pageW, pageH);
    const finalH = isLandscape ? Math.min(pageW, pageH) : Math.max(pageW, pageH);
    const margin = Math.max(0, Math.min(options.marginPt, Math.min(finalW, finalH) * 0.25));
    const availW = finalW - margin * 2;
    const availH = finalH - margin * 2;
    const scale = Math.min(availW / drawW, availH / drawH);
    const w = drawW * scale;
    const h = drawH * scale;

    const page = pdf.addPage([finalW, finalH]);
    page.drawImage(embedded, {
      x: (finalW - w) / 2,
      y: (finalH - h) / 2,
      width: w,
      height: h,
    });
    onProgress?.(Math.round(((i + 1) / items.length) * 100));
  }

  return pdf.save();
}

export interface PdfSourceFile {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

export interface OrganizedPageItem {
  id: string;
  sourceId: string;
  sourceName: string;
  pageIndex: number; // 0-based
  rotation: number; // additional degrees 0/90/180/270
  thumbUrl: string;
  selected: boolean;
}

export async function loadPdfSourceWithThumbs(
  file: File,
  sourceId: string,
  maxThumbWidth = 220
): Promise<{ source: PdfSourceFile; pages: OrganizedPageItem[] }> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const pageCount = doc.numPages;
  const pages: OrganizedPageItem[] = [];

  for (let p = 1; p <= pageCount; p += 1) {
    const page = await doc.getPage(p);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = Math.min(1.5, maxThumbWidth / Math.max(1, baseVp.width));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    let thumbUrl = '';
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      thumbUrl = canvas.toDataURL('image/jpeg', 0.72);
    }
    pages.push({
      id: `${sourceId}-p${p}-${Math.random().toString(36).slice(2, 6)}`,
      sourceId,
      sourceName: file.name,
      pageIndex: p - 1,
      rotation: 0,
      thumbUrl,
      selected: false,
    });
  }

  return {
    source: { id: sourceId, name: file.name, bytes, pageCount },
    pages,
  };
}

export async function buildPdfFromOrganizedPages(
  sources: PdfSourceFile[],
  pages: OrganizedPageItem[]
): Promise<Uint8Array> {
  if (!pages.length) throw new Error('No pages to export.');
  const out = await PDFDocument.create();
  const loaded = new Map<string, PDFDocument>();

  for (const s of sources) {
    loaded.set(s.id, await PDFDocument.load(s.bytes));
  }

  for (const item of pages) {
    const srcDoc = loaded.get(item.sourceId);
    if (!srcDoc) continue;
    const [copied] = await out.copyPages(srcDoc, [item.pageIndex]);
    const currentRot = copied.getRotation().angle;
    if (item.rotation) {
      copied.setRotation(degrees((currentRot + item.rotation) % 360));
    }
    out.addPage(copied);
  }

  return out.save();
}

export async function convertCanvasToA4Pdf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const img = await pdf.embedJpg(bytes);
  const page = pdf.addPage([595.28, 841.89]);
  page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  return pdf.save();
}

export async function convertPdfToPptx(
  file: File,
  options: { scale: number; pageRange?: string },
  onProgress?: (pct: number, label?: string) => void
): Promise<{ blob: Blob; slideCount: number }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const pageIndices = parsePageRanges(options.pageRange || '', doc.numPages);
  if (!pageIndices.length) {
    throw new Error(`No valid pages found in range (document has ${doc.numPages} pages).`);
  }

  const pptx = new PptxGenJS();
  const firstPage = await doc.getPage(pageIndices[0] + 1);
  const firstVp = firstPage.getViewport({ scale: 1 });
  const widthIn = firstVp.width / 72;
  const heightIn = firstVp.height / 72;
  const layoutName = 'PDF_MATCH';
  pptx.defineLayout({ name: layoutName, width: widthIn, height: heightIn });
  pptx.layout = layoutName;

  for (let i = 0; i < pageIndices.length; i += 1) {
    const pIdx = pageIndices[i];
    onProgress?.(
      Math.round((i / pageIndices.length) * 90),
      `Rendering page ${pIdx + 1} of ${doc.numPages}…`
    );
    const page = await doc.getPage(pIdx + 1);
    const vp = page.getViewport({ scale: options.scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
    const dataUrl = await blobToDataUrl(blob);
    const slide = pptx.addSlide();
    slide.addImage({
      data: dataUrl,
      x: 0,
      y: 0,
      w: widthIn,
      h: heightIn,
    });
  }

  onProgress?.(95, 'Packing PPTX slides…');
  const out = (await pptx.write({ outputType: 'blob' })) as Blob;
  onProgress?.(100, 'Done!');
  return { blob: out, slideCount: pageIndices.length };
}

function getElementsByLocal(parent: Element | Document, localName: string): Element[] {
  const out: Element[] = [];
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    if (all[i].localName === localName) out.push(all[i]);
  }
  return out;
}

function findDirectChild(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.children.length; i += 1) {
    if (parent.children[i].localName === localName) return parent.children[i];
  }
  return null;
}

function parseHexColor(val: string | null | undefined, fallback = '#1f2937'): string {
  if (!val) return fallback;
  const clean = val.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean}`;
  return fallback;
}

function resolveRelTarget(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (baseDir + '/' + target).split('/').filter(Boolean);
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

export async function convertPptxToPdf(
  file: File,
  onProgress?: (pct: number, label?: string) => void
): Promise<{ bytes: Uint8Array; slideCount: number }> {
  onProgress?.(5, 'Reading PPTX archive…');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();

  // Default 16:9 widescreen slide size in EMUs (914400 EMU = 1 inch)
  let slideW = 12192000;
  let slideH = 6858000;
  const presXmlText = await zip.file('ppt/presentation.xml')?.async('string');
  if (presXmlText) {
    const presDoc = parser.parseFromString(presXmlText, 'application/xml');
    const sldSz = getElementsByLocal(presDoc, 'sldSz')[0];
    if (sldSz) {
      const cx = Number(sldSz.getAttribute('cx'));
      const cy = Number(sldSz.getAttribute('cy'));
      if (cx > 0 && cy > 0) {
        slideW = cx;
        slideH = cy;
      }
    }
  }

  // Order slides using presentation.xml + rels, or fallback to natural slide filename order
  let slidePaths: string[] = [];
  const presRelsText = await zip.file('ppt/_rels/presentation.xml.rels')?.async('string');
  if (presXmlText && presRelsText) {
    const presDoc = parser.parseFromString(presXmlText, 'application/xml');
    const relsDoc = parser.parseFromString(presRelsText, 'application/xml');
    const relMap = new Map<string, string>();
    for (const rel of getElementsByLocal(relsDoc, 'Relationship')) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) relMap.set(id, resolveRelTarget('ppt', target));
    }
    for (const sldId of getElementsByLocal(presDoc, 'sldId')) {
      const rId = sldId.getAttribute('r:id') || sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      if (rId && relMap.has(rId)) {
        const p = relMap.get(rId)!;
        if (zip.file(p)) slidePaths.push(p);
      }
    }
  }
  if (!slidePaths.length) {
    slidePaths = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/\d+/)?.[0] || 0);
        const nb = Number(b.match(/\d+/)?.[0] || 0);
        return na - nb;
      });
  }
  if (!slidePaths.length) {
    throw new Error('No slides found inside this .pptx file.');
  }

  const canvasW = 1280;
  const canvasH = Math.max(480, Math.round((canvasW * slideH) / slideW));
  const pdf = await PDFDocument.create();
  const ptW = (slideW / 914400) * 72;
  const ptH = (slideH / 914400) * 72;

  const mimeForExt = (path: string) => {
    const ext = path.split('.').pop()?.toLowerCase() || '';
    if (ext === 'png') return 'image/png';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'webp') return 'image/webp';
    return 'image/jpeg';
  };

  for (let i = 0; i < slidePaths.length; i += 1) {
    const slidePath = slidePaths[i];
    onProgress?.(
      10 + Math.round((i / slidePaths.length) * 85),
      `Converting slide ${i + 1} of ${slidePaths.length}…`
    );

    const xmlText = await zip.file(slidePath)?.async('string');
    if (!xmlText) continue;
    const sDoc = parser.parseFromString(xmlText, 'application/xml');

    // Parse slide relationships for embedded images
    const relPath = slidePath.replace(/^ppt\/slides\/([^/]+)$/, 'ppt/slides/_rels/$1.rels');
    const relsMap = new Map<string, string>();
    const relsText = await zip.file(relPath)?.async('string');
    if (relsText) {
      const rDoc = parser.parseFromString(relsText, 'application/xml');
      for (const rel of getElementsByLocal(rDoc, 'Relationship')) {
        const id = rel.getAttribute('Id');
        const target = rel.getAttribute('Target');
        if (id && target) {
          relsMap.set(id, resolveRelTarget('ppt/slides', target));
        }
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // Background color (solidFill inside p:bg)
    ctx.fillStyle = '#ffffff';
    const bgEl = getElementsByLocal(sDoc, 'bg')[0];
    if (bgEl) {
      const srgb = getElementsByLocal(bgEl, 'srgbClr')[0];
      if (srgb?.getAttribute('val')) {
        ctx.fillStyle = parseHexColor(srgb.getAttribute('val'), '#ffffff');
      }
    }
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Draw background image if present in bgPr
    if (bgEl) {
      const bgBlip = getElementsByLocal(bgEl, 'blip')[0];
      const rId =
        bgBlip?.getAttribute('r:embed') ||
        bgBlip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
      if (rId && relsMap.has(rId)) {
        const mediaPath = relsMap.get(rId)!;
        const mFile = zip.file(mediaPath);
        if (mFile) {
          try {
            const b64 = await mFile.async('base64');
            const img = await loadHtmlImage(`data:${mimeForExt(mediaPath)};base64,${b64}`);
            ctx.drawImage(img, 0, 0, canvasW, canvasH);
          } catch {
            // Skip unreadable bg media
          }
        }
      }
    }

    const spTree = getElementsByLocal(sDoc, 'spTree')[0];
    const children = spTree ? Array.from(spTree.children) : [];

    for (const el of children) {
      if (el.localName === 'pic') {
        const blip = getElementsByLocal(el, 'blip')[0];
        const rId =
          blip?.getAttribute('r:embed') ||
          blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
        const xfrm = getElementsByLocal(el, 'xfrm')[0];
        const off = xfrm ? findDirectChild(xfrm, 'off') : null;
        const ext = xfrm ? findDirectChild(xfrm, 'ext') : null;
        if (!rId || !relsMap.has(rId) || !off || !ext) continue;

        const mediaPath = relsMap.get(rId)!;
        const mFile = zip.file(mediaPath);
        if (!mFile) continue;

        const x = (Number(off.getAttribute('x') || 0) / slideW) * canvasW;
        const y = (Number(off.getAttribute('y') || 0) / slideH) * canvasH;
        const w = (Number(ext.getAttribute('cx') || 0) / slideW) * canvasW;
        const h = (Number(ext.getAttribute('cy') || 0) / slideH) * canvasH;
        if (w <= 1 || h <= 1) continue;

        try {
          const b64 = await mFile.async('base64');
          const img = await loadHtmlImage(`data:${mimeForExt(mediaPath)};base64,${b64}`);
          ctx.drawImage(img, x, y, w, h);
        } catch {
          // Skip unsupported image formats like EMF/WMF gracefully
        }
      } else if (el.localName === 'sp') {
        const spPr = findDirectChild(el, 'spPr');
        const xfrm = spPr ? findDirectChild(spPr, 'xfrm') : null;
        const off = xfrm ? findDirectChild(xfrm, 'off') : null;
        const ext = xfrm ? findDirectChild(xfrm, 'ext') : null;
        if (!off || !ext) continue;

        const x = (Number(off.getAttribute('x') || 0) / slideW) * canvasW;
        const y = (Number(off.getAttribute('y') || 0) / slideH) * canvasH;
        const w = (Number(ext.getAttribute('cx') || 0) / slideW) * canvasW;
        const h = (Number(ext.getAttribute('cy') || 0) / slideH) * canvasH;

        // Solid shape fill
        const solidFill = spPr ? findDirectChild(spPr, 'solidFill') : null;
        if (solidFill) {
          const clr = findDirectChild(solidFill, 'srgbClr')?.getAttribute('val');
          if (clr) {
            ctx.fillStyle = parseHexColor(clr, '#e2e8f0');
            ctx.fillRect(x, y, w, h);
          }
        }

        // Shape text body
        const txBody = findDirectChild(el, 'txBody');
        if (!txBody) continue;
        const paras = getElementsByLocal(txBody, 'p');
        let cursorY = y + 10;
        const padX = 12;
        const maxTextW = Math.max(40, w - padX * 2);

        const phType = getElementsByLocal(el, 'ph')[0]?.getAttribute('type') || '';
        const defaultSzPt = phType === 'title' || phType === 'ctrTitle' ? 32 : phType === 'subTitle' ? 20 : 16;

        for (const p of paras) {
          const runs = getElementsByLocal(p, 'r');
          const pText = runs.map((r) => getElementsByLocal(r, 't').map((t) => t.textContent || '').join('')).join('');
          if (!pText.trim()) {
            cursorY += Math.round(defaultSzPt * 0.8);
            continue;
          }

          const firstRPr = runs.length ? findDirectChild(runs[0], 'rPr') : null;
          const szAttr = firstRPr?.getAttribute('sz');
          const fontPt = szAttr ? Math.max(9, Math.min(64, Number(szAttr) / 100)) : defaultSzPt;
          const fontPx = Math.round((fontPt / 72) * (canvasW / (slideW / 914400)));
          const isBold = firstRPr?.getAttribute('b') === '1' || phType === 'title' || phType === 'ctrTitle';
          const clrEl = firstRPr ? getElementsByLocal(firstRPr, 'srgbClr')[0] : null;
          const colorHex = clrEl?.getAttribute('val')
            ? parseHexColor(clrEl.getAttribute('val'), '#111827')
            : '#111827';

          const pPr = findDirectChild(p, 'pPr');
          const algn = pPr?.getAttribute('algn') || (phType === 'ctrTitle' ? 'ctr' : 'l');
          ctx.font = `${isBold ? '700' : '400'} ${Math.max(12, fontPx)}px Inter, "Noto Sans Bengali", Arial, sans-serif`;
          ctx.fillStyle = colorHex;
          ctx.textBaseline = 'top';

          const lines = wrapCanvasText(ctx, pText, maxTextW);
          const lineH = Math.max(16, Math.round(fontPx * 1.32));

          for (const line of lines) {
            if (cursorY + lineH > y + h + 24) break;
            if (algn === 'ctr') {
              ctx.textAlign = 'center';
              ctx.fillText(line, x + w / 2, cursorY, maxTextW);
            } else if (algn === 'r') {
              ctx.textAlign = 'right';
              ctx.fillText(line, x + w - padX, cursorY, maxTextW);
            } else {
              ctx.textAlign = 'left';
              ctx.fillText(line, x + padX, cursorY, maxTextW);
            }
            cursorY += lineH;
          }
          cursorY += Math.round(lineH * 0.22);
        }
      }
    }

    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const embedded = await pdf.embedJpg(jpgBytes);
    const page = pdf.addPage([ptW, ptH]);
    page.drawImage(embedded, { x: 0, y: 0, width: ptW, height: ptH });
  }

  onProgress?.(100, 'Done!');
  return { bytes: await pdf.save(), slideCount: slidePaths.length };
}

export interface SizeReduceResult {
  blob: Blob;
  outputName: string;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
  hitTarget: boolean;
  note: string;
}

async function hasAlphaPixels(ctx: CanvasRenderingContext2D, w: number, h: number): Promise<boolean> {
  const stepX = Math.max(1, Math.floor(w / 40));
  const stepY = Math.max(1, Math.floor(h / 40));
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y += stepY) {
    for (let x = 0; x < w; x += stepX) {
      if (data[(y * w + x) * 4 + 3] < 250) return true;
    }
  }
  return false;
}

async function compressPdfToTarget(
  file: File,
  targetBytes: number,
  onProgress?: (pct: number, label?: string) => void
): Promise<SizeReduceResult> {
  const origBytes = new Uint8Array(await file.arrayBuffer());
  const originalBytes = origBytes.byteLength;
  if (originalBytes <= targetBytes) {
    return {
      blob: new Blob([origBytes], { type: 'application/pdf' }),
      outputName: `${stripExt(file.name)}-reduced.pdf`,
      mimeType: 'application/pdf',
      originalBytes,
      compressedBytes: originalBytes,
      hitTarget: true,
      note: 'This PDF is already smaller than your target size.',
    };
  }

  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({ data: origBytes.slice() }).promise;
  const attempts: Array<{ scale: number; quality: number }> = [
    { scale: 1.5, quality: 0.78 },
    { scale: 1.25, quality: 0.65 },
    { scale: 1.1, quality: 0.55 },
    { scale: 0.95, quality: 0.45 },
    { scale: 0.8, quality: 0.36 },
    { scale: 0.65, quality: 0.28 },
    { scale: 0.5, quality: 0.22 },
  ];

  let bestBytes: Uint8Array = origBytes;
  for (let a = 0; a < attempts.length; a += 1) {
    const { scale, quality } = attempts[a];
    onProgress?.(
      Math.round((a / attempts.length) * 90),
      `Optimizing pass ${a + 1}/${attempts.length} (quality ${Math.round(quality * 100)}%)…`
    );
    const out = await PDFDocument.create();
    for (let p = 1; p <= doc.numPages; p += 1) {
      const page = await doc.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
      const embedded = await out.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
      const newPage = out.addPage([baseVp.width, baseVp.height]);
      newPage.drawImage(embedded, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
    }
    const candidate = await out.save({ useObjectStreams: true });
    if (candidate.byteLength < bestBytes.byteLength) {
      bestBytes = candidate;
    }
    if (candidate.byteLength <= targetBytes) {
      onProgress?.(100, 'Target reached!');
      return {
        blob: new Blob([new Uint8Array(candidate)], { type: 'application/pdf' }),
        outputName: `${stripExt(file.name)}-reduced.pdf`,
        mimeType: 'application/pdf',
        originalBytes,
        compressedBytes: candidate.byteLength,
        hitTarget: true,
        note: `Compressed on pass ${a + 1} to fit under ${formatFileSize(targetBytes)}.`,
      };
    }
  }

  onProgress?.(100, 'Best size reached');
  return {
    blob: new Blob([new Uint8Array(bestBytes)], { type: 'application/pdf' }),
    outputName: `${stripExt(file.name)}-reduced.pdf`,
    mimeType: 'application/pdf',
    originalBytes,
    compressedBytes: bestBytes.byteLength,
    hitTarget: bestBytes.byteLength <= targetBytes,
    note:
      bestBytes.byteLength <= targetBytes
        ? 'Target achieved.'
        : 'Reached maximum safe compression without making text unreadable.',
  };
}

async function compressOfficeZipToTarget(
  file: File,
  kind: 'pptx' | 'docx',
  targetBytes: number,
  onProgress?: (pct: number, label?: string) => void
): Promise<SizeReduceResult> {
  const originalBuffer = await file.arrayBuffer();
  const originalBytes = originalBuffer.byteLength;
  const mimeType =
    kind === 'pptx'
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const outputName = `${stripExt(file.name)}-reduced.${kind}`;

  if (originalBytes <= targetBytes) {
    return {
      blob: new Blob([originalBuffer], { type: mimeType }),
      outputName,
      mimeType,
      originalBytes,
      compressedBytes: originalBytes,
      hitTarget: true,
      note: `This ${kind.toUpperCase()} is already smaller than your target size.`,
    };
  }

  const mediaPrefix = kind === 'pptx' ? 'ppt/media/' : 'word/media/';
  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1600, quality: 0.78 },
    { maxDim: 1280, quality: 0.65 },
    { maxDim: 1024, quality: 0.55 },
    { maxDim: 800, quality: 0.42 },
    { maxDim: 640, quality: 0.3 },
  ];

  // Read original images once so every pass works from clean originals
  const baseZip = await JSZip.loadAsync(originalBuffer);
  const mediaKeys = Object.keys(baseZip.files).filter(
    (k) => k.startsWith(mediaPrefix) && /\.(jpe?g|png|webp)$/i.test(k) && !baseZip.files[k].dir
  );

  if (!mediaKeys.length) {
    const repacked = await baseZip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });
    return {
      blob: repacked,
      outputName,
      mimeType,
      originalBytes,
      compressedBytes: repacked.size,
      hitTarget: repacked.size <= targetBytes,
      note: `No compressible photos found inside this ${kind.toUpperCase()} (mostly text/shapes), so maximum ZIP compression was applied.`,
    };
  }

  let bestBlob: Blob = new Blob([originalBuffer], { type: mimeType });

  for (let a = 0; a < attempts.length; a += 1) {
    const { maxDim, quality } = attempts[a];
    onProgress?.(
      Math.round((a / attempts.length) * 90),
      `Compressing embedded images (pass ${a + 1}/${attempts.length})…`
    );

    const workZip = await JSZip.loadAsync(originalBuffer);
    const renameMap = new Map<string, string>(); // old filename -> new filename

    for (const key of mediaKeys) {
      const f = workZip.file(key);
      if (!f) continue;
      const ext = key.split('.').pop()?.toLowerCase() || '';
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      const origMediaBytes = await f.async('uint8array');
      if (origMediaBytes.byteLength < 12 * 1024) continue; // skip tiny icons

      try {
        const b64 = await f.async('base64');
        const img = await loadHtmlImage(`data:${mime};base64,${b64}`);
        const nw = img.naturalWidth || img.width;
        const nh = img.naturalHeight || img.height;
        const ratio = Math.min(1, maxDim / Math.max(nw, nh));
        const tw = Math.max(1, Math.round(nw * ratio));
        const th = Math.max(1, Math.round(nh * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        const isPng = ext === 'png';
        ctx.drawImage(img, 0, 0, tw, th);
        const keepPng = isPng && (await hasAlphaPixels(ctx, tw, th));

        if (keepPng) {
          const resizedPng = await canvasToBlob(canvas, 'image/png');
          if (resizedPng.size < origMediaBytes.byteLength) {
            workZip.file(key, await resizedPng.arrayBuffer());
          }
        } else {
          // Draw on white background and export crisp JPEG
          const jpgCanvas = document.createElement('canvas');
          jpgCanvas.width = tw;
          jpgCanvas.height = th;
          const jCtx = jpgCanvas.getContext('2d');
          if (!jCtx) continue;
          jCtx.fillStyle = '#ffffff';
          jCtx.fillRect(0, 0, tw, th);
          jCtx.drawImage(img, 0, 0, tw, th);
          const jpgBlob = await canvasToBlob(jpgCanvas, 'image/jpeg', quality);
          if (jpgBlob.size < origMediaBytes.byteLength) {
            if (isPng || ext === 'webp') {
              const newKey = key.replace(/\.(png|webp)$/i, '.jpeg');
              workZip.remove(key);
              workZip.file(newKey, await jpgBlob.arrayBuffer());
              renameMap.set(key.split('/').pop()!, newKey.split('/').pop()!);
            } else {
              workZip.file(key, await jpgBlob.arrayBuffer());
            }
          }
        }
      } catch {
        // Leave unsupported media untouched
      }
    }

    // Update relationship XML references & content types if any PNG/WebP was converted to JPEG
    if (renameMap.size > 0) {
      const xmlKeys = Object.keys(workZip.files).filter(
        (k) => k.endsWith('.rels') || k === '[Content_Types].xml'
      );
      for (const xk of xmlKeys) {
        const xf = workZip.file(xk);
        if (!xf) continue;
        let text = await xf.async('string');
        let changed = false;
        if (xk === '[Content_Types].xml' && !/Extension="jpeg"/i.test(text)) {
          text = text.replace(
            '</Types>',
            '<Default Extension="jpeg" ContentType="image/jpeg"/></Types>'
          );
          changed = true;
        }
        if (xk.endsWith('.rels')) {
          for (const [oldName, newName] of renameMap.entries()) {
            if (text.includes(oldName)) {
              text = text.split(oldName).join(newName);
              changed = true;
            }
          }
        }
        if (changed) workZip.file(xk, text);
      }
    }

    const candidateBlob = await workZip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });

    if (candidateBlob.size < bestBlob.size) {
      bestBlob = candidateBlob;
    }

    if (candidateBlob.size <= targetBytes) {
      onProgress?.(100, 'Target reached!');
      return {
        blob: candidateBlob,
        outputName,
        mimeType,
        originalBytes,
        compressedBytes: candidateBlob.size,
        hitTarget: true,
        note: `Compressed embedded images across ${mediaKeys.length} media file(s) to fit under ${formatFileSize(targetBytes)}.`,
      };
    }
  }

  onProgress?.(100, 'Best size reached');
  return {
    blob: bestBlob,
    outputName,
    mimeType,
    originalBytes,
    compressedBytes: bestBlob.size,
    hitTarget: bestBlob.size <= targetBytes,
    note:
      bestBlob.size <= targetBytes
        ? 'Target achieved.'
        : 'Compressed all images as far as safely possible. Try removing large videos/audio if present.',
  };
}

export async function reduceFileSize(
  file: File,
  targetBytes: number,
  onProgress?: (pct: number, label?: string) => void
): Promise<SizeReduceResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return compressPdfToTarget(file, targetBytes, onProgress);
  if (ext === 'pptx') return compressOfficeZipToTarget(file, 'pptx', targetBytes, onProgress);
  if (ext === 'docx') return compressOfficeZipToTarget(file, 'docx', targetBytes, onProgress);
  throw new Error('Supported formats: PDF, PPTX, and DOCX.');
}
