import { BookOpen, Clock, ShieldCheck, Sprout } from 'lucide-react';
import { BrandLockup } from './DiuCrest';
import { LeafAccent } from './Icons';
import type { HubState } from '../types';

export function AboutView({ state }: { state: HubState }) {
  const activeCourses = state.courses.filter((c) => c.semesterId === state.currentSemesterId).length;
  const activeNotices = state.notices.filter((n) => !n.archived && !n.deleted).length;
  const pendingReviews = state.reviews.filter((r) => r.status === 'pending').length;

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto w-full">
      <section
        className="relative overflow-hidden rounded-[26px] p-6 md:p-8 flex flex-col gap-4 hub-card"
        style={{
          background:
            'linear-gradient(125deg, var(--hub-accent-soft) 0%, var(--hub-green-soft) 100%)',
        }}
      >
        <BrandLockup
          logoUrl={state.settings.logoUrl}
          brandLine1={state.settings.brandLine1}
          brandLine2={state.settings.brandLine2}
          brandSubtitle={state.settings.brandSubtitle}
          className="relative z-10"
        />
        <div className="relative z-10">
          <h1 className="text-[1.25rem] font-bold text-[var(--hub-text)]">
            About {state.settings.brandLine1} {state.settings.brandLine2}
          </h1>
          <p className="mt-1.5 text-[0.9063rem] text-[var(--hub-text-muted)] leading-relaxed max-w-2xl">
            A calm, student-friendly academic workspace built for {`${state.settings.brandLine1} ${state.settings.brandLine2}`.trim()}.
            Organize lecture slides, timed room-change notices, field lab guides, custom pages,
            and essential portals in one fast place.
          </p>
        </div>
        <LeafAccent className="w-32 h-24 absolute -bottom-2 -right-2 pointer-events-none opacity-65" />
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Active Courses', value: activeCourses, icon: BookOpen, bg: 'var(--hub-accent-soft)', color: 'var(--hub-accent)' },
          { label: 'Active Notices', value: activeNotices, icon: Clock, bg: 'var(--hub-green-soft)', color: 'var(--hub-green)' },
          { label: 'Pending Reviews', value: pendingReviews, icon: ShieldCheck, bg: 'var(--hub-amber-soft)', color: 'var(--hub-amber)' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="hub-card rounded-[24px] p-5 flex items-center gap-4">
              <div
                className="w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: stat.bg, color: stat.color }}
              >
                <Icon className="w-6 h-6" />
              </div>
              <div>
                <div className="text-[1.5rem] font-bold text-[var(--hub-text)] tabular-nums leading-none">
                  {stat.value}
                </div>
                <div className="text-[0.8125rem] text-[var(--hub-text-muted)] mt-1">{stat.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      <section className="hub-card rounded-[26px] p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-[1.125rem] font-bold text-[var(--hub-text)]">
          <Sprout className="w-5 h-5 text-[var(--hub-green)]" />
          <span>Built for Everyday Campus Use</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[0.875rem] text-[var(--hub-text-muted)] leading-relaxed">
          <p>
            Notices with countdown timers tick live every second and automatically archive themselves
            to History once expired, keeping the active board clutter-free without manual cleanup.
          </p>
          <p>
            No login is required for students to comment, suggest edits, or contribute notices, files,
            tips, links, and new page proposals — just add your name (Student ID optional) and it goes
            straight to the Admin Approval Menu.
          </p>
          <p>
            All courses, notices, custom pages, Google Drive large-file uploads and direct downloads,
            comments, and site defaults save live in Firebase so every visitor sees updates immediately.
          </p>
          <p>
            Every section and custom page has its own shareable URL (supporting refresh and Back/Forward),
            and you can personalize Apple Liquid Glass vs. Google Material 3, Light/Dark mode, UI Scale,
            fonts, and accent colors anytime.
          </p>
        </div>
      </section>
    </div>
  );
}
