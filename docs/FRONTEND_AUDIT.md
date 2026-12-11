# jamii frontend audit and correction record

Updated 11 December 2026.

## Changes made

- Added a public jamii landing page with clear sign-in and group-join entry points, the supplied logo, and the approved tagline.
- Added distinct member and officer preview sign-in choices. The member page shows personal contribution and loan information, group updates, meetings, votes, rules, and loan requests. Officer views expose group administration and recordkeeping.
- Corrected app identity labels to jamii and added English/KES group settings, visibility controls, configurable vote thresholds, and loan approval mode.
- Routed preview records and actions through `window.JamiiAPI`, keeping sample data separate from UI rendering. Added focused service tests for contribution duplicates, loan schedules and repayments, payout rotation, voting rules, and join acknowledgements.
- Updated the root README with preview limits and the service test command.

## Verification

- `node --check` passes for `js/app.js`, `js/services/local-api.js`, and `js/services/mock-data.js`.
- `node --test js/services/local-api.test.js` passes all five service tests.
- Opened the local page in a browser and checked the landing page, role selection, member view, and officer dashboard. The narrow browser viewport rendered the responsive dashboard layout.

## Current limits

- Sign-in is a role selector for fictional sample accounts. It does not authenticate a person or enforce permissions on a server.
- All changes are saved in browser local storage on one device. A chairperson cannot receive or approve a join request from another person's browser yet.
- The app currently has one preview group. Group switching, shared multi-group records, phone verification, and production access control need a backend.
- No mobile application, payment rail, money transfer, SMS provider, production database connection, or deployment was added. Contribution, payout, and repayment entries only record activity that occurred outside jamii.
- Website terms are still placeholder group text and need approved legal copy before real onboarding.
- The hosted GitHub Pages preview could not be opened in the browsing environment during this pass, so the audit and browser check cover the local workspace build.
