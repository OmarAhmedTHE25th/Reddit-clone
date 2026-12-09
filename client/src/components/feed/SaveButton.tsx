import { Bookmark, BookmarkCheck } from 'lucide-react';

interface Props {
  saved: boolean;
  onToggle: () => void;
}

/** Bookmark toggle shown in a post's action row. */
export default function SaveButton({ saved, onToggle }: Props) {
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button
      type="button"
      className={`action-pill bookmark-pill${saved ? ' is-saved' : ''}`}
      onClick={onToggle}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from saved posts' : 'Save post'}
      title={saved ? 'Remove from saved posts' : 'Save post'}
    >
      <Icon size={18} />
      <span>{saved ? 'Saved' : 'Save'}</span>
    </button>
  );
}
