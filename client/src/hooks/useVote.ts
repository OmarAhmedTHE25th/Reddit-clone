import { useEffect, useRef, useState } from 'react';
import { useAuthAction } from './useAuthAction';
import { fetchPost, votePost, type VoteResult } from '../api/posts';

interface Votable {
  id: string;
  score: number;
  myVote: number;
}

export interface VoteApi {
  /** Sends the vote. Defaults to the post vote endpoint. */
  submit: (id: string, value: -1 | 0 | 1) => Promise<VoteResult>;
  /** Re-reads the item after a failed vote. Omit to keep local state. */
  refresh?: (id: string) => Promise<{ score: number; myVote: number }>;
}

const postVoteApi: VoteApi = { submit: votePost, refresh: fetchPost };

export function useVote(
  post: Votable,
  onChange?: (score: number, myVote: number) => void,
  voteApi: VoteApi = postVoteApi
) {
  const runIfAuthenticated = useAuthAction();
  const [score, setScore] = useState(post.score);
  const [myVote, setMyVote] = useState(post.myVote);
  const [error, setError] = useState<string | null>(null);

  const targetRef = useRef(post.myVote);
  // Last server-confirmed state, used to roll back when there is no refresh.
  const confirmedRef = useRef({ score: post.score, myVote: post.myVote });
  const runningRef = useRef(false);

  useEffect(() => {
    if (!runningRef.current) {
      setScore(post.score);
      setMyVote(post.myVote);
      targetRef.current = post.myVote;
      confirmedRef.current = { score: post.score, myVote: post.myVote };
    }
  }, [post.id, post.score, post.myVote]);

  async function flush() {
    runningRef.current = true;
    setError(null);

    try {
      while (true) {
        const target = targetRef.current;
        const result = await voteApi.submit(post.id, target as -1 | 0 | 1);

        confirmedRef.current = { score: result.score, myVote: result.myVote };
        if (targetRef.current === target) {
          setScore(result.score);
          setMyVote(result.myVote);
          onChange?.(result.score, result.myVote);
          break;
        }
      }
    } catch {
      setError('Vote failed. Please try again.');
      try {
        const fresh = voteApi.refresh
          ? await voteApi.refresh(post.id)
          : confirmedRef.current;
        setScore(fresh.score);
        setMyVote(fresh.myVote);
        targetRef.current = fresh.myVote;
        onChange?.(fresh.score, fresh.myVote);
      } catch {
        // The next render will show the last known state.
      }
    } finally {
      runningRef.current = false;
    }
  }

  function vote(next: -1 | 0 | 1) {
    runIfAuthenticated(() => {
      const delta = next - targetRef.current;
      targetRef.current = next;
      setMyVote(next);
      setScore((current) => current + delta);

      if (!runningRef.current) {
        void flush();
      }
    });
  }

  return { score, myVote, vote, error };
}
