# Jamii account, invitation and approval front end

## Goal

This document records the agreed user flow and the current front-end contract for account access, group invitations, membership approval, and Jamii moderation. It is the handoff for the backend phase; the interface must not imply that a browser-only action verifies a phone, creates a shared account, or grants secure access.

## Account access

- A phone number is the unique Jamii account identifier. Phone verification establishes control of the number; it is not identity-document verification. Registration also collects a required full name and an optional preferred display name for group interactions.
- Email is optional for account recovery. Government ID is not required in the initial account flow.
- The public routes are `#register`, `#signin`, `#verify-phone`, and `#recover`. Registration and sign-in allow the user to choose phone or email OTP delivery. Registration requires an email address only when email delivery is selected; a sign-in email must already be linked to the account. Email delivery confirms access to that email and does not replace phone verification for group access. Registration and recovery include an optional email for account recovery. The verification route uses six accessible digit inputs with paste and keyboard support; it displays green success or red rejection only after an authentication response. The backend adapter may dispatch `jamii:verification-result` with `{ verified: true }` or `{ verified: false }` and should pass the selected channel as `?channel=email` or `?channel=phone`. The code-entry screen does not claim a code is valid by itself. Sign-up, sign-in, OTP delivery, OTP validation, recovery, verified-session persistence, and sign-out require the authentication backend.
- The sign-in page has explicit member and official preview buttons. These set a tab-scoped preview role and open only the local sample workspace; they do not create or verify an account. Preview mode must never satisfy a server-side or verified-session authorization check.
- The front end recognizes a future `window.JamiiAuth.getSession()` adapter. Only a session with `phoneVerified: true` may access group records or create/join flows. When no adapter exists, the app keeps group creation and member/workspace screens gated.
- Sample member/workspace links are preview-only and must never be treated as authentication. A future release should remove those links from public sign-in.

## Group creation and reference

- A verified Jamii account may create a group. The creator becomes the initial Chairperson; group officials are Chairperson, Secretary, and Treasurer.
- Each group gets an independent public reference like `JAM-7K4P-2D`. It identifies the group and is not a secret or an invitation credential.
- A group can select multiple purposes. Its rules, requirements, country, currency, and English-language setting are shown before membership is requested.
- The current preview creates a random local reference but cannot reserve it across devices. The backend must enforce unique references.

## Invitation and join flow

1. A group official shares a separate random invitation URL. The reference above is never used as the link credential.
2. The unauthenticated invitation page previews only the group profile, public reference, requirements, rules, member count, and link usage. Financial and member records stay private.
3. The invitation route is carried through sign-in or account creation using a return destination, then restored after the backend confirms the Jamii account and phone. The applicant accepts the current website terms and displayed group rules before submitting a request.
4. A request remains pending until the Chairperson approves or declines it. The invitation does not itself grant membership.
5. The Chairperson sees the applicant name, verified status, request time, and full verified phone. A Secretary may see these details or create invitations only when the Chairperson explicitly enables that permission. Other members cannot see pending applicants or their contact details.
6. Requests expire after 30 days. The applicant can submit again through a still-active invitation. Jamii sends in-app notifications; SMS is used for verification and security events. Other SMS alerts are configurable by the group.

Invitation policy: one-use or reusable with a maximum request count; seven-day expiry by default; Chairperson may create/revoke links and may delegate link creation to the Secretary. A Jamii administrator may temporarily suspend a reported invitation during review. Permanent group/account suspension requires review, a reason, and an appeal path.

## Jamii moderation and appeals

The front end includes a public report-entry state, an authenticated Jamii review-queue state, and an appeal state. Temporary invitation suspension, resolution reasons, and appeal status controls need the backend service and data model before they can be presented as actionable controls. These actions require server-side identity, authorization, durable records, and delivery. Do not implement them as localStorage-only enforcement or show a successful submission until the moderation API exists.

## Current implementation boundary

This is still a static front end with localStorage preview data. The auth adapter is absent, so verification is intentionally unavailable. OTP/SMS, account creation, real group persistence, secure group membership, actual request submission, notifications across devices, Jamii staff authorization, moderation, suspension, and appeals require backend services. Terms text also needs approved product/legal copy before the applicant can accept it. The interface should explain these limitations and keep protected records inaccessible.

## Backend integration checklist

- Phone-based account creation, login, OTP resend/rate limits, recovery, verified session, session expiry, and safe invitation return routing.
- Server-authorized group create/read/update; unique non-secret group references; role assignment.
- Hashed random invitation tokens, one-use/reusable limits, seven-day defaults, expiry, revocation, atomic usage accounting, and audit events.
- Applicant acceptance records with terms and rules version, verified account ID, submitted time, 30-day expiry, and resubmission rules.
- Chairperson-only final decision; optional Chairperson-controlled Secretary invite permission; private applicant contact information.
- In-app notifications and SMS for verification/security events; group preference for other SMS alerts.
- Jamii admin review, report evidence, temporary invitation suspension, reasoned permanent enforcement, appeal intake, and appeal status.
- Publish and version Jamii terms, group-rule snapshots, and privacy notice.
