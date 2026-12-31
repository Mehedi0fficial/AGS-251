import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  BookMarked,
  ChevronRight,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Minimize2,
  Presentation,
  Scale,
  type LucideIcon,
} from 'lucide-react';
import type { Course } from '../types';
import { ImageToPdfTool } from './tools/ImageToPdfTool';
import { PdfOrganizerTool } from './tools/PdfOrganizerTool';
import { TocMakerTool } from './tools/TocMakerTool';
import { CoverMakerTool } from './tools/CoverMakerTool';
import { SlideConvertersTool } from './tools/SlideConvertersTool';
import { SizeReducerTool } from './tools/SizeReducerTool';
import { DecisionTriageTool } from './tools/DecisionTriageTool';
import { RippleButton } from './Ripple';

type ToolId =
  | 'decision-triage'
  | 'image-to-pdf'
  | 'pdf-organizer'
  | 'toc-index'
  | 'practical-cover'
  | 'assignment-cover'
  | 'pptx-to-pdf'
  | 'pdf-to-pptx'
  | 'size-reducer';

interface ToolCardMeta {
  id: ToolId;
  title: string;
  description: string;
  category: string;
  icon: LucideIcon;
  toneClass: string;
}

const TOOL_ITEMS: ToolCardMeta[] = [
  {
    id: 'decision-triage',
    title: 'Smart Sort, Score & Decide',
    description:
      'Triage notices, grade assignment drafts against rubrics, and track urgent study tasks.',
    category: 'Smart Triage',
    icon: Scale,
    toneClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  {
    id: 'image-to-pdf',
    title: 'Image to PDF Converter',
    description: 'Combine JPG, PNG & WebP photos into a clean A4, Letter, or fitted PDF.',
    category: 'PDF & Images',
    icon: ImageIcon,
    toneClass: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
  },
  {
    id: 'pdf-organizer',
    title: 'PDF Merger, Splitter & Organizer',
    description: 'Merge PDFs, reorder, rotate, delete pages, or extract page ranges.',
    category: 'PDF & Images',
    icon: Layers,
    toneClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'size-reducer',
    title: 'PDF / PPTX / DOCX Size Reducer',
    description: 'Shrink files under 1, 2, 4, 5, 10 MB or any custom target size.',
    category: 'Compress',
    icon: Minimize2,
    toneClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  },
  {
    id: 'pptx-to-pdf',
    title: 'PPTX to PDF Converter',
    description: 'Convert PowerPoint slide decks (.pptx) into printable PDF documents.',
    category: 'Converters',
    icon: Presentation,
    toneClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  {
    id: 'pdf-to-pptx',
    title: 'PDF to PPTX Converter',
    description: 'Turn PDF pages into crisp full-slide PowerPoint (.pptx) decks.',
    category: 'Converters',
    icon: ArrowRightLeft,
    toneClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'toc-index',
    title: 'Table of Contents & Index Maker',
    description: 'Generate academic TOCs with dot leaders or practical lab index sheets.',
    category: 'Academic Docs',
    icon: BookMarked,
    toneClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
  },
  {
    id: 'practical-cover',
    title: 'Practical Report Cover Maker',
    description: 'Standard lab report cover sheets with logo, signature & PDF export.',
    category: 'Academic Docs',
    icon: FileSpreadsheet,
    toneClass: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
  },
  {
    id: 'assignment-cover',
    title: 'Assignment Cover Page Maker',
    description: 'Clean university assignment cover pages ready to download or print.',
    category: 'Academic Docs',
    icon: FileCheck2,
    toneClass: 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-400',
  },
];

interface ToolsViewProps {
  authUser?: { uid: string; email: string | null; displayName: string | null } | null;
  onSignIn?: () => Promise<void>;
  courses?: Course[];
  onToast?: (msg: string) => void;
}

export function ToolsView({
  authUser = null,
  onSignIn,
  courses = [],
  onToast,
}: ToolsViewProps) {
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const currentMeta = TOOL_ITEMS.find((t) => t.id === activeTool) || null;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {currentMeta && (
            <RippleButton
              aria-label="Back to all tools"
              onClick={() => setActiveTool(null)}
              className="mt-0.5 w-9 h-9 rounded-full flex items-center justify-center bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]/50 hover:text-[var(--hub-accent)] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </RippleButton>
          )}
          <div>
            <h1 className="text-[1.4375rem] md:text-[1.5625rem] font-bold tracking-tight text-[var(--hub-text)]">
              {currentMeta ? currentMeta.title : 'Useful Tools'}
            </h1>
            <p className="text-[0.8438rem] text-[var(--hub-text-muted)] mt-0.5">
              {currentMeta
                ? currentMeta.description
                : '9 student productivity tools for smart notice triage, rubric scoring, PDFs, slides, and academic formatting.'}
            </p>
          </div>
        </div>
        {!currentMeta && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--hub-accent-soft)] text-[var(--hub-accent)] text-[0.75rem] font-semibold">
            <FileText className="w-3.5 h-3.5" />
            <span>9 Student Tools</span>
          </span>
        )}
      </div>

      {/* Tool Grid OR Active Tool Workspace */}
      {!currentMeta ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {TOOL_ITEMS.map((tool) => {
            const Icon = tool.icon;
            return (
              <RippleButton
                key={tool.id}
                onClick={() => setActiveTool(tool.id)}
                className="hub-card rounded-[22px] p-4 sm:p-5 text-left flex flex-col gap-3 border border-[var(--hub-border)] hover:border-[var(--hub-accent)]/55 transition-colors group"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0 ${tool.toneClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="text-[0.6875rem] font-semibold text-[var(--hub-text-muted)] px-2 py-0.5 rounded-full bg-[var(--hub-surface-soft)] border border-[var(--hub-border-subtle)]">
                    {tool.category}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-[0.9375rem] font-bold text-[var(--hub-text)] group-hover:text-[var(--hub-accent)] transition-colors">
                    {tool.title}
                  </h2>
                  <p className="text-[0.7813rem] text-[var(--hub-text-muted)] mt-1 leading-relaxed">
                    {tool.description}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 text-[0.7813rem] font-semibold text-[var(--hub-accent)]">
                  <span>Open tool</span>
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </RippleButton>
            );
          })}
        </div>
      ) : (
        <section className="hub-card rounded-[26px] p-4 sm:p-6">
          {currentMeta.id === 'decision-triage' && (
            <DecisionTriageTool
              authUser={authUser}
              onSignIn={onSignIn}
              courses={courses}
              onToast={onToast}
            />
          )}
          {currentMeta.id === 'image-to-pdf' && <ImageToPdfTool />}
          {currentMeta.id === 'pdf-organizer' && <PdfOrganizerTool />}
          {currentMeta.id === 'toc-index' && <TocMakerTool />}
          {currentMeta.id === 'practical-cover' && (
            <CoverMakerTool key="practical" initialMode="practical" />
          )}
          {currentMeta.id === 'assignment-cover' && (
            <CoverMakerTool key="assignment" initialMode="assignment" />
          )}
          {currentMeta.id === 'pptx-to-pdf' && (
            <SlideConvertersTool key="pptx-to-pdf" initialDirection="pptx-to-pdf" />
          )}
          {currentMeta.id === 'pdf-to-pptx' && (
            <SlideConvertersTool key="pdf-to-pptx" initialDirection="pdf-to-pptx" />
          )}
          {currentMeta.id === 'size-reducer' && <SizeReducerTool />}
        </section>
      )}
    </div>
  );
}
