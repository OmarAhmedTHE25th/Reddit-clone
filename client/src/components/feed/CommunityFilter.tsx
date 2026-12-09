import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, Users, X } from 'lucide-react';
import {
  fetchCommunities,
  fetchMyCommunities,
  type CommunitySummary,
} from '../../api/posts';
import { useAuth } from '../../context/AuthContext';
import CommunityIcon from '../common/CommunityIcon';

/** Must match MAX_COMMUNITY_FILTERS on the server. */
export const MAX_COMMUNITY_FILTERS = 10;

/** Read the `community` URL param (comma separated) into a sorted, lowercased list. */
export function parseCommunityParam(raw: string | null): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(',')
        .map((name) => name.trim().replace(/^r\//i, '').toLowerCase())
        .filter(Boolean)
    ),
  ].sort();
}

export function formatCommunityParam(names: string[]): string | null {
  return names.length ? [...names].sort().join(',') : null;
}

interface Props {
  selected: string[];
  onChange: (names: string[]) => void;
}

/**
 * Searchable multi-select community picker. Joined communities are listed first,
 * then popular ones; typing searches all communities by name.
 */
export default function CommunityFilter({ selected, onChange }: Props) {
  const { isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState<CommunitySummary[]>([]);
  const [results, setResults] = useState<CommunitySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Joined communities, loaded once the picker is first opened.
  useEffect(() => {
    if (!open || !isAuthenticated) return;
    let active = true;
    fetchMyCommunities()
      .then((list) => active && setMine(list))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, isAuthenticated]);

  // Debounced search across all communities (empty query = most popular).
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      fetchCommunities(query.trim().replace(/^r\//i, ''), 15)
        .then((list) => active && setResults(list))
        .catch(() => active && setResults([]))
        .finally(() => active && setLoading(false));
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
    else setQuery('');
  }, [open]);

  const sections = useMemo(() => {
    const q = query.trim().replace(/^r\//i, '').toLowerCase();
    const joined = mine.filter((c) => c.name.toLowerCase().includes(q));
    const joinedNames = new Set(joined.map((c) => c.name.toLowerCase()));
    const others = results.filter((c) => !joinedNames.has(c.name.toLowerCase()));
    return { joined, others };
  }, [mine, results, query]);

  const selectedSet = new Set(selected);
  const atLimit = selected.length >= MAX_COMMUNITY_FILTERS;

  function toggle(name: string) {
    const key = name.toLowerCase();
    if (selectedSet.has(key)) {
      onChange(selected.filter((item) => item !== key));
    } else if (!atLimit) {
      onChange([...selected, key].sort());
    }
  }

  const label =
    selected.length === 0
      ? 'All communities'
      : selected.length === 1
        ? `r/${selected[0]}`
        : `${selected.length} communities`;

  function renderItem(community: CommunitySummary) {
    const checked = selectedSet.has(community.name.toLowerCase());
    return (
      <button
        key={community.id}
        type="button"
        role="menuitemcheckbox"
        aria-checked={checked}
        className={checked ? 'active' : undefined}
        disabled={!checked && atLimit}
        onClick={() => toggle(community.name)}
      >
        <CommunityIcon name={community.name} iconUrl={community.iconUrl} size={22} />
        <span className="community-filter-name">
          r/{community.name}
          {community.memberCount !== undefined && (
            <small>{community.memberCount.toLocaleString()} members</small>
          )}
        </span>
        {checked && <Check size={16} className="community-filter-check" />}
      </button>
    );
  }

  return (
    <div className="community-filter" ref={wrapperRef}>
      <div className="sort-dropdown">
        <button
          type="button"
          className={`sort-button${selected.length ? ' is-filtered' : ''}`}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
        >
          <Users size={16} />
          <span>{label}</span>
          <ChevronDown size={14} />
        </button>

        {open && (
          <div
            className="sort-menu community-filter-menu"
            role="menu"
            onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
          >
            <label className="community-filter-search">
              <Search size={14} />
              <input
                ref={inputRef}
                type="text"
                placeholder="Search communities"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>

            <div className="community-filter-list">
              {sections.joined.length > 0 && (
                <>
                  <div className="community-filter-heading">Your communities</div>
                  {sections.joined.map(renderItem)}
                </>
              )}
              {sections.others.length > 0 && (
                <>
                  <div className="community-filter-heading">
                    {query.trim() ? 'Results' : 'Popular'}
                  </div>
                  {sections.others.map(renderItem)}
                </>
              )}
              {!loading &&
                sections.joined.length === 0 &&
                sections.others.length === 0 && (
                  <div className="community-filter-empty">No communities found</div>
                )}
            </div>

            <div className="community-filter-footer">
              <span>
                {atLimit
                  ? `Up to ${MAX_COMMUNITY_FILTERS} communities`
                  : `${selected.length} selected`}
              </span>
              <button
                type="button"
                disabled={selected.length === 0}
                onClick={() => onChange([])}
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {selected.length > 0 && (
        <div className="community-filter-chips">
          {selected.map((name) => (
            <button
              key={name}
              type="button"
              className="community-chip"
              aria-label={`Remove r/${name} filter`}
              onClick={() => onChange(selected.filter((item) => item !== name))}
            >
              r/{name}
              <X size={12} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
