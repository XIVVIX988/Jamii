# jamii web preview

A responsive web experience for chama members and group officials, built with vanilla HTML, CSS, and JavaScript. The product tagline is “Your future, your money, your community.”

## Open

Open `index.html` in a modern browser. The preview works without a build step. The root contains the entry point; styles, scripts, and supplied brand assets live in `css`, `js`, and `assets`.

## Pages and workflows

- Public landing page explaining merry-go-rounds, loans, meetings, votes, group rules, and official roles
- Sign-in, registration, and phone-code screens with clear verification-unavailable states
- Protected member and group-workspace routes (records remain locked until a verified auth adapter is connected)
- Contribution and payout records, loan applications and repayments
- Meeting schedules, attendance, minutes, decisions, and action items
- Configurable votes, rule proposals, membership requests, and group settings
- Multiple groups in one browser preview, with separate group workspaces and a My Groups switcher
- Verified-account group creation screen with a permanent public group reference; actual creation remains unavailable until authentication and shared storage exist
- Invitation management UI with reusable request limits, seven-day default expiry, copy, replace, revoke, and activity history
- Public invitation previews with group reference, profile, rules, and requirements; join requests require verified sign-in and terms acceptance
- Jamii report, review-queue, and appeal-state screens, ready for moderation service integration
- Responsive navigation, forms, tables, and dialogs

## Local checks

With Node.js installed, run `node --check js/app.js` and `node --test js/services/local-api.test.js`.

## Preview limits

This build saves preview records in browser local storage on one device. Group separation and official checks are client-side only. Invitation tokens are generated in the browser and stored in editable local storage; they are not secure production credentials. A copied link only works in the same browser profile where its invitation exists. Phone sign-in does not authenticate users, approvals do not reach other devices, and no money is moved. Production requires shared storage, verified identity, server-enforced group roles and tenant isolation, server-generated and revocable invite tokens, rate limits, approved website terms, and secure audit history. See [the account, invitation, and moderation front-end contract](docs/design/ACCOUNT_ACCESS_FRONTEND.md), [the frontend redesign record](docs/design/FRONTEND_REDESIGN.md) for the screen inventory and [the frontend audit](docs/FRONTEND_AUDIT.md) for limitations and checks.
