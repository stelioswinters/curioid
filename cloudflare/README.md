# CURIOID Cloudflare services

These Workers are separate from the static GitHub Pages website and are not deployed by publishing static files alone.

## Private asynchronous visitor inbox

- API host: `https://chat.stelioswinters.com` (the hostname previously used by the abandoned public chat prototype). Confirm the custom domain and DNS route in the intended Cloudflare account before enabling submissions.
- The visitor-facing feature is the asynchronous Message Desk inside the Visitor Toolbox, not a live chat or presence service.
- Visitors can submit support requests, feedback, bug reports and ideas without creating an account or supplying an email address.
- Each ticket receives a random recovery code. The browser stores it locally; visitors can export/copy the code to use it on another device. Only the matching code can retrieve that ticket and its replies.
- The owner replies, closes or reopens tickets through the unindexed `visitor-inbox-admin.html` console using the Cloudflare `INBOX_ADMIN_TOKEN` secret. The visitor retrieves replies when they choose to check their ticket.
- Ticket content is plain text, capped at 3,000 characters; replies are capped at 2,000 characters. Up to 40 replies are retained per ticket; tickets expire after 90 days.
- The Durable Object rate-limits each temporary browser session to five submissions per day and enforces a 20-second minimum gap. The temporary session identifier is an abuse-control token, not an account or analytics profile.
- No attachments, public message wall, presence list, direct messages, IP-based profiles, location collection, visitor counters or email delivery are implemented.

## Local mini-apps

The Visitor Toolbox contains:

- **Notepad:** multiple private notes, auto-save and text export.
- **Checklist:** a small local to-do list.
- **Text Lab:** word/character/line counts, case transforms and copy.
- **Palette Lab:** curated colour sets, HEX copy and save-to-Notepad.
- **Prompt Generator:** locally generated creative prompts and save-to-Notepad.
- **Bookmark Shelf:** local HTTP/HTTPS links and JSON export.

These features run in the browser and do not call the Worker. Notes, tasks, bookmarks and unsent message drafts remain on that device unless the visitor explicitly exports or submits something. When the inbox is unavailable, the UI says the message was not sent and retains a local draft; it does not fabricate a successful submission.

## Edge response headers

The edge Worker passes the origin response body through and adds response security headers that static GitHub Pages configuration does not itself guarantee. It does not rewrite HTML, JavaScript, CSS or the service-worker body. Validate the actual headers at the live domain after deployment; a committed Worker configuration is not proof that the Worker is active.

## Automatic deployment

The single main GitHub Actions workflow deploys the visitor-inbox and edge-header Workers on pushes to `main` only when all three repository secrets exist:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `INBOX_ADMIN_TOKEN` (at least 32 characters; never commit it)

The API token needs permission to deploy Workers and Durable Objects, set Worker secrets, manage the `chat.stelioswinters.com` custom domain/DNS, and manage the `stelioswinters.com/curioid/*` zone Worker route. The custom domain and edge route must exist in the same Cloudflare account and zone available to the token. The deploy job reports a notice and safely skips deployments when required secrets are absent.

After deployment, verify:

1. `https://chat.stelioswinters.com/health` returns the `curioid-visitor-inbox` readiness JSON.
2. A clean visitor profile can submit a ticket and receive a recovery code.
3. The owner can load the inbox, reply, close and reopen the ticket.
4. The visitor can retrieve that reply with the correct recovery code; a wrong code and unapproved origin are rejected.
5. The security headers are present on the homepage and standalone documents.
6. The admin console is protected by the server-side token, not merely by its obscure URL.

A successful Worker deployment is not a substitute for checking custom-domain routing, recovery flow, abuse limits or real-device behavior.
