import { z } from 'zod';

export const MESSAGE_MAX_LENGTH = 2000;

export const sendMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(MESSAGE_MAX_LENGTH, `Message must be at most ${MESSAGE_MAX_LENGTH} characters`),
});

// `before` pages back through older history; `after` is used by the client poller
// to fetch only messages newer than the last one it already has. Both are message ids.
export const threadQuerySchema = z
  .object({
    before: z.string().uuid().optional(),
    after: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((q) => !(q.before && q.after), {
    message: 'Use either `before` or `after`, not both',
    path: ['before'],
  });

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type ThreadQuery = z.infer<typeof threadQuerySchema>;
