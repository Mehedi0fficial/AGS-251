import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bold,
  Camera,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  Forward,
  HardDrive,
  Image as ImageIcon,
  Italic,
  Layers,
  Link2,
  ListChecks,
  Lock,
  Maximize2,
  Moon,
  MoreVertical,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  Reply,
  Save,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Strikethrough,
  Sun,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChatAttachment,
  ChatMessage,
  ChatPoll,
  ChatTyping,
  ContributorProfileTarget,
  OnlinePresence,
  ResourceFileType,
  SiteSettings,
  ThemeMode,
} from '../types';
import { DuotoneChatIcon } from './DuotoneIcons';
import type { FilePreviewTarget } from './FilePreviewModal';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  buildDriveThumbnailUrl,
  buildDriveViewUrl,
  dataUrlToFile,
  extractDriveFileId,
} from '../utils/googleDrive';
import { compressBrandingImageToDataUrl, isChatMessagePinnedByAdmin } from '../utils/hubLogic';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

const EMOJI_CATEGORIES: { id: string; label: string; emojis: string[] }[] = [
  {
    id: 'smileys',
    label: 'Smileys',
    emojis: [
      '😀', '😃', '😄', '😁', '😂', '🤣', '😊', '😇', '🙂', '😉', '😍', '🥰',
      '😘', '😋', '😜', '🤔', '🤨', '😐', '😮', '😢', '😭', '😤', '🤯', '🥳',
    ],
  },
  {
    id: 'hands',
    label: 'Gestures',
    emojis: [
      '👍', '👎', '👌', '✌️', '🤞', '👏', '🙌', '🙏', '🤝', '💪', '🫶', '🫡',
      '☝️', '👇', '👈', '👉',
    ],
  },
  {
    id: 'study',
    label: 'Study & Agri',
    emojis: [
      '📚', '📖', '📝', '🎓', '🔬', '🧪', '🌱', '🌿', '🌾', '🚜', '🌦️', '📌',
      '📎', '📊', '💻', '⏰',
    ],
  },
  {
    id: 'symbols',
    label: 'Symbols',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🔥', '✨', '💯', '✅', '❌', '⚠️',
      '🎉', '🏆', '⭐', '🔔',
    ],
  },
];

type WallpaperId = 'hub' | 'classic' | 'emerald' | 'slate';
type InspectorTab = 'pins' | 'starred' | 'media' | 'members' | 'theme';

const WALLPAPER_PRESETS: {
  id: WallpaperId;
  label: string;
  bgDark: string;
  bgLight: string;
  swatchDark: string;
  swatchLight: string;
}[] = [
  { id: 'hub', label: 'Course Hub Blue', bgDark: '#070E1E', bgLight: '#EEF2FF', swatchDark: '#007AFF', swatchLight: '#007AFF' },
  { id: 'classic', label: 'Classic Mint', bgDark: '#0b141a', bgLight: '#efeae2', swatchDark: '#00a884', swatchLight: '#00a884' },
  { id: 'emerald', label: 'Deep Forest', bgDark: '#071715', bgLight: '#ecfdf5', swatchDark: '#10b981', swatchLight: '#059669' },
  { id: 'slate', label: 'Midnight Slate', bgDark: '#0d1522', bgLight: '#f1f5f9', swatchDark: '#38bdf8', swatchLight: '#0284c7' },
];

function normalizeWallpaperId(raw: string | null): WallpaperId {
  if (raw === 'hub' || raw === 'hub-blue' || raw === 'hub-light') return 'hub';
  if (raw === 'classic' || raw === 'wa-dark' || raw === 'wa-light') return 'classic';
  if (raw === 'emerald' || raw === 'emerald-dark') return 'emerald';
  if (raw === 'slate' || raw === 'slate-dark') return 'slate';
  return 'hub';
}

const SENDER_COLORS = [
  '#53bdeb',
  '#00a884',
  '#f59e0b',
  '#c084fc',
  '#fb7185',
  '#38bdf8',
  '#4ade80',
  '#f472b6',
];

function getSenderColor(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  return SENDER_COLORS[Math.abs(hash) % SENDER_COLORS.length];
}

function formatBubbleTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toLowerCase();
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  const diffDays = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays >= 0 && diffDays < 7) {
    return d.toLocaleDateString('en-US', { weekday: 'long' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatBytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function inferFileType(file: File): ResourceFileType {
  if (file.type.startsWith('image/')) return 'IMG';
  if (file.type.startsWith('video/')) return 'VIDEO';
  const n = file.name.toLowerCase();
  if (n.endsWith('.pdf') || file.type === 'application/pdf') return 'PDF';
  if (n.endsWith('.ppt') || n.endsWith('.pptx')) return 'PPTX';
  if (n.endsWith('.doc') || n.endsWith('.docx')) return 'DOCX';
  if (/\.(mp4|mov|webm|mkv|avi|m4v)(\?|$)/i.test(n)) return 'VIDEO';
  if (/\.(png|jpe?g|gif|webp|bmp|heic)(\?|$)/i.test(n)) return 'IMG';
  return 'PDF';
}

function getAttachmentDriveId(att?: ChatAttachment): string | null {
  if (!att) return null;
  return (
    att.driveFileId ||
    extractDriveFileId(att.url || '') ||
    extractDriveFileId(att.downloadUrl || '') ||
    null
  );
}

function resolveInlineImageSrc(att?: ChatAttachment): string | null {
  if (!att) return null;
  if (att.dataContent) return att.dataContent;
  const driveId = getAttachmentDriveId(att);
  if (driveId) return buildDriveThumbnailUrl(driveId, 1200);
  return att.downloadUrl || att.url || null;
}

function resolveDirectVideoSrc(att?: ChatAttachment): string | null {
  if (!att) return null;
  if (att.dataContent) return att.dataContent;
  const driveId = getAttachmentDriveId(att);
  if (driveId) return null;
  return att.downloadUrl || att.url || null;
}

function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>]+/gi);
  return matches ? Array.from(new Set(matches)) : [];
}

function extractReadableError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      return err.message;
    }
  }
  return fallback;
}

async function compressImageToDataUrl(file: File, maxChars = 580_000): Promise<string | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scales = [1280, 960, 720, 540];
        const qualities = [0.84, 0.72, 0.58, 0.44];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        for (const maxSide of scales) {
          const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
          canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          for (const q of qualities) {
            const candidate = canvas.toDataURL('image/jpeg', q);
            if (candidate.length <= maxChars) {
              URL.revokeObjectURL(objectUrl);
              resolve(candidate);
              return;
            }
          }
        }
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

function playSoftPing() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // Ignore autoplay blocks
  }
}

function renderFormattedText(raw: string, isDark: boolean, isMine = false, isHub = false) {
  const tokenRegex =
    /(https?:\/\/[^\s<>]+|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|@[A-Za-z0-9_.\-]{2,32})/g;
  const parts: Array<{
    type: 'text' | 'url' | 'code' | 'bold' | 'italic' | 'strike' | 'mention';
    value: string;
  }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: raw.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith('http://') || token.startsWith('https://')) {
      parts.push({ type: 'url', value: token });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      parts.push({ type: 'code', value: token.slice(1, -1) });
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push({ type: 'bold', value: token.slice(1, -1) });
    } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
      parts.push({ type: 'italic', value: token.slice(1, -1) });
    } else if (token.startsWith('~') && token.endsWith('~') && token.length > 2) {
      parts.push({ type: 'strike', value: token.slice(1, -1) });
    } else if (token.startsWith('@')) {
      parts.push({ type: 'mention', value: token });
    } else {
      parts.push({ type: 'text', value: token });
    }
    lastIndex = tokenRegex.lastIndex;
  }
  if (lastIndex < raw.length) {
    parts.push({ type: 'text', value: raw.slice(lastIndex) });
  }

  const linkClass =
    isMine && isHub
      ? 'text-[#E0F2FE] underline decoration-[#E0F2FE]/70 hover:decoration-white break-all font-medium'
      : isHub
        ? isDark
          ? 'text-[#38A3FF] underline decoration-[#38A3FF]/50 hover:decoration-[#38A3FF] break-all'
          : 'text-[#007AFF] underline decoration-[#007AFF]/50 hover:decoration-[#007AFF] break-all'
        : isDark
          ? 'text-[#53bdeb] underline decoration-[#53bdeb]/50 hover:decoration-[#53bdeb] break-all'
          : 'text-[#0284c7] underline decoration-[#0284c7]/50 hover:decoration-[#0284c7] break-all';

  const mentionClass =
    isMine && isHub
      ? 'text-[#E0F2FE] font-semibold'
      : isHub
        ? isDark
          ? 'text-[#38A3FF] font-semibold'
          : 'text-[#007AFF] font-semibold'
        : isDark
          ? 'text-[#53bdeb] font-semibold'
          : 'text-[#0284c7] font-semibold';

  const codeClass =
    isMine && isHub
      ? 'bg-black/25 text-white'
      : isHub
        ? isDark
          ? 'bg-black/30 text-[#38A3FF]'
          : 'bg-[#EEF2FF] text-[#007AFF]'
        : isDark
          ? 'bg-black/30 text-[#53bdeb]'
          : 'bg-black/10 text-emerald-800';

  return parts.map((part, i) => {
    switch (part.type) {
      case 'url':
        return (
          <a
            key={i}
            href={part.value}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={linkClass}
          >
            {part.value}
          </a>
        );
      case 'bold':
        return (
          <strong key={i} className="font-bold">
            {part.value}
          </strong>
        );
      case 'italic':
        return (
          <em key={i} className="italic">
            {part.value}
          </em>
        );
      case 'strike':
        return (
          <del key={i} className="line-through opacity-75">
            {part.value}
          </del>
        );
      case 'code':
        return (
          <code key={i} className={`px-1 py-0.5 rounded font-mono text-[0.8125rem] ${codeClass}`}>
            {part.value}
          </code>
        );
      case 'mention':
        return (
          <span key={i} className={mentionClass}>
            {part.value}
          </span>
        );
      default:
        return <span key={i}>{part.value}</span>;
    }
  });
}

export interface SendChatOptions {
  replyTo?: ChatMessage | null;
  forwardedFrom?: string;
  attachment?: ChatAttachment;
  poll?: ChatPoll;
}

interface ActiveActionMenu {
  msg: ChatMessage;
  anchorRect: { top: number; bottom: number; left: number; right: number };
}

interface GroupChatViewProps {
  messages: ChatMessage[];
  typingUsers: ChatTyping[];
  onlineUsers?: OnlinePresence[];
  nowMs: number;
  authUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified?: boolean;
  } | null;
  isAdmin: boolean;
  siteThemeMode?: ThemeMode;
  chatName?: string;
  chatAvatarUrl?: string;
  siteBrandName?: string;
  driveConnected?: boolean;
  maxDriveFileMb?: number;
  onExitChat: () => void;
  onSignIn: () => Promise<void>;
  onUpdateChatBranding?: (patch: Partial<SiteSettings>) => Promise<boolean> | void;
  onSendMessage: (text: string, options?: SendChatOptions) => Promise<void>;
  onEditMessage: (msg: ChatMessage, nextText: string) => Promise<void>;
  onToggleReaction: (msg: ChatMessage, emoji: string) => Promise<void>;
  onVotePoll: (msg: ChatMessage, optionIndex: number) => Promise<void>;
  onTogglePin: (msg: ChatMessage, opts?: { notifyGroup?: boolean }) => Promise<void>;
  onUnpinAll: (pinnedMessages: ChatMessage[]) => Promise<void>;
  onDeleteMessage: (msg: ChatMessage) => Promise<void>;
  onDeleteBulkMessages: (msgs: ChatMessage[]) => void;
  onDeleteAllMessages: () => void;
  onUploadDriveFile?: (
    file: File,
    onProgress: (pct: number) => void
  ) => Promise<{
    url: string;
    downloadUrl?: string;
    driveFileId?: string;
    fileType: ResourceFileType;
    sizeLabel: string;
    sizeBytes?: number;
    fileHash?: string;
    storageAccountId?: string;
    storageAccountEmail?: string;
    folderName?: string;
    fileName?: string;
  }>;
  onConnectDrive?: () => Promise<boolean | void>;
  onPreviewFile?: (file: FilePreviewTarget) => void;
  onTypingPing: () => void;
  onTypingStop: () => void;
  onOpenUserProfile?: (target: ContributorProfileTarget) => void;
  onToast?: (msg: string) => void;
}

