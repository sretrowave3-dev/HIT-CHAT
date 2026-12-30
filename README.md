# MEETIOUR

> Privacy-first stranger chat & group chat platform built to beat loneliness — **\$0 invested**, deployable on **Vercel + Neon Postgres + Better Auth (Google OAuth)**.

Rebranded and evolved from CampusNet (archived intact in [`legacy/`](./legacy/)).

---

## What You Get

- **Mandatory Google Account Entry (Anti-Bot, Zero Doxxing)** — Powered by **Better Auth** + Google OAuth. Real Google names, emails, and photos stay strictly server-side; strangers only see your custom anonymous handle, poster avatar motif, and mood tag.
- **1:1 Stranger Mood Matching** — Pick a vibe (`Late Night Talk`, `Just Venting`, `Indie Music`, `Gaming`, `Overthinkers`, etc.) and match with a verified stranger. Optional coarse-area preference.
- **Stranger Group Chats (GCs)** — Create public or invite-only private GCs, search/filter by vibe, and join via 8-character invite code.
- **Anti-Spam GC Leaderboard** — Daily, Weekly, and All-Time rankings for the best stranger GCs:
  - `+15` pts per verified daily **Boost** (unique per user per GC per UTC day)
  - `+10` pts per new verified member
  - `+2` pts per message (rate-limited at 20 msgs/min)
- **Opt-In "Strangers Near You"** — **Off by default (Ghost Mode)**. When opted in, only an HMAC-SHA256 hashed ~11km coarse city/zone cell is stored (via city label, rounded browser coords, or Vercel's free IP geolocation headers). Turning it off immediately wipes the cell.
- **Privacy & Safety First**
  - Strict security headers (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `Permissions-Policy`)
  - 24-hour ephemeral message expiration + optional **30s Burn-on-Read** in 1:1 chats
  - Instant **Panic Shred** to wipe & end a 1:1 conversation
  - Mutual **Block**, confidential **Report**, and distributed Postgres rate limiting

---

## \$0 Stack

| Layer | Service | Cost |
| --- | --- | --- |
| App & API | Next.js 16 (App Router) on Vercel Hobby | **\$0** |
| Database & Rate Limits | Neon Postgres (Free tier / Vercel Marketplace) | **\$0** |
| Auth | Better Auth (open-source) + Google OAuth 2.0 | **\$0** |
| Coarse Geolocation | Vercel IP geo headers + HMAC-hashed ~11km cells | **\$0** |

---

## Quick Deploy Guide (\$0 on Vercel)

1. **Create a free Neon Postgres database**
   - Either add **Neon** via the Vercel Marketplace (`vercel install neon` or Vercel Dashboard → Integrations → Neon), or create a free database at https://neon.tech.
   - This provides `DATABASE_URL`.

2. **Create free Google OAuth 2.0 credentials**
   - Open https://console.cloud.google.com/apis/credentials → Create OAuth Client ID (Web application).
   - Add Authorized redirect URIs:
     - `http://localhost:3000/api/auth/callback/google`
     - `https://<your-vercel-domain>/api/auth/callback/google`
   - Copy `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

3. **Set Environment Variables in Vercel (and `.env.local` for dev)**
   See [`.env.example`](./.env.example):
   - `DATABASE_URL`
   - `BETTER_AUTH_SECRET` (`openssl rand -base64 32`)
   - `BETTER_AUTH_URL` (your production URL in Production; **leave unset for Preview**)
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `PRIVACY_SALT` (`openssl rand -base64 32`)
   - `CRON_SECRET` (`openssl rand -base64 32`)

4. **Push the Database Schema**
   ```bash
   npm install
   npm run db:push
   ```

5. **Run Locally & Verify**
   ```bash
   npm run dev
   npm run typecheck
   npm test
   npm run build
   ```

6. **Optional Automated Ephemeral Cleanup**
   Configure a daily Vercel Schedule targeting `GET /api/cron/cleanup` with header `Authorization: Bearer $CRON_SECRET` to sweep expired messages, stale match queue rows, and old rate-limit buckets. (Expired messages are also filtered out immediately on read.)

---

## Legacy Codebase

The original Go gateway, Terminal TUI, Desktop wrapper, and Vite SPA are archived under [`legacy/`](./legacy/).
