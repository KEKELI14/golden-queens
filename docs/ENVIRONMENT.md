# Environment variables

Copy [`.env.example`](../.env.example) to `.env.local` (git-ignored) and fill
in what you need. The contract is validated with Zod in
[`src/lib/env-schema.ts`](../src/lib/env-schema.ts); an invalid value stops
the server with a message naming every bad key.

**Every integration is optional at boot.** Without a value the related
feature reports that it is not configured — it never pretends to work.

| Variable | Required for | Format | Without it |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical URLs, sitemap, Open Graph, email links | `https://…` | Falls back to `http://localhost:3100` |
| `DATABASE_URL` | All dynamic content, forms, admin | `postgres://user:pass@host:port/db` | Public pages show empty states; forms and admin report that the database is not configured |
| `DATABASE_URL_UNPOOLED` | Running migrations on deploy (direct, unpooled connection) | `postgres://…` | Migrations use `DATABASE_URL` |
| `AUTH_SECRET` | Admin sessions, unsubscribe links, IP hashing for rate limits | ≥ 32 random characters | Features needing it refuse to run with a clear error. **Mandatory in production whenever `DATABASE_URL` is set** — startup fails without it |
| `RESEND_API_KEY` | Sending email (confirmations, notifications) | `re_…` | See [Email](#email) — logged in development, refused in production |
| `MAIL_FROM` | Sender identity for email | `Name <address@domain>` | Same as a missing `RESEND_API_KEY`: both are needed to send |
| `CLUB_INBOX_EMAIL` | Notifying the club of new submissions: player applications, contact messages and partnership enquiries | email address | Submissions are stored and visible in /admin only; nobody is emailed about them |
| `BLOB_READ_WRITE_TOKEN` | Photo uploads on Vercel (Vercel Blob, public store) | token | See [Photo uploads](#photo-uploads) |

Generate a secret with:

```bash
openssl rand -base64 48
```

## Email

Mail is sent through the Resend REST API
([`src/lib/mail/mailer.ts`](../src/lib/mail/mailer.ts)); no SDK is installed.
Sending needs **both** `RESEND_API_KEY` and `MAIL_FROM`, and the sender's
domain must be verified in Resend.

| Situation | What happens |
| --- | --- |
| Both set | Email is sent (10 s timeout, idempotency key per message) |
| Either missing, `NODE_ENV=development` (explicitly set, as `next dev` does) | The full email, links included, is printed to the server console and treated as delivered — use it to test confirmation links locally |
| Either missing, any other environment — including an unset `NODE_ENV` | Nothing is sent or logged. The newsletter form tells visitors sign-up is temporarily unavailable rather than claiming success |
| Resend returns an error | Logged on the server; the visitor sees the same "temporarily unavailable" message |

Player applications behave differently: the application is the record, so
it is saved whether or not email can be sent, and the family always gets
its reference on screen. The acknowledgement (when an email address was
given) and the club notification are extras, and both carry the reference
only. See [Player applications](DATABASE.md#player-applications). Contact
messages and partnership enquiries work the same way: see
[Contact messages and partnership enquiries](DATABASE.md#contact-messages-and-partnership-enquiries).

Newsletter sign-up is double opt-in: the confirmation email carries a
single-use link valid for 48 hours. The welcome email sent after
confirmation carries a signed unsubscribe link plus `List-Unsubscribe` /
one-click headers; any future newsletter send must build its links with the
same helpers in [`src/features/newsletter/links.ts`](../src/features/newsletter/links.ts).

## Photo uploads

The admin media library re-encodes every upload as WebP, without camera or
location metadata, then stores it with the first driver that applies
([`src/features/admin/media/storage.ts`](../src/features/admin/media/storage.ts)):

| Situation | Where photos go |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` set | A Vercel Blob store, served from its own public URL |
| No token, not on Vercel (development, self-hosting) | `.data/uploads` on this machine (git-ignored), served by the `/media-files/…` route |
| No token, on Vercel | Nowhere: the media library says uploads are not set up and saves nothing, because Vercel keeps no files between requests |

To enable uploads on Vercel, create a Blob store in the project's Storage
tab and connect it; Vercel then sets `BLOB_READ_WRITE_TOKEN` itself. The
Content Security Policy planned for phase 10 must allow the store's origin
(`*.public.blob.vercel-storage.com`) in `img-src`.

Photos may be cached by browsers and CDNs for one day (`MEDIA_CACHE_SECONDS`),
not the usual year for files that never change. Deleting a photo, for
example when a parent withdraws consent, removes it from storage at once,
and any copy kept elsewhere expires within that day.

## Admin accounts

There are no default credentials. Create the first super administrator from
your own machine, with `DATABASE_URL` pointing at the target database:

```bash
npm run admin:create -- --email you@example.org --name "Your Name"
npm run admin:create -- --email you@example.org --reset   # new one-time password
```

The script prints a one-time password once; it must be replaced at first
sign-in. Every later account is created in Admin, Accounts, which shows its
one-time password the same way. See [Admin area](DATABASE.md#admin-area).

## Rules

- Never commit `.env`, `.env.local` or any real credential. Only
  `.env.example` is tracked.
- Variables prefixed `NEXT_PUBLIC_` are bundled into the browser. Never put a
  secret in one.
- Application code reads configuration through `getServerEnv()` /
  `requireEnv()` in [`src/lib/env.ts`](../src/lib/env.ts), never directly
  from `process.env`.
- In production, a missing `DATABASE_URL` is logged as an error and public
  pages cache their empty states for seconds, not hours, so setting the
  variable takes effect almost immediately.
- Form rate limits key on the client IP from `x-real-ip` (set by Vercel),
  falling back to the first `x-forwarded-for` entry. Behind any other proxy,
  set `X-Real-IP` to the connecting address, because a client can forge the first
  `x-forwarded-for` entry. Requests with no IP skip the per-IP limit; the
  per-address limit always applies.
