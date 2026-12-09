import { useEffect, useRef, useState } from 'react';
import { useAuthAction } from './useAuthAction';
import { savePost, unsavePost } from '../api/posts';

/**
 * Optimistic bookmark toggle. Like useVote, rapid clicks collapse into the
 * latest wanted state, so the server always ends up matching the last click.
 */
export function useSave(
  post: { id: string; saved: boolean },
  onChange?: (saved: boolean) => void
) {
  const runIfAuthenticated = useAuthAction();
  const [saved, setSaved] = useState(post.saved);
  const [error, setError] = useState<string | null>(null);
  const targetRef = useRef(post.saved);
  const confirmedRef = useRef(post.saved);
  const runningRef = useRef(false);

  useEffect(() => {
    if (!runningRef.current) {
      setSaved(post.saved);
      targetRef.current = post.saved;
      confirmedRef.current = post.saved;
    }
  }, [post.id, post.saved]);

  async function flush() {
    runningRef.current = true;
    setError(null);
    try {
      while (targetRef.current !== confirmedRef.current) {
        const target = targetRef.current;
        const result = target ? await savePost(post.id) : await unsavePost(post.id);
        confirmedRef.current = result.saved;
      }
      onChange?.(confirmedRef.current);
    } catch {
      setError('Could not update saved posts. Please try again.');
      targetRef.current = confirmedRef.current;
      setSaved(confirmedRef.current);
    } finally {
      runningRef.current = false;
    }
  }

  function toggle() {
    runIfAuthenticated(() => {
      const next = !targetRef.current;
      targetRef.current = next;
      setSaved(next);
      if (!runningRef.current) void flush();
    });
  }

  return { saved, toggle, error };
}
