import {
  BookOpen,
  Calendar,
  Compass,
  FileText,
  FlaskConical,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Landmark,
  Link2,
  Megaphone,
  Search,
  Sprout,
  Users,
  Video,
} from 'lucide-react';
import type { PageIconKey, ResourceFileType, UsefulLink } from '../types';
import { buildDriveDownloadUrl } from '../utils/googleDrive';

export function ResourceTypeBadge({ type, size = 'md' }: { type: ResourceFileType; size?: 'sm' | 'md' | 'lg' }) {
  const styles: Record<ResourceFileType, { bg: string; label: string }> = {
    PDF: { bg: '#dc4242', label: 'PDF' },
    PPTX: { bg: '#2563eb', label: 'PPT' },
    DOCX: { bg: '#1d9a4a', label: 'DOC' },
    LINK: { bg: '#6b52e8', label: 'LINK' },
    IMG: { bg: '#0891b2', label: 'IMG' },
    VIDEO: { bg: '#ea580c', label: 'VID' },
  };
  const cfg = styles[type] || styles.LINK;

  const sizeClass =
    size === 'sm'
      ? 'w-8 h-9 text-[0.5625rem] rounded-lg'
      : size === 'lg'
      ? 'w-12 h-13 text-[0.6875rem] rounded-xl'
      : 'w-9 h-10 text-[0.5938rem] rounded-[9px]';

  if (type === 'LINK' || type === 'IMG' || type === 'VIDEO') {
    return (
      <span
        className={`${sizeClass} shrink-0 inline-flex items-center justify-center text-white font-bold shadow-sm`}
        style={{ backgroundColor: cfg.bg }}
        aria-label={type === 'IMG' ? 'Image' : type === 'VIDEO' ? 'Video Recording' : 'External Link'}
      >
        {type === 'IMG' ? (
          <ImageIcon className={size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} strokeWidth={2.2} />
        ) : type === 'VIDEO' ? (
          <Video className={size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} strokeWidth={2.2} />
        ) : (
          <Link2 className={size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} strokeWidth={2.3} />
        )}
      </span>
    );
  }

  return (
    <span
      className={`${sizeClass} shrink-0 inline-flex flex-col items-center justify-center text-white font-bold tracking-tight shadow-sm relative`}
      style={{ backgroundColor: cfg.bg }}
      aria-label={`${type} document`}
    >
      <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-white/30 rounded-bl-[4px]" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function UsefulLinkIcon({
  iconKey,
  className = 'w-6 h-6',
}: {
  iconKey: UsefulLink['iconKey'];
  className?: string;
}) {
  switch (iconKey) {
    case 'graduation':
      return <GraduationCap className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'sprout':
      return <Sprout className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'file':
      return <FileText className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'globe':
    default:
      return <Globe className={className} />;
  }
}

export function PageNavIcon({
  iconKey,
  className = 'w-[19px] h-[19px]',
  strokeWidth = 1.9,
}: {
  iconKey: PageIconKey;
  className?: string;
  strokeWidth?: number;
}) {
  switch (iconKey) {
    case 'book':
      return <BookOpen className={className} strokeWidth={strokeWidth} />;
    case 'compass':
      return <Compass className={className} strokeWidth={strokeWidth} />;
    case 'globe':
      return <Globe className={className} strokeWidth={strokeWidth} />;
    case 'graduation':
      return <GraduationCap className={className} strokeWidth={strokeWidth} />;
    case 'sprout':
      return <Sprout className={className} strokeWidth={strokeWidth} />;
    case 'flask':
      return <FlaskConical className={className} strokeWidth={strokeWidth} />;
    case 'landmark':
      return <Landmark className={className} strokeWidth={strokeWidth} />;
    case 'users':
      return <Users className={className} strokeWidth={strokeWidth} />;
    case 'megaphone':
      return <Megaphone className={className} strokeWidth={strokeWidth} />;
    case 'calendar':
      return <Calendar className={className} strokeWidth={strokeWidth} />;
    case 'file':
    default:
      return <FileText className={className} strokeWidth={strokeWidth} />;
  }
}

export function downloadResourceItem(resource: {
  title: string;
  url: string;
  downloadUrl?: string;
  driveFileId?: string;
  dataContent?: string;
  fileName?: string;
  mimeType?: string;
}) {
  if (resource.dataContent) {
    if (resource.dataContent.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = resource.dataContent;
      a.download = resource.fileName || `${resource.title.replace(/\s+/g, '-')}.file`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return 'downloaded';
    }
    const blob = new Blob([resource.dataContent], {
      type: resource.mimeType || 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = resource.fileName || `${resource.title.replace(/\s+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  }
  const directDownload =
    resource.downloadUrl || (resource.driveFileId ? buildDriveDownloadUrl(resource.driveFileId) : '');
  if (directDownload) {
    const a = document.createElement('a');
    a.href = directDownload;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return 'downloaded';
  }
  if (resource.url) {
    window.open(resource.url, '_blank', 'noopener,noreferrer');
    return 'opened';
  }
  return 'none';
}

export function LeafAccent({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 110 92"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M52 88C54 62 69 36 98 20C96 52 78 76 52 88Z"
        fill="#7cc78f"
        fillOpacity="0.5"
      />
      <path
        d="M54 86C67 66 80 46 96 24"
        stroke="#4ea466"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M46 86C34 70 18 62 4 64C12 80 28 89 46 86Z"
        fill="#9bd4aa"
        fillOpacity="0.5"
      />
      <path
        d="M52 86C44 58 46 30 62 8C72 28 69 58 52 86Z"
        fill="#5cb674"
        fillOpacity="0.42"
      />
      <path
        d="M52 84C54 60 56 36 61 13"
        stroke="#3e9156"
        strokeOpacity="0.4"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
