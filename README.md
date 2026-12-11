# jamii web preview

A phone-friendly web interface preview for jamii: “Growing Together.”

## Open

Open index.html in a modern browser. The preview works without a build step.

The root contains index.html. Styles, scripts, and supplied brand assets belong in css, js, and assets. The supplied jamii logo is `assets/jamii-logo.png`.

## Included flows

- Group overview with contribution and loan summaries
- Merry-go-round contribution and payout records
- Loan requests, agreed loan records, and repayment entries
- Meeting minutes, decisions, assigned actions, and attendance
- Configurable vote details and group-rule change proposals
- Group-link join requests with website-terms and group-rules acknowledgements
- Chairperson approval for pending join requests
- Public landing page with sign-in choices for member and officer preview views
- Group settings for contribution visibility, voting thresholds, and loan approval mode

## Run the service checks

With Node.js installed, run `node --test js/services/local-api.test.js` to check local record rules and state transitions.

## Preview limits

The interface uses fictional preview records. Changes are stored in this browser only. The member/officer sign-in buttons are demonstration routes; no phone verification, real accounts, server-side role enforcement, shared group data, secure financial records, or actual payments are connected. Website terms need approved text before real member onboarding.
