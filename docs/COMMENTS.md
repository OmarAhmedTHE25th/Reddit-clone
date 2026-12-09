# Comments

Threaded comments on posts, with editing, soft deletion, moderator removal and voting. Built on the existing `Comment` and `CommentVote` tables; no migration is needed.

## API

| Method | Path | Auth | Body / query | Result |
| --- | --- | --- | --- | --- |
| GET | `/api/posts/:id/comments` | optional | `?sort=best\|top\|new\|old` (default `best`) | `{ comments: CommentDto[], sort }` as a nested tree |
| POST | `/api/posts/:id/comments` | required | `{ body, parentId? }` | `201 { comment }` |
| PATCH | `/api/comments/:id` | author | `{ body }` | `{ comment }` |
| DELETE | `/api/comments/:id` | author | | `204` |
| POST | `/api/comments/:id/remove` | moderator | | `204` |
| PUT | `/api/comments/:id/vote` | required | `{ value: -1 \| 0 \| 1 }` | `{ ups, downs, score, myVote }` |

`CommentDto` has `id, postId, parentId, body, status, createdAt, editedAt, score, myVote, author, depth, replies`. `body` is `null` for deleted or removed comments, and `author` is `null` for deleted ones.

Bodies are trimmed and must be 1 to 10,000 characters.

## Rules

- You can only comment on an `ACTIVE` post, and only reply to an `ACTIVE` comment on the same post.
- A new comment starts with its author's upvote (a real `CommentVote` row), like posts.
- Delete and remove are soft: the status changes to `DELETED` or `REMOVED`. In the tree such a comment stays as a `[deleted]` / `[removed]` placeholder only while it still has visible replies; otherwise it is left out.
- Moderators are the community creator and members with the `MODERATOR` role.
- `Post.commentCount` counts `ACTIVE` comments. Create increments it; delete/remove decrements it once, using a conditional update so a repeated delete cannot double-decrement.

## Sorting

- `best`: lower bound of the Wilson score interval on the upvote ratio (Reddit's "confidence" sort), then score, then newest.
- `top`: score, then newest.
- `new` / `old`: creation time.

Siblings are sorted at every level. The whole tree for a post is loaded in one query and built in memory.

## Voting

`applyCommentVote` follows the same transaction as `applyPostVote`: lock the comment row with `FOR UPDATE`, read the old vote, upsert the new one, and apply relative deltas. 300 concurrent votes from 100 users on one comment left `ups`, `downs` and `score` matching the vote rows.

`npm --prefix server run db:reconcile` now also checks comment counters and `Post.commentCount`.

## Frontend

- `client/src/components/comments/CommentSection.tsx` loads the tree, owns the sort menu and the top-level composer, and keeps the post's comment count in sync.
- `CommentItem.tsx` renders one comment and its replies: vote, reply, edit, delete, moderator remove, collapse (click the thread line), an `OP` badge, and "Continue this thread" past depth 8.
- `CommentComposer.tsx` is the shared editor. Ctrl/Cmd+Enter submits, Escape cancels.
- `useVote` now takes an optional third argument so comments reuse the same optimistic voting logic. Without a `refresh` function, a failed vote rolls back to the last confirmed score.
- Logged-out visitors can read comments; actions open the login modal.
