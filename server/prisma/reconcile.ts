import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const rows = await prisma.$queryRaw<
  Array<{
    id: string;
    ups: number;
    downs: number;
    score: number;
    real_ups: number;
    real_downs: number;
    real_score: number;
  }>
>`
  SELECT p.id,
         p.ups,
         p.downs,
         p.score,
         COUNT(v.value) FILTER (WHERE v.value = 1)::int AS real_ups,
         COUNT(v.value) FILTER (WHERE v.value = -1)::int AS real_downs,
         COALESCE(SUM(v.value), 0)::int AS real_score
  FROM "Post" p
  LEFT JOIN "PostVote" v ON v."postId" = p.id
  GROUP BY p.id
  HAVING p.ups <> COUNT(v.value) FILTER (WHERE v.value = 1)
      OR p.downs <> COUNT(v.value) FILTER (WHERE v.value = -1)
      OR p.score <> COALESCE(SUM(v.value), 0)
`;

if (rows.length === 0) {
  console.log('OK: every post counter matches its vote rows.');
} else {
  console.log(`Found ${rows.length} mismatched post(s):`);
  console.table(rows);
  process.exitCode = 1;
}

const commentRows = await prisma.$queryRaw<
  Array<{
    id: string;
    ups: number;
    downs: number;
    score: number;
    real_ups: number;
    real_downs: number;
    real_score: number;
  }>
>`
  SELECT c.id,
         c.ups,
         c.downs,
         c.score,
         COUNT(v.value) FILTER (WHERE v.value = 1)::int AS real_ups,
         COUNT(v.value) FILTER (WHERE v.value = -1)::int AS real_downs,
         COALESCE(SUM(v.value), 0)::int AS real_score
  FROM "Comment" c
  LEFT JOIN "CommentVote" v ON v."commentId" = c.id
  GROUP BY c.id
  HAVING c.ups <> COUNT(v.value) FILTER (WHERE v.value = 1)
      OR c.downs <> COUNT(v.value) FILTER (WHERE v.value = -1)
      OR c.score <> COALESCE(SUM(v.value), 0)
`;

if (commentRows.length === 0) {
  console.log('OK: every comment counter matches its vote rows.');
} else {
  console.log(`Found ${commentRows.length} mismatched comment(s):`);
  console.table(commentRows);
  process.exitCode = 1;
}

// Post.commentCount counts ACTIVE comments only.
const countRows = await prisma.$queryRaw<
  Array<{ id: string; commentCount: number; real_count: number }>
>`
  SELECT p.id,
         p."commentCount",
         COUNT(c.id) FILTER (WHERE c.status = 'ACTIVE')::int AS real_count
  FROM "Post" p
  LEFT JOIN "Comment" c ON c."postId" = p.id
  GROUP BY p.id
  HAVING p."commentCount" <> COUNT(c.id) FILTER (WHERE c.status = 'ACTIVE')
`;

if (countRows.length === 0) {
  console.log('OK: every post commentCount matches its active comments.');
} else {
  console.log(`Found ${countRows.length} post(s) with a wrong commentCount:`);
  console.table(countRows);
  process.exitCode = 1;
}

await prisma.$disconnect();
