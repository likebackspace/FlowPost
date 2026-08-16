# PostCrafter

Full-stack app that turns a **topic** into a ready-to-publish **social media post + matching image**, and publishes it straight to your social accounts.

- **Type a topic** → AI writes the post (tone + platform aware) and generates a relevant image
- **Sign in with your social accounts** — X (Twitter), Reddit, LinkedIn, Instagram
- **Connect several platforms at once** (they stay linked to your account across logins) and publish to all of them with one click
- **Edit before you post** — tweak the text, copy it, or download the image to post anywhere else

Built with Next.js (App Router) + TypeScript + Tailwind CSS, Auth.js (NextAuth v5) with database sessions on Prisma + SQLite, and the OpenAI API for generation.

## Local setup & run

Requirements: Node.js 20+ and npm.

```bash
# 1. Install dependencies (also generates the Prisma client)
npm install

# 2. Create your local env file
cp .env.example .env.local

# 3. Set the one required variable in .env.local
npx auth secret   # or paste any random string as AUTH_SECRET

# 4. Start the app (creates the SQLite database automatically)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Everything else is optional:**

- No `OPENAI_API_KEY`? The app runs in **demo mode** — it still generates placeholder text and an SVG image so you can try the whole flow.
- No OAuth credentials for a platform? That platform simply doesn't appear as a sign-in/publish option.
- You need **at least one** OAuth provider configured to sign in (see below).

The SQLite database lives in `dev.db` (created on first `npm run dev`); generated images are stored under `.data/images` for 24 hours. Both are gitignored.

## Setting up the platforms

Each platform needs an OAuth app. Add the client id/secret to `.env.local` (full details incl. callback URLs are in [`.env.example`](.env.example)).

| Platform | Where to create the app | Notes |
|---|---|---|
| X (Twitter) | [developer.x.com](https://developer.x.com/en/portal/dashboard) | OAuth 2.0 "Web App"; enable scopes `tweet.write` and `media.write` for posting with images |
| Reddit | [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps) | Type "web app". Posts are text posts; leave the subreddit blank to post to your own profile (u/you) |
| LinkedIn | [linkedin.com/developers](https://www.linkedin.com/developers/apps) | Enable both **Sign In with LinkedIn (OpenID Connect)** and **Share on LinkedIn** products |
| Instagram | [developers.facebook.com](https://developers.facebook.com/apps) | Use **Instagram API with Instagram Login**; requires a professional (business/creator) IG account |

Callback URL pattern for all providers: `<origin>/api/auth/callback/<provider>` where provider is `twitter`, `reddit`, `linkedin`, or `instagram`.

## How it works

```
Browser (React client components)
  │
  ├─ POST /api/generate      topic → OpenAI (gpt-4o-mini + gpt-image-1) → post text + image
  │                           image saved server-side (.data/images) and returned with an id
  │                           (falls back to a built-in demo generator without an API key)
  │
  ├─ GET /api/images/[id]     serves generated images publicly so platforms that
  │                           fetch media by URL (Instagram) can reach them
  │
  ├─ /api/auth/[...nextauth]  Auth.js with DATABASE sessions (Prisma + SQLite).
  │                           OAuth tokens live in the accounts table — never in
  │                           the browser. Signing in with additional providers
  │                           links them to your user, so connections persist
  │                           across logins and you can be connected to all four.
  │
  ├─ POST /api/publish        { platform, text, imageId } → posts via the platform API:
  │                             • X: v2 media upload + POST /2/tweets
  │                             • Reddit: POST /api/submit (text post)
  │                             • LinkedIn: assets registerUpload + ugcPosts
  │                             • Instagram: Graph media container + media_publish,
  │                               using the auto-hosted /api/images/[id] URL
  │
  └─ POST /api/connections/disconnect   unlinks one platform account
```

Token refresh is automatic for X and Reddit (refresh tokens, persisted to the DB); Instagram short-lived tokens are exchanged for 60-day tokens at sign-in; LinkedIn tokens last ~60 days (reconnect when expired).

## Platform-specific publishing notes

- **X (Twitter)**: text + image. The image is uploaded via the v2 media endpoint, which requires the `media.write` scope (re-connect your account if you added it later).
- **Reddit**: published as a *text post*. Give a title and subreddit in the UI, or leave blank to post to your profile feed.
- **LinkedIn**: text + image, posted to your personal feed as public.
- **Instagram**: Meta's publishing API fetches the image from a public URL and doesn't support text-only posts. When the app runs on a public **https** domain, the generated image is auto-hosted at `/api/images/[id]` and publishing works end-to-end. On plain localhost, either paste a hosted image URL in the UI, or expose your dev server with a tunnel (e.g. `ngrok http 3000`) and set `AUTH_URL` to the tunnel URL.
- **Anywhere else**: use *Copy text* and *Download image* in the preview panel.

## Scripts

```bash
npm run dev      # dev server (auto-creates/updates the SQLite db first)
npm run build    # production build
npm start        # run production build (run `npm run db:push` once beforehand)
npm run lint     # eslint
npm run db:push  # sync the Prisma schema to the SQLite database
```

## Deploying

Any Node host works (a persistent disk is needed for SQLite + generated images — e.g. Railway, Render, Fly.io, or a VPS). Set `AUTH_SECRET`, `AUTH_URL=https://your-domain.com`, `OPENAI_API_KEY` and your OAuth credentials, update each OAuth app's callback URL to your domain, run `npm run build && npm run db:push && npm start`.
