# jamii frontend redesign

## Audit and preserved behavior

The app is a static HTML shell with a vanilla JavaScript renderer, `window.JamiiAPI`, date-relative seed data, and browser local storage. This redesign does not change the API or financial rules.

### Routes and screens

| Route or view | Purpose |
| --- | --- |
| `#home` | Public product landing page and calls to sign in or request group access |
| `#signin` | Phone-based sign-in and registration with phone or email OTP delivery; group records still require a verified phone session |
| `#join` | Paste an invitation link or token to open its public group profile |
| `#join/{token}` | Group profile, requirements, rules, terms acceptance, and membership request |
| `#groups` | List owned/member/pending groups and switch into an active group |
| `#create-group` | Create a group with profile, country/currency, rules, requirements, initial contribution, chairperson, and optional logo |
| `#member` | Member summary, group updates, votes, own contributions, and loan request |
| `#member-rules` | Rules visible to a member |
| `#workspace` → Overview | Group totals, cycle progress, vote, meeting, activity, and contribution records |
| `#workspace` → Merry-go-round | Cycle progress, ordered rotation, payout schedule, contribution filters, correction requests |
| `#workspace` → Loans | Applications, active/completed loans, schedules, individual repayment history |
| `#workspace` → Meetings | Upcoming meeting, minutes, attendance, decisions, action items |
| `#workspace` → Votes | Eligibility, anonymous/named ballot controls, deadlines, results |
| `#workspace` → Members | Private join requests, group official roles, member directory, invitation management, membership history |
| `#workspace` → Group rules | Categorized rules, rule proposals, configured group settings |
| `#workspace` → Settings | Group name, currency, contribution visibility, vote thresholds, loan approval mode |

### Multi-group and invitation behavior

Each group stores a separate workspace snapshot in local storage. Creating a group selects it; selecting an active group restores its own members, financial activity, meetings, votes, rules, settings, and cycle. A public invitation page shows only the group profile, requirements, rules, member count, and link usage. Applicants must accept both terms and rules; a chairperson can approve or reject and see the invitation source. Active invite links can be copied, replaced, or revoked; expiry and maximum uses are checked at request time and link activity is shown to officials.

These are browser-preview simulations. Group snapshots, membership, official checks, invite tokens, and approval records are editable by anyone with browser developer tools and are not shared with another device. Production must generate/store token hashes server-side, enforce expiry/use limits atomically, rate-limit requests, authenticate applicants and officials, enforce group membership and chairperson authorization server-side, and keep immutable audit records. The current preview website-terms checkbox is not a substitute for approved legal text.

### Modal and form interactions

Contribution entry and correction; loan application, decision and repayment; payout scheduling/confirmation; meeting creation; vote creation/casting/closing; rule change proposal; official role proposal; group settings; account menu; notifications; group creation; invitation management; join request and chairperson decision. These actions call the local API preview service.

## Visual direction

- Core colours: forest `#183F2E`, warm off-white `#F5F6F1`, charcoal `#202923` for readable text, and the supplied logo’s orange `#E49F1C` as a restrained accent.
- Surface, border, muted text, and focus tones derive from opacity or mixing those tokens. Statuses use text, icon, and border as well as tone so meaning is not colour-only.
- Retain Manrope headings and DM Sans interface text; establish a consistent scale for display, page and section titles, body, labels, data, and controls.
- Use the existing logo as a brand asset and match its baked-in gold in key interface accents.
- Center landing navigation between the left-aligned brand and right-aligned account actions. Let the unframed hero image fill its section and fade into a forest-green overlay behind off-white copy.
- Build a calm financial workspace with consistent page edges, typographic hierarchy, compact summaries, and legible tables. Avoid decorative metrics and unsupported balances.
- Desktop uses persistent navigation and a useful content max-width. Narrow widths move navigation into a drawer, collapse columns, and put wide data tables in labelled horizontal scroll regions.

## Validation status

