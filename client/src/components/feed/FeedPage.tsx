import { type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchFeed } from '../../api/posts';
import { useFeed } from '../../hooks/useFeed';
import AppShell from '../layout/AppShell';
import SortBar, { type SortState } from './SortBar';
import InfiniteFeed from './InfiniteFeed';
import PostCard from './PostCard';
import CommunityFilter, {
  formatCommunityParam,
  parseCommunityParam,
} from './CommunityFilter';

interface Props {
  feed: 'home' | 'popular';
  title: string;
  defaultSort: string;
  showBest?: boolean;
  right?: ReactNode;
  emptyTitle: string;
  emptyBody: string;
  emptyCta?: { to: string; label: string };
}

export default function FeedPage({
  feed,
  title,
  defaultSort,
  showBest,
  right,
  emptyTitle,
  emptyBody,
  emptyCta,
}: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('sort');
  const sort =
    requested && (showBest || requested !== 'best') ? requested : defaultSort;
  const t = searchParams.get('t') ?? 'day';
  const communities = parseCommunityParam(searchParams.get('community'));
  const community = formatCommunityParam(communities);

  // The key includes the filter so changing it resets the list and cursor.
  const state = useFeed(`${feed}:${sort}:${t}:${community ?? ''}`, (cursor) =>
    fetchFeed({ feed, sort, t, cursor, community })
  );

  function handleCommunities(next: string[]) {
    const params = new URLSearchParams(searchParams);
    const value = formatCommunityParam(next);
    if (value) params.set('community', value);
    else params.delete('community');
    setSearchParams(params, { replace: true });
  }

  function handleSort(next: SortState) {
    const params = new URLSearchParams(searchParams);
    params.set('sort', next.sort);
    params.set('t', next.t);
    setSearchParams(params, { replace: true });
  }

  const empty = community ? (
    <div className="empty-state">
      <h2>No posts in {communities.length === 1 ? `r/${communities[0]}` : 'these communities'}</h2>
      <p>
        {feed === 'home'
          ? 'Your home feed only shows communities you have joined. Try a different sort or clear the filter.'
          : 'Try a different sort or time range, or clear the filter.'}
      </p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => handleCommunities([])}
      >
        Clear community filter
      </button>
    </div>
  ) : (
    <div className="empty-state">
      <h2>{emptyTitle}</h2>
      <p>{emptyBody}</p>
      {emptyCta && (
        <Link to={emptyCta.to} className="btn btn-primary">
          {emptyCta.label}
        </Link>
      )}
    </div>
  );

  return (
    <AppShell right={right}>
      <div className="feed-header">
        <h1 className="feed-title">{title}</h1>
        <div className="feed-controls">
          <CommunityFilter selected={communities} onChange={handleCommunities} />
          <SortBar sort={sort} t={t} onChange={handleSort} showBest={showBest} />
        </div>
      </div>
      <InfiniteFeed
        items={state.items}
        loading={state.loading}
        loadingMore={state.loadingMore}
        error={state.error}
        hasMore={state.hasMore}
        onLoadMore={state.loadMore}
        onRetry={state.reload}
        renderItem={(post) => (
          <PostCard key={post.id} post={post} onDeleted={state.removeItem} />
        )}
        empty={empty}
      />
    </AppShell>
  );
}
