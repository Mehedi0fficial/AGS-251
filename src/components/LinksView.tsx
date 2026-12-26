import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { PastelTone, ThemeMode, UsefulLink, UserRole } from '../types';
import { getToneStyles, normalizeUrl } from '../utils/hubLogic';
import { UsefulLinkIcon } from './Icons';
import { ModalSheet } from './ModalSheet';
import { RippleButton } from './Ripple';
import { UnderlineTabs } from './UnderlineTabs';

interface LinksViewProps {
  role: UserRole;
  themeMode: ThemeMode;
  links: UsefulLink[];
  allowStudentContributions?: boolean;
  onAddLink: (link: Omit<UsefulLink, 'id'>) => void;
  onDeleteLink: (id: string) => void;
  onOpenContribute: (defaultType: 'link') => void;
}

export function LinksView({
  role,
  themeMode,
  links,
  allowStudentContributions = true,
  onAddLink,
  onDeleteLink,
  onOpenContribute,
}: LinksViewProps) {
  const [category, setCategory] = useState<'All' | UsefulLink['category']>('All');
  const [addOpen, setAddOpen] = useState(false);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [cat, setCat] = useState<UsefulLink['category']>('University');
  const [tone, setTone] = useState<PastelTone>('blue');
  const [iconKey, setIconKey] = useState<UsefulLink['iconKey']>('globe');
  const [showOnHome, setShowOnHome] = useState(false);
  const [error, setError] = useState('');

  const visible = category === 'All' ? links : links.filter((l) => l.category === category);

  const handleAdd = () => {
    if (!name.trim() || !url.trim()) {
      setError('Please enter both a link name and destination URL.');
      return;
    }
    onAddLink({
      name: name.trim(),
      url: normalizeUrl(url),
      category: cat,
      tone,
      iconKey,
      showOnHome,
    });
    setName('');
    setUrl('');
    setShowOnHome(false);
    setError('');
    setAddOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.5rem] md:text-[1.625rem] font-bold tracking-tight text-[var(--hub-text)]">
            Useful Links
          </h1>
          <p className="text-[0.875rem] text-[var(--hub-text-muted)] mt-0.5">
            Quick shortcuts to university portals, journals, and agricultural research hubs.
          </p>
        </div>

        {(role === 'admin' || allowStudentContributions) && (
          <RippleButton
            onClick={() => (role === 'admin' ? setAddOpen(true) : onOpenContribute('link'))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--hub-accent)] text-white text-[0.8438rem] font-semibold hover:bg-[var(--hub-accent-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{role === 'admin' ? 'Add Link' : 'Suggest Link'}</span>
          </RippleButton>
        )}
      </div>

      <section className="hub-card rounded-[26px] p-[var(--hub-card-pad)]">
        <UnderlineTabs<'All' | UsefulLink['category']>
          ariaLabel="Filter useful links"
          value={category}
          onChange={setCategory}
          options={[
            { id: 'All', label: 'All Links', count: links.length },
            { id: 'University', label: 'University', count: links.filter((l) => l.category === 'University').length },
            { id: 'Research', label: 'Research', count: links.filter((l) => l.category === 'Research').length },
            { id: 'Government', label: 'Government', count: links.filter((l) => l.category === 'Government').length },
            { id: 'Community', label: 'Community', count: links.filter((l) => l.category === 'Community').length },
          ]}
        />

        {/* Clean grid of medium frosted rounded-square glass icon tiles with name below */}
        {visible.length === 0 ? (
          <p className="py-12 text-center text-[0.875rem] text-[var(--hub-text-muted)]">
            No links in this category yet.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-6 mt-6">
            {visible.map((link, idx) => {
              const tStyle = getToneStyles(link.tone, themeMode);
              return (
                <div
                  key={link.id}
                  style={{ ['--stagger' as string]: idx }}
                  className="hub-stagger relative group flex flex-col items-center"
                >
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={link.description || link.name}
                    className="flex flex-col items-center gap-3 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent)]/40 rounded-2xl p-2"
                  >
                    <div
                      className="w-[86px] h-[86px] rounded-[26px] backdrop-blur-xl flex items-center justify-center border transition-transform duration-300 group-hover:-translate-y-1.5 group-hover:scale-[1.04]"
                      style={{
                        backgroundColor: tStyle.bg,
                        color: tStyle.text,
                        borderColor: tStyle.softBorder,
                        boxShadow: 'var(--hub-shadow-card)',
                      }}
                    >
                      <UsefulLinkIcon iconKey={link.iconKey} className="w-9 h-9" />
                    </div>
                    <span className="text-[0.875rem] font-bold text-center text-[var(--hub-text)] leading-snug max-w-[140px] group-hover:text-[var(--hub-accent)] transition-colors">
                      {link.name}
                    </span>
                  </a>

                  {role === 'admin' && (
                    <button
                      type="button"
                      aria-label={`Remove ${link.name}`}
                      onClick={() => onDeleteLink(link.id)}
                      className="glass-popover cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute top-1 right-2 w-7 h-7 rounded-full flex items-center justify-center text-[var(--hub-red)] hover:bg-[var(--hub-red-soft)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ModalSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Useful Link"
        subtitle="Displays as a clean soft-tinted icon tile on the Links page."
        footer={
          <div className="flex justify-end gap-2.5">
            <RippleButton
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 rounded-full text-[0.8438rem] font-semibold text-[var(--hub-text-muted)] hover:bg-[var(--hub-surface-soft)]"
            >
              Cancel
            </RippleButton>
            <RippleButton
              onClick={handleAdd}
              className="px-5 py-2 rounded-full text-[0.8438rem] font-semibold bg-[var(--hub-accent)] text-white hover:bg-[var(--hub-accent-hover)]"
            >
              Save Link
            </RippleButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Link Name *</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., BARI Publications"
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <label className="block">
            <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Destination URL *</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://bari.gov.bd"
              className="mt-1.5 w-full px-3.5 py-2.5 glass-input rounded-xl text-[0.875rem]"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Category</span>
              <select
                value={cat}
                onChange={(e) => setCat(e.target.value as UsefulLink['category'])}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="University">University</option>
                <option value="Research">Research</option>
                <option value="Government">Government</option>
                <option value="Community">Community</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Tile Tint</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as PastelTone)}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="blue">Soft Blue</option>
                <option value="green">Soft Green</option>
                <option value="amber">Soft Amber</option>
                <option value="purple">Soft Purple</option>
                <option value="red">Soft Red</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[0.8125rem] font-semibold text-[var(--hub-text)]">Icon</span>
              <select
                value={iconKey}
                onChange={(e) => setIconKey(e.target.value as UsefulLink['iconKey'])}
                className="mt-1.5 w-full px-3 py-2.5 glass-input rounded-xl text-[0.875rem]"
              >
                <option value="globe">Globe</option>
                <option value="graduation">Portal</option>
                <option value="book">Library</option>
                <option value="search">Search</option>
                <option value="sprout">Agriculture</option>
                <option value="landmark">Institute</option>
                <option value="compass">Compass</option>
                <option value="users">Community</option>
                <option value="flask">Lab</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showOnHome}
              onChange={(e) => setShowOnHome(e.target.checked)}
              className="w-4 h-4 accent-[var(--hub-accent)]"
            />
            <span className="text-[0.8438rem] text-[var(--hub-text)]">Pin to Home right rail list</span>
          </label>
          {error && <p className="text-[0.8125rem] text-[var(--hub-red)] font-medium">{error}</p>}
        </div>
      </ModalSheet>
    </div>
  );
}
