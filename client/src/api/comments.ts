import api from './axios';
import type { PostAuthor, VoteResult } from './posts';

export type CommentSort = 'best' | 'top' | 'new' | 'old';

export interface CommentDto {
  id: string;
  postId: string;
  parentId: string | null;
  /** null when the comment was deleted or removed. */
  body: string | null;
  status: 'ACTIVE' | 'DELETED' | 'REMOVED' | string;
  createdAt: string;
  editedAt: string | null;
  score: number;
  myVote: number;
  /** null when the author deleted the comment. */
  author: PostAuthor | null;
  depth: number;
  replies: CommentDto[];
}

export async function fetchComments(
  postId: string,
  sort: CommentSort
): Promise<CommentDto[]> {
  const response = await api.get<{ comments: CommentDto[] }>(
    `/posts/${postId}/comments`,
    { params: { sort } }
  );
  return response.data.comments;
}

export async function createComment(
  postId: string,
  payload: { body: string; parentId?: string | null }
): Promise<CommentDto> {
  const response = await api.post<{ comment: CommentDto }>(
    `/posts/${postId}/comments`,
    payload
  );
  return response.data.comment;
}

export async function updateComment(
  id: string,
  body: string
): Promise<CommentDto> {
  const response = await api.patch<{ comment: CommentDto }>(`/comments/${id}`, {
    body,
  });
  return response.data.comment;
}

export async function deleteComment(id: string): Promise<void> {
  await api.delete(`/comments/${id}`);
}

export async function removeComment(id: string): Promise<void> {
  await api.post(`/comments/${id}/remove`);
}

export interface UserCommentDto {
  id: string;
  postId: string;
  parentId: string | null;
  body: string;
  score: number;
  myVote: number;
  createdAt: string;
  editedAt: string | null;
  post: {
    id: string;
    title: string;
    slug: string;
    community: {
      id: string;
      name: string;
      iconUrl: string | null;
    };
  };
}

export interface UserCommentsPage {
  items: UserCommentDto[];
  nextCursor: string | null;
}

export async function fetchUserComments(
  username: string,
  params?: { cursor?: string | null; limit?: number }
): Promise<UserCommentsPage> {
  const response = await api.get<UserCommentsPage>(
    `/users/${encodeURIComponent(username)}/comments`,
    {
      params: {
        cursor: params?.cursor || undefined,
        limit: params?.limit ?? 25,
      },
    }
  );
  return response.data;
}

export async function voteComment(
  id: string,
  value: -1 | 0 | 1
): Promise<VoteResult> {
  const response = await api.put<VoteResult>(`/comments/${id}/vote`, { value });
  return response.data;
}
