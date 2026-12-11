const STORE_KEY = "jami-workspace-preview-v1";
const seed = {
  contributions: [
    { id: 1, member: "Member 01", purpose: "Monthly contribution", amount: 5000, date: "2026-12-08", status: "Confirmed" },
    { id: 2, member: "Member 02", purpose: "Monthly contribution", amount: 5000, date: "2026-12-07", status: "Confirmed" },
    { id: 3, member: "Member 03", purpose: "Monthly contribution", amount: 5000, date: "2026-12-06", status: "Review requested" },
    { id: 4, member: "Member 04", purpose: "Monthly contribution", amount: 5000, date: "2026-12-05", status: "Confirmed" },
    { id: 5, member: "Member 05", purpose: "Monthly contribution", amount: 5000, date: "2026-12-04", status: "Confirmed" }
  ],
  payouts: [],
  members: [
    { id: 1, name: "Member 01", role: "Chairperson", status: "Active" },
    { id: 2, name: "Member 02", role: "Secretary", status: "Active" },
    { id: 3, name: "Member 03", role: "Treasurer", status: "Active" },
    { id: 4, name: "Member 04", role: "Member", status: "Active" },
    { id: 5, name: "Member 05", role: "Member", status: "Active" },
    { id: 6, name: "Member 06", role: "Member", status: "Active" },
    { id: 7, name: "Member 07", role: "Member", status: "Active" },
    { id: 8, name: "Member 08", role: "Member", status: "Active" },
    { id: 9, name: "Member 09", role: "Member", status: "Active" },
    { id: 10, name: "Member 10", role: "Member", status: "Active" }
  ],
  pending: [{ id: 101, name: "New applicant", phone: "+254 7•• ••• •••", requested: "Today", acceptedTerms: true }],
  loans: [
    { id: 1, member: "Member 04", amount: 25000, balance: 15000, rate: "5%", due: "Dec 18, 2026", status: "Repaying" },
    { id: 2, member: "Member 07", amount: 18000, balance: 6000, rate: "5%", due: "Dec 22, 2026", status: "Repaying" },
    { id: 3, member: "Member 09", amount: 30000, balance: 30000, rate: "5%", due: "Jan 05, 2027", status: "Due soon" }
  ],
  meetings: [
    { id: 1, title: "December group meeting", date: "2026-12-14", time: "3:00 PM", place: "Group venue", notes: "Review contributions, confirm this cycle's payout, and discuss open loan requests.", decisions: "Confirm the December payout order.", actions: "Treasurer to reconcile contribution records.", attendance: 8 },
    { id: 2, title: "November group meeting", date: "2026-11-16", time: "2:00 PM", place: "Group venue", notes: "Minutes and attendance recorded by the secretary.", decisions: "", actions: "", attendance: 9 }
  ],
  votes: [
    { id: 1, question: "Approve the December merry-go-round payout order?", options: ["Approve", "Request a change"], counts: [6, 2], total: 8, eligible: 10, anonymous: false, closes: "2026-12-13", status: "Open", quorum: 50, threshold: 50, votedHere: false }
  ],
  rules: [
    { title: "Monthly contribution", text: "Each member contributes KES 5,000 by the 8th of the month." },
    { title: "Merry-go-round payout", text: "The group agrees the payout order and records any changes through a vote." },
    { title: "Loan terms", text: "Loan limits, interest, repayment schedule, and approvals follow the terms recorded for each loan." },
    { title: "Missed contributions", text: "The group reviews missed contributions at a meeting and records any agreed action." }
  ],
  settings: { contributionVisibility: "Members and officers", language: "English", currency: "KES" }
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function loadData() {
  try { const saved = localStorage.getItem(STORE_KEY); return saved ? JSON.parse(saved) : clone(seed); }
  catch (_) { return clone(seed); }
}
let data = loadData();
let activeView = "overview";
let joinRequestSent = false;
let previewRole = "member";
function saveData() { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }
function esc(value) { return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function money(value) { return "KES " + Number(value || 0).toLocaleString("en-KE"); }
function shortDate(value) {
  if (!value) return "—";
  const date = new Date(value + "T12:00:00");
  return date.toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
}
function initials(name) { return String(name).split(/\s+/).map(part => part[0] || "").join("").slice(0, 2).toUpperCase(); }
function totalContributions() { return data.contributions.reduce((sum, item) => sum + Number(item.amount || 0), 0); }
function totalLoans() { return data.loans.reduce((sum, item) => sum + Number(item.balance || 0), 0); }
function showToast(message, kind) {
  const region = document.getElementById("toast-region");
  const item = document.createElement("div");
  item.className = "toast" + (kind === "error" ? " error" : "");
  item.textContent = message;
  region.appendChild(item);
  window.setTimeout(() => item.remove(), 3400);
}
function updateHeading() {
  const label = document.querySelector('[data-view="' + activeView + '"]');
  const name = label ? label.textContent.trim() : "Overview";
  document.getElementById("breadcrumb-current").textContent = name;
  document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.view === activeView));
}
function panel(title, body, action) {
  return '<section class="panel"><div class="panel-head"><div><h2>' + title + '</h2></div>' + (action || "") + '</div><div class="panel-content">' + body + '</div></section>';
}
function pageHeading(kicker, title, subtitle, action) {
  return '<div class="welcome-row"><div><h1>' + title + '</h1><p class="subhead">' + subtitle + '</p></div>' + (action || "") + '</div>';
}
function activityRows() {
  const rows = data.contributions.slice(0, 4);
  if (!rows.length) return '<div class="empty-state"><div class="empty-icon">↻</div><h3>No contributions recorded</h3><p>Add the first contribution to start the group record.</p><button class="button button-primary button-small" data-action="add-contribution">Add contribution</button></div>';
  return '<div class="activity-list">' + rows.map((item, index) => '<div class="activity-row"><div class="activity-icon ' + (index === 2 ? "amber" : "") + '">' + (index === 2 ? "!" : "↙") + '</div><div class="activity-copy"><strong>' + esc(item.member) + ' · ' + esc(item.purpose) + '</strong><small>' + shortDate(item.date) + ' · ' + esc(item.status) + '</small></div><span class="activity-amount">' + money(item.amount) + '</span></div>').join("") + '</div>';
}
function overview() {
  const membersPaid = Math.min(data.contributions.length, data.members.length);
  const vote = data.votes.find(item => item.status === "Open");
  const activity = activityRows();
  const chart = '<svg class="chart" viewBox="0 0 620 190" role="img" aria-label="Contribution totals by month"><defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#70a77b" stop-opacity=".22"/><stop offset="1" stop-color="#70a77b" stop-opacity="0"/></linearGradient></defs><line class="chart-grid" x1="38" y1="22" x2="610" y2="22"/><line class="chart-grid" x1="38" y1="67" x2="610" y2="67"/><line class="chart-grid" x1="38" y1="112" x2="610" y2="112"/><line class="chart-grid" x1="38" y1="157" x2="610" y2="157"/><text class="chart-label" x="4" y="25">30k</text><text class="chart-label" x="4" y="70">20k</text><text class="chart-label" x="4" y="115">10k</text><text class="chart-label" x="22" y="160">0</text><path class="chart-fill" d="M45 127 L135 103 L225 112 L315 71 L405 82 L495 48 L585 59 L585 157 L45 157Z"/><path class="chart-line" d="M45 127 L135 103 L225 112 L315 71 L405 82 L495 48 L585 59"/>' + [[45,127],[135,103],[225,112],[315,71],[405,82],[495,48],[585,59]].map(p => '<circle class="chart-point" cx="' + p[0] + '" cy="' + p[1] + '" r="3"/>').join("") + '<text class="chart-label" x="35" y="180">Jun</text><text class="chart-label" x="125" y="180">Jul</text><text class="chart-label" x="215" y="180">Aug</text><text class="chart-label" x="305" y="180">Sep</text><text class="chart-label" x="395" y="180">Oct</text><text class="chart-label" x="485" y="180">Nov</text><text class="chart-label" x="575" y="180">Dec</text></svg>';
  const voteCard = vote
    ? '<div class="vote-card"><div class="vote-topline"><span class="status-pill">Voting open</span><span class="vote-meta">Closes ' + shortDate(vote.closes) + '</span></div><p class="vote-question">' + esc(vote.question) + '</p><div class="vote-meta">' + vote.total + ' of ' + vote.eligible + ' members have voted · ' + (vote.anonymous ? "Anonymous" : "Named") + '</div><div class="vote-actions"><button class="vote-option" data-action="cast-vote" data-option="0">' + esc(vote.options[0]) + '</button><button class="vote-option" data-action="cast-vote" data-option="1">' + esc(vote.options[1]) + '</button></div></div>'
    : '<div class="empty-state"><div class="empty-icon">◉</div><h3>No open votes</h3><p>New group decisions will appear here.</p><button class="button button-secondary button-small" data-action="new-vote">Create a vote</button></div>';
  return pageHeading("Monday, December 11, 2026", "Good afternoon, Treasurer", "Here is the current picture for Umoja Circle.", '<button class="button button-primary" data-action="add-contribution"><span class="plus">+</span>Record contribution</button>') +
    '<div class="summary-grid"><article class="summary-card"><div class="summary-card-head"><span>Contributions recorded</span><span class="summary-icon">↙</span></div><div class="summary-value">' + money(totalContributions()) + '</div><p class="summary-foot"><span class="positive">' + membersPaid + ' members</span> recorded this cycle</p></article><article class="summary-card"><div class="summary-card-head"><span>Cycle progress</span><span class="summary-icon">◷</span></div><div class="summary-value">' + membersPaid + '<span style="font-size:14px;color:#89958d"> / ' + data.members.length + '</span></div><p class="summary-foot"><span class="due">' + Math.max(0, data.members.length - membersPaid) + ' still due</span> · due on the 8th</p></article><article class="summary-card"><div class="summary-card-head"><span>Loans outstanding</span><span class="summary-icon">↗</span></div><div class="summary-value">' + money(totalLoans()) + '</div><p class="summary-foot">' + data.loans.length + ' active member loans</p></article><article class="summary-card"><div class="summary-card-head"><span>Next payout</span><span class="summary-icon">◎</span></div><div class="summary-value" style="font-size:20px">14 Dec</div><p class="summary-foot">Member 06 · next meeting</p></article></div>' +
    '<div class="dashboard-grid"><div>' +
      panel("Contribution activity", '<div class="chart-wrap">' + chart + '</div><div class="chart-footer"><span class="chart-legend"></span>Monthly contributions · KES', '<button class="text-link" data-view="merry">View merry-go-round →</button>') +
      panel('<span class="section-heading">Recent records <span class="count">' + data.contributions.length + '</span></span>', activity, '<button class="text-link" data-action="view-activity">View all →</button>') +
    '</div><div>' +
      panel("Upcoming merry-go-round", '<div class="cycle-card"><div class="cycle-date"><b>14</b><small>Dec</small></div><div class="cycle-copy"><strong>Monthly payout</strong><small>Member 06 · ' + money(50000) + '</small><div class="progress-track"><span style="width:' + Math.min(100, membersPaid * 10) + '%"></span></div><div class="progress-caption"><span>' + membersPaid + ' of ' + data.members.length + ' contributions</span><span>' + (membersPaid * 10) + '%</span></div></div></div><div style="margin-top:12px"><button class="button button-secondary button-small" data-view="merry">Open cycle details</button></div>') +
      panel("Group vote", voteCard, '<button class="text-link" data-view="votes">All votes →</button>') +
      panel('<span class="section-heading">Recent meeting <span class="count">Minutes</span></span>', '<h3>' + esc(data.meetings[0] ? data.meetings[0].title : "No meeting recorded") + '</h3><p style="font-size:11px;line-height:1.6;color:var(--muted);margin:6px 0 12px">' + esc(data.meetings[0] ? data.meetings[0].notes : "Create a meeting to record attendance, minutes, and actions.") + '</p><button class="button button-secondary button-small" data-view="meetings">Open meeting records</button>')
    + '</div></div>' +
    '<div class="lower-grid"><div>' + panel("Contribution records", '<div class="table-wrap"><table class="data-table"><thead><tr><th>MEMBER</th><th>DATE</th><th>TYPE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>' + data.contributions.slice(0,3).map(row => '<tr><td><div class="member-cell"><span class="mini-avatar">' + initials(row.member) + '</span>' + esc(row.member) + '</div></td><td>' + shortDate(row.date) + '</td><td>' + esc(row.purpose) + '</td><td>' + money(row.amount) + '</td><td><span class="status-dot ' + (row.status === "Review requested" ? "overdue" : "") + '">' + esc(row.status) + '</span></td></tr>').join("") + '</tbody></table></div>') + '</div><div>' + panel("Your workspace", '<p style="font-size:11px;line-height:1.65;color:var(--muted);margin:0">This interactive preview keeps changes in this browser only. Sign-in, chairperson approval, shared records, and secure storage are not connected yet.</p><div style="margin-top:12px;display:flex;gap:7px;flex-wrap:wrap"><button class="button button-secondary button-small" data-view="members">Manage members</button><button class="button button-secondary button-small" data-view="rules">Review group rules</button></div>') + '</div></div>';
}
function recordTable(rows, loan) {
  if (!rows.length) return '<div class="empty-state"><div class="empty-icon">↗</div><h3>No records yet</h3><p>Records added by your group will appear here.</p></div>';
  const body = loan ? rows.map(item => '<tr><td><div class="member-cell"><span class="mini-avatar">' + initials(item.member) + '</span>' + esc(item.member) + '</div></td><td>' + money(item.amount) + '</td><td>' + money(item.balance) + '</td><td>' + esc(item.rate) + '</td><td>' + esc(item.due) + '</td><td><span class="status-dot">' + esc(item.status) + '</span></td><td><button class="text-link" data-action="loan-repayment" data-id="' + item.id + '">Record repayment</button></td></tr>').join("")
    : rows.map(item => '<tr><td><div class="member-cell"><span class="mini-avatar">' + initials(item.member) + '</span>' + esc(item.member) + '</div></td><td>' + shortDate(item.date) + '</td><td>' + esc(item.purpose) + '</td><td>' + money(item.amount) + '</td><td><span class="status-dot ' + (item.status === "Review requested" ? "overdue" : "") + '">' + esc(item.status) + '</span></td><td><button class="text-link" data-action="flag-record" data-id="' + item.id + '">Flag record</button></td></tr>').join("");
  const headers = loan ? "<th>MEMBER</th><th>LOAN</th><th>BALANCE</th><th>INTEREST</th><th>NEXT DUE</th><th>STATUS</th><th></th>" : "<th>MEMBER</th><th>DATE</th><th>TYPE</th><th>AMOUNT</th><th>STATUS</th><th></th>";
  return '<div class="table-wrap"><table class="data-table"><thead><tr>' + headers + '</tr></thead><tbody>' + body + '</tbody></table></div>';
}
function payoutsPanel() {
  const rows = data.payouts || [];
  return panel("Payout history", rows.length ? '<div class="activity-list">' + rows.map(p => '<div class="activity-row"><span class="activity-icon">↗</span><div class="activity-copy"><strong>' + esc(p.member) + '</strong><small>' + shortDate(p.date) + ' · Merry-go-round payout</small></div><span class="activity-amount">' + money(p.amount) + '</span></div>').join("") + '</div>' : '<div class="empty-state"><div class="empty-icon">↗</div><h3>No payouts recorded</h3><p>Record the payout after it is made through the group’s existing payment channel.</p></div>', '<button class="text-link" data-action="record-payout">Record payout +</button>');
}
function merryPage() {
  return pageHeading("Group activity", "Merry-go-round", "Track contributions, payout order, and cycle progress.", '<button class="button button-primary" data-action="add-contribution"><span class="plus">+</span>Record contribution</button>') +
    '<div class="metrics-row"><div class="metric-box"><small>Current cycle</small><strong>December 2026</strong></div><div class="metric-box"><small>Contribution amount</small><strong>KES 5,000</strong></div><div class="metric-box"><small>Next payout</small><strong>Member 06 · 14 Dec</strong></div></div>' +
    '<div class="split-panels"><div>' + panel("Cycle progress", '<div class="cycle-card"><div class="cycle-date"><b>14</b><small>Dec</small></div><div class="cycle-copy"><strong>Monthly payout to Member 06</strong><small>' + money(50000) + ' planned · payout recorded outside this workspace</small><div class="progress-track"><span style="width:' + Math.min(100, data.contributions.length * 10) + '%"></span></div><div class="progress-caption"><span>' + data.contributions.length + ' contribution records</span><span>' + Math.min(100, data.contributions.length * 10) + '%</span></div></div></div><div style="margin-top:16px"><button class="button button-secondary button-small" data-action="record-payout">Record payout</button> <button class="button button-quiet button-small" data-action="cycle-rules">View cycle rules</button></div>') + '</div><div>' + panel("Payout order", '<div class="activity-list">' + ["Member 06","Member 07","Member 08","Member 09","Member 10"].map((name, i) => '<div class="activity-row"><span class="mini-avatar">' + (i+1) + '</span><div class="activity-copy"><strong>' + name + '</strong><small>' + (i === 0 ? "Next · Dec 14, 2026" : ["Jan 2027","Feb 2027","Mar 2027","Apr 2027"][i-1]) + '</small></div>' + (i === 0 ? '<span class="status-pill">Next</span>' : '') + '</div>').join("") + '</div>') + '</div></div>' +
    '<div class="page-section">' + payoutsPanel() + '</div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Contribution records <span class="count">' + data.contributions.length + '</span></span>', recordTable(data.contributions, false), '<button class="text-link" data-action="add-contribution">Add record +</button>') + '</div>';
}
function loansPage() {
  const pending = data.loans.filter(x => x.status === "Pending review").length;
  return pageHeading("Group activity", "Loans", "Requests, agreed terms, and repayments in one record.", '<button class="button button-primary" data-action="new-loan"><span class="plus">+</span>Record loan</button>') +
    '<div class="metrics-row"><div class="metric-box"><small>Outstanding balance</small><strong>' + money(totalLoans()) + '</strong></div><div class="metric-box"><small>Active loans</small><strong>' + data.loans.length + '</strong></div><div class="metric-box"><small>Requests awaiting review</small><strong>' + pending + '</strong></div></div>' +
    '<div class="rules-note">Individual loan details are visible to the borrower and designated officers. Members see group totals and overall loan activity.</div>' +
    '<div class="page-section">' + panel("Loan records", recordTable(data.loans, true), '<button class="text-link" data-action="new-loan">Record a loan +</button>') + '</div>' +
    '<div class="page-section split-panels"><div>' + panel("Loan rules", '<div class="rule-card"><h3>Group-set terms</h3><p>Loan limits, interest or fees, repayment schedule, and approval process are set by the group.</p></div><div style="margin-top:12px"><button class="button button-secondary button-small" data-view="rules">Review group rules</button></div>') + '</div><div>' + panel("Request a loan", '<p style="font-size:11px;line-height:1.6;color:var(--muted)">Members can submit a request for the group’s configured approval process.</p><button class="button button-secondary button-small" data-action="request-loan">Submit member request</button>') + '</div></div>';
}
function meetingsPage() {
  const meetingRows = data.meetings.map(m => '<article class="meeting-card"><span class="meeting-date">' + shortDate(m.date) + ' · ' + esc(m.time) + '</span><h3>' + esc(m.title) + '</h3><p>' + esc(m.notes) + '</p>' +
    (m.decisions ? '<p style="margin-top:8px"><strong>Decisions:</strong> ' + esc(m.decisions) + '</p>' : '') +
    (m.actions ? '<p style="margin-top:6px"><strong>Actions:</strong> ' + esc(m.actions) + '</p>' : '') +
    '<div class="meeting-footer"><span>◷ ' + esc(m.place) + '</span><span>' + Number(m.attendance || (m.attendees || []).length || 0) + ' attended</span></div></article>').join("");
  return pageHeading("Group records", "Meetings and minutes", "Attendance, decisions, and assigned actions.", '<button class="button button-primary" data-action="new-meeting"><span class="plus">+</span>Record meeting</button>') +
    '<div class="rules-note">Meeting records are available to group members. Changes should remain visible in the group’s record history.</div>' +
    '<div class="split-panels"><div>' + panel("Meeting history", data.meetings.length ? meetingRows : '<div class="empty-state"><div class="empty-icon">▤</div><h3>No meeting records yet</h3><p>Record attendance, minutes, decisions, and actions after a meeting.</p></div>') + '</div><div>' + panel("Next group meeting", '<div class="cycle-card"><div class="cycle-date"><b>14</b><small>Dec</small></div><div class="cycle-copy"><strong>December group meeting</strong><small>3:00 PM · Group venue</small></div></div><div style="margin-top:16px"><button class="button button-secondary button-small" data-action="new-meeting">Add meeting minutes</button></div>') + panel("Meeting checklist", '<div class="activity-list"><div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Record attendance</strong><small>Note which members attended</small></div></div><div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Write minutes and decisions</strong><small>Keep the group’s record in one place</small></div></div><div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Assign actions</strong><small>Record owners and follow-up dates</small></div></div></div>') + '</div></div>';
}
function votesPage() {
  const votes = data.votes;
  const html = votes.length ? votes.map(v => {
    const controls = v.status === "Open"
      ? '<div class="vote-actions"><button class="vote-option" ' + (v.votedHere ? "disabled" : '') + ' data-action="cast-vote" data-option="0" data-vote-id="' + v.id + '">' + esc(v.options[0]) + '</button><button class="vote-option" ' + (v.votedHere ? "disabled" : '') + ' data-action="cast-vote" data-option="1" data-vote-id="' + v.id + '">' + esc(v.options[1]) + '</button></div><div style="margin-top:8px"><button class="text-link" data-action="close-vote" data-id="' + v.id + '">Close vote and record outcome</button></div>'
      : '<div class="vote-results">' + v.options.map((o,i) => '<div class="result-row"><span>' + esc(o) + '</span><div class="result-bar"><span style="width:' + (v.total ? Math.round(v.counts[i] / v.total * 100) : 0) + '%"></span></div><b>' + (v.total ? Math.round(v.counts[i] / v.total * 100) : 0) + '%</b></div>').join("") + '</div>';
    return '<article class="vote-full"><div class="vote-topline"><span class="status-pill ' + (v.status === "Open" || v.status === "Passed" ? "" : "pending") + '">' + esc(v.status) + '</span><span class="vote-meta">' + (v.anonymous ? "Anonymous vote" : "Named vote") + ' · Closes ' + shortDate(v.closes) + '</span></div><p class="vote-question">' + esc(v.question) + '</p><div class="vote-meta">' + v.total + ' of ' + v.eligible + ' eligible members voted · Quorum ' + Number(v.quorum || 0) + '% · Approval ' + Number(v.threshold || 0) + '%</div>' + controls + '</article>';
  }).join("") : '<div class="empty-state"><div class="empty-icon">◉</div><h3>No votes recorded</h3><p>Start a vote for a group decision or a proposed rule change.</p><button class="button button-primary button-small" data-action="new-vote">Create a vote</button></div>';
  return pageHeading("Group decisions", "Votes", "Each group sets its voting method, eligibility, quorum, and approval threshold.", '<button class="button button-primary" data-action="new-vote"><span class="plus">+</span>Create a vote</button>') +
    '<div class="rules-note">Named or anonymous voting, eligible voters, closing date, quorum, and approval threshold are configurable for each vote.</div><div class="vote-list">' + html + '</div>';
}
function membersPage() {
  return pageHeading("Group administration", "Members", "Manage membership requests and officer roles.", '<button class="button button-primary" data-action="copy-join-link"><span class="plus">+</span>Copy join link</button>') +
    '<div class="rules-note">Anyone with the group link can request to join. Applicants must accept the website terms and group rules. The chairperson confirms each request before access is granted.</div>' +
    '<div class="split-panels"><div>' + panel('<span class="section-heading">Join requests <span class="count">' + data.pending.length + '</span></span>', data.pending.length ? data.pending.map(p => '<div class="member-card"><span class="mini-avatar">?</span><div class="member-info"><strong>' + esc(p.name) + '</strong><small>' + esc(p.phone) + ' · ' + esc(p.requested) + ' · Terms accepted</small></div><button class="button button-primary button-small" data-action="approve-member" data-id="' + p.id + '">Approve</button></div>').join("") : '<div class="empty-state"><div class="empty-icon">♧</div><h3>No pending requests</h3><p>New join requests will appear here for chairperson review.</p></div>') + '</div><div>' + panel("Officer roles", '<div class="activity-list">' + data.members.filter(m => m.role !== "Member").map(m => '<div class="activity-row"><span class="mini-avatar">' + initials(m.name) + '</span><div class="activity-copy"><strong>' + esc(m.role) + '</strong><small>' + esc(m.name) + '</small></div><span class="status-pill">Officer</span></div>').join("") + '</div><div style="margin-top:12px"><button class="button button-secondary button-small" data-action="officer-vote">Propose officer change</button></div>') + '</div></div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Group members <span class="count">' + data.members.length + '</span></span>', '<div class="member-grid">' + data.members.map(m => '<div class="member-card"><span class="mini-avatar">' + initials(m.name) + '</span><div class="member-info"><strong>' + esc(m.name) + '</strong><small>' + esc(m.role) + '</small></div><button class="member-menu" aria-label="Member options">···</button></div>').join("") + '</div>') + '</div>';
}
function rulesPage() {
  return pageHeading("Group administration", "Group rules", "The current rules are available to every member.", '<button class="button button-primary" data-action="edit-rules"><span class="plus">+</span>Propose a rule change</button>') +
    '<div class="rules-note">Applicants must accept these rules before the chairperson can approve their membership. Changes are recorded and require a group vote.</div>' +
    '<div class="split-panels"><div>' + panel("Current group rules", data.rules.map((r,i) => '<article class="rule-card"><div class="meeting-date">RULE ' + (i+1) + '</div><h3 style="margin-top:8px">' + esc(r.title) + '</h3><p>' + esc(r.text) + '</p></article>').join("")) + '</div><div>' + panel("Group settings", '<div class="activity-list"><div class="activity-row"><span class="activity-icon">▣</span><div class="activity-copy"><strong>Language</strong><small>English</small></div></div><div class="activity-row"><span class="activity-icon">K</span><div class="activity-copy"><strong>Currency</strong><small>KES · Kenyan shillings</small></div></div><div class="activity-row"><span class="activity-icon">◉</span><div class="activity-copy"><strong>Contribution visibility</strong><small>' + esc(data.settings.contributionVisibility) + '</small></div></div><div class="activity-row"><span class="activity-icon">☷</span><div class="activity-copy"><strong>Rule changes</strong><small>Require a group vote</small></div></div></div>') + panel("Change history", '<div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Current rules adopted</strong><small>History tracking enabled</small></div></div><p style="font-size:11px;line-height:1.6;color:var(--muted);margin:10px 0 0">Future rule changes will appear here with the vote outcome and effective date.</p>') + '</div></div>';
}
function render() {
  const route = window.location.hash || "#home";
  const isJoinRequest = route === "#join";
  const isLanding = route === "#home";
  const isSignin = route === "#signin";
  const isMember = route === "#member";
  const isWorkspace = route === "#workspace";
  document.querySelector(".app-shell").hidden = !(isMember || isWorkspace);
  document.getElementById("landing-shell").hidden = !(isLanding || isSignin);
  document.getElementById("join-shell").hidden = !isJoinRequest;
  if (isLanding || isSignin) {
    renderLanding(isSignin);
    return;
  }
  if (isJoinRequest) {
    renderJoinPage();
    return;
  }
  if (isMember) previewRole = "member";
  if (isWorkspace) previewRole = "officer";
  document.querySelector(".app-shell").classList.toggle("member-mode", previewRole === "member");
  document.querySelector(".sidebar .profile-name strong").textContent = previewRole === "member" ? "Group member" : "Chairperson";
  document.querySelector(".sidebar .profile-name small").textContent = "Preview account";
  updateHeading();
  const container = document.getElementById("page-content");
  const views = { overview, merry: merryPage, loans: loansPage, meetings: meetingsPage, votes: votesPage, members: membersPage, rules: rulesPage };
  container.innerHTML = previewRole === "member" ? memberPage() : (views[activeView] || overview)();
  document.getElementById("vote-count").textContent = data.votes.filter(v => v.status === "Open").length || "";
  document.getElementById("vote-count").style.display = data.votes.some(v => v.status === "Open") ? "" : "none";
}
function renderLanding(signin) {
  const shell = document.getElementById("landing-shell");
  shell.innerHTML = '<header class="landing-nav"><a class="landing-brand" href="#home" aria-label="Jami home"><span class="landing-brand-mark">J</span><span><strong>Jami</strong><small>Your future, your money, your community.</small></span></a><a class="button button-secondary" href="#signin">Sign in</a></header>' +
    (signin ? '<section class="signin-layout"><div class="signin-copy"><p class="eyebrow">Welcome to Jami</p><h1>Sign in to your chama</h1><p class="subhead">Choose how you want to preview your group space. Members see their activity and group updates. Officers get the tools to manage records and requests.</p><form class="signin-card" id="signin-form"><div class="field"><label for="signin-phone">Phone number</label><input id="signin-phone" name="phone" type="tel" autocomplete="tel" placeholder="e.g. +254 712 345 678" required></div><p class="preview-callout">Preview only: phone verification and real accounts are not connected yet.</p><div class="signin-choices"><button class="button button-primary" type="submit" data-role="member">Continue as member</button><button class="button button-secondary" type="submit" data-role="officer">Continue as officer</button></div></form><a class="text-link" href="#home">← Back to Jami home</a></div><aside class="signin-aside"><img src="assets/jamii-logo.png" alt="Jami — Growing Together. Save, contribute, thrive."><p>Your group’s money and decisions, easier to follow together.</p></aside></section>' :
    '<section class="landing-hero"><div class="landing-copy"><p class="eyebrow">For chamas moving forward together</p><h1>Bring your group’s money and decisions into view.</h1><p class="landing-lede">Track merry-go-rounds, loan requests, meetings, and group votes in one shared space—so everyone knows where things stand.</p><div class="landing-actions"><a class="button button-primary" href="#signin">Sign in to your group <span aria-hidden="true">→</span></a><a class="button button-secondary" href="#join">Request to join a group</a></div><p class="landing-note">For members and group officers · English · KES</p></div><div class="landing-visual"><img src="assets/jamii-logo.png" alt="Jami — Growing Together. Save, contribute, thrive."><div class="visual-caption"><span class="visual-spark">✳</span><span><strong>Your group, in sync.</strong><small>Contribute · decide · grow together</small></span></div></div></section>' +
    '<section class="landing-features"><div><span>01</span><strong>Know where the group stands</strong><p>Follow contributions, payouts, and loan balances from one place.</p></div><div><span>02</span><strong>Keep decisions together</strong><p>See meeting minutes, current rules, and votes in the group space.</p></div><div><span>03</span><strong>Give every role a clear view</strong><p>Members stay informed. Officers manage the records they oversee.</p></div></section>') +
    '<footer class="landing-footer"><span>Jami</span><span>Your future, your money, your community.</span><span>Preview · No real accounts or payments</span></footer>';
}
function memberPage() {
  const member = data.members.find(item => item.role === "Member") || data.members[data.members.length - 1];
  const myContribution = data.contributions.filter(item => item.member === member.name).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const myLoan = data.loans.find(item => item.member === member.name);
  return '<section class="member-welcome"><div><p class="eyebrow">Member view · Umoja Circle</p><h1>Welcome, ' + esc(member.name) + '</h1><p class="subhead">Here’s the latest from your group.</p></div><a class="button button-secondary" href="#signin">Switch account view</a></section>' +
    '<section class="summary-grid"><article class="summary-card"><div class="summary-card-head">My contributions <span class="summary-icon">↗</span></div><div class="summary-value">' + money(myContribution) + '</div><p class="summary-foot">Recorded contributions</p></article><article class="summary-card"><div class="summary-card-head">My loan balance <span class="summary-icon">⌁</span></div><div class="summary-value">' + money(myLoan ? myLoan.balance : 0) + '</div><p class="summary-foot">' + (myLoan ? esc(myLoan.status) : 'No active loan') + '</p></article><article class="summary-card"><div class="summary-card-head">Next group meeting <span class="summary-icon">▤</span></div><div class="summary-value member-date">' + esc(data.meetings[0] ? shortDate(data.meetings[0].date) : '—') + '</div><p class="summary-foot">' + esc(data.meetings[0] ? data.meetings[0].title : 'No upcoming meeting') + '</p></article><article class="summary-card"><div class="summary-card-head">Open votes <span class="summary-icon">◉</span></div><div class="summary-value">' + data.votes.filter(vote => vote.status === 'Open').length + '</div><p class="summary-foot">Your voice helps shape the group</p></article></section>' +
    '<section class="member-columns"><div class="panel"><div class="panel-head"><div><h2>Group updates</h2><p>Recent activity shared with members</p></div></div><div class="panel-content"><div class="member-update"><span class="update-icon">↻</span><span><strong>Merry-go-round cycle</strong><small>Monthly contributions and payout order are being tracked by your group officers.</small></span></div><div class="member-update"><span class="update-icon">▤</span><span><strong>' + esc(data.meetings[0] ? data.meetings[0].title : 'Group meetings') + '</strong><small>' + esc(data.meetings[0] ? shortDate(data.meetings[0].date) + ' · ' + data.meetings[0].attendance + ' members recorded' : 'Meeting details will appear here.') + '</small></span></div><div class="member-update"><span class="update-icon">☷</span><span><strong>Group rules</strong><small>' + data.rules.length + ' current rules guide how your group works.</small></span><a class="text-link" href="#workspace" data-action="member-rules">View</a></div></div></div><div class="panel"><div class="panel-head"><div><h2>Votes to review</h2><p>Group decisions in progress</p></div></div><div class="panel-content">' + (data.votes.filter(vote => vote.status === 'Open').map(vote => '<div class="member-update"><span class="update-icon">◉</span><span><strong>' + esc(vote.question) + '</strong><small>Closes ' + esc(shortDate(vote.closes)) + '</small></span></div>').join('') || '<p class="subhead">There are no open votes right now.</p>') + '</div></div></section>' +
    '<div class="member-footer"><span>Member access</span><span>Private loan details are visible only to you and designated group officers.</span></div>';
}
function renderJoinPage() {
  const shell = document.getElementById("join-shell");
  const rules = data.rules.map((rule, index) => '<article class="join-rule"><strong>' + (index + 1) + '. ' + esc(rule.title) + '</strong><p>' + esc(rule.text) + '</p></article>').join("");
  shell.innerHTML = '<section class="join-card"><a class="join-brand" href="#home"><span class="brand-mark" aria-hidden="true">J</span><span><strong>Jami</strong><small>Your future, your money, your community.</small></span></a>' +
    (joinRequestSent ? '<div class="join-success"><span class="summary-icon">✓</span><h1>Request sent to the chairperson</h1><p>Your request is pending review. Group records stay unavailable until the chairperson confirms your membership.</p></div>' :
    '<p class="eyebrow">Umoja Circle · KES</p><h1>Request to join this chama</h1><p class="subhead">Read the current group rules and accept both sets of terms. The chairperson must confirm your request before you can join.</p><div class="join-rules">' + rules + '</div><form class="modal-form" id="join-form">' +
    field("Your name", "name", "text", "", 'required maxlength="80"') + field("Phone number", "phone", "tel", "", 'required maxlength="24" autocomplete="tel"') +
    '<label class="check-row"><input type="checkbox" name="websiteTerms" value="yes" required><span>I accept the website terms.</span></label>' +
    '<label class="check-row"><input type="checkbox" name="groupRules" value="yes" required><span>I accept the Umoja Circle group rules shown above.</span></label>' +
    '<p class="field-hint">The final website terms must be published before this flow is used with real members.</p><div class="modal-actions"><button class="button button-primary" type="submit">Send join request</button></div></form>') +
    '</section>';
}
function openModal(title, subtitle, formId, fields, submitLabel) {
  const layer = document.getElementById("modal-layer");
  layer.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><h2 id="modal-title">' + title + '</h2><p>' + subtitle + '</p></div><button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></div><form class="modal-form" id="' + formId + '">' + fields + '<div class="modal-actions"><button class="button button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">' + submitLabel + '</button></div></form></section>';
  layer.hidden = false;
  const first = layer.querySelector("input,select,textarea,button");
  if (first) first.focus();
}
function field(label, name, type, value, attrs) {
  const attributeText = attrs || "";
  return '<div class="field"><label for="' + name + '">' + label + '</label><input id="' + name + '" name="' + name + '" type="' + type + '" value="' + esc(value || "") + '" ' + attributeText + '></div>';
}
function selectField(label, name, options) {
  return '<div class="field"><label for="' + name + '">' + label + '</label><select id="' + name + '" name="' + name + '">' + options.map((o,i) => '<option value="' + esc(o.value) + '"' + (i === 0 ? " selected" : "") + '>' + esc(o.label) + '</option>').join("") + '</select></div>';
}
function closeModal() { const layer = document.getElementById("modal-layer"); layer.hidden = true; layer.innerHTML = ""; }
function newId(list) { return Math.max(0, ...list.map(item => Number(item.id) || 0)) + 1; }
function submitForm(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form).entries());
  if (form.id === "signin-form") {
    previewRole = event.submitter && event.submitter.dataset.role === "officer" ? "officer" : "member";
    window.location.hash = previewRole === "officer" ? "workspace" : "member";
  } else if (form.id === "contribution-form") {
    data.contributions.unshift({ id: newId(data.contributions), member: values.member, purpose: values.purpose, amount: Number(values.amount), date: values.date, status: "Recorded" });
    saveData(); closeModal(); render(); showToast("Contribution recorded in this preview.");
  } else if (form.id === "loan-form") {
    data.loans.unshift({ id: newId(data.loans), member: values.member, amount: Number(values.amount), balance: Number(values.amount), rate: values.rate + "%", due: shortDate(values.due), status: "Pending review" });
    saveData(); closeModal(); render(); showToast("Loan record added to the preview.");
  } else if (form.id === "loan-request-form") {
    data.loans.unshift({ id: newId(data.loans), member: values.member, amount: Number(values.amount), balance: 0, rate: "Pending approval", due: values.requestedDate ? shortDate(values.requestedDate) : "To be agreed", status: "Pending review", requestReason: values.reason });
    saveData(); closeModal(); render(); showToast("Loan request sent for group review.");
  } else if (form.id === "meeting-form") {
    const attendance = Array.from(form.querySelectorAll('input[name="attendees"]:checked')).map(input => input.value);
    data.meetings.unshift({ id: newId(data.meetings), title: values.title, date: values.date, time: values.time, place: values.place, notes: values.notes, decisions: values.decisions, actions: values.actions, attendees: attendance, attendance: attendance.length });
    saveData(); closeModal(); render(); showToast("Meeting record saved in this preview.");
  } else if (form.id === "vote-form") {
    data.votes.unshift({ id: newId(data.votes), question: values.question, options: [values.optionA, values.optionB], counts: [0,0], total: 0, eligible: Number(values.eligible), anonymous: values.visibility === "anonymous", closes: values.closes, status: "Open", quorum: Number(values.quorum), threshold: Number(values.threshold), votedHere: false });
    saveData(); closeModal(); render(); showToast("Vote created in this preview.");
  } else if (form.id === "rules-form") {
    const lines = values.rules.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const proposedRules = lines.map(line => { const split = line.indexOf("|"); return split > -1 ? { title: line.slice(0, split).trim(), text: line.slice(split + 1).trim() } : { title: line, text: "" }; });
    data.votes.unshift({ id: newId(data.votes), question: "Approve the proposed group rule changes?", options: ["Approve changes", "Keep current rules"], counts: [0,0], total: 0, eligible: data.members.length, anonymous: false, closes: new Date(Date.now() + 7 * 86400000).toISOString().slice(0,10), status: "Open", quorum: 50, threshold: 50, votedHere: false, ruleChange: true, proposedRules });
    saveData(); closeModal(); activeView = "votes"; render(); showToast("Rule change proposal saved as a group vote.");
  } else if (form.id === "join-form") {
    data.pending.push({ id: newId(data.pending), name: values.name, phone: values.phone, requested: "Today", acceptedTerms: true });
    joinRequestSent = true; saveData(); render();
  } else if (form.id === "repayment-form") {
    const loan = data.loans.find(item => item.id === Number(values.id));
    if (loan) { loan.balance = Math.max(0, loan.balance - Number(values.amount)); if (loan.balance === 0) loan.status = "Repaid"; }
    saveData(); closeModal(); render(); showToast("Repayment recorded in this preview.");
  } else if (form.id === "payout-form") {
    data.payouts.unshift({ id: newId(data.payouts), member: values.member, amount: Number(values.amount), date: values.date });
    saveData(); closeModal(); render(); showToast("Payout recorded in this preview.");
  }
}
function openContribution() {
  openModal("Record a contribution", "Add a contribution made outside this workspace.", "contribution-form",
    selectField("Member", "member", data.members.map(m => ({ value: m.name, label: m.name }))) +
    selectField("Contribution type", "purpose", [{value:"Monthly contribution",label:"Monthly contribution"},{value:"Merry-go-round",label:"Merry-go-round"},{value:"Other group contribution",label:"Other group contribution"}]) +
    field("Amount (KES)", "amount", "number", "", 'min="1" required') + field("Date paid", "date", "date", new Date().toISOString().slice(0,10), "required") +
    '<p class="field-hint">The member can review this record and flag it if something is incorrect.</p>', "Save record");
}
function openLoan() {
  openModal("Record a loan", "Enter agreed terms after the group approves the request.", "loan-form",
    selectField("Borrower", "member", data.members.map(m => ({ value: m.name, label: m.name }))) +
    '<div class="form-row">' + field("Loan amount (KES)", "amount", "number", "", 'min="1" required') + field("Interest or fee (%)", "rate", "number", "5", 'min="0" step="0.1" required') + '</div>' +
    '<div class="form-row">' + field("Next repayment date", "due", "date", "", "required") + selectField("Status", "status", [{value:"Pending review",label:"Pending group review"},{value:"Repaying",label:"Approved and repaying"}]) + '</div>' +
    '<p class="field-hint">This record does not issue funds or collect repayments.</p>', "Save loan");
}
function openLoanRequest() {
  const chair = data.members.find(m => m.role === "Chairperson");
  const requester = chair ? chair.name : "Group member";
  openModal("Request a group loan", "The group’s configured approval process applies to this request.", "loan-request-form",
    field("Requesting member", "member", "text", requester, "readonly") +
    field("Amount requested (KES)", "amount", "number", "", 'min="1" required') +
    '<div class="field"><label for="reason">Reason for the request</label><textarea id="reason" name="reason" required maxlength="500"></textarea></div>' +
    field("Preferred first repayment date", "requestedDate", "date", "", "") +
    '<p class="field-hint">Approved interest, fees, and repayment terms are recorded after the group decides.</p>', "Send loan request");
}
function openPayout() {
  openModal("Record a merry-go-round payout", "Record a payout made through the group’s existing payment channel.", "payout-form",
    selectField("Recipient", "member", data.members.map(m => ({ value: m.name, label: m.name }))) +
    field("Amount (KES)", "amount", "number", "", 'min="1" required') +
    field("Date paid", "date", "date", new Date().toISOString().slice(0,10), "required"), "Save payout");
}
function openMeeting() {
  openModal("Record a meeting", "Save attendance, minutes, decisions, and actions.", "meeting-form",
    field("Meeting title", "title", "text", "", 'required maxlength="80"') +
    '<div class="form-row">' + field("Date", "date", "date", new Date().toISOString().slice(0,10), "required") + field("Time", "time", "time", "", "required") + '</div>' +
    field("Location", "place", "text", "", 'required maxlength="80"') +
    '<div class="field"><label for="notes">Minutes</label><textarea id="notes" name="notes" required maxlength="1000"></textarea></div>' +
    '<div class="field"><label for="decisions">Decisions</label><textarea id="decisions" name="decisions" maxlength="500"></textarea></div>' +
    '<div class="field"><label for="actions">Assigned actions</label><textarea id="actions" name="actions" maxlength="500"></textarea></div>' +
    '<div class="field"><label>Attendance</label><div class="member-grid">' + data.members.map(m => '<label class="check-row"><input type="checkbox" name="attendees" value="' + esc(m.name) + '"><span>' + esc(m.name) + '</span></label>').join("") + '</div></div>', "Save minutes");
}
function openVote() {
  openModal("Create a group vote", "Set the voting method, eligible members, and closing date.", "vote-form",
    '<div class="field"><label for="question">Vote question</label><input id="question" name="question" type="text" required maxlength="180"></div>' +
    '<div class="form-row">' + field("Option one", "optionA", "text", "Approve", "required maxlength=\"50\"") + field("Option two", "optionB", "text", "Request a change", "required maxlength=\"50\"") + '</div>' +
    '<div class="form-row">' + selectField("Voting method", "visibility", [{value:"named",label:"Named"},{value:"anonymous",label:"Anonymous"}]) + field("Eligible members", "eligible", "number", data.members.length, 'min="1" max="' + data.members.length + '" required') + '</div>' +
    '<div class="form-row">' + field("Closes on", "closes", "date", "", "required") + field("Quorum (%)", "quorum", "number", "50", 'min="1" max="100" required') + '</div>' +
    field("Approval threshold (%)", "threshold", "number", "50", 'min="1" max="100" required') +
    '<p class="field-hint">To propose rule changes, start from Group rules so the proposed text is saved with the vote.</p>', "Create vote");
}
function openRulesEdit() {
  const lines = data.rules.map(item => item.title + " | " + item.text).join("\n");
  openModal("Propose group rule changes", "A group vote is required before the rules change.", "rules-form",
    '<div class="field"><label for="rules">Proposed rules</label><textarea id="rules" name="rules" required>' + esc(lines) + '</textarea><span class="field-hint">Use one rule per line: title | rule text</span></div>', "Save proposal");
}
function handleAction(action, element) {
  if (action === "add-contribution") openContribution();
  if (action === "new-loan") openLoan();
  if (action === "request-loan") openLoanRequest();
  if (action === "new-meeting") openMeeting();
  if (action === "new-vote") openVote();
  if (action === "close-modal") closeModal();
  if (action === "edit-rules") openRulesEdit();
  if (action === "approve-member") {
    const id = Number(element.dataset.id);
    const applicant = data.pending.find(p => p.id === id);
    if (!applicant || !applicant.acceptedTerms) return showToast("The applicant must accept both sets of terms.", "error");
    data.members.push({ id: newId(data.members), name: applicant.name, role: "Member", status: "Active" });
    data.pending = data.pending.filter(p => p.id !== id);
    saveData(); render(); showToast("Membership approved in this preview.");
  }
  if (action === "cast-vote") {
    const vote = data.votes.find(v => v.id === Number(element.dataset.voteId || (data.votes.find(x => x.status === "Open") || {}).id));
    if (!vote) return;
    if (vote.votedHere) return showToast("A vote has already been recorded from this preview account.", "error");
    const index = Number(element.dataset.option || 0);
    vote.counts[index] = (vote.counts[index] || 0) + 1;
    vote.total++;
    vote.votedHere = true;
    if (vote.total >= vote.eligible) closeVoteRecord(vote);
    saveData(); render(); showToast("Your vote was recorded in this preview.");
  }
  if (action === "close-vote") {
    const vote = data.votes.find(v => v.id === Number(element.dataset.id));
    if (!vote || vote.status !== "Open") return;
    closeVoteRecord(vote); saveData(); render(); showToast(vote.status === "Passed" ? "The vote passed." : "The vote did not pass.");
  }
  if (action === "flag-record") {
    const item = data.contributions.find(row => row.id === Number(element.dataset.id));
    if (item) item.status = "Review requested";
    saveData(); render(); showToast("Correction request recorded for officer review.");
  }
  if (action === "loan-repayment") {
    const loan = data.loans.find(row => row.id === Number(element.dataset.id));
    if (!loan) return;
    openModal("Record a repayment", "Record a repayment made outside this workspace.", "repayment-form",
      '<input type="hidden" name="id" value="' + loan.id + '">' + field("Borrower", "member", "text", loan.member, "readonly") +
      field("Remaining balance", "balance", "text", money(loan.balance), "readonly") +
      field("Repayment amount (KES)", "amount", "number", "", 'min="1" max="' + loan.balance + '" required'), "Save repayment");
  }
  if (action === "record-payout") openPayout();
  if (action === "cycle-rules") { activeView = "rules"; render(); }
  if (action === "view-activity") { activeView = "merry"; render(); }
  if (action === "officer-vote") { activeView = "votes"; render(); openVote(); }
  if (action === "copy-join-link") {
    const link = window.location.href.split("#")[0] + "#join";
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => showToast("Group request link copied.")).catch(() => window.prompt("Copy the group request link", link));
    else window.prompt("Copy the group request link", link);
  }
}
function closeVoteRecord(vote) {
  const quorumMet = vote.eligible > 0 && (vote.total / vote.eligible * 100) >= Number(vote.quorum || 0);
  const approvalMet = vote.total > 0 && (vote.counts[0] / vote.total * 100) >= Number(vote.threshold || 0);
  vote.status = quorumMet && approvalMet ? "Passed" : "Did not pass";
  if (vote.status === "Passed" && vote.ruleChange && vote.proposedRules) data.rules = vote.proposedRules;
}
document.addEventListener("click", event => {
  const nav = event.target.closest("[data-view]");
  if (nav) {
    activeView = nav.dataset.view;
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("mobile-menu").setAttribute("aria-expanded", "false");
    render();
    return;
  }
  const actionElement = event.target.closest("[data-action]");
  if (actionElement) handleAction(actionElement.dataset.action, actionElement);
});
document.addEventListener("submit", submitForm);
document.getElementById("modal-layer").addEventListener("click", event => { if (event.target.id === "modal-layer") closeModal(); });
document.getElementById("mobile-menu").addEventListener("click", () => {
  const sidebar = document.getElementById("sidebar");
  const open = sidebar.classList.toggle("open");
  document.getElementById("mobile-menu").setAttribute("aria-expanded", String(open));
});
document.getElementById("notifications").addEventListener("click", () => showToast("You are up to date."));
document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });
document.getElementById("today-label").textContent = new Date().toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
render();
window.addEventListener("hashchange", () => { joinRequestSent = false; render(); });
