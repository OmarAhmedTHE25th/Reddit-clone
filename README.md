# Reddit Clone

A decoupled full-stack Reddit clone built with a **React (Vite) SPA** frontend and an **Express REST API** backend, backed by **Prisma v6** and **PostgreSQL (Neon)**.

---

## Project Deliverables & Documentation

* **OpenAPI 3.0 / Swagger / Postman Spec (Full API):** [`server/docs/openapi.json`](./server/docs/openapi.json)
* **Database Schema Diagram (ERD):** [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md)
* **Team Contributions:** [`docs/TEAM_CONTRIBUTIONS.md`](./docs/TEAM_CONTRIBUTIONS.md)
* **Module Design Docs:**
  * Auth & User Identity: [`server/docs/AUTH_API_DOCS.md`](./server/docs/AUTH_API_DOCS.md)
  * Posts, Feeds & Voting: [`docs/POSTS_FEEDS_VOTING.md`](./docs/POSTS_FEEDS_VOTING.md)
  * Comments Engine: [`docs/COMMENTS.md`](./docs/COMMENTS.md)
  * Direct Messages: [`docs/DIRECT_MESSAGES.md`](./docs/DIRECT_MESSAGES.md)

---

## Features

* **Authentication & Identity:** Registration, Login (email or username), JWT Bearer auth (`requireAuth` / `optionalAuth`), Forgot-Password 6-digit OTP flow (5-minute TTL, 3-attempt limit), Public User Profiles (`/u/:username`), and Profile Settings (`/settings`).
* **Communities & Moderation:** Create communities (creator becomes `MODERATOR`), join/leave communities, view community feeds (`/r/:community`), and moderator removal of posts & comments.
* **Posts, Feeds & Concurrency-Safe Voting:** Create/edit/delete posts, `best`/`hot`/`new`/`top` sorting, cursor-based infinite pagination, and row-locked transactional voting (`PUT /api/posts/:id/vote`).
* **Nested Comments:** Threaded replies (`parentId`), editing, soft-deletion, voting, and moderator removal.
* **Unified Search:** Search across **Communities**, **Posts**, and **Users** in both the Navbar live dropdown and `/search`.
* **AI Post Summarizer:** One-click post summaries powered by Google Gemini (`POST /api/ai/summarize-post`).
* **Bonus Features:** 1-to-1 Direct Messages (`/messages`), Post Bookmarks / Saved tab, and Multi-Community Feed & Search Filtering.

---

## Getting Started

### 1. Prerequisites
* Node.js `v18.18+`
* npm
* A PostgreSQL database (Neon)

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Configure Environment Variables (`server/.env`)
See [`server/.env.example`](./server/.env.example):
```env
DATABASE_URL="postgresql://..."
DIRECT_URL="postgresql://..."
PORT=5000
CLIENT_URL="http://localhost:5173"
JWT_ACCESS_SECRET="your_jwt_secret"
GEMINI_API_KEY="your_gemini_api_key"
# Optional SMTP config for forgot-password OTP emails (logs to console if unset)
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_USER="your_email@gmail.com"
SMTP_PASS="your_app_password"
```

### 4. Apply Migrations & Seed Data
```bash
npm --prefix server run prisma:migrate
npm --prefix server run prisma:generate
npm --prefix server run prisma:seed
```

### 5. Run Both Servers Concurrently
```bash
npm run dev
```
* **Frontend (Vite SPA):** `http://localhost:5173`
* **Backend (Express API):** `http://localhost:5000`
* **Health Check:** `http://localhost:5000/api/health`