export function GroupChatView({
  messages,
  typingUsers,
  onlineUsers = [],
  nowMs,
  authUser,
  isAdmin,
  siteThemeMode = 'light',
  chatName,
  chatAvatarUrl,
  siteBrandName,
  driveConnected = false,
  maxDriveFileMb = 150,
  onExitChat,
  onSignIn,
  onUpdateChatBranding,
  onSendMessage,
  onEditMessage,
  onToggleReaction,
  onVotePoll,
  onTogglePin,
  onUnpinAll,
  onDeleteMessage,
  onDeleteBulkMessages,
  onDeleteAllMessages,
  onUploadDriveFile,
  onConnectDrive,
  onPreviewFile,
  onTypingPing,
  onTypingStop,
  onOpenUserProfile,
  onToast,
}: GroupChatViewProps) {
  const canParticipate = Boolean(authUser && authUser.emailVerified !== false);
  const resolvedChatName =
    (chatName || '').trim() || (siteBrandName || '').trim() || 'Agricultural Science 251';
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => {
    setAvatarFailed(false);
  }, [chatAvatarUrl]);

  const [editingGroupInfo, setEditingGroupInfo] = useState(false);
  const [draftChatName, setDraftChatName] = useState(chatName || '');
  const [draftChatAvatar, setDraftChatAvatar] = useState(chatAvatarUrl || '');
  const [savingGroupInfo, setSavingGroupInfo] = useState(false);
  const groupPhotoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editingGroupInfo) {
      setDraftChatName(chatName || '');
      setDraftChatAvatar(chatAvatarUrl || '');
    }
  }, [chatName, chatAvatarUrl, editingGroupInfo]);

  // Composer & Message States
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<ChatAttachment | null>(null);
  const [uploadingFile, setUploadingFile] = useState<number | null>(null);
  const [savingToDriveMsgId, setSavingToDriveMsgId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Single Unified Popover / Action Sheet State (prevents overlap & clipping)
  const [activeActionMenu, setActiveActionMenu] = useState<ActiveActionMenu | null>(null);
  const [actionEmojiExpanded, setActionEmojiExpanded] = useState(false);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [emojiCategory, setEmojiCategory] = useState('smileys');
  const [emojiSearch, setEmojiSearch] = useState('');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchCursor, setSearchMatchCursor] = useState(0);

  // Telegram Pin Features
  const [pinCycleIdx, setPinCycleIdx] = useState(0);
  const [pinConfirmMsg, setPinConfirmMsg] = useState<ChatMessage | null>(null);
  const [pinNotifyGroup, setPinNotifyGroup] = useState(false);

  // Unified Inspector Panel (Docked Right Pane on PC, Slide-over Sheet on Phone/Tablet)
  const [inspectorTab, setInspectorTab] = useState<InspectorTab | null>(null);
  const [mediaSubTab, setMediaSubTab] = useState<'media' | 'docs' | 'links'>('media');

  // Modals
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTitleInput, setLinkTitleInput] = useState('');
  const [voterModalMsg, setVoterModalMsg] = useState<ChatMessage | null>(null);

  // Multi-select mode
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  // Preferences (follows main site light/dark appearance; doodle background turned off)
  const [wallpaper, setWallpaper] = useState<WallpaperId>(() => {
    try {
      const saved = localStorage.getItem('agrisci_chat_wallpaper_v2');
      return normalizeWallpaperId(saved);
    } catch {
      return 'hub';
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('agrisci_chat_sound') === 'true';
    } catch {
      return false;
    }
  });

  // Starred message IDs synced reactively with authUser?.uid
  const starStorageKey = `agrisci_chat_stars_${authUser?.uid || 'guest'}`;
  const [starredIds, setStarredIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(starStorageKey);
      setStarredIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setStarredIds([]);
    }
  }, [starStorageKey]);

  // Unread divider synced reactively with authUser?.uid (snapshots baseline on login)
  const lastSeenKey = `agrisci_chat_last_seen_${authUser?.uid || 'guest'}`;
  const [initialUnreadCutoff, setInitialUnreadCutoff] = useState<string>('');
  useEffect(() => {
    try {
      setInitialUnreadCutoff(localStorage.getItem(lastSeenKey) || '');
    } catch {
      setInitialUnreadCutoff('');
    }
  }, [lastSeenKey]);

  // Scroll & Highlights
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [unseenWhileScrolled, setUnseenWhileScrolled] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [playingVideoMsgIds, setPlayingVideoMsgIds] = useState<Record<string, boolean>>({});
  const [failedThumbMsgIds, setFailedThumbMsgIds] = useState<Record<string, boolean>>({});

  const feedRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const headerMenuWrapRef = useRef<HTMLDivElement>(null);
  const composerWrapRef = useRef<HTMLElement>(null);
  const lastTypingPingRef = useRef(0);
  const isNearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(messages.length);

  const notifyToast = useCallback(
    (msg: string) => {
      onToast?.(msg);
    },
    [onToast]
  );

  const closeTransientPopovers = useCallback(() => {
    setMenuOpen(false);
    setAttachMenuOpen(false);
    setComposerEmojiOpen(false);
    setActiveActionMenu(null);
    setActionEmojiExpanded(false);
  }, []);

  // Global Escape key + outside click dismissal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (voterModalMsg) {
        setVoterModalMsg(null);
        return;
      }
      if (pinConfirmMsg) {
        setPinConfirmMsg(null);
        return;
      }
      if (pollModalOpen) {
        setPollModalOpen(false);
        return;
      }
      if (linkModalOpen) {
        setLinkModalOpen(false);
        return;
      }
      if (activeActionMenu) {
        setActiveActionMenu(null);
        setActionEmojiExpanded(false);
        return;
      }
      if (menuOpen || attachMenuOpen || composerEmojiOpen) {
        closeTransientPopovers();
        return;
      }
      if (searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
        return;
      }
      if (inspectorTab) {
        setInspectorTab(null);
        return;
      }
      if (replyTo || editingMsg || mentionQuery !== null) {
        setReplyTo(null);
        setEditingMsg(null);
        setMentionQuery(null);
      }
    };

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuOpen && headerMenuWrapRef.current && !headerMenuWrapRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (
        (attachMenuOpen || composerEmojiOpen) &&
        composerWrapRef.current &&
        !composerWrapRef.current.contains(target)
      ) {
        setAttachMenuOpen(false);
        setComposerEmojiOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [
    activeActionMenu,
    attachMenuOpen,
    closeTransientPopovers,
    composerEmojiOpen,
    editingMsg,
    inspectorTab,
    linkModalOpen,
    mentionQuery,
    menuOpen,
    pinConfirmMsg,
    pollModalOpen,
    replyTo,
    searchOpen,
    voterModalMsg,
  ]);

  // Persist visual/sound prefs
  useEffect(() => {
    try {
      localStorage.setItem('agrisci_chat_wallpaper_v2', wallpaper);
      localStorage.setItem('agrisci_chat_sound', String(soundEnabled));
    } catch {
      // Ignore quota
    }
  }, [wallpaper, soundEnabled]);

  // Persist latest seen message timestamp cleanly once feed is mounted
  useEffect(() => {
    if (!canParticipate || messages.length === 0) return;
    const latest = messages[messages.length - 1];
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(lastSeenKey, latest.createdAt);
      } catch {
        // Ignore
      }
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [canParticipate, lastSeenKey, messages]);

  // Incoming sound + auto scroll
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      const latest = messages[messages.length - 1];
      const fromOther = latest && authUser && latest.senderUid !== authUser.uid;
      if (fromOther && soundEnabled) {
        playSoftPing();
      }
      if (isNearBottomRef.current) {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        setUnseenWhileScrolled(0);
      } else if (fromOther) {
        setUnseenWhileScrolled((n) => n + (messages.length - prevMsgCountRef.current));
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, authUser, soundEnabled]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, []);

  // Keep voter modal live with latest votes when someone votes
  const liveVoterModalMsg = useMemo(() => {
    if (!voterModalMsg) return null;
    return messages.find((m) => m.id === voterModalMsg.id) || voterModalMsg;
  }, [messages, voterModalMsg]);

  // Pinned messages ordered newest-pinned first
  const pinnedMessages = useMemo(
    () =>
      messages
        .filter((m) => m.pinned)
        .slice()
        .sort((a, b) => {
          const ta = new Date(a.pinnedAt || a.createdAt).getTime();
          const tb = new Date(b.pinnedAt || b.createdAt).getTime();
          return tb - ta;
        }),
    [messages]
  );

  const safePinIdx = pinnedMessages.length > 0 ? pinCycleIdx % pinnedMessages.length : 0;
  const activePinned = pinnedMessages[safePinIdx] || null;

  const activeTypers = useMemo(
    () => typingUsers.filter((t) => t.uid !== authUser?.uid && nowMs - t.updatedAtMs < 6500),
    [typingUsers, authUser?.uid, nowMs]
  );

  const participants = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; role: 'admin' | 'student'; online: boolean }>();
    for (const m of messages) {
      if (!map.has(m.senderUid)) {
        map.set(m.senderUid, {
          uid: m.senderUid,
          name: m.senderName,
          role: m.senderRole,
          online: false,
        });
      }
    }
    for (const u of onlineUsers) {
      if (nowMs - u.lastSeenMs <= 75000) {
        const existing = map.get(u.id);
        map.set(u.id, {
          uid: u.id,
          name: existing?.name || u.displayName,
          role: u.role === 'admin' ? 'admin' : 'student',
          online: true,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.online === b.online ? 0 : a.online ? -1 : 1));
  }, [messages, onlineUsers, nowMs]);

  const onlineCount = useMemo(() => participants.filter((p) => p.online).length, [participants]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return participants
      .filter((p) => p.uid !== authUser?.uid && p.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, participants, authUser?.uid]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        (m.attachment?.title || '').toLowerCase().includes(q) ||
        (m.poll?.question || '').toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  const searchMatchIdSet = useMemo(() => new Set(searchMatches.map((m) => m.id)), [searchMatches]);

  const sharedMedia = useMemo(
    () =>
      messages
        .filter((m) => m.attachment?.fileType === 'IMG' || m.attachment?.fileType === 'VIDEO')
        .slice()
        .reverse(),
    [messages]
  );

  const sharedDocs = useMemo(
    () =>
      messages
        .filter(
          (m) =>
            m.attachment &&
            m.attachment.fileType !== 'IMG' &&
            m.attachment.fileType !== 'VIDEO' &&
            m.attachment.fileType !== 'LINK'
        )
        .slice()
        .reverse(),
    [messages]
  );

  const sharedLinks = useMemo(() => {
    const list: Array<{ msg: ChatMessage; title: string; url: string }> = [];
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.attachment?.fileType === 'LINK') {
        list.push({ msg: m, title: m.attachment.title, url: m.attachment.url });
      }
      for (const u of extractUrls(m.text)) {
        list.push({ msg: m, title: u, url: u });
      }
    }
    return list;
  }, [messages]);

  const starredMessages = useMemo(
    () => messages.filter((m) => starredIds.includes(m.id)).slice().reverse(),
    [messages, starredIds]
  );

  const unreadCount = useMemo(() => {
    if (!initialUnreadCutoff || !authUser) return 0;
    const cutoff = new Date(initialUnreadCutoff).getTime();
    if (Number.isNaN(cutoff)) return 0;
    return messages.filter(
      (m) => m.senderUid !== authUser.uid && new Date(m.createdAt).getTime() > cutoff
    ).length;
  }, [messages, initialUnreadCutoff, authUser]);

  const firstUnreadId = useMemo(() => {
    if (!initialUnreadCutoff || !authUser || unreadCount === 0) return null;
    const cutoff = new Date(initialUnreadCutoff).getTime();
    return (
      messages.find(
        (m) => m.senderUid !== authUser.uid && new Date(m.createdAt).getTime() > cutoff
      )?.id || null
    );
  }, [messages, initialUnreadCutoff, authUser, unreadCount]);

  // Wallpaper & Theme tokens strictly following the main site Light / Dark appearance
  const currentPreset = WALLPAPER_PRESETS.find((p) => p.id === wallpaper) || WALLPAPER_PRESETS[0];
  const isDark = siteThemeMode === 'dark';

  const isHubTheme = wallpaper === 'hub';

  const theme =
    wallpaper === 'hub' && isDark
      ? {
          shell: 'bg-[#070E1E] text-[#E8F0FE]',
          header: 'bg-[#0B152C] border-[#1B2B4B]',
          headerText: 'text-[#E8F0FE]',
          headerMuted: 'text-[#8DA2C8]',
          wallpaperBg: currentPreset.bgDark,
          dateChip: 'bg-[#101D38] text-[#93C5FD] border border-[#38A3FF]/15',
          inBubble: 'bg-[#13203E] text-[#E8F0FE] border border-[#1E325D]',
          inTailColor: '#13203E',
          inQuoteBg: 'bg-[#0C162C]',
          outBubble: 'bg-[#007AFF] text-white',
          outTailColor: '#007AFF',
          outQuoteBg: 'bg-[#0062CC]',
          timeText: 'text-[#8DA2C8]',
          outTimeText: 'text-blue-100/85',
          tickColor: 'text-[#BAE6FD]',
          reactionPill: 'bg-[#13203E] border-[#253A66] text-[#E8F0FE]',
          reactionActivePill: 'bg-[#0B2A59] border-[#38A3FF]/80 text-[#E8F0FE]',
          hoverTrigger: 'bg-[#13203E] border-[#253A66] text-[#93C5FD] hover:text-white',
          popover: 'bg-[#101C36] border-[#223660] text-[#E8F0FE]',
          composerBar: 'bg-[#0B152C] border-[#1B2B4B]',
          inputBg: 'bg-[#13203E] text-[#E8F0FE] placeholder:text-[#8DA2C8] border border-[#223660]',
          replyBar: 'bg-[#0E1930] border-[#223660]',
          pinnedBanner: 'bg-[#0B152C]/95 border-[#1B2B4B]',
          scrollBtn: 'bg-[#13203E] border-[#253A66] text-[#93C5FD] hover:bg-[#1A2C54]',
          drawerBg: 'bg-[#091225] border-[#1B2B4B] text-[#E8F0FE]',
          drawerCard: 'bg-[#111E3A] border-[#1E325D]',
          subtleHover: 'hover:bg-[#38A3FF]/[0.1]',
          divider: 'border-[#1B2B4B]',
          avatarGradient: 'from-[#007AFF] to-[#7C3AED]',
          accentBg: 'bg-[#007AFF]',
          accentBgHover: 'hover:bg-[#0062CC]',
          accentText: 'text-[#38A3FF]',
          accentSoft: 'bg-[#007AFF]/18 text-[#38A3FF]',
          accentSoftBorder: 'bg-[#007AFF]/18 text-[#38A3FF] border-[#38A3FF]/35',
          accentBorder: 'border-[#007AFF]',
          accentRing: 'ring-[#38A3FF]',
          accentCheckbox: 'accent-[#007AFF]',
          secondaryText: 'text-[#A78BFA]',
          secondaryBg: 'bg-[#7C3AED]',
          secondarySoft: 'bg-[#7C3AED]/18 text-[#A78BFA]',
          accentHex: '#38A3FF',
          secondaryHex: '#A78BFA',
          onlineRing: 'ring-[#0B152C]',
        }
      : wallpaper === 'hub' && !isDark
        ? {
            shell: 'bg-[#EEF2FF] text-[#0B2559]',
            header: 'bg-white border-[#DBEAFE]',
            headerText: 'text-[#0B2559]',
            headerMuted: 'text-[#52658F]',
            wallpaperBg: currentPreset.bgLight,
            dateChip: 'bg-white/95 text-[#007AFF] border border-[#BFDBFE]',
            inBubble: 'bg-white text-[#0B2559] shadow-xs border border-[#E0E7FF]',
            inTailColor: '#ffffff',
            inQuoteBg: 'bg-[#EEF2FF]',
            outBubble: 'bg-[#007AFF] text-white shadow-xs',
            outTailColor: '#007AFF',
            outQuoteBg: 'bg-[#0062CC]',
            timeText: 'text-[#64748B]',
            outTimeText: 'text-blue-100/90',
            tickColor: 'text-[#BAE6FD]',
            reactionPill: 'bg-white border-[#DBEAFE] text-[#0B2559]',
            reactionActivePill: 'bg-[#E8F0FE] border-[#007AFF] text-[#007AFF]',
            hoverTrigger: 'bg-white border-[#DBEAFE] text-[#52658F] hover:text-[#007AFF]',
            popover: 'bg-white border-[#DBEAFE] text-[#0B2559]',
            composerBar: 'bg-white border-[#DBEAFE]',
            inputBg: 'bg-[#EEF2FF] text-[#0B2559] placeholder:text-[#64748B] border border-[#C7D2FE]',
            replyBar: 'bg-[#F8FAFF] border-[#DBEAFE]',
            pinnedBanner: 'bg-white/95 border-[#DBEAFE]',
            scrollBtn: 'bg-white border-[#DBEAFE] text-[#007AFF] hover:bg-[#EFF6FF]',
            drawerBg: 'bg-[#F8FAFF] border-[#DBEAFE] text-[#0B2559]',
            drawerCard: 'bg-white border-[#E0E7FF]',
            subtleHover: 'hover:bg-[#007AFF]/[0.08]',
            divider: 'border-[#DBEAFE]',
            avatarGradient: 'from-[#007AFF] to-[#7C3AED]',
            accentBg: 'bg-[#007AFF]',
            accentBgHover: 'hover:bg-[#0062CC]',
            accentText: 'text-[#007AFF]',
            accentSoft: 'bg-[#007AFF]/12 text-[#007AFF]',
            accentSoftBorder: 'bg-[#007AFF]/12 text-[#007AFF] border-[#007AFF]/30',
            accentBorder: 'border-[#007AFF]',
            accentRing: 'ring-[#007AFF]',
            accentCheckbox: 'accent-[#007AFF]',
            secondaryText: 'text-[#7C3AED]',
            secondaryBg: 'bg-[#7C3AED]',
            secondarySoft: 'bg-[#7C3AED]/12 text-[#7C3AED]',
            accentHex: '#007AFF',
            secondaryHex: '#7C3AED',
            onlineRing: 'ring-white',
          }
        : wallpaper === 'slate' && !isDark
          ? {
              shell: 'bg-[#f1f5f9] text-[#0f172a]',
              header: 'bg-white border-slate-200',
              headerText: 'text-[#0f172a]',
              headerMuted: 'text-slate-500',
              wallpaperBg: currentPreset.bgLight,
              dateChip: 'bg-white/95 text-[#0284c7] border border-slate-200',
              inBubble: 'bg-white text-[#0f172a] shadow-xs border border-slate-200',
              inTailColor: '#ffffff',
              inQuoteBg: 'bg-slate-100',
              outBubble: 'bg-[#0284c7] text-white shadow-xs',
              outTailColor: '#0284c7',
              outQuoteBg: 'bg-[#0369a1]',
              timeText: 'text-slate-500',
              outTimeText: 'text-sky-100/90',
              tickColor: 'text-sky-200',
              reactionPill: 'bg-white border-slate-200 text-[#0f172a]',
              reactionActivePill: 'bg-sky-50 border-[#0284c7] text-[#0284c7]',
              hoverTrigger: 'bg-white border-slate-200 text-slate-500 hover:text-[#0284c7]',
              popover: 'bg-white border-slate-200 text-[#0f172a]',
              composerBar: 'bg-white border-slate-200',
              inputBg: 'bg-slate-100 text-[#0f172a] placeholder:text-slate-500 border border-slate-200',
              replyBar: 'bg-slate-50 border-slate-200',
              pinnedBanner: 'bg-white/95 border-slate-200',
              scrollBtn: 'bg-white border-slate-200 text-[#0284c7] hover:bg-slate-50',
              drawerBg: 'bg-slate-50 border-slate-200 text-[#0f172a]',
              drawerCard: 'bg-white border-slate-200',
              subtleHover: 'hover:bg-sky-500/[0.08]',
              divider: 'border-slate-200',
              avatarGradient: 'from-[#0284c7] to-[#0f172a]',
              accentBg: 'bg-[#0284c7]',
              accentBgHover: 'hover:bg-[#0369a1]',
              accentText: 'text-[#0284c7]',
              accentSoft: 'bg-[#0284c7]/12 text-[#0284c7]',
              accentSoftBorder: 'bg-[#0284c7]/12 text-[#0284c7] border-[#0284c7]/30',
              accentBorder: 'border-[#0284c7]',
              accentRing: 'ring-[#0284c7]',
              accentCheckbox: 'accent-[#0284c7]',
              secondaryText: 'text-[#0284c7]',
              secondaryBg: 'bg-[#0284c7]',
              secondarySoft: 'bg-[#0284c7]/12 text-[#0284c7]',
              accentHex: '#0284c7',
              secondaryHex: '#0369a1',
              onlineRing: 'ring-white',
            }
          : wallpaper === 'emerald' && !isDark
            ? {
                shell: 'bg-[#ecfdf5] text-[#064e3b]',
                header: 'bg-white border-emerald-200',
                headerText: 'text-[#064e3b]',
                headerMuted: 'text-emerald-700/75',
                wallpaperBg: currentPreset.bgLight,
                dateChip: 'bg-white/95 text-[#059669] border border-emerald-200',
                inBubble: 'bg-white text-[#064e3b] shadow-xs border border-emerald-200/80',
                inTailColor: '#ffffff',
                inQuoteBg: 'bg-emerald-50',
                outBubble: 'bg-[#059669] text-white shadow-xs',
                outTailColor: '#059669',
                outQuoteBg: 'bg-[#047857]',
                timeText: 'text-emerald-700/70',
                outTimeText: 'text-emerald-100/90',
                tickColor: 'text-emerald-200',
                reactionPill: 'bg-white border-emerald-200 text-[#064e3b]',
                reactionActivePill: 'bg-emerald-50 border-[#059669] text-[#059669]',
                hoverTrigger: 'bg-white border-emerald-200 text-emerald-700/75 hover:text-[#059669]',
                popover: 'bg-white border-emerald-200 text-[#064e3b]',
                composerBar: 'bg-white border-emerald-200',
                inputBg: 'bg-emerald-50/70 text-[#064e3b] placeholder:text-emerald-700/60 border border-emerald-200',
                replyBar: 'bg-emerald-50/80 border-emerald-200',
                pinnedBanner: 'bg-white/95 border-emerald-200',
                scrollBtn: 'bg-white border-emerald-200 text-[#059669] hover:bg-emerald-50',
                drawerBg: 'bg-[#f0fdf4] border-emerald-200 text-[#064e3b]',
                drawerCard: 'bg-white border-emerald-200',
                subtleHover: 'hover:bg-emerald-500/[0.08]',
                divider: 'border-emerald-200',
                avatarGradient: 'from-[#059669] to-[#047857]',
                accentBg: 'bg-[#059669]',
                accentBgHover: 'hover:bg-[#047857]',
                accentText: 'text-[#059669]',
                accentSoft: 'bg-[#059669]/12 text-[#059669]',
                accentSoftBorder: 'bg-[#059669]/12 text-[#059669] border-[#059669]/30',
                accentBorder: 'border-[#059669]',
                accentRing: 'ring-[#059669]',
                accentCheckbox: 'accent-[#059669]',
                secondaryText: 'text-[#059669]',
                secondaryBg: 'bg-[#059669]',
                secondarySoft: 'bg-[#059669]/12 text-[#059669]',
                accentHex: '#059669',
                secondaryHex: '#047857',
                onlineRing: 'ring-white',
              }
            : isDark
              ? {
                  shell: wallpaper === 'emerald' ? 'bg-[#071715] text-[#e9edef]' : wallpaper === 'slate' ? 'bg-[#0d1522] text-[#e9edef]' : 'bg-[#0b141a] text-[#e9edef]',
                  header: wallpaper === 'slate' ? 'bg-[#162032] border-[#25324a]' : 'bg-[#202c33] border-[#2a3942]',
                  headerText: 'text-[#e9edef]',
                  headerMuted: 'text-[#8696a0]',
                  wallpaperBg: currentPreset.bgDark,
                  dateChip: 'bg-[#182229] text-[#8696a0] border border-white/[0.06]',
                  inBubble: wallpaper === 'slate' ? 'bg-[#162032] text-[#e9edef]' : 'bg-[#202c33] text-[#e9edef]',
                  inTailColor: wallpaper === 'slate' ? '#162032' : '#202c33',
                  inQuoteBg: 'bg-[#182229]',
                  outBubble: wallpaper === 'slate' ? 'bg-[#0284c7] text-white' : 'bg-[#005c4b] text-[#e9edef]',
                  outTailColor: wallpaper === 'slate' ? '#0284c7' : '#005c4b',
                  outQuoteBg: wallpaper === 'slate' ? 'bg-[#0369a1]' : '#025144',
                  timeText: 'text-[#8696a0]',
                  outTimeText: 'text-white/75',
                  tickColor: 'text-[#53bdeb]',
                  reactionPill: 'bg-[#202c33] border-[#2a3942] text-[#e9edef]',
                  reactionActivePill: 'bg-[#0b3b34] border-[#00a884]/70 text-[#e9edef]',
                  hoverTrigger: 'bg-[#202c33] border-[#2a3942] text-[#aebac1] hover:text-[#e9edef]',
                  popover: 'bg-[#233138] border-[#2a3942] text-[#e9edef]',
                  composerBar: wallpaper === 'slate' ? 'bg-[#162032] border-[#25324a]' : 'bg-[#202c33] border-[#2a3942]',
                  inputBg: 'bg-[#2a3942] text-[#e9edef] placeholder:text-[#8696a0]',
                  replyBar: 'bg-[#182229] border-white/[0.08]',
                  pinnedBanner: 'bg-[#202c33]/95 border-[#2a3942]',
                  scrollBtn: 'bg-[#202c33] border-[#2a3942] text-[#aebac1] hover:bg-[#2a3942]',
                  drawerBg: 'bg-[#111b21] border-[#2a3942] text-[#e9edef]',
                  drawerCard: 'bg-[#202c33] border-[#2a3942]',
                  subtleHover: 'hover:bg-white/[0.08]',
                  divider: 'border-[#2a3942]',
                  avatarGradient: wallpaper === 'slate' ? 'from-[#38bdf8] to-[#0284c7]' : 'from-[#00a884] to-[#005c4b]',
                  accentBg: wallpaper === 'slate' ? 'bg-[#0284c7]' : 'bg-[#00a884]',
                  accentBgHover: wallpaper === 'slate' ? 'hover:bg-[#0369a1]' : 'hover:bg-[#029474]',
                  accentText: wallpaper === 'slate' ? 'text-[#38bdf8]' : 'text-[#00a884]',
                  accentSoft: wallpaper === 'slate' ? 'bg-[#38bdf8]/15 text-[#38bdf8]' : 'bg-[#00a884]/15 text-[#00a884]',
                  accentSoftBorder: wallpaper === 'slate' ? 'bg-[#38bdf8]/20 text-[#38bdf8] border-[#38bdf8]/35' : 'bg-[#00a884]/20 text-[#00a884] border-[#00a884]/35',
                  accentBorder: wallpaper === 'slate' ? 'border-[#38bdf8]' : 'border-[#00a884]',
                  accentRing: wallpaper === 'slate' ? 'ring-[#38bdf8]' : 'ring-[#00a884]',
                  accentCheckbox: wallpaper === 'slate' ? 'accent-[#38bdf8]' : 'accent-[#00a884]',
                  secondaryText: 'text-[#53bdeb]',
                  secondaryBg: 'bg-[#53bdeb]',
                  secondarySoft: 'bg-[#53bdeb]/15 text-[#53bdeb]',
                  accentHex: wallpaper === 'slate' ? '#38bdf8' : '#00a884',
                  secondaryHex: '#53bdeb',
                  onlineRing: 'ring-[#111b21]',
                }
              : {
                  shell: 'bg-[#efeae2] text-[#111b21]',
                  header: 'bg-[#f0f2f5] border-slate-200',
                  headerText: 'text-[#111b21]',
                  headerMuted: 'text-[#667781]',
                  wallpaperBg: currentPreset.bgLight,
                  dateChip: 'bg-white/95 text-[#54656f] border border-black/[0.06]',
                  inBubble: 'bg-white text-[#111b21] shadow-xs',
                  inTailColor: '#ffffff',
                  inQuoteBg: 'bg-[#f5f6f6]',
                  outBubble: 'bg-[#d9fdd3] text-[#111b21] shadow-xs',
                  outTailColor: '#d9fdd3',
                  outQuoteBg: 'bg-[#ccefc7]',
                  timeText: 'text-[#667781]',
                  outTimeText: 'text-[#667781]',
                  tickColor: 'text-[#53bdeb]',
                  reactionPill: 'bg-white border-slate-200 text-[#111b21]',
                  reactionActivePill: 'bg-[#e7fce3] border-[#00a884] text-[#111b21]',
                  hoverTrigger: 'bg-white border-slate-200 text-[#54656f] hover:text-[#111b21]',
                  popover: 'bg-white border-slate-200 text-[#111b21]',
                  composerBar: 'bg-[#f0f2f5] border-slate-200',
                  inputBg: 'bg-white text-[#111b21] placeholder:text-[#667781] border border-slate-200/80',
                  replyBar: 'bg-white border-slate-200',
                  pinnedBanner: 'bg-white/95 border-slate-200',
                  scrollBtn: 'bg-white border-slate-200 text-[#54656f] hover:bg-slate-50',
                  drawerBg: 'bg-white border-slate-200 text-[#111b21]',
                  drawerCard: 'bg-[#f0f2f5] border-slate-200',
                  subtleHover: 'hover:bg-black/[0.06]',
                  divider: 'border-slate-200',
                  avatarGradient: 'from-[#00a884] to-[#005c4b]',
                  accentBg: 'bg-[#00a884]',
                  accentBgHover: 'hover:bg-[#029474]',
                  accentText: 'text-[#00a884]',
                  accentSoft: 'bg-[#00a884]/15 text-[#00a884]',
                  accentSoftBorder: 'bg-[#00a884]/20 text-[#00a884] border-[#00a884]/35',
                  accentBorder: 'border-[#00a884]',
                  accentRing: 'ring-[#00a884]',
                  accentCheckbox: 'accent-[#00a884]',
                  secondaryText: 'text-[#0284c7]',
                  secondaryBg: 'bg-[#0284c7]',
                  secondarySoft: 'bg-[#0284c7]/15 text-[#0284c7]',
                  accentHex: '#00a884',
                  secondaryHex: '#0284c7',
                  onlineRing: 'ring-white',
                };

  const scrollToBottom = (smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' });
    setShowScrollDown(false);
    setUnseenWhileScrolled(0);
    setInitialUnreadCutoff('');
  };

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distance < 120;
    isNearBottomRef.current = nearBottom;
    setShowScrollDown(!nearBottom);
    if (nearBottom) setUnseenWhileScrolled(0);
  };

  const jumpToMessage = (id: string) => {
    const node = document.getElementById(`chat-msg-${id}`);
    if (!node) {
      notifyToast('That older message is outside the latest 200 messages loaded.');
      return;
    }
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(id);
    window.setTimeout(() => setHighlightedMsgId((cur) => (cur === id ? null : cur)), 1700);
  };

  const handlePinnedBannerClick = () => {
    if (!activePinned) return;
    jumpToMessage(activePinned.id);
    if (pinnedMessages.length > 1) {
      setPinCycleIdx((i) => (i + 1) % pinnedMessages.length);
    }
  };

  const toggleStar = (msgId: string) => {
    setStarredIds((prev) => {
      const next = prev.includes(msgId) ? prev.filter((x) => x !== msgId) : [...prev, msgId];
      try {
        localStorage.setItem(starStorageKey, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyText = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      notifyToast('Copied to clipboard.');
    } catch {
      notifyToast('Could not access clipboard.');
    }
  };

  // Safe async wrappers catching Firestore rule rejections cleanly
  const handleToggleReactionSafe = async (msg: ChatMessage, emoji: string) => {
    try {
      await onToggleReaction(msg, emoji);
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not update reaction.'));
    }
  };

  const handleVotePollSafe = async (msg: ChatMessage, optionIndex: number) => {
    try {
      await onVotePoll(msg, optionIndex);
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not record vote.'));
    }
  };

  const handleTogglePinSafe = async (msg: ChatMessage, opts?: { notifyGroup?: boolean }) => {
    try {
      await onTogglePin(msg, opts);
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not update pinned status.'));
    }
  };

  const handleUnpinAllSafe = async (list: ChatMessage[]) => {
    try {
      await onUnpinAll(list);
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not unpin all messages.'));
    }
  };

  const handleDeleteMessageSafe = async (msg: ChatMessage) => {
    try {
      await onDeleteMessage(msg);
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not delete message.'));
    }
  };

  const handleForwardMessage = async (msg: ChatMessage) => {
    try {
      await onSendMessage(msg.text, {
        forwardedFrom: msg.senderName,
        attachment: msg.attachment,
      });
      notifyToast(`Forwarded message from ${msg.senderName}.`);
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not forward message.'));
    }
  };

  const handleTextChange = (val: string) => {
    setText(val);
    const el = inputRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
    }
    const cursorPos = el?.selectionStart ?? val.length;
    const beforeCursor = val.slice(0, cursorPos);
    const mentionMatch = beforeCursor.match(/(?:^|\s)@([A-Za-z0-9_.\-]{0,24})$/);
    setMentionQuery(mentionMatch ? mentionMatch[1] : null);

    if (!canParticipate) return;
    if (!val.trim()) {
      onTypingStop();
      return;
    }
    const now = Date.now();
    if (now - lastTypingPingRef.current >= 2500) {
      lastTypingPingRef.current = now;
      onTypingPing();
    }
  };

  const insertMention = (name: string) => {
    const cleanName = name.replace(/\s+/g, '');
    const el = inputRef.current;
    const cursorPos = el?.selectionStart ?? text.length;
    const before = text.slice(0, cursorPos).replace(/@[A-Za-z0-9_.\-]*$/, `@${cleanName} `);
    const after = text.slice(cursorPos);
    setText(`${before}${after}`);
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const wrapSelectionFormat = (marker: string) => {
    const el = inputRef.current;
    if (!el) return;
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const selected = text.slice(start, end);
    const next = selected
      ? `${text.slice(0, start)}${marker}${selected}${marker}${text.slice(end)}`
      : `${text.slice(0, start)}${marker}text${marker}${text.slice(end)}`;
    setText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = selected ? start + selected.length + marker.length * 2 : start + marker.length;
      el.setSelectionRange(cursor, selected ? cursor : cursor + 4);
    });
  };

  const handlePickFile = async (file: File) => {
    setAttachMenuOpen(false);
    const fileType = inferFileType(file);
    const sizeLabel = formatBytesLabel(file.size);
    const maxBytes = maxDriveFileMb * 1024 * 1024;
    if (file.size > maxBytes) {
      notifyToast(`File exceeds ${maxDriveFileMb} MB limit.`);
      return;
    }

    if (canParticipate && onUploadDriveFile) {
      setUploadingFile(10);
      try {
        const res = await onUploadDriveFile(file, (pct) => setUploadingFile(pct));
        setPendingAttachment({
          title: file.name,
          fileType: res.fileType || fileType,
          sizeLabel: res.sizeLabel || sizeLabel,
          url: res.url,
          downloadUrl: res.downloadUrl,
          driveFileId: res.driveFileId,
          storageAccountEmail: res.storageAccountEmail || authUser?.email || undefined,
          fileName: res.fileName || file.name,
          folderName: res.folderName,
          mimeType: file.type || undefined,
          storageProvider: 'drive',
        });
        notifyToast(
          `Shared via ${res.storageAccountEmail || authUser?.email || 'your Google Drive'}.`
        );
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg !== 'DRIVE_AUTH_REQUIRED') {
          notifyToast(msg || 'Drive upload failed.');
          return;
        }
      } finally {
        setUploadingFile(null);
      }
    }

    // Fallback if Drive permission was declined/blocked: auto-compress images or send <= 420 KB inline
    if (file.type.startsWith('image/') && file.size > 400 * 1024) {
      const compressed = await compressImageToDataUrl(file);
      if (compressed) {
        setPendingAttachment({
          title: file.name,
          fileType: 'IMG',
          sizeLabel: `${sizeLabel} (compressed)`,
          url: '',
          dataContent: compressed,
          mimeType: 'image/jpeg',
          storageProvider: 'inline',
        });
        notifyToast('Image compressed and ready to send.');
        return;
      }
    }

    if (file.size > 420 * 1024) {
      notifyToast(
        `Authorize Google Drive (${authUser?.email || 'your Google account'}) to share files over 420 KB.`
      );
      setAttachMenuOpen(true);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl || dataUrl.length > 640000) {
        notifyToast('File too large for inline send. Connect Google Drive to share large files.');
        return;
      }
      setPendingAttachment({
        title: file.name,
        fileType,
        sizeLabel,
        url: '',
        dataContent: dataUrl,
        mimeType: file.type || undefined,
        storageProvider: 'inline',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSaveInlineToMyDrive = async (msgId: string, att: ChatAttachment) => {
    if (!onUploadDriveFile || !att.dataContent || savingToDriveMsgId) return;
    setSavingToDriveMsgId(msgId);
    try {
      const file = dataUrlToFile(att.dataContent, att.fileName || att.title, att.mimeType);
      const res = await onUploadDriveFile(file, () => {});
      notifyToast(
        `Saved "${att.title}" to ${res.storageAccountEmail || authUser?.email || 'your Google Drive'}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      notifyToast(
        msg === 'DRIVE_AUTH_REQUIRED'
          ? `Authorize Google Drive (${authUser?.email || 'your account'}) to save files.`
          : msg || 'Could not save file to Google Drive.'
      );
    } finally {
      setSavingToDriveMsgId(null);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void handlePickFile(new File([file], `pasted-image-${Date.now()}.png`, { type: file.type }));
          break;
        }
      }
    }
  };

  const handleSend = async () => {
    const clean = text.trim();
    if (editingMsg) {
      if (!clean || sending) return;
      setSending(true);
      try {
        await onEditMessage(editingMsg, clean);
        setEditingMsg(null);
        setText('');
        if (inputRef.current) inputRef.current.style.height = 'auto';
        onTypingStop();
      } catch (err) {
        notifyToast(extractReadableError(err, 'Failed to edit message.'));
      } finally {
        setSending(false);
      }
      return;
    }

    if ((!clean && !pendingAttachment) || !canParticipate || sending) return;
    setSending(true);
    try {
      await onSendMessage(clean || pendingAttachment?.title || 'Attachment', {
        replyTo,
        attachment: pendingAttachment || undefined,
      });
      setText('');
      if (inputRef.current) inputRef.current.style.height = 'auto';
      setReplyTo(null);
      setPendingAttachment(null);
      setComposerEmojiOpen(false);
      setAttachMenuOpen(false);
      setInitialUnreadCutoff('');
      onTypingStop();
      isNearBottomRef.current = true;
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not send message. Please try again.'));
    } finally {
      setSending(false);
    }
  };

  const handleCreatePoll = async () => {
    const q = pollQuestion.trim();
    const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || opts.length < 2) {
      notifyToast('Enter a poll question and at least 2 options.');
      return;
    }
    setSending(true);
    try {
      await onSendMessage(`Poll: ${q}`, {
        poll: {
          question: q,
          options: opts.slice(0, 6),
          allowMultiple: pollAllowMultiple,
          votes: {},
        },
      });
      setPollModalOpen(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollAllowMultiple(false);
      isNearBottomRef.current = true;
    } catch (err) {
      notifyToast(extractReadableError(err, 'Could not send poll.'));
    } finally {
      setSending(false);
    }
  };

  const handleAttachLink = () => {
    const rawUrl = linkUrlInput.trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      notifyToast('Enter a valid URL starting with https:// or http://');
      return;
    }
    setPendingAttachment({
      title: linkTitleInput.trim() || rawUrl,
      fileType: 'LINK',
      sizeLabel: 'Web Link',
      url: rawUrl,
      storageProvider: 'link',
    });
    setLinkModalOpen(false);
    setLinkUrlInput('');
    setLinkTitleInput('');
  };

  const jumpSearchMatch = (dir: 1 | -1) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (searchMatchCursor + dir + searchMatches.length) % searchMatches.length;
    setSearchMatchCursor(nextIdx);
    jumpToMessage(searchMatches[nextIdx].id);
  };

  const filteredEmojis = useMemo(() => {
    const q = emojiSearch.trim().toLowerCase();
    if (!q) {
      return EMOJI_CATEGORIES.find((c) => c.id === emojiCategory)?.emojis || EMOJI_CATEGORIES[0].emojis;
    }
    return EMOJI_CATEGORIES.flatMap((c) => c.emojis);
  }, [emojiCategory, emojiSearch]);

  const openMessageMenu = (msg: ChatMessage, el: HTMLElement) => {
    closeTransientPopovers();
    const r = el.getBoundingClientRect();
    setActiveActionMenu({
      msg,
      anchorRect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
    });
  };

  const toggleInspector = (tab: InspectorTab) => {
    setMenuOpen(false);
    setInspectorTab((cur) => (cur === tab ? null : tab));
  };

  // Sign-in gate when signed out
  if (!canParticipate) {
    return (
      <div className={`h-[100dvh] w-full flex flex-col ${theme.shell}`}>
        <header className={`px-3 sm:px-4 h-[58px] border-b flex items-center gap-3 shrink-0 ${theme.header}`}>
          <button
            type="button"
            onClick={onExitChat}
            aria-label="Back to Course Hub"
            className={`cursor-pointer w-11 h-11 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className={`text-[1rem] font-semibold ${theme.headerText}`}>{resolvedChatName}</h1>
            <p className={`text-[0.75rem] ${theme.headerMuted}`}>Batch Group Chat</p>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <section className={`rounded-2xl border p-7 sm:p-10 text-center space-y-4 max-w-md w-full ${theme.header}`}>
            <div className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${theme.accentSoft}`}>
              <DuotoneChatIcon className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className={`text-[1.25rem] font-bold ${theme.headerText}`}>Batch Group Chat</h2>
              <p className={`text-[0.875rem] ${theme.headerMuted}`}>
                Only signed-in Google student and Admin accounts can access, read, and send messages in Group Chat.
              </p>
            </div>
            <div className="pt-1 flex flex-col items-center gap-3">
              <GoogleSignInButton onClick={() => void onSignIn()} label="Sign in with Google to Access Chat" />
              <button
                type="button"
                onClick={onExitChat}
                className={`cursor-pointer text-[0.8125rem] font-medium px-4 py-2 rounded-lg ${theme.accentText} ${theme.subtleHover}`}
              >
                Return to Course Hub
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Reusable Inspector Body (shared by PC Docked Right Pane and Mobile Slide-Over Sheet)
  const renderInspectorContent = () => {
    if (!inspectorTab) return null;
    const inspectorTabs: Array<{ id: InspectorTab; label: string; count?: number }> = [
      { id: 'pins', label: 'Pins', count: pinnedMessages.length },
      { id: 'starred', label: 'Starred', count: starredMessages.length },
      { id: 'media', label: 'Media' },
      { id: 'members', label: 'People', count: participants.length },
      { id: 'theme', label: 'Theme' },
    ];

    return (
      <div className={`flex flex-col h-full ${theme.drawerBg}`}>
        {/* Inspector Header */}
        <div className={`px-3 h-[58px] border-b flex items-center justify-between gap-2 shrink-0 ${theme.header}`}>
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setInspectorTab(null)}
              aria-label="Close panel"
              className={`cursor-pointer lg:hidden w-10 h-10 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-[0.9688rem] font-semibold truncate">
              {inspectorTab === 'pins' && `Pinned Messages (${pinnedMessages.length})`}
              {inspectorTab === 'starred' && `Starred Messages (${starredMessages.length})`}
              {inspectorTab === 'media' && 'Shared Media, Docs & Links'}
              {inspectorTab === 'members' && `Members (${participants.length})`}
              {inspectorTab === 'theme' && 'Chat Appearance & Audio'}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {inspectorTab === 'pins' && (() => {
              const removablePins = isAdmin
                ? pinnedMessages
                : pinnedMessages.filter((pm) => !isChatMessagePinnedByAdmin(pm));
              if (removablePins.length === 0) return null;
              return (
                <button
                  type="button"
                  onClick={() => void handleUnpinAllSafe(removablePins)}
                  className="cursor-pointer px-2.5 py-1.5 rounded-lg text-[0.75rem] font-semibold text-rose-400 hover:bg-rose-500/15 whitespace-nowrap"
                >
                  {removablePins.length < pinnedMessages.length ? 'Unpin Others' : 'Unpin All'}
                </button>
              );
            })()}
            <button
              type="button"
              onClick={() => setInspectorTab(null)}
              aria-label="Close panel"
              className={`cursor-pointer w-9 h-9 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inspector Tab Strip */}
        <div className={`px-2.5 py-2 border-b grid grid-cols-5 gap-1 shrink-0 ${theme.divider}`}>
          {inspectorTabs.map((t) => {
            const active = inspectorTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInspectorTab(t.id)}
                className={`cursor-pointer py-1.5 px-1 rounded-lg text-[0.7188rem] font-semibold truncate transition-colors ${
                  active ? `${theme.accentBg} text-white` : `${theme.headerMuted} ${theme.subtleHover}`
                }`}
              >
                {t.label}
                {typeof t.count === 'number' && t.count > 0 ? ` (${t.count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Inspector Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {inspectorTab === 'pins' && (
            pinnedMessages.length === 0 ? (
              <div className={`rounded-xl border p-6 text-center space-y-1.5 ${theme.drawerCard}`}>
                <Pin className={`w-7 h-7 mx-auto opacity-80 ${theme.accentText}`} />
                <p className="text-[0.875rem] font-semibold">No pinned messages</p>
                <p className={`text-[0.7813rem] ${theme.headerMuted}`}>
                  Open any message menu and choose Pin Message to feature important notes, announcements, or deadlines here.
                </p>
              </div>
            ) : (
              pinnedMessages.map((pm, idx) => {
                const lockedByAdmin = isChatMessagePinnedByAdmin(pm);
                return (
                <div key={pm.id} className={`rounded-xl border p-3.5 space-y-2 ${theme.drawerCard}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[0.75rem] font-semibold truncate ${theme.accentText}`}>
                      #{idx + 1} · {pm.senderName}
                    </span>
                    <span className={`text-[0.6875rem] tabular-nums shrink-0 ${theme.headerMuted}`}>
                      {formatDayLabel(pm.createdAt)} · {formatBubbleTime(pm.createdAt)}
                    </span>
                  </div>
                  <p className="text-[0.8438rem] whitespace-pre-wrap break-words">
                    {pm.poll
                      ? `Poll: ${pm.poll.question}`
                      : pm.attachment
                        ? `${pm.attachment.fileType}: ${pm.attachment.title}${pm.text && pm.text !== pm.attachment.title ? `\n${pm.text}` : ''}`
                        : pm.text}
                  </p>
                  {(pm.pinnedBy || lockedByAdmin) && (
                    <p className={`text-[0.6875rem] inline-flex items-center gap-1 ${lockedByAdmin ? 'text-amber-500 dark:text-amber-300 font-semibold' : theme.headerMuted}`}>
                      {lockedByAdmin && <Lock className="w-3 h-3 shrink-0" />}
                      <span>
                        {lockedByAdmin
                          ? `Pinned by Admin${pm.pinnedAt ? ` · ${formatDayLabel(pm.pinnedAt)}` : ''}${!isAdmin ? ' · Locked' : ''}`
                          : `Pinned by ${pm.pinnedBy}${pm.pinnedAt ? ` · ${formatDayLabel(pm.pinnedAt)}` : ''}`}
                      </span>
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (window.innerWidth < 1024) setInspectorTab(null);
                        jumpToMessage(pm.id);
                      }}
                      className={`cursor-pointer px-3 py-1.5 rounded-lg text-[0.75rem] font-semibold ${theme.accentSoft}`}
                    >
                      Jump to message
                    </button>
                    {lockedByAdmin && !isAdmin ? (
                      <span
                        title="Pinned by Admin — cannot be unpinned"
                        className="px-2.5 py-1.5 rounded-lg text-[0.75rem] font-semibold text-amber-500 dark:text-amber-300 inline-flex items-center gap-1"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Locked</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleTogglePinSafe(pm)}
                        className="cursor-pointer px-2.5 py-1.5 rounded-lg text-[0.75rem] font-semibold text-rose-400 hover:bg-rose-500/15"
                      >
                        Unpin
                      </button>
                    )}
                  </div>
                </div>
                );
              })
            )
          )}

          {inspectorTab === 'starred' && (
            starredMessages.length === 0 ? (
              <div className={`rounded-xl border p-6 text-center space-y-1.5 ${theme.drawerCard}`}>
                <Star className="w-7 h-7 mx-auto text-amber-400 opacity-75" />
                <p className="text-[0.875rem] font-semibold">No starred messages</p>
                <p className={`text-[0.7813rem] ${theme.headerMuted}`}>
                  Star any message to save formulas, notes, or deadlines privately for quick lookup.
                </p>
              </div>
            ) : (
              starredMessages.map((sm) => (
                <div key={sm.id} className={`rounded-xl border p-3.5 space-y-2 ${theme.drawerCard}`}>
                  <div className="flex items-center justify-between gap-2 text-[0.75rem]">
                    <span className={`font-semibold truncate ${theme.secondaryText}`}>{sm.senderName}</span>
                    <span className={`tabular-nums shrink-0 ${theme.headerMuted}`}>
                      {formatDayLabel(sm.createdAt)} · {formatBubbleTime(sm.createdAt)}
                    </span>
                  </div>
                  <p className="text-[0.8438rem] break-words whitespace-pre-wrap">{sm.text}</p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (window.innerWidth < 1024) setInspectorTab(null);
                        jumpToMessage(sm.id);
                      }}
                      className={`cursor-pointer px-3 py-1.5 rounded-lg text-[0.75rem] font-semibold ${theme.accentSoft}`}
                    >
                      Go to message
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStar(sm.id)}
                      className="cursor-pointer px-2.5 py-1.5 rounded-lg text-[0.75rem] font-semibold text-amber-400 hover:bg-amber-500/15"
                    >
                      Unstar
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {inspectorTab === 'media' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/15">
                {(
                  [
                    { id: 'media', label: `Photos (${sharedMedia.length})` },
                    { id: 'docs', label: `Docs (${sharedDocs.length})` },
                    { id: 'links', label: `Links (${sharedLinks.length})` },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setMediaSubTab(st.id)}
                    className={`cursor-pointer py-1.5 px-2 rounded-lg text-[0.75rem] font-semibold truncate ${
                      mediaSubTab === st.id ? `${theme.accentBg} text-white` : theme.headerMuted
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {mediaSubTab === 'media' && (
                sharedMedia.length === 0 ? (
                  <p className={`text-center py-8 text-[0.8125rem] ${theme.headerMuted}`}>
                    No photos or videos shared yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {sharedMedia.map((m) => {
                      const thumbSrc = resolveInlineImageSrc(m.attachment);
                      const isVid =
                        m.attachment?.fileType === 'VIDEO' ||
                        Boolean(m.attachment?.mimeType?.startsWith('video/'));
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (window.innerWidth < 1024) setInspectorTab(null);
                            jumpToMessage(m.id);
                          }}
                          className="cursor-pointer relative aspect-square rounded-lg overflow-hidden bg-slate-900/60 border border-white/10 hover:opacity-90"
                        >
                          {thumbSrc && !failedThumbMsgIds[`grid-${m.id}`] ? (
                            <img
                              src={thumbSrc}
                              alt={m.attachment?.title || 'Shared media'}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedThumbMsgIds((prev) => ({ ...prev, [`grid-${m.id}`]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/60">
                              {isVid ? <Film className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
                            </div>
                          )}
                          {isVid && (
                            <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                              <span className="w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center">
                                <Play className="w-4 h-4 ml-0.5 fill-current" />
                              </span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )
              )}

              {mediaSubTab === 'docs' && (
                sharedDocs.length === 0 ? (
                  <p className={`text-center py-8 text-[0.8125rem] ${theme.headerMuted}`}>
                    No documents shared yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sharedDocs.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (window.innerWidth < 1024) setInspectorTab(null);
                          jumpToMessage(m.id);
                        }}
                        className={`cursor-pointer w-full text-left p-2.5 rounded-xl border flex items-center justify-between gap-2 ${theme.drawerCard}`}
                      >
                        <div className="min-w-0">
                          <p className="text-[0.8125rem] font-semibold truncate">{m.attachment?.title}</p>
                          <p className={`text-[0.6875rem] ${theme.headerMuted}`}>
                            {m.attachment?.fileType} · {m.attachment?.sizeLabel} · {m.senderName}
                          </p>
                        </div>
                        <FileText className={`w-4 h-4 shrink-0 ${theme.accentText}`} />
                      </button>
                    ))}
                  </div>
                )
              )}

              {mediaSubTab === 'links' && (
                sharedLinks.length === 0 ? (
                  <p className={`text-center py-8 text-[0.8125rem] ${theme.headerMuted}`}>
                    No links shared yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sharedLinks.map((lnk, idx) => (
                      <a
                        key={`${lnk.msg.id}-${idx}`}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between gap-2 ${theme.drawerCard}`}
                      >
                        <div className="min-w-0">
                          <p className={`text-[0.8125rem] font-semibold truncate ${theme.accentText}`}>{lnk.title}</p>
                          <p className={`text-[0.6875rem] truncate ${theme.headerMuted}`}>
                            Shared by {lnk.msg.senderName}
                          </p>
                        </div>
                        <ExternalLink className={`w-4 h-4 shrink-0 ${theme.accentText}`} />
                      </a>
                    ))}
                  </div>
                )
              )}
            </div>
          )}

          {inspectorTab === 'members' && (
            <div className="space-y-3">
              <div className={`rounded-xl border p-3.5 space-y-3 ${theme.drawerCard}`}>
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {chatAvatarUrl && !avatarFailed ? (
                      <img
                        src={chatAvatarUrl}
                        alt={resolvedChatName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="w-12 h-12 rounded-full object-cover shrink-0 shadow-xs"
                      />
                    ) : (
                      <div
                        className={`w-12 h-12 rounded-full bg-gradient-to-br ${theme.avatarGradient} flex items-center justify-center text-white shrink-0`}
                      >
                        <Users className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] font-bold truncate">{resolvedChatName}</p>
                      <p className={`text-[0.75rem] tabular-nums ${theme.headerMuted}`}>
                        {onlineCount} online · {participants.length} active members · {messages.length} messages
                      </p>
                    </div>
                  </div>
                  {isAdmin && onUpdateChatBranding && (
                    <button
                      type="button"
                      onClick={() => setEditingGroupInfo((v) => !v)}
                      title="Edit group name & photo"
                      className={`cursor-pointer px-2.5 py-1.5 rounded-lg text-[0.75rem] font-semibold inline-flex items-center gap-1.5 shrink-0 ${theme.accentSoft}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{editingGroupInfo ? 'Close' : 'Edit'}</span>
                    </button>
                  )}
                </div>

                {isAdmin && onUpdateChatBranding && editingGroupInfo && (
                  <div className={`pt-3 border-t space-y-2.5 ${theme.divider}`}>
                    <input
                      ref={groupPhotoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        const dataUrl = await compressBrandingImageToDataUrl(file, 256, 140_000);
                        if (!dataUrl) {
                          notifyToast('Could not process that image. Try a smaller PNG or JPG.');
                          return;
                        }
                        setDraftChatAvatar(dataUrl);
                      }}
                    />
                    <div className="flex items-center gap-2.5">
                      {draftChatAvatar.trim() ? (
                        <img
                          src={draftChatAvatar}
                          alt="Group photo preview"
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover shrink-0 border border-white/20"
                        />
                      ) : (
                        <div
                          className={`w-11 h-11 rounded-full bg-gradient-to-br ${theme.avatarGradient} flex items-center justify-center text-white shrink-0`}
                        >
                          <Users className="w-5 h-5" />
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => groupPhotoInputRef.current?.click()}
                          className={`cursor-pointer px-2.5 py-1.5 rounded-lg text-[0.75rem] font-semibold inline-flex items-center gap-1.5 ${theme.accentBg} ${theme.accentBgHover} text-white`}
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Upload Photo</span>
                        </button>
                        {draftChatAvatar.trim() && (
                          <button
                            type="button"
                            onClick={() => setDraftChatAvatar('')}
                            className="cursor-pointer px-2.5 py-1.5 rounded-lg text-[0.75rem] font-semibold text-rose-400 hover:bg-rose-500/15"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    <label className="block">
                      <span className={`text-[0.7188rem] font-semibold ${theme.headerMuted}`}>
                        Group Chat Name
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={draftChatName}
                        onChange={(e) => setDraftChatName(e.target.value)}
                        placeholder={siteBrandName || 'Agricultural Science 251'}
                        className={`mt-1 w-full px-3 py-1.5 rounded-lg text-[0.8125rem] outline-none ${theme.inputBg}`}
                      />
                    </label>
                    <label className="block">
                      <span className={`text-[0.7188rem] font-semibold ${theme.headerMuted}`}>
                        Or Photo Image URL
                      </span>
                      <input
                        type="url"
                        value={draftChatAvatar.startsWith('data:') ? '' : draftChatAvatar}
                        onChange={(e) => setDraftChatAvatar(e.target.value)}
                        placeholder="https://... (optional)"
                        className={`mt-1 w-full px-3 py-1.5 rounded-lg text-[0.8125rem] outline-none ${theme.inputBg}`}
                      />
                    </label>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftChatName(chatName || '');
                          setDraftChatAvatar(chatAvatarUrl || '');
                          setEditingGroupInfo(false);
                        }}
                        className={`cursor-pointer px-3 py-1.5 rounded-lg text-[0.7813rem] font-medium ${theme.subtleHover}`}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingGroupInfo}
                        onClick={async () => {
                          setSavingGroupInfo(true);
                          try {
                            const ok = await onUpdateChatBranding({
                              chatName: draftChatName.trim(),
                              chatAvatarUrl: draftChatAvatar.trim(),
                            });
                            if (ok !== false) {
                              setEditingGroupInfo(false);
                              notifyToast('Group chat name & photo updated.');
                            }
                          } finally {
                            setSavingGroupInfo(false);
                          }
                        }}
                        className={`cursor-pointer px-3.5 py-1.5 rounded-lg text-[0.7813rem] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60 ${theme.accentBg} ${theme.accentBgHover}`}
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingGroupInfo ? 'Saving…' : 'Save'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                {participants.map((p) => (
                  <div
                    key={p.uid}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${theme.drawerCard}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <span
                          className="w-9 h-9 rounded-full flex items-center justify-center text-white text-[0.8125rem] font-bold"
                          style={{ backgroundColor: getSenderColor(p.uid) }}
                        >
                          {p.name.charAt(0).toUpperCase()}
                        </span>
                        {p.online && (
                          <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ${theme.accentBg} ring-2 ${theme.onlineRing}`} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[0.8438rem] font-semibold truncate">{p.name}</p>
                        <p className={`text-[0.6875rem] ${theme.headerMuted}`}>
                          {p.role === 'admin' ? 'Group Admin' : 'Student'}
                          {p.online ? ' · Online now' : ''}
                        </p>
                      </div>
                    </div>
                    {p.role === 'admin' && <ShieldCheck className={`w-4 h-4 shrink-0 ${theme.accentText}`} />}
                  </div>
                ))}
              </div>
            </div>
          )}

          {inspectorTab === 'theme' && (
            <div className="space-y-3">
              <div className={`rounded-xl border p-3.5 space-y-3 ${theme.drawerCard}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[0.8125rem] font-semibold">Chat Accent &amp; Theme</p>
                  <span className={`inline-flex items-center gap-1 text-[0.7188rem] font-semibold ${theme.accentText}`}>
                    {isDark ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    <span>{isDark ? 'Dark Mode' : 'Light Mode'}</span>
                  </span>
                </div>
                <p className={`text-[0.75rem] ${theme.headerMuted}`}>
                  Light &amp; Dark appearance automatically follows your main site Color Mode setting.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {WALLPAPER_PRESETS.map((wp) => (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => setWallpaper(wp.id)}
                      className={`cursor-pointer px-3 py-2.5 rounded-xl border text-[0.7813rem] font-medium flex items-center gap-2 ${
                        wallpaper === wp.id
                          ? `${theme.accentBorder} ${theme.accentSoft}`
                          : `${theme.divider}`
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: isDark ? wp.swatchDark : wp.swatchLight }}
                      />
                      <span className="truncate">{wp.label}</span>
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-between text-[0.8438rem] cursor-pointer pt-1">
                  <span>Incoming message sound</span>
                  <input
                    type="checkbox"
                    checked={soundEnabled}
                    onChange={(e) => setSoundEnabled(e.target.checked)}
                    className={`${theme.accentCheckbox} w-4 h-4`}
                  />
                </label>
              </div>

              {onConnectDrive && (
                <div className={`rounded-xl border p-3.5 space-y-2 ${theme.drawerCard}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.8125rem] font-semibold flex items-center gap-2">
                      <HardDrive className={`w-4 h-4 ${theme.accentText}`} />
                      <span>Student Google Drive</span>
                    </span>
                    <span
                      className={`text-[0.7188rem] font-semibold ${
                        driveConnected ? theme.accentText : 'text-amber-400'
                      }`}
                    >
                      {driveConnected ? 'Connected' : 'Ready to Connect'}
                    </span>
                  </div>
                  {authUser?.email && (
                    <p className={`text-[0.75rem] font-medium truncate ${theme.headerText}`}>
                      Drive ID: {authUser.email}
                    </p>
                  )}
                  <p className={`text-[0.75rem] ${theme.headerMuted}`}>
                    {driveConnected
                      ? `Files you share in Group Chat (up to ${maxDriveFileMb} MB) upload directly to your Drive.`
                      : `Auto-connects ${authUser?.email || 'your student Drive ID'} when you share or save files in chat.`}
                  </p>
                  {!driveConnected && (
                    <button
                      type="button"
                      onClick={() => void onConnectDrive()}
                      className={`cursor-pointer w-full py-2 rounded-xl text-white text-[0.8125rem] font-semibold ${theme.accentBg} ${theme.accentBgHover}`}
                    >
                      Connect {authUser?.email ? authUser.email.split('@')[0] : 'My'} Drive
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Compute desktop smart popover position outside overflow container
  const desktopMenuCoords = (() => {
    if (!activeActionMenu || typeof window === 'undefined') return null;
    const { anchorRect } = activeActionMenu;
    const menuWidth = 236;
    const estHeight = 360;
    const openUp = anchorRect.bottom + estHeight > window.innerHeight - 16 && anchorRect.top > estHeight;
    const top = openUp
      ? Math.max(12, anchorRect.top - estHeight - 6)
      : Math.min(window.innerHeight - estHeight - 12, anchorRect.bottom + 6);
    const left = Math.min(
      Math.max(12, anchorRect.right - menuWidth),
      Math.max(12, window.innerWidth - menuWidth - 12)
    );
    return { top, left };
  })();

  return (
    <div className={`relative flex flex-col w-full h-[100dvh] overflow-hidden select-text ${theme.shell}`}>
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf,.doc,.docx,.ppt,.pptx,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handlePickFile(f);
          e.target.value = '';
        }}
      />

      {/* Full-Screen Top Header */}
      <header
        className={`px-2 sm:px-4 h-[58px] sm:h-[62px] border-b flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 z-30 ${theme.header}`}
      >
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExitChat}
            aria-label="Back to Course Hub"
            title="Back to Course Hub"
            className={`cursor-pointer w-11 h-11 rounded-full inline-flex items-center justify-center shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-current ${theme.headerMuted} ${theme.subtleHover}`}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => toggleInspector('members')}
            className={`cursor-pointer flex items-center gap-2.5 min-w-0 flex-1 text-left py-1 pr-2 rounded-xl transition-colors ${theme.subtleHover}`}
          >
            {chatAvatarUrl && !avatarFailed ? (
              <img
                src={chatAvatarUrl}
                alt={resolvedChatName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover shrink-0 shadow-xs"
              />
            ) : (
              <div
                className={`w-10 h-10 rounded-full bg-gradient-to-br ${theme.avatarGradient} flex items-center justify-center text-white font-bold shrink-0 shadow-xs`}
              >
                <Users className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className={`text-[0.9688rem] font-semibold leading-tight truncate ${theme.headerText}`}>
                {resolvedChatName}
              </h1>
              <p
                className={`text-[0.75rem] leading-tight mt-0.5 truncate tabular-nums ${
                  activeTypers.length > 0 ? `${theme.accentText} font-medium` : theme.headerMuted
                }`}
              >
                {activeTypers.length > 0
                  ? activeTypers.length === 1
                    ? `${activeTypers[0].displayName} is typing...`
                    : `${activeTypers.slice(0, 2).map((t) => t.displayName).join(', ')} are typing...`
                  : `${onlineCount > 0 ? `${onlineCount} online · ` : ''}${participants.length} members · info`}
              </p>
            </div>
          </button>
        </div>

        {/* Direct Header Quick Tools (discoverable on both PC & Phone) */}
        <div ref={headerMenuWrapRef} className="relative flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              closeTransientPopovers();
              setSearchOpen((v) => !v);
              setSearchMatchCursor(0);
              if (searchOpen) setSearchQuery('');
            }}
            aria-label="Search messages"
            title="Search messages"
            className={`cursor-pointer w-10 h-10 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center transition-colors ${
              searchOpen ? theme.accentSoft : `${theme.headerMuted} ${theme.subtleHover}`
            }`}
          >
            <Search className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => toggleInspector('pins')}
            aria-label={`Pinned messages (${pinnedMessages.length})`}
            title={`Pinned messages (${pinnedMessages.length})`}
            className={`cursor-pointer h-10 px-2 sm:px-2.5 rounded-full items-center gap-1 transition-colors ${
              pinnedMessages.length > 0 ? 'inline-flex' : 'hidden md:inline-flex'
            } ${
              inspectorTab === 'pins'
                ? theme.accentSoft
                : pinnedMessages.length > 0
                  ? `${theme.accentText} ${theme.subtleHover}`
                  : `${theme.headerMuted} ${theme.subtleHover}`
            }`}
          >
            <Pin className="w-[17px] h-[17px]" fill={pinnedMessages.length > 0 ? 'currentColor' : 'none'} />
            <span className="text-[0.75rem] font-bold tabular-nums">{pinnedMessages.length}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleInspector('starred')}
            aria-label="Starred messages"
            title={`Starred (${starredMessages.length})`}
            className={`cursor-pointer hidden md:inline-flex h-10 px-2.5 rounded-full items-center gap-1 transition-colors ${
              inspectorTab === 'starred'
                ? 'bg-amber-500/15 text-amber-400'
                : `${theme.headerMuted} ${theme.subtleHover}`
            }`}
          >
            <Star className="w-[17px] h-[17px]" />
            {starredMessages.length > 0 && (
              <span className="text-[0.75rem] font-bold tabular-nums">{starredMessages.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              closeTransientPopovers();
              setPollModalOpen(true);
            }}
            aria-label="Create poll"
            title="Create poll"
            className={`cursor-pointer hidden md:inline-flex w-10 h-10 rounded-full items-center justify-center transition-colors ${theme.headerMuted} ${theme.subtleHover}`}
          >
            <BarChart3 className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => toggleInspector(inspectorTab ? inspectorTab : 'media')}
            aria-label={inspectorTab ? 'Close side panel' : 'Open group info & media panel'}
            title={inspectorTab ? 'Close side panel' : 'Group Info, Media & Settings'}
            className={`cursor-pointer hidden lg:inline-flex w-10 h-10 rounded-full items-center justify-center transition-colors ${
              inspectorTab ? theme.accentSoft : `${theme.headerMuted} ${theme.subtleHover}`
            }`}
          >
            {inspectorTab ? <PanelRightClose className="w-[18px] h-[18px]" /> : <PanelRightOpen className="w-[18px] h-[18px]" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setAttachMenuOpen(false);
              setComposerEmojiOpen(false);
              setActiveActionMenu(null);
              setMenuOpen((v) => !v);
            }}
            aria-label="More chat options"
            title="More options"
            className={`cursor-pointer w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors ${
              menuOpen ? theme.accentSoft : `${theme.headerMuted} ${theme.subtleHover}`
            }`}
          >
            <MoreVertical className="w-[18px] h-[18px]" />
          </button>

          {menuOpen && (
            <div
              className={`absolute right-0 top-full mt-1.5 w-60 rounded-xl border shadow-2xl py-1.5 z-50 ${theme.popover}`}
            >
              <button
                type="button"
                onClick={() => toggleInspector('media')}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <ImageIcon className={`w-4 h-4 ${theme.accentText}`} />
                <span>Media, Docs &amp; Links</span>
              </button>
              <button
                type="button"
                onClick={() => toggleInspector('pins')}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center justify-between gap-2 ${theme.subtleHover}`}
              >
                <span className="flex items-center gap-2.5">
                  <Pin className={`w-4 h-4 ${theme.secondaryText}`} />
                  <span>Pinned Messages</span>
                </span>
                <span className="text-[0.75rem] tabular-nums opacity-70">{pinnedMessages.length}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleInspector('starred')}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center justify-between gap-2 ${theme.subtleHover}`}
              >
                <span className="flex items-center gap-2.5">
                  <Star className="w-4 h-4 text-amber-400" />
                  <span>Starred Messages</span>
                </span>
                <span className="text-[0.75rem] tabular-nums opacity-70">{starredMessages.length}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleInspector('members')}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center justify-between gap-2 ${theme.subtleHover}`}
              >
                <span className="flex items-center gap-2.5">
                  <Users className={`w-4 h-4 ${theme.accentText}`} />
                  <span>Group Members</span>
                </span>
                <span className="text-[0.75rem] tabular-nums opacity-70">{participants.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setPollModalOpen(true);
                }}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <BarChart3 className={`w-4 h-4 ${theme.accentText}`} />
                <span>Create Poll</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSelectMode((v) => !v);
                  setSelectedIds(new Set());
                }}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <CheckSquare className={`w-4 h-4 ${theme.accentText}`} />
                <span>{selectMode ? 'Cancel Selection' : 'Select Messages'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center justify-between gap-2 ${theme.subtleHover}`}
              >
                <span className="flex items-center gap-2.5">
                  {soundEnabled ? (
                    <Volume2 className={`w-4 h-4 ${theme.accentText}`} />
                  ) : (
                    <VolumeX className="w-4 h-4 opacity-70" />
                  )}
                  <span>Message Sounds</span>
                </span>
                <span className={`text-[0.75rem] font-semibold ${theme.accentText}`}>
                  {soundEnabled ? 'On' : 'Off'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => toggleInspector('theme')}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <Sparkles className={`w-4 h-4 ${theme.secondaryText}`} />
                <span className="truncate">Theme: {currentPreset.label}</span>
              </button>
              {isAdmin && onUpdateChatBranding && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setInspectorTab('members');
                    setEditingGroupInfo(true);
                  }}
                  className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 ${theme.subtleHover}`}
                >
                  <Pencil className={`w-4 h-4 ${theme.accentText}`} />
                  <span>Edit Group Name &amp; Photo</span>
                </button>
              )}
              {!driveConnected && onConnectDrive && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void onConnectDrive();
                  }}
                  className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 text-amber-400 ${theme.subtleHover}`}
                >
                  <HardDrive className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    Connect Drive ({authUser?.email ? authUser.email.split('@')[0] : 'Student ID'})
                  </span>
                </button>
              )}
              {isAdmin && messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDeleteAllMessages();
                  }}
                  className="cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear All Messages</span>
                </button>
              )}
              <div className={`my-1 border-t ${theme.divider}`} />
              <button
                type="button"
                onClick={onExitChat}
                className={`cursor-pointer w-full px-3.5 py-2.5 text-left text-[0.8438rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Course Hub</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Split Workspace Body: Chat Column (left) + Optional Inspector Pane (right on PC) */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left / Primary Chat Column */}
        <div className="flex-1 min-w-0 flex flex-col relative">
          {/* Expandable Search Bar */}
          {searchOpen && (
            <div className={`px-3 sm:px-4 py-2 border-b flex items-center gap-2 shrink-0 z-20 ${theme.pinnedBanner}`}>
              <Search className={`w-4 h-4 shrink-0 ${theme.headerMuted}`} />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchMatchCursor(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') jumpSearchMatch(1);
                }}
                placeholder="Search messages, sender, polls, files..."
                className={`flex-1 min-w-0 bg-transparent text-[0.9375rem] sm:text-[0.875rem] outline-none ${theme.headerText}`}
              />
              {searchQuery && (
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`text-[0.75rem] tabular-nums mr-1 ${theme.headerMuted}`}>
                    {searchMatches.length === 0
                      ? '0/0'
                      : `${(searchMatchCursor % searchMatches.length) + 1}/${searchMatches.length}`}
                  </span>
                  <button
                    type="button"
                    disabled={searchMatches.length === 0}
                    onClick={() => jumpSearchMatch(-1)}
                    aria-label="Previous match"
                    className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover} disabled:opacity-40`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={searchMatches.length === 0}
                    onClick={() => jumpSearchMatch(1)}
                    aria-label="Next match"
                    className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover} disabled:opacity-40`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                aria-label="Close search"
                className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Telegram-Style Segmented Pinned Messages Carousel Bar */}
          {activePinned && (
            <div
              className={`px-2.5 sm:px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0 z-20 backdrop-blur-md ${theme.pinnedBanner}`}
            >
              <button
                type="button"
                onClick={handlePinnedBannerClick}
                className="cursor-pointer flex items-center gap-2.5 min-w-0 flex-1 text-left"
              >
                <div className="flex flex-col gap-[2px] w-[3px] h-8 justify-center shrink-0">
                  {pinnedMessages.slice(0, 6).map((pm, idx) => (
                    <span
                      key={pm.id}
                      className={`w-full flex-1 rounded-full transition-colors ${
                        idx === safePinIdx % Math.min(pinnedMessages.length, 6)
                          ? theme.accentBg
                          : isDark
                            ? 'bg-white/20'
                            : 'bg-slate-300'
                      }`}
                    />
                  ))}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[0.75rem] leading-tight">
                    <span className={`font-semibold whitespace-nowrap ${theme.accentText}`}>
                      {pinnedMessages.length > 1
                        ? `Pinned #${safePinIdx + 1}/${pinnedMessages.length}`
                        : 'Pinned Message'}
                    </span>
                    <span className={`truncate ${theme.headerMuted}`}>· {activePinned.senderName}</span>
                  </div>
                  <p className={`text-[0.8125rem] truncate mt-0.5 ${theme.headerText}`}>
                    {activePinned.poll
                      ? `Poll: ${activePinned.poll.question}`
                      : activePinned.attachment
                        ? `${activePinned.attachment.fileType}: ${activePinned.attachment.title}`
                        : activePinned.text}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                {pinnedMessages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setPinCycleIdx((i) => (i - 1 + pinnedMessages.length) % pinnedMessages.length)
                      }
                      title="Previous pinned message"
                      aria-label="Previous pinned message"
                      className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPinCycleIdx((i) => (i + 1) % pinnedMessages.length)}
                      title="Next pinned message"
                      aria-label="Next pinned message"
                      className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setInspectorTab('pins')}
                  title="Open all pinned messages"
                  aria-label="All pinned messages"
                  className={`cursor-pointer h-8 px-2 sm:px-2.5 rounded-lg text-[0.75rem] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${theme.accentSoft}`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">All Pins</span>
                  <span className="tabular-nums">({pinnedMessages.length})</span>
                </button>
                {isChatMessagePinnedByAdmin(activePinned) && !isAdmin ? (
                  <span
                    title="Pinned by Admin — cannot be unpinned"
                    aria-label="Pinned by Admin"
                    className="w-8 h-8 rounded-full inline-flex items-center justify-center text-amber-500 dark:text-amber-300"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleTogglePinSafe(activePinned)}
                    title="Unpin this message"
                    aria-label="Unpin message"
                    className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.headerMuted} hover:text-rose-400`}
                  >
                    <PinOff className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Wallpaper + Scrollable Feed */}
          <div
            className="relative flex-1 min-h-0 flex flex-col"
            style={{ backgroundColor: theme.wallpaperBg }}
          >

            <div
              ref={feedRef}
              onScroll={handleFeedScroll}
              onClick={() => {
                if (activeActionMenu || menuOpen || attachMenuOpen || composerEmojiOpen) {
                  closeTransientPopovers();
                }
              }}
              className="relative z-[1] flex-1 overflow-y-auto px-2.5 sm:px-6 lg:px-10 xl:px-16 py-3"
            >
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <div className={`px-6 py-5 rounded-2xl max-w-sm ${theme.dateChip}`}>
                    <p className={`text-[0.9375rem] font-semibold ${theme.headerText}`}>No messages yet</p>
                    <p className={`text-[0.8125rem] mt-1 ${theme.headerMuted}`}>
                      Start a discussion, share notes, or launch a live poll with your batch below.
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const prev = idx > 0 ? messages[idx - 1] : null;
                  const isMine = Boolean(authUser && msg.senderUid === authUser.uid);
                  const isStarred = starredIds.includes(msg.id);
                  const isSelected = selectedIds.has(msg.id);
                  const isSearchHit = searchMatchIdSet.has(msg.id);

                  const curDateStr = new Date(msg.createdAt).toDateString();
                  const prevDateStr = prev ? new Date(prev.createdAt).toDateString() : '';
                  const showDateHeader = idx === 0 || curDateStr !== prevDateStr;

                  const sameSenderAsPrev =
                    !showDateHeader &&
                    prev !== null &&
                    prev.senderUid === msg.senderUid &&
                    Math.abs(new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime()) <
                      5 * 60 * 1000;

                  const showTail = !sameSenderAsPrev;
                  const senderColor = getSenderColor(msg.senderUid);
                  const reactionEntries = Object.entries(msg.reactions || {}).filter(
                    ([, uids]) => Array.isArray(uids) && uids.length > 0
                  );
                  const isHighlighted = highlightedMsgId === msg.id;
                  const poll = msg.poll;
                  const totalPollVotes = poll
                    ? Object.values(poll.votes || {}).reduce(
                        (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
                        0
                      )
                    : 0;

                  return (
                    <div key={msg.id} id={`chat-msg-${msg.id}`}>
                      {showDateHeader && (
                        <div className="flex justify-center my-3">
                          <span className={`px-3 py-1 rounded-lg text-[0.7188rem] font-medium shadow-xs ${theme.dateChip}`}>
                            {formatDayLabel(msg.createdAt)}
                          </span>
                        </div>
                      )}

                      {firstUnreadId === msg.id && unreadCount > 0 && (
                        <div className="flex justify-center my-2.5">
                          <span className={`px-3.5 py-1 rounded-lg text-[0.7188rem] font-semibold border ${theme.accentSoftBorder}`}>
                            {unreadCount} unread {unreadCount === 1 ? 'message' : 'messages'}
                          </span>
                        </div>
                      )}

                      <div
                        onClick={selectMode ? () => toggleSelectId(msg.id) : undefined}
                        className={`group flex items-start gap-2 ${
                          selectMode ? 'cursor-pointer px-1 rounded-lg hover:bg-white/[0.03]' : ''
                        } ${sameSenderAsPrev ? 'mt-[3px]' : 'mt-2.5'} ${reactionEntries.length > 0 ? 'mb-2.5' : ''}`}
                      >
                        {selectMode && (
                          <button
                            type="button"
                            aria-label="Select message"
                            className={`mt-2 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              isSelected ? `${theme.accentBg} ${theme.accentBorder} text-white` : 'border-[#8696a0]/50'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </button>
                        )}

                        <div className={`flex-1 min-w-0 flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                          <div
                            className={`relative flex items-center gap-1.5 max-w-[88%] sm:max-w-[74%] lg:max-w-[62%] ${
                              isMine ? 'flex-row-reverse' : ''
                            }`}
                          >
                            {/* Message Bubble */}
                            <div
                              className={`relative rounded-[11px] pl-3 pr-8 sm:pr-7 pt-1.5 pb-1.5 text-[0.9063rem] leading-[1.42] shadow-sm transition-all min-w-[120px] max-w-full ${
                                isMine ? theme.outBubble : theme.inBubble
                              } ${
                                showTail ? (isMine ? 'rounded-tr-none' : 'rounded-tl-none') : ''
                              } ${
                                isHighlighted
                                  ? `ring-2 ${theme.accentRing}`
                                  : isSearchHit
                                    ? 'ring-1 ring-[#f59e0b]'
                                    : ''
                              }`}
                            >
                              {/* Speech Tail */}
                              {showTail && (
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 8 13"
                                  width="8"
                                  height="13"
                                  className={`absolute top-0 ${isMine ? '-right-[7px]' : '-left-[7px] -scale-x-100'}`}
                                >
                                  <path
                                    fill={isMine ? theme.outTailColor : theme.inTailColor}
                                    d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z"
                                  />
                                </svg>
                              )}

                              {/* Built-in Bubble Menu Chevron (never squeezes mobile bubble width!) */}
                              {!selectMode && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openMessageMenu(msg, e.currentTarget);
                                  }}
                                  aria-label="Message actions"
                                  title="Message actions"
                                  className={`cursor-pointer absolute top-1 right-1 w-6 h-6 rounded-full inline-flex items-center justify-center transition-opacity opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 ${
                                    isMine
                                      ? 'text-white/80 hover:bg-black/20'
                                      : `${theme.headerMuted} hover:bg-black/10 dark:hover:bg-white/10`
                                  }`}
                                >
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                              )}

                              {msg.forwardedFrom && (
                                <div className={`flex items-center gap-1 text-[0.7188rem] italic mb-0.5 ${theme.timeText}`}>
                                  <Forward className="w-3 h-3" />
                                  <span>Forwarded from {msg.forwardedFrom}</span>
                                </div>
                              )}

                              {!isMine && showTail && (
                                <div
                                  className="text-[0.7813rem] font-semibold mb-0.5 flex items-center gap-1 leading-snug pr-2"
                                  style={{ color: senderColor }}
                                >
                                  {onOpenUserProfile ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenUserProfile({
                                          uid: msg.senderUid,
                                          name: msg.senderName,
                                          email: msg.senderEmail,
                                          role: msg.senderRole,
                                        });
                                      }}
                                      className="cursor-pointer truncate max-w-[210px] hover:underline text-left"
                                    >
                                      {msg.senderName}
                                    </button>
                                  ) : (
                                    <span className="truncate max-w-[210px]">{msg.senderName}</span>
                                  )}
                                  {msg.senderRole === 'admin' && (
                                    <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${theme.accentText}`} />
                                  )}
                                </div>
                              )}

                              {/* Quoted Reply */}
                              {msg.replyToText && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (msg.replyToId) jumpToMessage(msg.replyToId);
                                  }}
                                  className={`cursor-pointer w-full text-left mb-1.5 rounded-[7px] overflow-hidden flex items-stretch ${
                                    isMine ? theme.outQuoteBg : theme.inQuoteBg
                                  } hover:brightness-105 transition`}
                                >
                                  <span
                                    className="w-[3.5px] shrink-0"
                                    style={{
                                      backgroundColor:
                                        isMine && isHubTheme
                                          ? '#BAE6FD'
                                          : msg.replyToSender === 'You' ||
                                              (authUser?.displayName && msg.replyToSender === authUser.displayName)
                                            ? theme.secondaryHex
                                            : theme.accentHex,
                                    }}
                                  />
                                  <span className="px-2.5 py-1.5 min-w-0 flex-1">
                                    <span
                                      className="block text-[0.75rem] font-semibold leading-tight truncate"
                                      style={{
                                        color:
                                          isMine && isHubTheme
                                            ? '#E0F2FE'
                                            : msg.replyToSender === 'You' ||
                                                (authUser?.displayName && msg.replyToSender === authUser.displayName)
                                              ? theme.secondaryHex
                                              : theme.accentHex,
                                      }}
                                    >
                                      {authUser?.displayName && msg.replyToSender === authUser.displayName
                                        ? 'You'
                                        : msg.replyToSender || 'Reply'}
                                    </span>
                                    <span
                                      className={`block text-[0.7813rem] leading-snug line-clamp-2 ${
                                        isMine ? theme.outTimeText : theme.timeText
                                      }`}
                                    >
                                      {msg.replyToText}
                                    </span>
                                  </span>
                                </button>
                              )}

                              {/* Attachment */}
                              {msg.attachment && (() => {
                                const att = msg.attachment;
                                const isImage =
                                  att.fileType === 'IMG' || Boolean(att.mimeType?.startsWith('image/'));
                                const isVideo =
                                  att.fileType === 'VIDEO' || Boolean(att.mimeType?.startsWith('video/'));
                                const driveId = getAttachmentDriveId(att);
                                const imgSrc = resolveInlineImageSrc(att);
                                const directVideoSrc = resolveDirectVideoSrc(att);
                                const isThumbFailed = Boolean(failedThumbMsgIds[msg.id]);

                                return (
                                  <div className="mb-1.5 space-y-1.5">
                                    {isImage && imgSrc && !isThumbFailed ? (
                                      <div className="space-y-1">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onPreviewFile?.({
                                              title: att.title,
                                              url: att.url,
                                              downloadUrl: att.downloadUrl,
                                              driveFileId: driveId || att.driveFileId,
                                              dataContent: att.dataContent,
                                              fileType: 'IMG',
                                              fileName: att.fileName,
                                              mimeType: att.mimeType,
                                              sizeLabel: att.sizeLabel,
                                            });
                                          }}
                                          className="cursor-pointer block rounded-xl overflow-hidden max-w-[290px] sm:max-w-[340px] border border-black/15 bg-black/10"
                                        >
                                          <img
                                            src={imgSrc}
                                            alt={att.title}
                                            loading="lazy"
                                            referrerPolicy="no-referrer"
                                            onError={() =>
                                              setFailedThumbMsgIds((prev) => ({ ...prev, [msg.id]: true }))
                                            }
                                            className="max-h-[300px] w-full object-cover block"
                                          />
                                        </button>
                                        <div
                                          className={`flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] ${
                                            isMine ? theme.outTimeText : theme.timeText
                                          }`}
                                        >
                                          {att.storageProvider === 'drive' && (
                                            <a
                                              href={driveId ? buildDriveViewUrl(driveId) : att.url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className="inline-flex items-center gap-1 hover:underline truncate max-w-[230px]"
                                            >
                                              <HardDrive className="w-3 h-3 shrink-0" />
                                              <span className="truncate">
                                                {att.storageAccountEmail
                                                  ? `Drive · ${att.storageAccountEmail}`
                                                  : 'Open in Drive'}
                                              </span>
                                            </a>
                                          )}
                                          {att.dataContent && canParticipate && onUploadDriveFile && (
                                            <button
                                              type="button"
                                              disabled={savingToDriveMsgId === msg.id}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                void handleSaveInlineToMyDrive(msg.id, att);
                                              }}
                                              className="cursor-pointer inline-flex items-center gap-1 hover:underline font-medium disabled:opacity-50"
                                            >
                                              <HardDrive className="w-3 h-3 shrink-0" />
                                              <span>
                                                {savingToDriveMsgId === msg.id ? 'Saving...' : 'Save to My Drive'}
                                              </span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    ) : isVideo && (directVideoSrc || driveId) ? (
                                      <div className="space-y-1">
                                        {directVideoSrc ? (
                                          <div
                                            onClick={(e) => e.stopPropagation()}
                                            className="rounded-xl overflow-hidden max-w-[300px] sm:max-w-[340px] bg-black border border-black/15"
                                          >
                                            <video
                                              src={directVideoSrc}
                                              controls
                                              playsInline
                                              preload="metadata"
                                              className="w-full max-h-[280px] bg-black block"
                                            />
                                          </div>
                                        ) : driveId ? (
                                          <div
                                            onClick={(e) => e.stopPropagation()}
                                            className="relative rounded-xl overflow-hidden w-[265px] sm:w-[320px] aspect-video bg-slate-950 border border-black/20"
                                          >
                                            {playingVideoMsgIds[msg.id] ? (
                                              <iframe
                                                src={`https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`}
                                                title={att.title}
                                                allow="autoplay; fullscreen"
                                                allowFullScreen
                                                className="w-full h-full border-0 bg-black"
                                              />
                                            ) : (
                                              <>
                                                {!isThumbFailed && (
                                                  <img
                                                    src={buildDriveThumbnailUrl(driveId, 1000)}
                                                    alt={att.title}
                                                    loading="lazy"
                                                    referrerPolicy="no-referrer"
                                                    onError={() =>
                                                      setFailedThumbMsgIds((prev) => ({
                                                        ...prev,
                                                        [msg.id]: true,
                                                      }))
                                                    }
                                                    className="w-full h-full object-cover"
                                                  />
                                                )}
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/20 flex flex-col justify-between p-2.5">
                                                  <div className="flex items-center justify-between gap-2">
                                                    <span className="px-2 py-0.5 rounded-full bg-black/55 text-white text-[0.6875rem] font-semibold backdrop-blur-sm">
                                                      VIDEO · {att.sizeLabel}
                                                    </span>
                                                    {onPreviewFile && (
                                                      <button
                                                        type="button"
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          onPreviewFile({
                                                            title: att.title,
                                                            url: att.url,
                                                            downloadUrl: att.downloadUrl,
                                                            driveFileId: driveId,
                                                            dataContent: att.dataContent,
                                                            fileType: 'VIDEO',
                                                            fileName: att.fileName,
                                                            mimeType: att.mimeType,
                                                            sizeLabel: att.sizeLabel,
                                                          });
                                                        }}
                                                        aria-label="Open video fullscreen"
                                                        title="Open fullscreen"
                                                        className="cursor-pointer w-7 h-7 rounded-full bg-black/55 text-white hover:bg-black/80 flex items-center justify-center backdrop-blur-sm"
                                                      >
                                                        <Maximize2 className="w-3.5 h-3.5" />
                                                      </button>
                                                    )}
                                                  </div>

                                                  <button
                                                    type="button"
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      setPlayingVideoMsgIds((prev) => ({
                                                        ...prev,
                                                        [msg.id]: true,
                                                      }));
                                                    }}
                                                    aria-label={`Play ${att.title}`}
                                                    className="cursor-pointer mx-auto w-12 h-12 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center border border-white/25 shadow-lg transition-transform hover:scale-105 backdrop-blur-sm"
                                                  >
                                                    <Play className="w-5 h-5 ml-0.5 fill-current" />
                                                  </button>

                                                  <p className="text-white text-[0.75rem] font-semibold truncate drop-shadow">
                                                    {att.title}
                                                  </p>
                                                </div>
                                              </>
                                            )}
                                          </div>
                                        ) : null}

                                        <div
                                          className={`flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] ${
                                            isMine ? theme.outTimeText : theme.timeText
                                          }`}
                                        >
                                          {att.storageProvider === 'drive' && (
                                            <a
                                              href={driveId ? buildDriveViewUrl(driveId) : att.url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className="inline-flex items-center gap-1 hover:underline truncate max-w-[230px]"
                                            >
                                              <HardDrive className="w-3 h-3 shrink-0" />
                                              <span className="truncate">
                                                {att.storageAccountEmail
                                                  ? `Drive · ${att.storageAccountEmail}`
                                                  : 'Open in Drive'}
                                              </span>
                                            </a>
                                          )}
                                          {att.downloadUrl && (
                                            <a
                                              href={att.downloadUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className="inline-flex items-center gap-1 hover:underline font-medium"
                                            >
                                              <Download className="w-3 h-3 shrink-0" />
                                              <span>Download</span>
                                            </a>
                                          )}
                                        </div>
                                      </div>
                                    ) : (
                                      <div
                                        className={`rounded-lg p-2.5 flex items-center gap-2.5 border border-black/10 ${
                                          isMine ? theme.outQuoteBg : theme.inQuoteBg
                                        }`}
                                      >
                                        <div
                                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                            isMine && isHubTheme ? 'bg-white/20 text-white' : theme.accentSoft
                                          }`}
                                        >
                                          {att.fileType === 'LINK' ? (
                                            <Link2 className="w-4.5 h-4.5" />
                                          ) : isVideo ? (
                                            <Film className="w-4.5 h-4.5" />
                                          ) : isImage ? (
                                            <ImageIcon className="w-4.5 h-4.5" />
                                          ) : att.storageProvider === 'drive' ? (
                                            <HardDrive className="w-4.5 h-4.5" />
                                          ) : (
                                            <FileText className="w-4.5 h-4.5" />
                                          )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <p className="text-[0.8125rem] font-semibold truncate">
                                            {att.title}
                                          </p>
                                          <p
                                            className={`text-[0.6875rem] truncate ${
                                              isMine ? theme.outTimeText : theme.timeText
                                            }`}
                                          >
                                            {att.fileType} · {att.sizeLabel}
                                            {att.storageAccountEmail
                                              ? ` · Drive: ${att.storageAccountEmail}`
                                              : att.storageProvider === 'drive'
                                                ? ' · Google Drive'
                                                : ''}
                                          </p>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          {(att.driveFileId || att.storageProvider === 'drive') &&
                                            (att.driveFileId || att.url) && (
                                              <a
                                                href={driveId ? buildDriveViewUrl(driveId) : att.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                onClick={(e) => e.stopPropagation()}
                                                aria-label="Open in Google Drive"
                                                title="Open in Google Drive"
                                                className="cursor-pointer w-8 h-8 rounded-full bg-black/15 hover:bg-black/25 flex items-center justify-center shrink-0"
                                              >
                                                <ExternalLink className="w-4 h-4" />
                                              </a>
                                            )}
                                          {att.dataContent && canParticipate && onUploadDriveFile && (
                                            <button
                                              type="button"
                                              disabled={savingToDriveMsgId === msg.id}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                void handleSaveInlineToMyDrive(msg.id, att);
                                              }}
                                              aria-label="Save to My Google Drive"
                                              title="Save to My Google Drive"
                                              className="cursor-pointer w-8 h-8 rounded-full bg-black/15 hover:bg-black/25 flex items-center justify-center shrink-0 disabled:opacity-50"
                                            >
                                              <HardDrive className="w-4 h-4" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (onPreviewFile && att.fileType !== 'LINK') {
                                                onPreviewFile({
                                                  title: att.title,
                                                  url: att.url,
                                                  downloadUrl: att.downloadUrl,
                                                  driveFileId: driveId || att.driveFileId,
                                                  dataContent: att.dataContent,
                                                  fileType: att.fileType,
                                                  fileName: att.fileName,
                                                  mimeType: att.mimeType,
                                                  sizeLabel: att.sizeLabel,
                                                });
                                              } else {
                                                const href = att.downloadUrl || att.url || att.dataContent;
                                                if (href) window.open(href, '_blank', 'noopener,noreferrer');
                                              }
                                            }}
                                            aria-label="Open attachment"
                                            title="Open / Download"
                                            className="cursor-pointer w-8 h-8 rounded-full bg-black/15 hover:bg-black/25 flex items-center justify-center shrink-0"
                                          >
                                            {att.fileType === 'LINK' ? (
                                              <ExternalLink className="w-4 h-4" />
                                            ) : (
                                              <Download className="w-4 h-4" />
                                            )}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Poll Card OR Standard Text */}
                              {poll ? (
                                <div className="min-w-[220px] sm:min-w-[270px] space-y-2 pb-1">
                                  <div>
                                    <p className="font-semibold text-[0.9375rem] leading-snug">{poll.question}</p>
                                    <p className={`text-[0.7188rem] mt-0.5 flex items-center gap-1 ${theme.timeText}`}>
                                      <ListChecks className="w-3 h-3" />
                                      <span>{poll.allowMultiple ? 'Select one or more' : 'Select one'}</span>
                                    </p>
                                  </div>
                                  <div className="space-y-1.5">
                                    {poll.options.map((opt, optIdx) => {
                                      const voters = poll.votes?.[String(optIdx)] || [];
                                      const voted = Boolean(authUser && voters.includes(authUser.uid));
                                      const pct =
                                        totalPollVotes > 0 ? Math.round((voters.length / totalPollVotes) * 100) : 0;
                                      return (
                                        <button
                                          key={optIdx}
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleVotePollSafe(msg, optIdx);
                                          }}
                                          className={`cursor-pointer relative w-full text-left rounded-lg p-2 border transition overflow-hidden ${
                                            voted
                                              ? isMine && isHubTheme
                                                ? 'border-[#BAE6FD] bg-white/15'
                                                : `${theme.accentBorder} ${theme.accentSoft}`
                                              : isDark || (isMine && isHubTheme)
                                                ? 'border-white/15 bg-black/15 hover:bg-black/25'
                                                : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.06]'
                                          }`}
                                        >
                                          <div className="relative z-[1] flex items-center justify-between gap-2 text-[0.8438rem]">
                                            <span className="flex items-center gap-2 min-w-0">
                                              <span
                                                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                                  voted
                                                    ? isMine && isHubTheme
                                                      ? 'bg-white border-white text-[#007AFF]'
                                                      : `${theme.accentBg} ${theme.accentBorder} text-white`
                                                    : 'border-[#8696a0]/60'
                                                }`}
                                              >
                                                {voted && <Check className="w-2.5 h-2.5" />}
                                              </span>
                                              <span className="truncate font-medium">{opt}</span>
                                            </span>
                                            <span className="text-[0.75rem] tabular-nums font-semibold shrink-0">
                                              {voters.length}
                                            </span>
                                          </div>
                                          <div className="mt-1.5 h-1.5 rounded-full bg-black/15 overflow-hidden" aria-hidden="true">
                                            <div
                                              className={`h-full rounded-full transition-all duration-300 ${
                                                isMine && isHubTheme ? 'bg-[#BAE6FD]' : theme.accentBg
                                              }`}
                                              style={{ width: `${pct}%` }}
                                            />
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <div className="flex items-center justify-between pt-0.5 text-[0.7188rem]">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setVoterModalMsg(msg);
                                      }}
                                      className={`cursor-pointer font-medium hover:underline ${
                                        isMine && isHubTheme ? 'text-[#E0F2FE]' : theme.secondaryText
                                      }`}
                                    >
                                      View votes ({totalPollVotes})
                                    </button>
                                    <span
                                      className={`inline-flex items-center gap-1 text-[0.6875rem] tabular-nums ${
                                        isMine ? theme.outTimeText : theme.timeText
                                      }`}
                                    >
                                      {msg.pinned && (
                                        <Pin
                                          className={`w-2.5 h-2.5 ${
                                            isMine && isHubTheme ? 'text-[#BAE6FD]' : theme.accentText
                                          }`}
                                          fill="currentColor"
                                        />
                                      )}
                                      <span>{formatBubbleTime(msg.createdAt)}</span>
                                      {isMine && <CheckCheck className={`w-3.5 h-3.5 ${theme.tickColor}`} />}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <div className="break-words whitespace-pre-wrap">
                                  {!(msg.attachment && msg.text === msg.attachment.title) && (
                                    <span>{renderFormattedText(msg.text, isDark, isMine, isHubTheme)}</span>
                                  )}
                                  <span
                                    className={`inline-flex items-center gap-1 float-right ml-2.5 mt-1 -mb-0.5 text-[0.6875rem] leading-none tabular-nums select-none ${
                                      isMine ? theme.outTimeText : theme.timeText
                                    }`}
                                  >
                                    {isStarred && <Star className="w-2.5 h-2.5 text-amber-400" fill="currentColor" />}
                                    {msg.pinned && (
                                      <Pin
                                        className={`w-2.5 h-2.5 ${
                                          isMine && isHubTheme ? 'text-[#BAE6FD]' : theme.accentText
                                        }`}
                                        fill="currentColor"
                                      />
                                    )}
                                    {msg.editedAt && <span className="italic opacity-80">edited</span>}
                                    <span>{formatBubbleTime(msg.createdAt)}</span>
                                    {isMine && <CheckCheck className={`w-3.5 h-3.5 ${theme.tickColor}`} />}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Desktop-Only Quick Side Hover Actions (zero effect on mobile width!) */}
                            {!selectMode && (
                              <div className="hidden sm:flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openMessageMenu(msg, e.currentTarget);
                                  }}
                                  aria-label="React or open menu"
                                  title="React / More"
                                  className={`cursor-pointer w-7 h-7 rounded-full border inline-flex items-center justify-center shadow-xs ${theme.hoverTrigger}`}
                                >
                                  <Smile className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingMsg(null);
                                    setReplyTo(msg);
                                    inputRef.current?.focus();
                                  }}
                                  aria-label="Reply to message"
                                  title="Reply"
                                  className={`cursor-pointer w-7 h-7 rounded-full border inline-flex items-center justify-center shadow-xs ${theme.hoverTrigger}`}
                                >
                                  <Reply className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Reaction Badges */}
                          {reactionEntries.length > 0 && (
                            <div
                              className={`relative z-[2] -mt-2 flex flex-wrap gap-1 px-2 ${
                                isMine ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              {reactionEntries.map(([emoji, uids]) => {
                                const reacted = Boolean(authUser && uids.includes(authUser.uid));
                                return (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleToggleReactionSafe(msg, emoji);
                                    }}
                                    className={`cursor-pointer inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.75rem] border shadow-sm transition-transform hover:scale-105 ${
                                      reacted ? theme.reactionActivePill : theme.reactionPill
                                    }`}
                                  >
                                    <span>{emoji}</span>
                                    {uids.length > 1 && (
                                      <span className="tabular-nums text-[0.6875rem] font-medium opacity-85">
                                        {uids.length}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {activeTypers.length > 0 && (
                <div className="mt-2.5 flex items-start">
                  <div className={`rounded-[10px] rounded-tl-none px-3 py-2 shadow-sm inline-flex items-center gap-2 ${theme.inBubble}`}>
                    <span className={`text-[0.75rem] font-medium ${theme.headerMuted}`}>
                      {activeTypers[0].displayName}
                    </span>
                    <span className="inline-flex items-center gap-1" aria-label="typing">
                      <span className={`w-1.5 h-1.5 rounded-full ${theme.accentBg} animate-bounce [animation-delay:-0.2s]`} />
                      <span className={`w-1.5 h-1.5 rounded-full ${theme.accentBg} animate-bounce [animation-delay:-0.1s]`} />
                      <span className={`w-1.5 h-1.5 rounded-full ${theme.accentBg} animate-bounce`} />
                    </span>
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {showScrollDown && (
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                aria-label="Scroll to latest messages"
                title="Scroll to bottom"
                className={`cursor-pointer absolute right-4 sm:right-6 bottom-4 z-20 w-10 h-10 rounded-full border shadow-lg inline-flex items-center justify-center transition-transform hover:scale-105 ${theme.scrollBtn}`}
              >
                <ChevronDown className="w-5 h-5" />
                {unseenWhileScrolled > 0 && (
                  <span
                    className={`absolute -top-2 -right-1 min-w-[20px] h-5 px-1 rounded-full ${theme.accentBg} text-white text-[0.6875rem] font-bold tabular-nums flex items-center justify-center shadow-sm`}
                  >
                    {unseenWhileScrolled}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Bottom Composer / Select Action Bar */}
          {selectMode ? (
            <footer
              className={`relative z-30 px-3 sm:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${theme.composerBar}`}
            >
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(false);
                    setSelectedIds(new Set());
                  }}
                  aria-label="Cancel selection"
                  className={`cursor-pointer w-10 h-10 rounded-full inline-flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
                >
                  <X className="w-5 h-5" />
                </button>
                <span className={`text-[0.9375rem] font-semibold tabular-nums ${theme.headerText}`}>
                  {selectedIds.size} selected
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => {
                    const picked = messages.filter((m) => selectedIds.has(m.id));
                    const combined = picked.map((m) => `${m.senderName}: ${m.text}`).join('\n');
                    void handleCopyText(combined);
                    setSelectMode(false);
                    setSelectedIds(new Set());
                  }}
                  className={`cursor-pointer h-9 px-3 rounded-lg ${theme.accentSoft} text-[0.8125rem] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40`}
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => {
                    selectedIds.forEach((id) => {
                      if (!starredIds.includes(id)) toggleStar(id);
                    });
                    notifyToast('Starred selected messages.');
                    setSelectMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="cursor-pointer h-9 px-3 rounded-lg bg-amber-500/15 text-amber-400 text-[0.8125rem] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Star className="w-4 h-4" />
                  <span>Star</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => {
                    const deletable = messages.filter(
                      (m) =>
                        selectedIds.has(m.id) &&
                        (isAdmin ||
                          (authUser && m.senderUid === authUser.uid && !isChatMessagePinnedByAdmin(m)))
                    );
                    if (deletable.length === 0) {
                      notifyToast('You can only delete your own non-pinned messages.');
                      return;
                    }
                    onDeleteBulkMessages(deletable);
                    setSelectMode(false);
                    setSelectedIds(new Set());
                  }}
                  className="cursor-pointer h-9 px-3 rounded-lg bg-rose-500/15 text-rose-400 text-[0.8125rem] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              </div>
            </footer>
          ) : (
            <footer
              ref={composerWrapRef}
              className={`relative z-30 px-2.5 sm:px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t shrink-0 ${theme.composerBar}`}
            >
              {/* Mention Autocomplete */}
              {mentionQuery !== null && mentionCandidates.length > 0 && (
                <div className={`mb-2 rounded-xl border p-1.5 shadow-xl max-h-44 overflow-y-auto ${theme.popover}`}>
                  {mentionCandidates.map((p) => (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => insertMention(p.name)}
                      className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8438rem] flex items-center justify-between ${theme.subtleHover}`}
                    >
                      <span className="font-medium flex items-center gap-2">
                        <span className={theme.accentText}>@</span>
                        <span>{p.name}</span>
                      </span>
                      {p.role === 'admin' && <ShieldCheck className={`w-3.5 h-3.5 ${theme.accentText}`} />}
                    </button>
                  ))}
                </div>
              )}

              {/* Reply / Edit Banner */}
              {(replyTo || editingMsg) && (
                <div className={`mb-2 flex items-stretch justify-between gap-2 rounded-lg border overflow-hidden ${theme.replyBar}`}>
                  <span className={`w-1 shrink-0 ${editingMsg ? theme.secondaryBg : theme.accentBg}`} />
                  <div className="py-1.5 px-2.5 min-w-0 flex-1">
                    <p
                      className={`text-[0.75rem] font-semibold truncate ${
                        editingMsg ? theme.secondaryText : theme.accentText
                      }`}
                    >
                      {editingMsg
                        ? 'Editing message'
                        : authUser && replyTo!.senderUid === authUser.uid
                          ? 'Replying to You'
                          : `Replying to ${replyTo!.senderName}`}
                    </p>
                    <p className={`text-[0.7813rem] truncate ${theme.headerMuted}`}>
                      {editingMsg ? editingMsg.text : replyTo!.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(null);
                      setEditingMsg(null);
                      if (editingMsg) setText('');
                    }}
                    aria-label="Cancel reply or edit"
                    className={`cursor-pointer px-2.5 inline-flex items-center justify-center ${theme.headerMuted} hover:text-rose-400`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Pending Attachment Chip */}
              {(pendingAttachment || uploadingFile !== null) && (
                <div className={`mb-2 px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${theme.replyBar}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <Paperclip className={`w-4 h-4 shrink-0 ${theme.accentText}`} />
                    <span className="text-[0.8125rem] font-medium truncate">
                      {uploadingFile !== null
                        ? `Uploading to Drive... ${uploadingFile}%`
                        : `${pendingAttachment?.title} (${pendingAttachment?.sizeLabel})`}
                    </span>
                  </div>
                  {pendingAttachment && (
                    <button
                      type="button"
                      onClick={() => setPendingAttachment(null)}
                      aria-label="Remove attachment"
                      className={`cursor-pointer p-1 rounded-full ${theme.headerMuted} hover:text-rose-400`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}

              {/* Categorized Emoji Picker */}
              {composerEmojiOpen && (
                <div className={`mb-2 p-2.5 rounded-xl border shadow-xl ${theme.popover}`}>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1">
                      {EMOJI_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setEmojiCategory(cat.id)}
                          className={`cursor-pointer px-2.5 py-1 rounded-lg text-[0.75rem] font-semibold whitespace-nowrap ${
                            emojiCategory === cat.id
                              ? `${theme.accentBg} text-white`
                              : `${theme.headerMuted} ${theme.subtleHover}`
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="search"
                      value={emojiSearch}
                      onChange={(e) => setEmojiSearch(e.target.value)}
                      placeholder="Filter..."
                      className={`w-24 px-2 py-1 rounded-lg text-[0.75rem] outline-none ${theme.inputBg}`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto">
                    {filteredEmojis.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setText((prev) => `${prev}${em}`);
                          inputRef.current?.focus();
                        }}
                        className={`cursor-pointer w-9 h-9 rounded-lg inline-flex items-center justify-center text-[1.125rem] ${theme.subtleHover}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Attach & Quick Actions Drawer (Photo/File, Link, Poll, Reconnect Drive) */}
              {attachMenuOpen && (
                <div className={`mb-2 p-2.5 rounded-xl border shadow-xl max-w-md space-y-2 ${theme.popover}`}>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`cursor-pointer flex flex-col items-center gap-1.5 p-2.5 rounded-xl ${theme.subtleHover}`}
                    >
                      <span className={`w-10 h-10 rounded-full flex items-center justify-center ${theme.secondarySoft}`}>
                        <ImageIcon className="w-5 h-5" />
                      </span>
                      <span className="text-[0.75rem] font-medium whitespace-nowrap">Photo / File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setLinkModalOpen(true);
                      }}
                      className={`cursor-pointer flex flex-col items-center gap-1.5 p-2.5 rounded-xl ${theme.subtleHover}`}
                    >
                      <span className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center">
                        <Link2 className="w-5 h-5" />
                      </span>
                      <span className="text-[0.75rem] font-medium whitespace-nowrap">Share Link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setPollModalOpen(true);
                      }}
                      className={`cursor-pointer flex flex-col items-center gap-1.5 p-2.5 rounded-xl ${theme.subtleHover}`}
                    >
                      <span className={`w-10 h-10 rounded-full flex items-center justify-center ${theme.accentSoft}`}>
                        <BarChart3 className="w-5 h-5" />
                      </span>
                      <span className="text-[0.75rem] font-medium whitespace-nowrap">Create Poll</span>
                    </button>
                  </div>
                  {!driveConnected && onConnectDrive && (
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        void onConnectDrive();
                      }}
                      className="cursor-pointer w-full px-3 py-2 rounded-lg bg-amber-500/12 text-amber-400 text-[0.75rem] font-semibold flex items-center justify-center gap-1.5 hover:bg-amber-500/20"
                    >
                      <HardDrive className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        Connect {authUser?.email || 'your Google Drive'} (auto-connects on upload)
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Desktop Direct Quick Toolbar (exposes formatting, Poll, Link & Drive right on PC) */}
              {!editingMsg && (
                <div className={`hidden md:flex items-center justify-between gap-2 pb-1.5 px-1 text-[0.75rem] ${theme.headerMuted}`}>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => wrapSelectionFormat('*')}
                      title="Bold (*text*)"
                      className={`cursor-pointer px-2 py-1 rounded-md inline-flex items-center gap-1 ${theme.subtleHover}`}
                    >
                      <Bold className="w-3.5 h-3.5" />
                      <span>Bold</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelectionFormat('_')}
                      title="Italic (_text_)"
                      className={`cursor-pointer px-2 py-1 rounded-md inline-flex items-center gap-1 ${theme.subtleHover}`}
                    >
                      <Italic className="w-3.5 h-3.5" />
                      <span>Italic</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelectionFormat('~')}
                      title="Strikethrough (~text~)"
                      className={`cursor-pointer px-2 py-1 rounded-md inline-flex items-center gap-1 ${theme.subtleHover}`}
                    >
                      <Strikethrough className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => wrapSelectionFormat('`')}
                      title="Inline code (`code`)"
                      className={`cursor-pointer px-2 py-1 rounded-md inline-flex items-center gap-1 ${theme.subtleHover}`}
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </button>
                    <span className={`mx-1 h-3.5 border-l ${theme.divider}`} />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`cursor-pointer px-2 py-1 rounded-md inline-flex items-center gap-1 ${theme.subtleHover}`}
                    >
                      <ImageIcon className={`w-3.5 h-3.5 ${theme.secondaryText}`} />
                      <span>Photo/File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPollModalOpen(true)}
                      className={`cursor-pointer px-2 py-1 rounded-md inline-flex items-center gap-1 ${theme.subtleHover}`}
                    >
                      <BarChart3 className={`w-3.5 h-3.5 ${theme.accentText}`} />
                      <span>Poll</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkModalOpen(true)}
                      className={`cursor-pointer px-2 py-1 rounded-md inline-flex items-center gap-1 ${theme.subtleHover}`}
                    >
                      <Link2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Link</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {driveConnected && authUser?.email ? (
                      <span className={`text-[0.7188rem] font-medium inline-flex items-center gap-1 ${theme.accentText}`}>
                        <HardDrive className="w-3 h-3" />
                        <span className="truncate max-w-[180px]">Drive: {authUser.email}</span>
                      </span>
                    ) : (
                      !driveConnected &&
                      onConnectDrive && (
                        <button
                          type="button"
                          onClick={() => void onConnectDrive()}
                          className="cursor-pointer text-[0.7188rem] font-semibold text-amber-400 hover:underline inline-flex items-center gap-1"
                        >
                          <HardDrive className="w-3 h-3" />
                          <span>Connect {authUser?.email ? authUser.email.split('@')[0] : 'My'} Drive</span>
                        </button>
                      )
                    )}
                    <span className="opacity-70">Enter sends · Shift+Enter newline · Paste images</span>
                  </div>
                </div>
              )}

              {/* Primary Composer Controls Row */}
              <div className="flex items-end gap-1.5 sm:gap-2">
                {!editingMsg && (
                  <button
                    type="button"
                    onClick={() => {
                      setComposerEmojiOpen(false);
                      setMenuOpen(false);
                      setActiveActionMenu(null);
                      setAttachMenuOpen((v) => !v);
                    }}
                    aria-label="Attach photo, file, link, or poll"
                    title="Attach photo, file, link, or poll"
                    className={`cursor-pointer w-11 h-11 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center transition-colors shrink-0 ${
                      attachMenuOpen ? theme.accentSoft : `${theme.headerMuted} ${theme.subtleHover}`
                    }`}
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAttachMenuOpen(false);
                    setMenuOpen(false);
                    setActiveActionMenu(null);
                    setComposerEmojiOpen((v) => !v);
                  }}
                  aria-label="Open emoji picker"
                  title="Emoji"
                  className={`cursor-pointer w-11 h-11 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center transition-colors shrink-0 ${
                    composerEmojiOpen ? theme.accentSoft : `${theme.headerMuted} ${theme.subtleHover}`
                  }`}
                >
                  <Smile className="w-5 h-5" />
                </button>

                <textarea
                  ref={inputRef}
                  rows={1}
                  value={text}
                  onChange={(e) => handleTextChange(e.target.value)}
                  onPaste={handlePaste}
                  onBlur={() => onTypingStop()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  maxLength={2000}
                  placeholder={editingMsg ? 'Edit message...' : 'Type a message'}
                  aria-label="Group chat message"
                  className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl text-[1rem] sm:text-[0.9375rem] leading-[1.35] outline-none resize-none max-h-32 ${theme.inputBg}`}
                />

                <button
                  type="button"
                  disabled={(!text.trim() && !pendingAttachment) || sending || uploadingFile !== null}
                  onClick={() => void handleSend()}
                  aria-label={editingMsg ? 'Save edited message' : 'Send message'}
                  title={editingMsg ? 'Save edit' : 'Send'}
                  className={`cursor-pointer w-11 h-11 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center transition-colors shrink-0 ${
                    text.trim() || pendingAttachment
                      ? `${theme.accentBg} ${theme.accentBgHover} text-white`
                      : `${theme.headerMuted} ${theme.subtleHover} disabled:opacity-45`
                  }`}
                >
                  {editingMsg ? <Check className="w-5 h-5" /> : <Send className="w-[18px] h-[18px]" />}
                </button>
              </div>
            </footer>
          )}
        </div>

        {/* Desktop 2-Pane Docked Inspector Sidebar (lg+) */}
        {inspectorTab && (
          <aside className={`hidden lg:flex w-[340px] xl:w-[376px] border-l shrink-0 flex-col ${theme.divider}`}>
            {renderInspectorContent()}
          </aside>
        )}
      </div>

      {/* Mobile & Tablet Full-Screen Slide-Over Inspector (< lg) */}
      {inspectorTab && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/55 backdrop-blur-xs flex justify-end">
          <div className="w-full sm:max-w-md h-full shadow-2xl">{renderInspectorContent()}</div>
        </div>
      )}

      {/* Unified Viewport-Safe Message Action Popover (PC) & Bottom Sheet (Phone) */}
      {activeActionMenu && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => {
            setActiveActionMenu(null);
            setActionEmojiExpanded(false);
          }}
        >
          {/* Phone Bottom Action Sheet (< sm) */}
          <div className="sm:hidden absolute inset-0 bg-black/50 backdrop-blur-[1px] flex items-end">
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full rounded-t-2xl border-t p-3 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5 shadow-2xl ${theme.popover}`}
            >
              <div className="w-10 h-1 rounded-full bg-current opacity-20 mx-auto" />
              <div className={`px-3 py-2 rounded-xl border text-[0.7813rem] ${theme.drawerCard}`}>
                <p className={`font-semibold truncate ${theme.accentText}`}>{activeActionMenu.msg.senderName}</p>
                <p className="line-clamp-2 opacity-85 mt-0.5">{activeActionMenu.msg.text}</p>
              </div>

              {/* 1-Tap Emoji Reaction Row */}
              <div className="flex items-center justify-between gap-1 px-1 py-1">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      const target = activeActionMenu.msg;
                      setActiveActionMenu(null);
                      setActionEmojiExpanded(false);
                      void handleToggleReactionSafe(target, em);
                    }}
                    className={`cursor-pointer w-11 h-11 rounded-full inline-flex items-center justify-center text-[1.35rem] ${theme.subtleHover}`}
                  >
                    {em}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActionEmojiExpanded((v) => !v)}
                  aria-label="More reaction emojis"
                  className={`cursor-pointer w-10 h-10 rounded-full border inline-flex items-center justify-center ${theme.divider} ${theme.subtleHover}`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {actionEmojiExpanded && (
                <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto p-1.5 rounded-xl bg-black/15">
                  {EMOJI_CATEGORIES.flatMap((c) => c.emojis).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        const target = activeActionMenu.msg;
                        setActiveActionMenu(null);
                        setActionEmojiExpanded(false);
                        void handleToggleReactionSafe(target, em);
                      }}
                      className="cursor-pointer w-9 h-9 rounded-lg inline-flex items-center justify-center text-[1.15rem] hover:bg-white/10"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {/* Touch-Friendly 44px Action Rows */}
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    setEditingMsg(null);
                    setReplyTo(target);
                    inputRef.current?.focus();
                  }}
                  className={`cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium ${theme.drawerCard}`}
                >
                  <Reply className={`w-4 h-4 ${theme.accentText}`} />
                  <span>Reply</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    void handleCopyText(target.text);
                  }}
                  className={`cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium ${theme.drawerCard}`}
                >
                  <Copy className={`w-4 h-4 ${theme.secondaryText}`} />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    void handleForwardMessage(target);
                  }}
                  className={`cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium ${theme.drawerCard}`}
                >
                  <Forward className="w-4 h-4" />
                  <span>Forward</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    toggleStar(target.id);
                  }}
                  className={`cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium ${theme.drawerCard}`}
                >
                  <Star
                    className={`w-4 h-4 ${
                      starredIds.includes(activeActionMenu.msg.id) ? 'text-amber-400' : ''
                    }`}
                  />
                  <span>{starredIds.includes(activeActionMenu.msg.id) ? 'Unstar' : 'Star'}</span>
                </button>
                {authUser && activeActionMenu.msg.senderUid === authUser.uid && !activeActionMenu.msg.poll && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeActionMenu.msg;
                      setActiveActionMenu(null);
                      setReplyTo(null);
                      setEditingMsg(target);
                      setText(target.text);
                      inputRef.current?.focus();
                    }}
                    className={`cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium ${theme.drawerCard}`}
                  >
                    <Pencil className={`w-4 h-4 ${theme.secondaryText}`} />
                    <span>Edit</span>
                  </button>
                )}
                {isChatMessagePinnedByAdmin(activeActionMenu.msg) && !isAdmin ? (
                  <div
                    className={`h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.8125rem] font-medium text-amber-500 dark:text-amber-300 opacity-85 ${theme.drawerCard}`}
                    title="Messages pinned by Admin cannot be unpinned"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span className="truncate">Admin Pin</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeActionMenu.msg;
                      setActiveActionMenu(null);
                      if (target.pinned) {
                        void handleTogglePinSafe(target);
                      } else {
                        setPinNotifyGroup(false);
                        setPinConfirmMsg(target);
                      }
                    }}
                    className={`cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium ${theme.accentText} ${theme.drawerCard}`}
                  >
                    {activeActionMenu.msg.pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                    <span>{activeActionMenu.msg.pinned ? 'Unpin' : 'Pin'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    setSelectMode(true);
                    setSelectedIds(new Set([target.id]));
                  }}
                  className={`cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium ${theme.drawerCard}`}
                >
                  <CheckSquare className="w-4 h-4" />
                  <span>Select</span>
                </button>
                {(isAdmin ||
                  (authUser &&
                    activeActionMenu.msg.senderUid === authUser.uid &&
                    !isChatMessagePinnedByAdmin(activeActionMenu.msg))) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeActionMenu.msg;
                      setActiveActionMenu(null);
                      void handleDeleteMessageSafe(target);
                    }}
                    className="cursor-pointer h-11 px-3 rounded-xl flex items-center gap-2.5 text-[0.875rem] font-medium text-rose-400 bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Desktop Smart Viewport-Clamped Popover (sm+) */}
          {desktopMenuCoords && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ top: desktopMenuCoords.top, left: desktopMenuCoords.left }}
              className={`hidden sm:block fixed z-50 w-[236px] rounded-2xl border shadow-2xl p-1.5 ${theme.popover}`}
            >
              <div className={`flex items-center justify-between gap-0.5 pb-1.5 mb-1 border-b ${theme.divider}`}>
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      const target = activeActionMenu.msg;
                      setActiveActionMenu(null);
                      setActionEmojiExpanded(false);
                      void handleToggleReactionSafe(target, em);
                    }}
                    className={`cursor-pointer w-8 h-8 rounded-full flex items-center justify-center text-[1.05rem] transition-transform hover:scale-115 ${theme.subtleHover}`}
                  >
                    {em}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActionEmojiExpanded((v) => !v)}
                  aria-label="More emojis"
                  className={`cursor-pointer w-7 h-7 rounded-full flex items-center justify-center ${theme.headerMuted} ${theme.subtleHover}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {actionEmojiExpanded && (
                <div className="flex flex-wrap gap-0.5 max-h-28 overflow-y-auto p-1 mb-1 rounded-xl bg-black/15">
                  {EMOJI_CATEGORIES.flatMap((c) => c.emojis).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        const target = activeActionMenu.msg;
                        setActiveActionMenu(null);
                        setActionEmojiExpanded(false);
                        void handleToggleReactionSafe(target, em);
                      }}
                      className={`cursor-pointer w-7 h-7 rounded-lg flex items-center justify-center text-[1rem] ${theme.subtleHover}`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const target = activeActionMenu.msg;
                  setActiveActionMenu(null);
                  setEditingMsg(null);
                  setReplyTo(target);
                  inputRef.current?.focus();
                }}
                className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <Reply className="w-3.5 h-3.5" />
                <span>Reply</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeActionMenu.msg;
                  setActiveActionMenu(null);
                  void handleCopyText(target.text);
                }}
                className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Text</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeActionMenu.msg;
                  setActiveActionMenu(null);
                  void handleForwardMessage(target);
                }}
                className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <Forward className="w-3.5 h-3.5" />
                <span>Forward</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeActionMenu.msg;
                  setActiveActionMenu(null);
                  toggleStar(target.id);
                }}
                className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    starredIds.includes(activeActionMenu.msg.id) ? 'text-amber-400' : ''
                  }`}
                />
                <span>{starredIds.includes(activeActionMenu.msg.id) ? 'Unstar' : 'Star Message'}</span>
              </button>
              {authUser && activeActionMenu.msg.senderUid === authUser.uid && !activeActionMenu.msg.poll && (
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    setReplyTo(null);
                    setEditingMsg(target);
                    setText(target.text);
                    inputRef.current?.focus();
                  }}
                  className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 ${theme.subtleHover}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              )}
              {isChatMessagePinnedByAdmin(activeActionMenu.msg) && !isAdmin ? (
                <div
                  className="w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 text-amber-500 dark:text-amber-300 opacity-85"
                  title="Messages pinned by Admin cannot be unpinned"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>Pinned by Admin (Locked)</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    if (target.pinned) {
                      void handleTogglePinSafe(target);
                    } else {
                      setPinNotifyGroup(false);
                      setPinConfirmMsg(target);
                    }
                  }}
                  className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 ${theme.accentText} ${theme.subtleHover}`}
                >
                  {activeActionMenu.msg.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                  <span>{activeActionMenu.msg.pinned ? 'Unpin' : 'Pin Message'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const target = activeActionMenu.msg;
                  setActiveActionMenu(null);
                  setSelectMode(true);
                  setSelectedIds(new Set([target.id]));
                }}
                className={`cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 ${theme.subtleHover}`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Select</span>
              </button>
              {(isAdmin ||
                (authUser &&
                  activeActionMenu.msg.senderUid === authUser.uid &&
                  !isChatMessagePinnedByAdmin(activeActionMenu.msg))) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = activeActionMenu.msg;
                    setActiveActionMenu(null);
                    void handleDeleteMessageSafe(target);
                  }}
                  className="cursor-pointer w-full px-3 py-2 rounded-lg text-left text-[0.8125rem] flex items-center gap-2.5 text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* --- TELEGRAM-STYLE PIN CONFIRMATION DIALOG --- */}
      {pinConfirmMsg && (
        <div
          onClick={() => setPinConfirmMsg(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${theme.popover}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[1.0625rem] font-bold flex items-center gap-2">
                <Pin className={`w-4.5 h-4.5 ${theme.accentText}`} />
                <span>Pin Message to Top</span>
              </h2>
              <button
                type="button"
                onClick={() => setPinConfirmMsg(null)}
                aria-label="Close"
                className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.subtleHover}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className={`p-3 rounded-xl border text-[0.8438rem] ${theme.drawerCard}`}>
              <p className={`font-semibold text-[0.75rem] mb-1 ${theme.accentText}`}>
                {pinConfirmMsg.senderName}
              </p>
              <p className="line-clamp-3">{pinConfirmMsg.text}</p>
            </div>
            {isAdmin && (
              <label className="flex items-center gap-2.5 text-[0.8438rem] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pinNotifyGroup}
                  onChange={(e) => setPinNotifyGroup(e.target.checked)}
                  className={`w-4 h-4 rounded ${theme.accentCheckbox}`}
                />
                <span>Also broadcast push alert to all subscribed students</span>
              </label>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPinConfirmMsg(null)}
                className={`cursor-pointer px-4 py-2 rounded-xl text-[0.8438rem] font-medium ${theme.subtleHover}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pinConfirmMsg;
                  const notify = isAdmin && pinNotifyGroup;
                  setPinConfirmMsg(null);
                  void handleTogglePinSafe(target, { notifyGroup: notify });
                }}
                className={`cursor-pointer px-4 py-2 rounded-xl text-[0.8438rem] font-semibold text-white ${theme.accentBg} ${theme.accentBgHover}`}
              >
                Pin Message
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- CREATE POLL MODAL --- */}
      {pollModalOpen && (
        <div
          onClick={() => setPollModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${theme.popover}`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[1.0625rem] font-bold flex items-center gap-2">
                <BarChart3 className={`w-5 h-5 ${theme.accentText}`} />
                <span>Create Poll</span>
              </h2>
              <button
                type="button"
                onClick={() => setPollModalOpen(false)}
                aria-label="Close"
                className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.subtleHover}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[0.75rem] font-semibold mb-1">Question</label>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  maxLength={200}
                  placeholder="Ask a question..."
                  className={`w-full px-3.5 py-2.5 rounded-xl text-[1rem] sm:text-[0.875rem] outline-none ${theme.inputBg}`}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[0.75rem] font-semibold">Options (2–6)</label>
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      maxLength={100}
                      placeholder={`Option ${idx + 1}`}
                      className={`flex-1 px-3 py-2 rounded-xl text-[1rem] sm:text-[0.8438rem] outline-none ${theme.inputBg}`}
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="cursor-pointer p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 6 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ''])}
                    className={`cursor-pointer text-[0.8125rem] font-semibold inline-flex items-center gap-1 ${theme.accentText}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Option</span>
                  </button>
                )}
              </div>
              <label className="flex items-center justify-between text-[0.8438rem] cursor-pointer pt-1">
                <span>Allow multiple answers</span>
                <input
                  type="checkbox"
                  checked={pollAllowMultiple}
                  onChange={(e) => setPollAllowMultiple(e.target.checked)}
                  className={`${theme.accentCheckbox} w-4 h-4`}
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPollModalOpen(false)}
                className={`cursor-pointer px-4 py-2 rounded-xl text-[0.8438rem] font-medium ${theme.subtleHover}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleCreatePoll()}
                className={`cursor-pointer px-4 py-2 rounded-xl text-[0.8438rem] font-semibold text-white ${theme.accentBg} ${theme.accentBgHover}`}
              >
                Send Poll
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- POLL VOTERS MODAL --- */}
      {liveVoterModalMsg?.poll && (
        <div
          onClick={() => setVoterModalMsg(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-3 ${theme.popover}`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[1rem] font-bold">Poll Results</h2>
              <button
                type="button"
                onClick={() => setVoterModalMsg(null)}
                aria-label="Close"
                className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.subtleHover}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[0.875rem] font-semibold">{liveVoterModalMsg.poll.question}</p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {liveVoterModalMsg.poll.options.map((opt, idx) => {
                const uids = liveVoterModalMsg.poll!.votes?.[String(idx)] || [];
                return (
                  <div key={idx} className={`rounded-xl border p-3 ${theme.drawerCard}`}>
                    <div className="flex items-center justify-between text-[0.8438rem] font-semibold">
                      <span>{opt}</span>
                      <span className={`tabular-nums ${theme.accentText}`}>{uids.length} votes</span>
                    </div>
                    {uids.length > 0 && (
                      <p className={`text-[0.75rem] mt-1 ${theme.headerMuted}`}>
                        {uids
                          .map(
                            (u) =>
                              participants.find((p) => p.uid === u)?.name ||
                              (u === authUser?.uid ? 'You' : 'Member')
                          )
                          .join(', ')}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* --- SHARE LINK MODAL --- */}
      {linkModalOpen && (
        <div
          onClick={() => setLinkModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 ${theme.popover}`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[1rem] font-bold flex items-center gap-2">
                <Link2 className={`w-4.5 h-4.5 ${theme.secondaryText}`} />
                <span>Attach Link Card</span>
              </h2>
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                aria-label="Close"
                className={`cursor-pointer w-8 h-8 rounded-full inline-flex items-center justify-center ${theme.subtleHover}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="url"
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                placeholder="https://..."
                className={`w-full px-3.5 py-2.5 rounded-xl text-[1rem] sm:text-[0.875rem] outline-none ${theme.inputBg}`}
              />
              <input
                type="text"
                value={linkTitleInput}
                onChange={(e) => setLinkTitleInput(e.target.value)}
                placeholder="Title (optional)"
                className={`w-full px-3.5 py-2.5 rounded-xl text-[1rem] sm:text-[0.875rem] outline-none ${theme.inputBg}`}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                className={`cursor-pointer px-4 py-2 rounded-xl text-[0.8438rem] font-medium ${theme.subtleHover}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAttachLink}
                className={`cursor-pointer px-4 py-2 rounded-xl text-[0.8438rem] font-semibold text-white ${theme.accentBg} ${theme.accentBgHover}`}
              >
                Attach Link
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
