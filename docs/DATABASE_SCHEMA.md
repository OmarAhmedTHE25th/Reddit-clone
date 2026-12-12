# Database Schema Diagram (PostgreSQL / Neon + Prisma v6)

Source of truth: [`server/prisma/schema.prisma`](../server/prisma/schema.prisma)

---

## Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    User ||--o{ RefreshToken : "has"
    User ||--o{ Community : "creates"
    User ||--o{ CommunityMember : "joins"
    Community ||--o{ CommunityMember : "has"
    Community ||--o{ Post : "contains"
    User ||--o{ Post : "authors"
    Post ||--o{ PostVote : "receives"
    User ||--o{ PostVote : "casts"
    Post ||--o{ SavedPost : "bookmarked in"
    User ||--o{ SavedPost : "saves"
    User ||--o{ Image : "uploads"
    Post ||--o{ Comment : "has"
    User ||--o{ Comment : "authors"
    Comment ||--o{ Comment : "replies to (parentId)"
    Comment ||--o{ CommentVote : "receives"
    User ||--o{ CommentVote : "casts"
    Conversation ||--o{ ConversationParticipant : "includes"
    User ||--o{ ConversationParticipant : "participates in"
    Conversation ||--o{ DirectMessage : "contains"
    User ||--o{ DirectMessage : "sends"
    User ||--o{ Notification : "receives"
    User ||--o{ Notification : "triggers (actorId)"
    Post ||--o{ Notification : "about"
    Comment ||--o{ Notification : "caused by"

    User {
        uuid id PK
        string username UK
        string email UK
        string passwordHash
        string displayName
        string avatarUrl
        string bio
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        uuid id PK
        string tokenHash UK
        uuid userId FK
        boolean revoked
        datetime expiresAt
        datetime createdAt
    }

    Community {
        uuid id PK
        string name UK
        string description
        string iconUrl
        string bannerUrl
        uuid creatorId FK
        datetime createdAt
    }

    CommunityMember {
        uuid userId PK, FK
        uuid communityId PK, FK
        enum role "MEMBER | MODERATOR"
        datetime joinedAt
    }

    Post {
        uuid id PK
        uuid communityId FK
        uuid authorId FK
        string title
        string body
        enum type "TEXT | LINK | IMAGE"
        string url
        string slug
        int ups
        int downs
        int score
        float hotRank
        int commentCount
        enum status "ACTIVE | DELETED | REMOVED"
        datetime createdAt
        datetime editedAt
    }

    PostVote {
        uuid userId PK, FK
        uuid postId PK, FK
        int value "-1 | 0 | 1"
    }

    SavedPost {
        uuid userId PK, FK
        uuid postId PK, FK
        datetime createdAt
    }

    Image {
        uuid id PK
        uuid uploaderId FK
        string mimeType "detected from the file's bytes"
        int size
        bytes data
        datetime createdAt
    }

    Comment {
        uuid id PK
        uuid postId FK
        uuid authorId FK
        uuid parentId FK "nullable self-ref"
        string body
        int ups
        int downs
        int score
        enum status "ACTIVE | DELETED | REMOVED"
        datetime createdAt
        datetime editedAt
    }

    CommentVote {
        uuid userId PK, FK
        uuid commentId PK, FK
        int value "-1 | 0 | 1"
    }

    Conversation {
        uuid id PK
        string pairKey UK "sorted userA:userB"
        datetime createdAt
        datetime lastMessageAt
    }

    ConversationParticipant {
        uuid conversationId PK, FK
        uuid userId PK, FK
        datetime lastReadAt
        datetime joinedAt
    }

    DirectMessage {
        uuid id PK
        uuid conversationId FK
        uuid senderId FK
        string body
        datetime createdAt
    }

    Notification {
        uuid id PK
        uuid userId FK "who is notified"
        uuid actorId FK "who replied"
        enum type "POST_REPLY | COMMENT_REPLY"
        uuid postId FK
        uuid commentId FK "the reply"
        datetime readAt "null until read"
        datetime createdAt
    }
```

---

## Key Design Decisions & Invariants

1. **Concurrency-Safe Voting (`PostVote` & `CommentVote`):**
   * Composite primary keys `@@id([userId, postId])` and `@@id([userId, commentId])` enforce **at most one vote per user** at the database level.
   * Vote mutations lock the parent row (`SELECT ... FOR UPDATE`), apply **relative deltas** (`ups + dUp`, `downs + dDown`, `score + dScore`), and recompute `hotRank` inside a single PostgreSQL transaction.
2. **Soft-Delete Moderation (`PostStatus`):**
   * Deleting or moderator-removing a post/comment updates `status` (`DELETED` / `REMOVED`) rather than hard-deleting, preserving nested reply trees and auditability.
3. **Keyset Pagination Indexes:**
   * Composite descending indexes on `Post` (`(status, hotRank DESC, id DESC)`, `(status, createdAt DESC, id DESC)`, `(status, score DESC, id DESC)` and community-scoped variants) guarantee fast, duplicate-free cursor pagination.
4. **Unique 1-to-1 Conversations (`Conversation.pairKey`):**
   * Storing the sorted pair `min(userA, userB) + ":" + max(userA, userB)` with a `@unique` constraint prevents duplicate DM threads between the same two users even under concurrent first messages.
5. **Images Stored in Postgres (`Image`):**
   * Uploads are kept as `bytea` and served from `/api/images/:id` with a one-year immutable cache, so no separate storage service is needed. The client shrinks photos to at most 1600px (WebP) before uploading; the server caps files at 4 MB and 30 uploads per user per hour, and takes the type from the file's bytes rather than the request header.
   * Image posts store the relative path `/api/images/<id>` in `Post.url`, so they load on every deployment domain.