- Syntax checks pass for `js/app.js`, `js/services/local-api.js`, and `js/services/mock-data.js`.
- The service suite passes 7/7, including join acknowledgements, group creation/switch isolation, and invitation-use enforcement.
- Earlier in-app browser review covered landing, sign-in, join, member and official views, group list/create, invitation management, and all workspace sections. A short-height sidebar reachability issue found in that review was fixed.
- Exact 1440, 1280, 768, 390, and 320 CSS-pixel checks, fresh screenshots, browser-console review, and the complete browser-driven group/invitation/approval journey remain outstanding. The browser automation connector was unavailable in the latest pass; see [`FRONTEND_AUDIT.md`](../FRONTEND_AUDIT.md) for the full record.
- No Supabase connection, production authentication, payments, or migration changes are in scope.


Account creation, verification, invitation approval, applicant privacy, moderation, and appeal UI contracts are described in [ACCOUNT_ACCESS_FRONTEND.md](ACCOUNT_ACCESS_FRONTEND.md).


## Member portal

The member preview has its own sidebar and views for Dashboard, My groups, Invitations, Notifications, Group overview, Contributions and records, Merry-go-round, Loans, Meetings and minutes, Votes and decisions, Members and officials, Group rules, Group activity, Help and support, My profile, and Privacy and settings. Member navigation stays inside the member shell; changing views does not expose group-management actions.

Member-facing boundaries: contribution rows follow the group contribution-visibility setting; correction requests are offered only on the signed-in preview member’s own rows; loan pages include only that member’s applications and loans; the member directory shows names and roles, not phone numbers; activity omits other members’ loan details. Profile edits save to the browser preview, and reminder preferences use browser storage. The invitation inbox and notifications are rendered from available local preview data; delivery, account-linked invitation inboxes, email/SMS alerts, and cross-device updates require backend services and are not connected here.


### Member dashboard hierarchy

The member dashboard is grouped into a Jamii-green welcome panel, an at-a-glance metric row, an upcoming meeting and voting section, personal contribution and loan records, and shared cycle progress and group rules. Metrics use the current group’s records; contribution progress follows the group visibility setting, and loan details remain limited to the signed-in member’s records. The layout collapses to single-column cards on narrow screens.

### My groups view

My groups presents each active membership as a separate card with the group name, the member’s role, the current-group state, group reference, available activities, country/currency, active member count, and the relevant open or switch action. An invitation panel explains how to review a group before requesting membership. If no activity categories are available, the card directs members to the group overview rather than treating “Chama” as an activity. Cards and invitation guidance stack on narrow screens.

### Invitations and invitation entry

The member Invitations page has one primary action, “Enter invitation link,” a short three-step joining outline, and separate states for received invitations and submitted requests. The invitation entry, invalid-link, and group-preview pages provide a return path: signed-in or member-preview users return to Invitations, while public visitors return to Jamii home. Member page navigation returns the viewport to the top so the page heading is visible after changing views.

### Member notifications

Notifications show the current member’s upcoming meeting, eligible uncast votes, loan application updates, and scheduled merry-go-round payout when their in-app preferences allow it. Each item links to its relevant member view, and the empty state links to reminder settings. Items are derived from the current browser preview; delivery by email, text, or push is not connected.

### Member group overview

The group overview surfaces the member’s own confirmed contributions, active group member count, personal active-loan count, next meeting, group reference, role, activities when supplied, and membership requirements. Shortcuts open the relevant group views. The sidebar group identity button goes to My groups; the “Current group” section heading was removed because it was not an action.

### Member group tools

Contributions, merry-go-round, loans, meetings and minutes, votes and decisions, the member directory, and group activity use a shared heading, summary, and panel hierarchy with responsive record layouts. Contribution and cycle progress visibility follows group privacy settings; loan detail cards are limited to the signed-in member and designated group officials. The directory separates the chairperson, treasurer, and secretary from other active members and avoids exposing contact or financial details. Existing actions such as loan applications, vote responses, contribution corrections, and meeting follow-up remain attached to their corresponding records.
