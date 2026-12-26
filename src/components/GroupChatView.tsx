import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LogIn,
  Pin,
  PinOff,
  Reply,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatTyping } from '../types';
import { formatShortDate } from '../utils/hubLogic';
import { DuotoneChatIcon } from './DuotoneIcons';
import { GoogleSignInButton } from './GoogleSignInButton';
import { RippleButton } from './Ripple';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

function formatChatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return sameDay ? timeStr : `${formatShortDate(iso)} · ${timeStr}`;
}

interface GroupChatViewProps {
  messages: ChatMessage[];
  typingUsers: ChatTyping[];
  nowMs: number;
  authUser: {
    uid: string;
    email: string | null;
    displayName: string | null;
    emailVerified?: boolean;
  } | null;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
  onSendMessage: (text: string, replyTo?: ChatMessage | null) => Promise<void>;
  onToggleReaction: (msg: ChatMessage, emoji: string) => Promise<void>;
  onTogglePin: (msg: ChatMessage) => Promise<void>;
  onDeleteMessage: (msg: ChatMessage) => Promise<void>;
  onDeleteAllMessages: () => void;
  onTypingPing: () => void;
  onTypingStop: () => void;
}

export function GroupChatView({
  messages,
  typingUsers,
  nowMs,
  authUser,
  isAdmin,
  onSignIn,
  onSendMessage,
  onToggleReaction,
  onTogglePin,
  onDeleteMessage,
  onDeleteAllMessages,
  onTypingPing,
  onTypingStop,
}: GroupChatViewProps) {
  const canParticipate = Boolean(authUser && authUser.emailVerified !== false);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pickerForId, setPickerForId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTypingPingRef = useRef(0);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.pinned), [messages]);
  const latestPinned = pinnedMessages[pinnedMessages.length - 1] || null;

  const activeTypers = useMemo(
    () =>
      typingUsers.filter(
        (t) => t.uid !== authUser?.uid && nowMs - t.updatedAtMs < 6500
      ),
    [typingUsers, authUser?.uid, nowMs]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleTextChange = (val: string) => {
    setText(val);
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

  const handleSend = async () => {
    const clean = text.trim();
    if (!clean || !canParticipate || sending) return;
    setSending(true);
    try {
      await onSendMessage(clean, replyTo);
      setText('');
      setReplyTo(null);
      onTypingStop();
    } finally {
      setSending(false);
    }
  };

  if (!canParticipate) {
    return (
      <div className="max-w-xl mx-auto w-full py-10">
        <section className="hub-card p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--hub-accent-soft)] flex items-center justify-center">
            <DuotoneChatIcon className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-[1.25rem] font-bold text-[var(--hub-text)]">
              Batch Group Chat
            </h1>
            <p className="text-[0.875rem] text-[var(--hub-text-muted)] max-w-sm mx-auto">
              Only signed-in Google student and Admin accounts can access, read, and send messages in Group Chat.
            </p>
          </div>
          <div className="pt-1 flex justify-center">
            <GoogleSignInButton onClick={() => void onSignIn()} label="Sign in with Google to Access Chat" />
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 max-w-4xl mx-auto w-full h-[calc(100vh-148px)] min-h-[520px]">
      <section className="hub-card flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Chat Header */}
        <header className="px-4 py-3 border-b border-[var(--hub-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <DuotoneChatIcon className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-[1.0625rem] font-bold text-[var(--hub-text)] truncate">
                Batch Group Chat
              </h1>
              <p className="text-[0.75rem] text-[var(--hub-text-muted)] truncate">
                Text messages, reactions &amp; replies · Student Google accounts only
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[0.75rem] font-semibold text-[var(--hub-text-muted)] tabular-nums">
              {messages.length} {messages.length === 1 ? 'message' : 'messages'}
            </span>
            {isAdmin && messages.length > 0 && (
              <RippleButton
                onClick={onDeleteAllMessages}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[0.75rem] font-semibold bg-[var(--hub-red-soft)] text-[var(--hub-red)] hover:brightness-95"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete All</span>
              </RippleButton>
            )}
          </div>
        </header>

        {/* Pinned Message Banner */}
        {latestPinned && (
          <div className="px-4 py-2 bg-[var(--hub-accent-soft)]/60 border-b border-[var(--hub-border)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Pin className="w-3.5 h-3.5 text-[var(--hub-accent)] shrink-0" fill="currentColor" />
              <div className="min-w-0 text-[0.8125rem]">
                <span className="font-bold text-[var(--hub-accent)] mr-1.5">
                  Pinned ({latestPinned.senderName}):
                </span>
                <span className="text-[var(--hub-text)] truncate">{latestPinned.text}</span>
              </div>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void onTogglePin(latestPinned)}
                title="Unpin message"
                className="cursor-pointer p-1 rounded-full text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)] hover:bg-[var(--hub-hover-tint)] shrink-0"
              >
                <PinOff className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <DuotoneChatIcon className="w-12 h-12 opacity-60 mb-3" />
              <p className="text-[0.9375rem] font-semibold text-[var(--hub-text)]">
                No messages yet
              </p>
              <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1 max-w-xs">
                {canParticipate
                  ? 'Start the conversation with a class update or quick question.'
                  : 'Sign in with your Google student account to join the chat.'}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = Boolean(authUser && msg.senderUid === authUser.uid);
              const canDelete = isAdmin || isMine;
              const reactionEntries = Object.entries(msg.reactions || {}).filter(
                ([, uids]) => Array.isArray(uids) && uids.length > 0
              );

              return (
                <div
                  key={msg.id}
                  className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div className={`flex items-center gap-1.5 mb-1 px-1 ${isMine ? 'flex-row-reverse' : ''}`}>
                    <span className="text-[0.7188rem] font-bold text-[var(--hub-text)] inline-flex items-center gap-1">
                      {msg.senderRole === 'admin' && (
                        <ShieldCheck className="w-3 h-3 text-[var(--hub-accent)]" />
                      )}
                      <span>{isMine ? 'You' : msg.senderName}</span>
                    </span>
                    <span className="text-[0.6875rem] text-[var(--hub-text-muted)] tabular-nums">
                      {formatChatTime(msg.createdAt)}
                    </span>
                    {msg.pinned && (
                      <Pin className="w-3 h-3 text-[var(--hub-accent)]" fill="currentColor" />
                    )}
                  </div>

                  <div className={`relative flex items-end gap-1.5 max-w-[88%] sm:max-w-[74%] ${isMine ? 'flex-row-reverse' : ''}`}>
                    <div
                      className={`rounded-[18px] px-3.5 py-2.5 border text-[0.875rem] leading-[1.45] break-words whitespace-pre-wrap ${
                        isMine
                          ? 'bg-[var(--hub-accent)] text-white border-transparent rounded-br-[6px]'
                          : 'bg-[var(--hub-surface-soft)] text-[var(--hub-text)] border-[var(--hub-border)] rounded-bl-[6px]'
                      }`}
                    >
                      {msg.replyToText && (
                        <div
                          className={`mb-1.5 pl-2 border-l-2 text-[0.75rem] line-clamp-2 ${
                            isMine
                              ? 'border-white/70 text-white/85'
                              : 'border-[var(--hub-accent)] text-[var(--hub-text-muted)]'
                          }`}
                        >
                          <span className="font-semibold">{msg.replyToSender || 'Reply'}: </span>
                          {msg.replyToText}
                        </div>
                      )}
                      <span>{msg.text}</span>
                    </div>

                    {/* Hover/Tap Action Buttons */}
                    <div className="relative flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      {canParticipate && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setPickerForId((prev) => (prev === msg.id ? null : msg.id))
                            }
                            aria-label="React with emoji"
                            title="React"
                            className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-accent)]"
                          >
                            <Smile className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyTo(msg)}
                            aria-label="Reply to message"
                            title="Reply"
                            className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-hover-tint)] hover:text-[var(--hub-accent)]"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void onTogglePin(msg)}
                          aria-label={msg.pinned ? 'Unpin message' : 'Pin message'}
                          title={msg.pinned ? 'Unpin' : 'Pin to top'}
                          className={`cursor-pointer p-1.5 rounded-full hover:bg-[var(--hub-hover-tint)] ${
                            msg.pinned ? 'text-[var(--hub-accent)]' : 'text-[var(--hub-text-muted)] hover:text-[var(--hub-accent)]'
                          }`}
                        >
                          {msg.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void onDeleteMessage(msg)}
                          aria-label="Delete message"
                          title="Delete message"
                          className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {pickerForId === msg.id && (
                        <div
                          className={`absolute bottom-full mb-1 z-30 flex items-center gap-1 p-1 rounded-full glass-popover ${
                            isMine ? 'right-0' : 'left-0'
                          }`}
                        >
                          {QUICK_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                void onToggleReaction(msg, emoji);
                                setPickerForId(null);
                              }}
                              className="cursor-pointer w-7 h-7 rounded-full hover:bg-[var(--hub-hover-tint)] flex items-center justify-center text-[0.95rem] transition-transform hover:scale-110"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reaction Badges */}
                  {reactionEntries.length > 0 && (
                    <div className={`flex flex-wrap gap-1 mt-1 px-1 ${isMine ? 'justify-end' : ''}`}>
                      {reactionEntries.map(([emoji, uids]) => {
                        const reacted = Boolean(authUser && uids.includes(authUser.uid));
                        return (
                          <button
                            key={emoji}
                            type="button"
                            disabled={!canParticipate}
                            onClick={() => void onToggleReaction(msg, emoji)}
                            className={`cursor-pointer inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.7188rem] font-semibold border transition-colors ${
                              reacted
                                ? 'bg-[var(--hub-accent-soft)] border-[var(--hub-accent)]/45 text-[var(--hub-accent)]'
                                : 'bg-[var(--hub-surface-soft)] border-[var(--hub-border)] text-[var(--hub-text)] hover:border-[var(--hub-accent)]/40'
                            } disabled:cursor-default`}
                          >
                            <span>{emoji}</span>
                            <span className="tabular-nums">{uids.length}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Typing Indicator */}
        {activeTypers.length > 0 && (
          <div className="px-4 py-1 text-[0.75rem] text-[var(--hub-text-muted)] italic border-t border-[var(--hub-border-subtle)] shrink-0">
            {activeTypers.length === 1
              ? `${activeTypers[0].displayName} is typing...`
              : `${activeTypers.slice(0, 2).map((t) => t.displayName).join(', ')} are typing...`}
          </div>
        )}

        {/* Composer or Verified Student Sign-In Gate */}
        <footer className="p-3 border-t border-[var(--hub-border)] bg-[var(--hub-surface-strong)] shrink-0">
          {canParticipate ? (
            <div className="space-y-2">
              {replyTo && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--hub-surface-soft)] border border-[var(--hub-border)] text-[0.7813rem]">
                  <div className="min-w-0 truncate text-[var(--hub-text-muted)]">
                    <span className="font-bold text-[var(--hub-accent)]">
                      Replying to {replyTo.senderName}:{' '}
                    </span>
                    <span>{replyTo.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label="Cancel reply"
                    className="cursor-pointer p-1 rounded-full hover:bg-[var(--hub-hover-tint)] text-[var(--hub-text-muted)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => handleTextChange(e.target.value)}
                  onBlur={() => onTypingStop()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  maxLength={2000}
                  placeholder="Write a message..."
                  aria-label="Group chat message"
                  className="flex-1 min-w-0 px-4 py-2.5 rounded-full glass-input text-[0.875rem]"
                />
                <RippleButton
                  disabled={!text.trim() || sending}
                  onClick={() => void handleSend()}
                  aria-label="Send message"
                  className="w-10 h-10 rounded-full bg-[var(--hub-accent)] text-white inline-flex items-center justify-center hover:bg-[var(--hub-accent-hover)] disabled:opacity-50 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </RippleButton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-2 rounded-2xl bg-[var(--hub-accent-soft)]/60 border border-[var(--hub-accent)]/25">
              <div className="flex items-center gap-2 text-[0.8125rem] text-[var(--hub-text)]">
                <LogIn className="w-4 h-4 text-[var(--hub-accent)] shrink-0" />
                <span>Only verified Google student accounts can send messages and react.</span>
              </div>
              <GoogleSignInButton onClick={() => void onSignIn()} label="Sign in to Chat" />
            </div>
          )}
        </footer>
      </section>
    </div>
  );
}
