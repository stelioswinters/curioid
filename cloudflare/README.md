# CURIOID Cloudflare services

These Workers are separate from the static GitHub Pages files.

## Community room

- Endpoint: wss://chat.stelioswinters.com/ws
- Public room: general
- Live presence starts when a top-level CURIOID page opens. The list distinguishes Browsing, In general chat, and Away.
- Guest names are temporary per-tab labels. There is no account, profile, direct-message system, IP-based profile, location collection, file attachment, or executable markup.
- Messages are plain text, capped at 400 Unicode characters and 8 per minute per connection.
- The Durable Object retains at most 100 messages and expires them after seven days.
- The browser widget skips embedded project frames and runs on the five top-level CURIOID pages.

## Edge response headers

The second Worker passes the origin response through and adds the response headers that a static _headers file cannot currently configure on the live GitHub Pages deployment. It does not rewrite HTML, JavaScript, CSS, or the service-worker body.

## Automatic deployment

The main GitHub Actions workflow deploys these Workers on pushes to main when both repository secrets exist:

- CLOUDFLARE_API_TOKEN
- CLOUDFLARE_ACCOUNT_ID

The API token needs permission to deploy Workers and Durable Objects, manage the chat custom domain/DNS, and manage the zone Worker route for stelioswinters.com/curioid/*. Do not put credentials in the repository or website.

The chat Worker custom domain requires the stelioswinters.com zone to be active in the same Cloudflare account. The security-header Worker route requires the existing site DNS record to be proxied through Cloudflare. The deploy job reports a notice and safely skips deployment when the repository secrets are absent.

After deployment, verify:

- https://chat.stelioswinters.com/health returns the chat service readiness JSON.
- https://stelioswinters.com/curioid/ returns the security response headers.
- Two separate browser profiles can see one another and exchange messages in the general room.
- Closing a tab removes its presence after the WebSocket close event or the stale-presence alarm.

A successful Worker deployment is not a substitute for checking the production domain, the browser WebSocket handshake, chat moderation, or real multi-device behavior.