# Direct messages

One-to-one private messages between users. First version uses polling (no websockets).

## Data model (`server/prisma/schema.prisma`)

- `Conversation` - one row per pair of users. `pairKey` is the two user ids sorted and joined with `:`, unique, so a pair can never get two conversations. `lastMessageAt` orders the inbox.
- `ConversationParticipant` - (conversation, user) with `lastReadAt`. A message is unread for you when someone else sent it after your `lastReadAt`.
- `DirectMessage` - `body` (1-2000 chars), `senderId`, `createdAt`.

Migration: `server/prisma/migrations/20261209033000_add_direct_messages`. Run `npx prisma migrate dev` after pulling.

## API (`/api/messages`, all routes need `Authorization: Bearer <token>`)

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/conversations` | Inbox: other user, last message, `unreadCount`, newest first |
| GET | `/unread-count` | `{ unreadCount, conversationsWithUnread }` for the navbar badge |
| GET | `/with/:username` | Latest page of the thread (oldest to newest) and marks it read. `?after=<messageId>` returns only newer messages (polling). `?before=<messageId>` pages back through history. `?limit=` up to 100, default 50 |
| POST | `/with/:username` | Body `{ "body": "..." }`. Sends a message, creating the conversation on first contact. 201 `{ message, otherUser }` |

Opening a chat with someone you've never messaged returns `conversationId: null` and an empty list, so no empty conversations are created. You can't message yourself (400). Unknown users return 404.

The thread response also has `otherLastReadAt`, which the client uses to show "Seen" under your last read message.

## Client

- `/messages` - inbox (`MessagesPage`)
- `/messages/:username` - chat (`ChatPage`), polls every 4 s while the tab is visible. Enter sends, Shift+Enter adds a new line.
- "Chat" button on every profile except your own.
- Navbar message icon with an unread badge, polled every 30 s and refreshed right after reading or sending.
