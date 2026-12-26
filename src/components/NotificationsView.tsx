import { useState } from 'react';
import { Bell, BellOff, ExternalLink, Send, Trash2 } from 'lucide-react';
import type { PushNotification } from '../types';
import { formatShortDate } from '../utils/hubLogic';
import { DuotoneBellAlertIcon } from './DuotoneIcons';
import { RippleButton } from './Ripple';

interface NotificationsViewProps {
  isAdmin: boolean;
  subscribed: boolean;
  permissionStatus: NotificationPermission | 'unsupported';
  deviceCount: number;
  notifications: PushNotification[];
  onToggleSubscribe: () => Promise<void>;
  onSendBroadcast: (title: string, message: string, linkHash?: string) => Promise<void>;
  onDeleteNotification: (id: string) => Promise<void>;
  onOpenHash: (hash: string) => void;
}

export function NotificationsView({
  isAdmin,
  subscribed,
  permissionStatus,
  deviceCount,
  notifications,
  onToggleSubscribe,
  onSendBroadcast,
  onDeleteNotification,
  onOpenHash,
}: NotificationsViewProps) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [linkHash, setLinkHash] = useState('#/notices');
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      await onSendBroadcast(title.trim(), message.trim(), linkHash.trim() || undefined);
      setTitle('');
      setMessage('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 max-w-4xl mx-auto w-full">
      {/* Device Opt-in / Out Card */}
      <section className="hub-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <DuotoneBellAlertIcon className="w-8 h-8 shrink-0" />
            <div>
              <h1 className="text-[1.1875rem] font-bold text-[var(--hub-text)]">
                Push Alerts &amp; Announcements
              </h1>
              <p className="text-[0.7813rem] text-[var(--hub-text-muted)]">
                No sign-in required — opt in on this device to receive real-time browser alerts
              </p>
            </div>
          </div>

          <RippleButton
            onClick={() => void onToggleSubscribe()}
            disabled={permissionStatus === 'unsupported'}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[0.8125rem] font-semibold transition-colors ${
              subscribed
                ? 'bg-[var(--hub-green-soft)] text-[var(--hub-green)] border border-[var(--hub-green)]/30'
                : 'bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]'
            } disabled:opacity-50`}
          >
            {subscribed ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            <span>{subscribed ? 'Alerts Enabled' : 'Enable Alerts'}</span>
          </RippleButton>
        </div>

        <div className="flex flex-wrap gap-3 text-[0.75rem] text-[var(--hub-text-muted)]">
          <span>
            Browser permission:{' '}
            <strong className="capitalize text-[var(--hub-text)]">{permissionStatus}</strong>
          </span>
          {isAdmin && (
            <span className="tabular-nums">
              Registered devices: <strong className="text-[var(--hub-text)]">{deviceCount}</strong>
            </span>
          )}
        </div>
        {permissionStatus === 'denied' && (
          <p className="text-[0.75rem] text-[var(--hub-red)]">
            Browser notifications are blocked for this site. Enable them from your browser&apos;s site settings.
          </p>
        )}
      </section>

      {/* Admin Broadcast Composer */}
      {isAdmin && (
        <section className="hub-card p-4 sm:p-5 space-y-3">
          <h2 className="text-[1rem] font-bold text-[var(--hub-text)]">Send Broadcast Alert</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder="Alert title (e.g., Tomorrow's Lab Rescheduled)"
              className="glass-input px-3.5 py-2 rounded-xl text-[0.875rem]"
            />
            <input
              type="text"
              value={linkHash}
              onChange={(e) => setLinkHash(e.target.value)}
              maxLength={200}
              placeholder="#/notices or #/notice/..."
              className="glass-input px-3.5 py-2 rounded-xl text-[0.875rem]"
            />
          </div>
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={600}
            placeholder="Write the short notification message..."
            className="glass-input w-full px-3.5 py-2 rounded-xl text-[0.875rem]"
          />
          <div className="flex justify-end">
            <RippleButton
              disabled={sending || !title.trim() || !message.trim()}
              onClick={() => void handleSend()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8125rem] font-semibold hover:bg-[var(--hub-accent-hover)] disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Sending...' : 'Send Alert'}</span>
            </RippleButton>
          </div>
        </section>
      )}

      {/* Broadcast History */}
      <section className="hub-card p-4 sm:p-5 space-y-3">
        <h2 className="text-[1rem] font-bold text-[var(--hub-text)]">Recent Broadcasts</h2>
        {notifications.length === 0 ? (
          <p className="py-8 text-center text-[0.8438rem] text-[var(--hub-text-muted)]">
            No push alerts have been sent yet.
          </p>
        ) : (
          <div className="rounded-[16px] border border-[var(--hub-border)] overflow-hidden divide-y divide-[var(--hub-border-subtle)]">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="p-3.5 bg-[var(--hub-surface-strong)] flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[0.875rem] font-bold text-[var(--hub-text)]">{n.title}</div>
                  <p className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-0.5">{n.message}</p>
                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[0.7188rem] text-[var(--hub-text-muted)]">
                    <span>{formatShortDate(n.sentAt)} · {n.sentBy}</span>
                    {n.linkHash && (
                      <button
                        type="button"
                        onClick={() => onOpenHash(n.linkHash!)}
                        className="cursor-pointer inline-flex items-center gap-1 text-[var(--hub-accent)] font-semibold hover:underline"
                      >
                        <span>Open Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void onDeleteNotification(n.id)}
                    aria-label={`Delete alert ${n.title}`}
                    className="cursor-pointer p-1.5 rounded-full text-[var(--hub-text-muted)] hover:bg-[var(--hub-red-soft)] hover:text-[var(--hub-red)] shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
