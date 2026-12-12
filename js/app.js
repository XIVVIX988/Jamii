const seed = window.JamiiSeed;
let data = window.JamiiAPI.load(seed);
let activeView = "overview";
let lastRenderedRouteName = "";
let joinRequestSent = false;
let authReturnQuery = "";
let authReturnRoute = "";
const authAdapter = window.JamiiAuth || null;
function hasVerifiedSession() { return Boolean(authAdapter && authAdapter.getSession && authAdapter.getSession()?.phoneVerified); }
let previewRole = "member";
let currentPreviewMemberId = 4;
let activeGroupAccountId = null;
let contributionSearch = "";
let contributionStatus = "all";
let heroSlideshowTimer = null;
let heroSlideIndex = 0;
let heroSlideshowPaused = false;
function dismissInitialSkeleton() {
  const skeleton = document.getElementById("app-loading");
  if (!skeleton || skeleton.dataset.dismissed === "true") return;
  skeleton.dataset.dismissed = "true";
  skeleton.setAttribute("aria-hidden", "true");
  skeleton.classList.add("is-loaded");
  window.setTimeout(() => skeleton.remove(), 180);
}
function setupLandingScrollReveal() {
  const targets = document.querySelectorAll("#landing-shell > section:not(.landing-hero), #landing-shell > footer");
  if (!targets.length || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-in-view");
    observer.unobserve(entry.target);
  }), { threshold: 0.08, rootMargin: "0px 0px -28px 0px" });
  targets.forEach(target => { target.classList.add("scroll-enter"); observer.observe(target); });
}
function currentGroup() { return data.groups.find(group => String(group.id) === String(data.selectedGroupId)) || data.groups[0]; }
function demoPreviewRole() { try { return sessionStorage.getItem("jamiiPreviewRole") || ""; } catch (_) { return ""; } }
function groupPreviewMembership(group) { return (group.previewMemberships || []).find(item => item.status === "Active") || (group.previewMemberships || [])[0] || null; }
function inviteAuthUrl(mode, token) { return "#" + mode + "?next=" + encodeURIComponent("#join/" + token); }
function inviteLink(invitation) { return window.location.href.split("#")[0] + "#join/" + encodeURIComponent(invitation.token); }
function extractInviteToken(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/#join\/([^\s/?#]+)/i) || raw.match(/([A-Za-z0-9_-]{32,128})$/);
  return match ? decodeURIComponent(match[1]) : "";
}
function newInviteToken() {
  if (!window.crypto || !window.crypto.getRandomValues) throw new Error("Secure token generation is not available in this browser.");
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}
function saveData() {
  const result = window.JamiiAPI.save(data);
  if (!result.ok) showToast(result.error, "error");
  return result.ok;
}
function esc(value) { return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function money(value) { return (data.settings.currency || "KES") + " " + (Math.round(Number(value || 0) * 100) / 100).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function shortDate(value) {
  if (!value) return "—";
  const date = new Date(value + "T12:00:00");
  return date.toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
}
function initials(name) { return String(name).split(/\s+/).map(part => part[0] || "").join("").slice(0, 2).toUpperCase(); }
function totalContributions() { return data.contributions.filter(item => item.status === "Confirmed").reduce((sum, item) => sum + Number(item.amount || 0), 0); }
function totalLoans() { return data.loans.filter(item => item.status === "Active").reduce((sum, item) => sum + window.JamiiAPI.loanBalance(item), 0); }

function currentCycleContributions() { return data.contributions.filter(item => item.cycleId === data.merryCycle.id && item.status === "Confirmed"); }
function currentCyclePaidMembers() {
  const amounts = new Map();
  currentCycleContributions().forEach(item => amounts.set(item.memberId, (amounts.get(item.memberId) || 0) + Number(item.amount || 0)));
  return Array.from(amounts.values()).filter(value => value >= Number(data.merryCycle.contributionAmount)).length;
}
function activeMembers() { return data.members.filter(item => item.status === "Active"); }
function groupTypeText(group) { return Array.isArray(group.categories) && group.categories.length ? group.categories.join(" · ") : (group.category || "Chama"); }
function confirmedCycleTotal() { return currentCycleContributions().reduce((sum, item) => sum + Number(item.amount || 0), 0); }
function upcomingPayout() { return data.payouts.filter(item => item.status === "Scheduled" && item.date >= new Date().toISOString().slice(0, 10)).sort((a, b) => a.date.localeCompare(b.date))[0]; }
function upcomingMeeting() { return data.meetings.filter(item => item.date >= new Date().toISOString().slice(0, 10)).sort((a, b) => a.date.localeCompare(b.date))[0]; }
function contributionTrend() {
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const key = date.toISOString().slice(0, 7);
    const total = data.contributions.filter(item => item.status === "Confirmed" && item.date.slice(0, 7) === key).reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return { key, label: date.toLocaleDateString("en-KE", { month: "short" }), total };
  });
}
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
  const name = label ? Array.from(label.childNodes).filter(node => node.nodeType === 3).map(node => node.textContent).join("").trim() : "Overview";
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
  const items = [];
  data.contributions.forEach(item => items.push({ date: item.date, icon: "↙", title: item.member + " · " + item.purpose, detail: item.status, amount: item.amount }));
  data.payouts.forEach(item => items.push({ date: item.date, icon: "↗", title: item.member + " · merry-go-round payout", detail: item.status, amount: item.amount }));
  data.loanApplications.forEach(item => items.push({ date: item.createdAt, icon: "⌁", title: item.member + " · loan application", detail: item.status, amount: item.amount }));
  data.loans.forEach(loan => loan.repayments.forEach(repayment => items.push({ date: repayment.date, icon: "✓", title: loan.member + " · loan repayment", detail: "Recorded", amount: repayment.amount })));
  data.meetings.forEach(meeting => items.push({ date: meeting.date, icon: "▤", title: meeting.title, detail: "Meeting record" }));
  items.sort((a, b) => b.date.localeCompare(a.date));
  const rows = items.slice(0, 5);
  if (!rows.length) return '<div class="empty-state"><div class="empty-icon">↻</div><h3>No group activity recorded</h3><p>Contributions, meetings, payouts, and loan activity will appear here.</p></div>';
  return '<div class="activity-list">' + rows.map(item => '<div class="activity-row"><div class="activity-icon">' + item.icon + '</div><div class="activity-copy"><strong>' + esc(item.title) + '</strong><small>' + shortDate(item.date) + ' · ' + esc(item.detail) + '</small></div>' + (item.amount != null ? '<span class="activity-amount">' + money(item.amount) + '</span>' : '') + '</div>').join("") + '</div>';
}
function overview() {
  const paid = currentCyclePaidMembers();
  const active = activeMembers();
  const payout = upcomingPayout();
  const meeting = upcomingMeeting();
  const vote = data.votes.find(item => item.status === "Open");
  const pendingApprovals = data.pending.length + data.loanApplications.filter(item => item.status === "Pending review").length;
  const dueTotal = Math.max(0, active.length * Number(data.merryCycle.contributionAmount) - confirmedCycleTotal());
  const trend = contributionTrend();
  const maxValue = Math.max(1000, ...trend.map(item => item.total));
  const points = trend.map((item, index) => ({ x: 52 + index * 104, y: 153 - Math.round(item.total / maxValue * 110) }));
  const linePath = points.map((point, index) => (index ? "L" : "M") + point.x + " " + point.y).join(" ");
  const areaPath = linePath + " L" + points[points.length - 1].x + " 158 L" + points[0].x + " 158 Z";
  const chart = '<svg class="chart" viewBox="0 0 620 190" role="img" aria-label="Confirmed contribution totals over the last six months"><line class="chart-grid" x1="38" y1="48" x2="610" y2="48"/><line class="chart-grid" x1="38" y1="103" x2="610" y2="103"/><line class="chart-grid" x1="38" y1="158" x2="610" y2="158"/><text class="chart-label" x="2" y="51">' + money(maxValue) + '</text><text class="chart-label" x="3" y="106">' + money(Math.round(maxValue / 2)) + '</text><text class="chart-label" x="20" y="161">0</text><path class="chart-fill" d="' + areaPath + '"/><path class="chart-line" d="' + linePath + '"/>' + points.map(point => '<circle class="chart-point" cx="' + point.x + '" cy="' + point.y + '" r="3"/>').join("") + trend.map((item, index) => '<text class="chart-label" text-anchor="middle" x="' + points[index].x + '" y="180">' + esc(item.label) + '</text>').join("") + '</svg>';
  const activity = activityRows();
  const voteCard = vote
    ? '<div class="vote-card"><div class="vote-topline"><span class="status-pill">Voting open</span><span class="vote-meta">Closes ' + shortDate(vote.closes) + '</span></div><p class="vote-question">' + esc(vote.question) + '</p><div class="vote-meta">' + vote.total + ' of ' + vote.eligibleMemberIds.length + ' members have voted · ' + (vote.anonymous ? "Anonymous" : "Named") + '</div><div class="vote-actions">' + vote.options.map((option, index) => '<button class="vote-option" data-action="cast-vote" data-option="' + index + '" data-vote-id="' + vote.id + '">' + esc(option) + '</button>').join("") + '</div></div>'
    : '<div class="empty-state"><div class="empty-icon">◉</div><h3>No open votes</h3><p>New group decisions will appear here.</p><button class="button button-secondary button-small" data-action="new-vote">Create a vote</button></div>';
  const cyclePercent = active.length ? Math.min(100, Math.round(paid / active.length * 100)) : 0;
  const payoutLabel = payout ? esc(payout.member) + " · " + shortDate(payout.date) : "Not scheduled";
  const meetingLabel = meeting ? esc(meeting.title) + " · " + shortDate(meeting.date) + " · " + esc(meeting.time) : "No upcoming meeting";
  return pageHeading(new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long" }), "Group overview", "A clear picture of " + esc(data.groups.find(group => group.id === data.selectedGroupId).name) + ".", '<button class="button button-primary" data-action="add-contribution"><span class="plus">+</span>Record contribution</button>') +
    '<div class="summary-grid"><article class="summary-card"><div class="summary-card-head"><span>Total contributions</span><span class="summary-icon">↙</span></div><div class="summary-value">' + money(totalContributions()) + '</div><p class="summary-foot">Confirmed records only</p></article><article class="summary-card"><div class="summary-card-head"><span>Active members</span><span class="summary-icon">♧</span></div><div class="summary-value">' + active.length + '</div><p class="summary-foot">' + data.members.length + ' total member records</p></article><article class="summary-card"><div class="summary-card-head"><span>Loans outstanding</span><span class="summary-icon">↗</span></div><div class="summary-value">' + money(totalLoans()) + '</div><p class="summary-foot">' + data.loans.filter(item => item.status === "Active").length + ' active loans</p></article><article class="summary-card"><div class="summary-card-head"><span>Upcoming payout</span><span class="summary-icon">◎</span></div><div class="summary-value" style="font-size:18px">' + (payout ? money(payout.amount) : "—") + '</div><p class="summary-foot">' + payoutLabel + '</p></article></div>' +
    '<div class="dashboard-grid"><div>' +
      panel("Contribution trend", trend.some(item => item.total > 0) ? '<div class="chart-wrap">' + chart + '</div><div class="chart-footer"><span class="chart-legend"></span>Confirmed contributions · KES' : '<div class="empty-state"><h3>No confirmed contributions yet</h3><p>Confirm contribution records to see the monthly trend.</p></div>', '<button class="text-link" data-view="merry">View contributions →</button>') +
      panel("Recent group activity", activity, '<button class="text-link" data-view="merry">View all →</button>') +
    '</div><div>' +
      panel("Merry-go-round progress", '<div class="cycle-card"><div class="cycle-date"><b>' + paid + '</b><small>of ' + active.length + '</small></div><div class="cycle-copy"><strong>' + esc(data.merryCycle.name) + '</strong><small>' + money(data.merryCycle.contributionAmount) + ' per member · ' + money(dueTotal) + ' outstanding this cycle</small><div class="progress-track"><span style="width:' + cyclePercent + '%"></span></div><div class="progress-caption"><span>' + paid + ' members fully paid</span><span>' + cyclePercent + '%</span></div></div></div>') +
      panel("Pending approvals", '<div class="metric-box"><small>Join requests and loan applications</small><strong>' + pendingApprovals + '</strong></div><div style="margin-top:12px"><button class="button button-secondary button-small" data-view="members">Review group requests</button></div>') +
      panel("Next meeting", '<p class="subhead">' + meetingLabel + '</p><div style="margin-top:12px"><button class="button button-secondary button-small" data-view="meetings">Open meeting records</button></div>') +
      panel("Pending vote", voteCard, '<button class="text-link" data-view="votes">All votes →</button>') +
    '</div></div>';
}
function recordTable(rows, type) {
  if (!rows.length) return '<div class="empty-state"><div class="empty-icon">' + (type === "loans" ? "↗" : "↙") + '</div><h3>No records yet</h3><p>Records added by your group will appear here.</p></div>';
  if (type === "loans") {
    const body = rows.map(loan => {
      const repaid = Math.round((loan.totalDue - window.JamiiAPI.loanBalance(loan)) * 100) / 100;
      const rate = (Number(loan.rateBps || 0) / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 }) + "%";
      const history = '<details class="loan-details"><summary>Schedule and repayments (' + loan.schedule.length + ' installments · ' + loan.repayments.length + ' repayments)</summary><div class="activity-list">' + loan.schedule.map(item => '<div class="activity-row"><div class="activity-copy"><strong>Due ' + shortDate(item.due) + '</strong></div><span class="activity-amount">' + money(item.amount) + '</span></div>').join("") + (loan.repayments.length ? loan.repayments.map(item => '<div class="activity-row"><div class="activity-copy"><strong>Repayment recorded</strong><small>' + shortDate(item.date) + (item.reference ? " · " + esc(item.reference) : "") + '</small></div><span class="activity-amount">−' + money(item.amount) + '</span></div>').join("") : '<p class="field-hint">No repayments recorded yet.</p>') + '</div></details>';
      return '<tr><td><div class="member-cell"><span class="mini-avatar">' + initials(loan.member) + '</span>' + esc(loan.member) + '</div></td><td>' + money(loan.principal) + '</td><td>' + rate + '</td><td>' + money(loan.totalDue) + '</td><td>' + money(repaid) + '</td><td>' + money(window.JamiiAPI.loanBalance(loan)) + '</td><td>' + shortDate(loan.due) + '</td><td><span class="status-dot ' + (loan.status === "Completed" ? "" : "") + '">' + esc(loan.status) + '</span></td><td>' + (loan.status === "Active" ? '<button class="text-link" data-action="loan-repayment" data-id="' + loan.id + '">Record repayment</button>' : "") + '</td></tr><tr class="loan-detail-row"><td colspan="9">' + history + '</td></tr>';
    }).join("");
    return '<div class="table-wrap"><table class="data-table loan-table"><thead><tr><th>BORROWER</th><th>PRINCIPAL</th><th>RATE</th><th>TOTAL DUE</th><th>REPAID</th><th>BALANCE</th><th>NEXT DUE</th><th>STATUS</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }
  const body = rows.map(item => '<tr><td><div class="member-cell"><span class="mini-avatar">' + initials(item.member) + '</span>' + esc(item.member) + '</div></td><td>' + shortDate(item.date) + '</td><td>' + esc(item.purpose) + '</td><td>' + money(item.amount) + '</td><td><span class="status-dot ' + (item.status !== "Confirmed" ? "overdue" : "") + '">' + esc(item.status) + '</span></td><td><button class="text-link" data-action="flag-record" data-id="' + item.id + '">Request correction</button></td></tr>').join("");
  return '<div class="table-wrap"><table class="data-table"><thead><tr><th>MEMBER</th><th>DATE</th><th>TYPE</th><th>AMOUNT</th><th>STATUS</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div>';
}
function payoutsPanel() {
  const rows = data.payouts || [];
  return panel("Payout schedule and history", rows.length ? '<div class="activity-list">' + rows.slice().sort((a, b) => b.date.localeCompare(a.date)).map(p => '<div class="activity-row"><span class="activity-icon">↗</span><div class="activity-copy"><strong>' + esc(p.member) + ' · ' + money(p.amount) + '</strong><small>' + shortDate(p.date) + ' · Merry-go-round payout · ' + esc(p.status) + '</small></div>' + (p.status === "Scheduled" ? '<button class="text-link" data-action="confirm-payout" data-id="' + p.id + '">Mark paid</button>' : '') + '</div>').join("") + '</div>' : '<div class="empty-state"><div class="empty-icon">↗</div><h3>No payout records</h3><p>Schedule the agreed rotation. Mark a payout paid only after the group confirms it happened outside jamii.</p></div>', '<button class="text-link" data-action="record-payout">Schedule payout +</button>');
}
function contributionRows() {
  return data.contributions.filter(item => {
    const matchesText = !contributionSearch || (item.member + " " + item.purpose).toLowerCase().includes(contributionSearch.toLowerCase());
    const matchesStatus = contributionStatus === "all" || item.status === contributionStatus;
    return matchesText && matchesStatus;
  }).sort((a, b) => b.date.localeCompare(a.date));
}
function correctionPanel() {
  const rows = data.contributionCorrections;
  if (!rows.length) return "";
  return '<div class="page-section">' + panel("Contribution correction requests", rows.map(request => {
    const record = data.contributions.find(item => item.id === request.contributionId);
    const requester = data.members.find(item => item.id === request.requesterId);
    return '<div class="member-update"><span class="update-icon">!</span><span><strong>' + esc(record ? record.member + " · " + money(record.amount) : "Contribution record") + '</strong><small>' + esc(request.reason) + ' · ' + esc(requester ? requester.name : "Member") + ' · ' + esc(request.status) + '</small></span>' + (request.status === "Pending" && hasRole(["Chairperson", "Treasurer"]) ? '<span><button class="text-link" data-action="resolve-correction" data-decision="Accepted" data-id="' + request.id + '">Resolve</button><button class="text-link" data-action="resolve-correction" data-decision="Declined" data-id="' + request.id + '">Decline</button></span>' : '') + '</div>';
  }).join("")) + '</div>';
}
function merryPage() {
  const cycle = data.merryCycle;
  const active = activeMembers();
  const paid = currentCyclePaidMembers();
  const amount = Number(cycle.contributionAmount);
  const contributionOutstanding = Math.max(0, active.length * amount - confirmedCycleTotal());
  const payout = upcomingPayout();
  const firstDate = payout ? payout.date : new Date().toISOString().slice(0, 10);
  const rotation = cycle.positions.map((memberId, index) => {
    const member = data.members.find(row => row.id === memberId);
    const date = new Date(firstDate + "T12:00:00");
    date.setMonth(date.getMonth() + index);
    const scheduled = data.payouts.find(row => row.cycleId === cycle.id && row.position === index && row.status !== "Cancelled");
    return '<div class="activity-row"><span class="mini-avatar">' + (index + 1) + '</span><div class="activity-copy"><strong>' + esc(member ? member.name : "Former member") + '</strong><small>' + (scheduled ? shortDate(scheduled.date) + " · " + esc(scheduled.status) : "Target · " + shortDate(date.toISOString().slice(0, 10))) + '</small></div>' + (index === cycle.nextPosition ? '<span class="status-pill">Next</span>' : scheduled ? '<span class="status-pill">' + esc(scheduled.status) + '</span>' : '') + '</div>';
  }).join("");
  const rows = contributionRows();
  const contributionFilters = '<div class="contribution-filters"><label class="field search-field"><span class="search-brand-mark" aria-hidden="true">j</span><span class="sr-only">Search contributions</span><input type="text" id="contribution-search" placeholder="Search member or type" value="' + esc(contributionSearch) + '"></label><label class="field"><span class="sr-only">Filter contributions by status</span><select id="contribution-status"><option value="all" ' + (contributionStatus === "all" ? "selected" : "") + '>All statuses</option><option ' + (contributionStatus === "Confirmed" ? "selected" : "") + '>Confirmed</option><option ' + (contributionStatus === "Review requested" ? "selected" : "") + '>Review requested</option></select></label></div>';
  return pageHeading("Group activity", "Merry-go-round", "Contribution schedules, rotation, and payout records for " + esc(cycle.name) + ".", '<button class="button button-primary" data-action="add-contribution"><span class="plus">+</span>Record contribution</button>') +
    '<div class="metrics-row"><div class="metric-box"><small>Contribution per member</small><strong>' + money(amount) + '</strong></div><div class="metric-box"><small>Cycle contribution received</small><strong>' + money(confirmedCycleTotal()) + '</strong></div><div class="metric-box"><small>Still outstanding</small><strong>' + money(contributionOutstanding) + '</strong></div></div>' +
    '<div class="split-panels"><div>' + panel("Cycle progress", '<div class="cycle-card"><div class="cycle-date"><b>' + paid + '</b><small>of ' + active.length + '</small></div><div class="cycle-copy"><strong>' + esc(cycle.name) + '</strong><small>' + money(amount) + ' expected from each active member</small><div class="progress-track"><span style="width:' + (active.length ? Math.min(100, paid / active.length * 100) : 0) + '%"></span></div><div class="progress-caption"><span>' + paid + ' members fully paid</span><span>' + (active.length ? Math.round(paid / active.length * 100) : 0) + '%</span></div></div></div><div style="margin-top:15px"><button class="button button-secondary button-small" data-action="record-payout">Schedule next payout</button></div>') + '</div><div>' + panel("Payout rotation", rotation || '<div class="empty-state"><h3>No rotation positions</h3><p>Add active members to set an agreed payout order.</p></div>') + '</div></div>' +
    '<div class="page-section">' + payoutsPanel() + '</div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Contribution history <span class="count">' + rows.length + '</span></span>', contributionFilters + (rows.length ? recordTable(rows, "contributions") : '<div class="empty-state"><h3>No matching contributions</h3><p>Try changing the search or status filter.</p></div>'), '<button class="text-link" data-action="add-contribution">Add record +</button>') + '</div>' + correctionPanel();
}
function loanApplicationsPanel() {
  const rows = data.loanApplications;
  if (!rows.length) return '<div class="empty-state"><h3>No loan applications</h3><p>New applications will appear here for official review.</p></div>';
  return '<div class="activity-list">' + rows.map(application => '<article class="loan-application"><div class="activity-row"><div class="activity-copy"><strong>' + esc(application.member) + ' · ' + money(application.amount) + '</strong><small>' + esc(application.status) + ' · Submitted ' + shortDate(application.createdAt) + (application.requestedDate ? ' · Preferred repayment ' + shortDate(application.requestedDate) : '') + '</small></div>' + (application.status === "Pending review" ? '<button class="button button-primary button-small" data-action="approve-loan" data-id="' + application.id + '">Review</button>' : '') + '</div><p>' + esc(application.reason) + '</p>' + (application.status === "Pending review" ? '<button class="text-link" data-action="reject-loan" data-id="' + application.id + '">Reject application</button>' : '') + '</article>').join("") + '</div>';
}
function loansPage() {
  const activeLoans = data.loans.filter(loan => loan.status === "Active");
  const completedLoans = data.loans.filter(loan => loan.status === "Completed");
  const pending = data.loanApplications.filter(item => item.status === "Pending review").length;
  const repaidTotal = data.loans.reduce((sum, loan) => sum + loan.repayments.reduce((subtotal, repayment) => subtotal + Number(repayment.amount), 0), 0);
  return pageHeading("Group activity", "Loans", "Separate applications, approved loan terms, and repayment history.", '<button class="button button-primary" data-action="request-loan"><span class="plus">+</span>New loan application</button>') +
    '<div class="metrics-row"><div class="metric-box"><small>Outstanding balance</small><strong>' + money(totalLoans()) + '</strong></div><div class="metric-box"><small>Active loans</small><strong>' + activeLoans.length + '</strong></div><div class="metric-box"><small>Pending applications</small><strong>' + pending + '</strong></div></div>' +
    '<div class="rules-note">Interest uses a flat rate agreed by the group and stored with total repayment terms. Balances are derived from individual repayment records. jamii does not transfer funds.</div>' +
    '<div class="page-section">' + panel("Loan applications", loanApplicationsPanel()) + '</div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Active loans <span class="count">' + activeLoans.length + '</span></span>', recordTable(activeLoans, "loans")) + '</div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Completed loans <span class="count">' + completedLoans.length + '</span></span>', recordTable(completedLoans, "loans")) + '</div>' +
    '<div class="page-section">' + panel("Repayment summary", '<p class="subhead">' + money(repaidTotal) + ' recorded across ' + data.loans.reduce((sum, loan) => sum + loan.repayments.length, 0) + ' individual repayments. Open each loan schedule above for its payment history.</p>') + '</div>';
}
function meetingsPage() {
  const meetings = data.meetings.slice().sort((a, b) => b.date.localeCompare(a.date));
  const meetingRows = meetings.map(meeting => {
    const attendees = meeting.attendees || [];
    const actionItems = meeting.actionItems || [];
    const attendeeNames = attendees.map(id => data.members.find(member => member.id === Number(id))).filter(Boolean).map(member => member.name);
    const actions = actionItems.map(item => '<div class="activity-row"><div class="activity-copy"><strong>' + esc(item.description) + '</strong><small>' + (item.assignedTo ? 'Assigned to ' + esc((data.members.find(member => member.id === Number(item.assignedTo)) || {}).name || 'member') : 'Unassigned') + (item.dueOn ? ' · Due ' + shortDate(item.dueOn) : '') + '</small></div><span class="status-pill ' + (item.status === "Done" ? "" : "pending") + '">' + esc(item.status || "Open") + '</span></div>').join("");
    return '<article class="meeting-card"><span class="meeting-date">' + shortDate(meeting.date) + ' · ' + esc(meeting.time) + '</span><h3>' + esc(meeting.title) + '</h3><p>' + esc(meeting.notes) + '</p>' + (meeting.decisions ? '<p class="meeting-detail"><strong>Decisions:</strong> ' + esc(meeting.decisions) + '</p>' : '') + (actions ? '<div class="meeting-actions"><strong>Action items</strong>' + actions + '</div>' : meeting.actions ? '<p class="meeting-detail"><strong>Actions:</strong> ' + esc(meeting.actions) + '</p>' : '') + '<div class="meeting-footer"><span>◷ ' + esc(meeting.place) + '</span><span>' + attendees.length + ' attended' + (attendeeNames.length ? ' · ' + esc(attendeeNames.join(", ")) : '') + '</span></div></article>';
  }).join("");
  const next = upcomingMeeting();
  const nextPanel = next ? '<div class="cycle-card"><div class="cycle-date"><b>' + new Date(next.date + "T12:00:00").getDate() + '</b><small>' + esc(new Date(next.date + "T12:00:00").toLocaleDateString("en-KE", { month: "short" })) + '</small></div><div class="cycle-copy"><strong>' + esc(next.title) + '</strong><small>' + shortDate(next.date) + ' · ' + esc(next.time) + ' · ' + esc(next.place) + '</small></div></div>' : '<div class="empty-state"><h3>No upcoming meeting</h3><p>Schedule the next meeting when the group agrees a date.</p></div>';
  return pageHeading("Group records", "Meetings and minutes", "Schedules, attendance, minutes, decisions, and action items.", '<button class="button button-primary" data-action="new-meeting"><span class="plus">+</span>Schedule a meeting</button>') +
    '<div class="split-panels"><div>' + panel("Meeting history", meetingRows || '<div class="empty-state"><h3>No meeting records yet</h3><p>Record attendance, minutes, decisions, and actions after a meeting.</p></div>') + '</div><div>' + panel("Next group meeting", nextPanel) + panel("Meeting records include", '<div class="activity-list"><div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Attendance</strong><small>Names of attending members</small></div></div><div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Minutes and decisions</strong><small>Stored with the meeting details</small></div></div><div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Follow-up actions</strong><small>Owner, due date, and status</small></div></div></div>') + '</div></div>';
}
function votesPage() {
  const today = new Date().toISOString().slice(0, 10);
  const html = data.votes.length ? data.votes.slice().sort((a, b) => b.closes.localeCompare(a.closes)).map(vote => {
    const eligible = vote.eligibleMemberIds.length;
    const voted = Number(vote.legacyTotal || 0) + vote.participants.length;
    const counts = vote.counts || [];
    const canVote = vote.status === "Open" && vote.closes >= today && vote.eligibleMemberIds.includes(currentPreviewMemberId) && !vote.participants.includes(currentPreviewMemberId);
    let controls = "";
    if (vote.status === "Open") {
      controls = '<div class="vote-actions">' + vote.options.map((option, index) => '<button class="vote-option" ' + (canVote ? "" : "disabled") + ' data-action="cast-vote" data-option="' + index + '" data-vote-id="' + vote.id + '">' + esc(option) + '</button>').join("") + '</div>' + (!canVote ? '<p class="field-hint">' + (vote.closes < today ? 'This vote is being closed.' : !vote.eligibleMemberIds.includes(currentPreviewMemberId) ? 'This demo account is not eligible for this vote.' : vote.participants.includes(currentPreviewMemberId) ? 'You have already voted from this demo account.' : 'Choose an option to record your vote.') + '</p>' : '') + (previewRole === "official" ? '<button class="text-link" data-action="close-vote" data-id="' + vote.id + '" ' + (vote.closes > today ? 'disabled title="Available after the deadline"' : '') + '>Close vote and record outcome</button>' : '');
    } else {
      controls = '<div class="vote-results">' + vote.options.map((option, index) => {
        const percent = voted ? Math.round((counts[index] || 0) / voted * 100) : 0;
        return '<div class="result-row"><span>' + esc(option) + '</span><div class="result-bar"><span style="width:' + percent + '%"></span></div><b>' + percent + '%</b></div>';
      }).join("") + '</div>';
    }
    return '<article class="vote-full"><div class="vote-topline"><span class="status-pill ' + (vote.status === "Open" || vote.status === "Passed" ? "" : "pending") + '">' + esc(vote.status) + '</span><span class="vote-meta">' + (vote.anonymous ? "Anonymous vote" : "Named vote") + ' · Closes ' + shortDate(vote.closes) + '</span></div><p class="vote-question">' + esc(vote.question) + '</p>' + (vote.description ? '<p class="vote-meta">' + esc(vote.description) + '</p>' : '') + '<div class="vote-meta">' + voted + ' of ' + eligible + ' eligible members participated · Quorum ' + Number(vote.quorum || 0) + '% · Approval ' + Number(vote.threshold || 0) + '%</div>' + controls + '</article>';
  }).join("") : '<div class="empty-state"><div class="empty-icon">◉</div><h3>No votes recorded</h3><p>Start a vote for a group decision or a proposed rule change.</p><button class="button button-primary button-small" data-action="new-vote">Create a vote</button></div>';
  return pageHeading("Group decisions", "Votes", "Review the proposal, who can vote, the deadline, and participation progress.", '<button class="button button-primary" data-action="new-vote"><span class="plus">+</span>Create a vote</button>') + '<div class="vote-list">' + html + '</div>';
}
function membersPage() {
  const group = currentGroup();
  const invites = group.invitations || [];
  const canViewApplicants = hasRole(["Chairperson"]) || (hasRole(["Secretary"]) && data.settings.secretaryCanCreateInvites === true);
  const canManageInvites = hasRole(["Chairperson"]) || (hasRole(["Secretary"]) && data.settings.secretaryCanCreateInvites === true);
  const invitationRows = !canManageInvites ? '<div class="empty-state"><h3>Invitation links are private</h3><p>The Chairperson and an authorized Secretary manage invitation credentials.</p></div>' : invites.length ? invites.map(inv => {
    const status = window.JamiiAPI.invitationStatus(inv);
    const url = inviteLink(inv);
    return '<article class="invite-row"><div class="invite-copy"><strong>' + esc(status) + ' invitation · ' + Number(inv.useCount || 0) + '/' + Number(inv.maxUses || 0) + ' requests</strong><small>' + (inv.expiresAt ? 'Expires ' + shortDate(inv.expiresAt) : 'No expiry') + ' · Created ' + shortDate(inv.createdAt.slice(0,10)) + '</small><code>' + esc(url) + '</code><small>' + (inv.activity || []).slice(0,3).map(a => esc(a.type) + ' ' + shortDate(a.at.slice(0,10))).join(' · ') + '</small></div><div class="invite-actions">' + (status === 'Active' ? '<button class="button button-secondary button-small" data-action="copy-invitation" data-id="' + inv.id + '">Copy</button><button class="button button-secondary button-small" data-action="share-invitation" data-id="' + inv.id + '">Share</button><button class="button button-secondary button-small" data-action="replace-invitation" data-id="' + inv.id + '">Replace</button><button class="text-link" data-action="revoke-invitation" data-id="' + inv.id + '">Revoke</button>' : '') + '</div></article>';
  }).join("") : '<div class="empty-state"><h3>No invitation links yet</h3><p>Create a link with a use limit and optional expiry. Requests still need chairperson approval.</p></div>';
  const pending = !canViewApplicants ? '<div class="empty-state"><h3>Pending requests are private</h3><p>Applicant names and verified contact details are visible only to the chairperson and a secretary explicitly allowed to manage invitations.</p></div>' : data.pending.length ? data.pending.map(p => '<div class="member-card"><span class="mini-avatar">?</span><div class="member-info"><strong>' + esc(p.name) + '</strong><small>' + esc(p.phone) + ' · ' + esc(p.requested || 'Date not provided') + ' · ' + esc(p.invitationSource || 'Invitation link') + ' · Website terms and group rules accepted</small></div>' + (hasRole(["Chairperson"]) ? '<span class="invite-actions"><button class="button button-primary button-small" data-action="approve-member" data-id="' + p.id + '">Approve</button><button class="text-link" data-action="reject-member" data-id="' + p.id + '">Reject</button></span>' : '<span class="status-pill pending">Pending chairperson</span>') + '</div>').join("") : '<div class="empty-state"><div class="empty-icon">♧</div><h3>No pending requests</h3><p>New requests from this group invitation will appear here for review.</p></div>';
  return pageHeading("Group administration", "Members", "Manage requests, invitation links, and official roles for " + esc(group.name) + ".", canManageInvites ? '<button class="button button-primary" data-action="new-invitation"><span class="plus">+</span>Create invitation</button>' : '') +
    '<div class="rules-note">Requests require a verified Jamii account, acceptance of website terms, and acceptance of this group’s rules. Only the chairperson makes the final approval decision.</div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Join requests ' + (canViewApplicants ? '<span class="count">' + data.pending.length + '</span>' : '') + '</span>', pending) + '</div>' +
    '<div class="page-section">' + panel('Invitation links', invitationRows, canManageInvites ? '<button class="text-link" data-action="new-invitation">Create link +</button>' : '') + '</div>' +
    '<div class="split-panels"><div>' + panel("Group officials", '<div class="activity-list">' + data.members.filter(m => m.role !== "Member").map(m => '<div class="activity-row"><span class="mini-avatar">' + initials(m.name) + '</span><div class="activity-copy"><strong>' + esc(m.role) + '</strong><small>' + esc(m.name) + '</small></div><span class="status-pill">Official</span></div>').join("") + '</div><p class="field-hint" style="margin-top:12px">Select a member below to propose a role change for a group vote.</p>') + '</div><div>' + panel("Membership history", (group.membershipHistory || []).length ? '<div class="activity-list">' + group.membershipHistory.slice(0,8).map(item => '<div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>' + esc(item.name) + ' · ' + esc(item.status) + '</strong><small>' + shortDate((item.at || '').slice(0,10)) + ' · ' + esc(item.source || 'Group record') + '</small></div></div>').join('') + '</div>' : '<p class="subhead">Approved or rejected requests will be listed here.</p>') + '</div></div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Group members <span class="count">' + activeMembers().length + '</span></span>', '<div class="member-grid">' + activeMembers().map(m => '<div class="member-card"><span class="mini-avatar">' + initials(m.name) + '</span><div class="member-info"><strong>' + esc(m.name) + '</strong><small>' + esc(m.role) + '</small></div>' + (previewRole === "official" && hasRole(["Chairperson"]) ? '<button class="member-menu" type="button" data-action="member-options" data-id="' + m.id + '" aria-label="Propose a role change for ' + esc(m.name) + '">···</button>' : '') + '</div>').join("") + '</div>') + '</div>';
}
function rulesPage() {
  return pageHeading("Group administration", "Group rules", "The current rules are available to every member.", '<button class="button button-primary" data-action="edit-rules"><span class="plus">+</span>Propose a rule change</button>') +
    '<div class="rules-note">Applicants must accept these rules before the chairperson can approve their membership. Changes are recorded and require a group vote.</div>' +
    '<div class="rules-grid">' + ["Contributions", "Merry-go-round", "Loans", "Membership"].map(category => '<section>' + panel(category, data.rules.filter(rule => rule.category === category).map(rule => '<article class="rule-card"><h3>' + esc(rule.title) + '</h3><p>' + esc(rule.text) + '</p></article>').join("") || '<p class="subhead">No rules in this category yet.</p>') + '</section>').join("") + '</div>' +
    '<div class="page-section split-panels">' + panel("Group settings", '<div class="activity-list"><div class="activity-row"><span class="activity-icon">▣</span><div class="activity-copy"><strong>Language</strong><small>English</small></div></div><div class="activity-row"><span class="activity-icon">K</span><div class="activity-copy"><strong>Currency</strong><small>' + esc(data.settings.currency || "KES") + '</small></div></div><div class="activity-row"><span class="activity-icon">◉</span><div class="activity-copy"><strong>Contribution visibility</strong><small>' + esc(data.settings.contributionVisibility) + '</small></div></div><div class="activity-row"><span class="activity-icon">☷</span><div class="activity-copy"><strong>Loan approval</strong><small>' + esc(data.settings.loanApproval) + '</small></div></div></div>') + panel("Rule history", '<div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Current rules adopted</strong><small>Version history is prepared for votes.</small></div></div><p class="subhead" style="margin:10px 0 0">Published rule text is available to members and applicants in this preview.</p>') + '</div>';
}
function settingsPage() {
  const group = currentGroup();
  const countries = [{value:"Kenya",label:"Kenya · KES"},{value:"Uganda",label:"Uganda · UGX"},{value:"Tanzania",label:"Tanzania · TZS"},{value:"Rwanda",label:"Rwanda · RWF"}];
  const currencies = [{value:"KES",label:"KES · Kenyan shillings"},{value:"UGX",label:"UGX · Ugandan shillings"},{value:"TZS",label:"TZS · Tanzanian shillings"},{value:"RWF",label:"RWF · Rwandan francs"}];
  return pageHeading("Group administration", "Group settings", "Set contribution visibility and decision thresholds for this preview group.") +
    '<form id="settings-form" class="settings-form"><section class="panel"><div class="panel-head"><div><h2>Group information</h2><p>Preview group identity and locale</p></div></div><div class="panel-content"><div class="form-row">' + field("Group name", "groupName", "text", group.name, 'required minlength="2" maxlength="100"') + selectField("Country", "country", countries, group.country) + selectField("Currency", "currency", currencies, data.settings.currency) + '</div><p class="field-hint">English is the only interface language in this build.</p></div></section>' +
    '<section class="panel"><div class="panel-head"><div><h2>Financial visibility</h2><p>Control which contribution details members can see</p></div></div><div class="panel-content">' + selectField("Contribution visibility", "contributionVisibility", [{value:"Members and group officials",label:"All active members and group officials"},{value:"Self and designated group officials",label:"Each member and designated group officials"}], data.settings.contributionVisibility) + '</div></section>' +
    '<section class="panel"><div class="panel-head"><div><h2>Voting rules</h2><p>Thresholds apply to newly created group decisions</p></div></div><div class="panel-content"><div class="form-row">' + field("Quorum (%)", "quorum", "number", data.settings.quorum, 'min="1" max="100" required') + field("Approval threshold (%)", "approvalThreshold", "number", data.settings.approvalThreshold, 'min="1" max="100" required') + '</div>' + selectField("Loan approval", "loanApproval", [{value:"Official decision",label:"Designated group officials"},{value:"Group vote",label:"Group vote"}], data.settings.loanApproval) + '</div></section>' +
    '<section class="panel"><div class="panel-head"><div><h2>Invitation permissions</h2><p>The Chairperson keeps final approval authority.</p></div></div><div class="panel-content"><label class="check-row"><input type="checkbox" name="secretaryCanCreateInvites" value="yes" ' + (data.settings.secretaryCanCreateInvites === true ? 'checked' : '') + '><span>Allow the Secretary to create and manage invitation links and view pending applicant details.</span></label></div></section>' +
    '<div class="settings-submit"><span class="field-hint">Changes are saved in this browser’s preview only.</span><button class="button button-primary" type="submit">Save settings</button></div></form>';
}
function stopHeroSlideshow() {
  if (heroSlideshowTimer) window.clearInterval(heroSlideshowTimer);
  heroSlideshowTimer = null;
}
function advanceHeroSlide() {
  const slides = document.querySelectorAll("#landing-slideshow .hero-slide");
  if (slides.length < 2) return;
  slides[heroSlideIndex].classList.remove("is-active");
  slides[heroSlideIndex].setAttribute("aria-hidden", "true");
  heroSlideIndex = (heroSlideIndex + 1) % slides.length;
  slides[heroSlideIndex].classList.add("is-active");
  slides[heroSlideIndex].setAttribute("aria-hidden", "false");
}
function startHeroSlideshow() {
  stopHeroSlideshow();
  const root = document.getElementById("landing-slideshow");
  if (!root) return;
  const slides = root.querySelectorAll(".hero-slide");
  const toggle = root.querySelector(".slideshow-toggle");
  heroSlideIndex = 0;
  heroSlideshowPaused = false;
  slides.forEach((slide, index) => {
    slide.classList.toggle("is-active", index === 0);
    slide.setAttribute("aria-hidden", String(index !== 0));
  });
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (toggle) toggle.hidden = true;
    return;
  }
  if (toggle) { toggle.hidden = false; toggle.classList.remove("is-paused"); toggle.setAttribute("aria-pressed", "false"); toggle.setAttribute("aria-label", "Pause photo slideshow"); }
  if (slides.length > 1) heroSlideshowTimer = window.setInterval(advanceHeroSlide, 6500);
}
function toggleHeroSlideshow(button) {
  if (!button) return;
  heroSlideshowPaused = !heroSlideshowPaused;
  if (heroSlideshowPaused) stopHeroSlideshow();
  else heroSlideshowTimer = window.setInterval(advanceHeroSlide, 6500);
  button.classList.toggle("is-paused", heroSlideshowPaused);
  button.setAttribute("aria-pressed", String(heroSlideshowPaused));
  button.setAttribute("aria-label", heroSlideshowPaused ? "Play photo slideshow" : "Pause photo slideshow");
}
function render() {
  stopHeroSlideshow();
  const route = window.location.hash || "#home";
  const routeName = route.split("?")[0];
  const routeChanged = routeName !== lastRenderedRouteName;
  lastRenderedRouteName = routeName;
  if (["#signin", "#register", "#verify-phone", "#recover"].includes(routeName)) { try { sessionStorage.removeItem("jamiiPreviewRole"); } catch (_) {} }
  authReturnRoute = new URLSearchParams(route.split("?")[1] || "").get("next") || "";
  authReturnQuery = authReturnRoute ? "?next=" + encodeURIComponent(authReturnRoute) : "";
  window.JamiiAuthReturnRoute = authReturnRoute;
  const skipLink = document.querySelector(".skip-link");
  skipLink.href = routeName === "#home" || routeName === "#signin" || routeName === "#register" || routeName === "#verify-phone" || routeName === "#recover" ? "#landing-shell" : route.startsWith("#join") ? "#join-shell" : routeName === "#groups" || routeName === "#create-group" || routeName === "#report" || routeName === "#appeal" || routeName === "#jamii-admin" || routeName === "#terms" ? "#groups-shell" : "#main";
  const isSupport = routeName === "#report" || routeName === "#appeal" || routeName === "#jamii-admin" || routeName === "#terms";
  const isGroups = routeName === "#groups" || routeName === "#create-group" || isSupport;
  const isJoinRequest = route === "#join" || route.startsWith("#join/");
  const isLanding = routeName === "#home";
  const isSignin = routeName === "#signin" || routeName === "#register" || routeName === "#verify-phone" || routeName === "#recover";
  const isMemberInvitations = routeName === "#member-invitations";
  const isMember = route === "#member" || route === "#member-rules" || isMemberInvitations;
  const isMemberRules = route === "#member-rules";
  const isWorkspace = route === "#workspace";
  document.querySelector(".app-shell").hidden = !(isMember || isWorkspace);
  document.getElementById("landing-shell").hidden = !(isLanding || isSignin);
  document.getElementById("landing-shell").tabIndex = -1;
  document.getElementById("join-shell").hidden = !isJoinRequest;
  document.getElementById("join-shell").tabIndex = -1;
  document.getElementById("groups-shell").hidden = !isGroups;
  document.getElementById("groups-shell").tabIndex = -1;
  if (isLanding || isSignin) {
    renderLanding(isSignin, routeName === "#register", routeName === "#verify-phone", routeName === "#recover");
    dismissInitialSkeleton();
    return;
  }
  if (isJoinRequest) {
    renderJoinPage(route.includes("/") ? decodeURIComponent(route.slice(route.indexOf("/") + 1)) : "");
    dismissInitialSkeleton();
    return;
  }
  if (isGroups) {
    if (isSupport) renderSupportPage(routeName);
    else renderGroupsPage(routeName === "#create-group");
    dismissInitialSkeleton();
    return;
  }
  const demoRole = demoPreviewRole();
  if ((isMember || isWorkspace) && !hasVerifiedSession() && !((isMember && demoRole === "member") || (isWorkspace && demoRole === "official"))) { window.location.hash = "#signin"; return; }
  if (isMember) { previewRole = "member"; currentPreviewMemberId = 4; activeGroupAccountId = currentPreviewMemberId; if (routeChanged) activeView = isMemberRules ? "rules" : isMemberInvitations ? "invitations" : "member-dashboard"; }
  if (isWorkspace) {
    previewRole = "official";
    if (routeChanged) activeView = "overview";
    currentPreviewMemberId = (data.members.find(member => member.role === "Chairperson") || data.members[0]).id;
    activeGroupAccountId = currentPreviewMemberId;
  }
  const today = new Date().toISOString().slice(0, 10);
  let expiredVote = false;
  data.votes.filter(vote => vote.status === "Open" && vote.closes < today).forEach(vote => {
    if (window.JamiiAPI.closeVote(data, vote).ok) expiredVote = true;
  });
  if (expiredVote) saveData();
  document.querySelector(".app-shell").classList.toggle("member-mode", previewRole === "member");
  document.getElementById("official-navigation").hidden = previewRole === "member";
  const memberNav = document.getElementById("member-navigation");
  memberNav.hidden = previewRole !== "member";
  memberNav.innerHTML = previewRole === "member" ? memberNavigationMarkup() : "";
  const accountMember = data.members.find(member => member.id === currentPreviewMemberId);
  const group = data.groups.find(item => item.id === data.selectedGroupId) || data.groups[0];
  document.getElementById("group-name").textContent = group.name;
  document.getElementById("group-meta").textContent = activeMembers().length + " members · " + group.currency + " · preview";
  document.getElementById("group-avatar").textContent = initials(group.name);
  document.getElementById("group-breadcrumb").textContent = group.name;
  document.querySelector(".group-preview-tag").textContent = "⌄";
  document.querySelector(".sidebar .profile-name strong").textContent = accountMember ? accountMember.name : "Preview member";
  document.querySelector(".sidebar .profile-name small").textContent = previewRole === "member" ? "Member preview" : (accountMember ? accountMember.role : "Group official preview");
  document.querySelector(".profile-avatar").textContent = initials(accountMember ? accountMember.name : "M");
  document.querySelector(".top-avatar").textContent = initials(accountMember ? accountMember.name : "M");
  document.getElementById("notifications").setAttribute("aria-label", previewRole === "member" ? "Open member notifications" : "Show pending group requests");
  updateHeading();
  const container = document.getElementById("page-content");
  const views = { overview, merry: merryPage, loans: loansPage, meetings: meetingsPage, votes: votesPage, members: membersPage, rules: rulesPage, settings: settingsPage };
  const memberViews = { "member-dashboard": memberPage, "my-groups": memberGroupsPage, invitations: memberInvitationsPage, notifications: memberNotificationsPage, "group-overview": memberGroupOverviewPage, contributions: memberContributionsPage, merry: memberMerryPage, loans: memberLoansPage, meetings: memberMeetingsPage, votes: memberVotesPage, "group-members": memberDirectoryPage, rules: memberRulesPage, activity: memberActivityPage, help: memberHelpPage, profile: memberProfilePage, privacy: memberPrivacyPage };
  container.innerHTML = previewRole === "member" ? (memberViews[activeView] || memberPage)() : (views[activeView] || overview)();
  document.getElementById("vote-count").textContent = data.votes.filter(v => v.status === "Open").length || "";
  document.getElementById("vote-count").style.display = data.votes.some(v => v.status === "Open") ? "" : "none";
  dismissInitialSkeleton();
}
function renderLanding(signin, register, verifyPhone, recoverAccount) {
  const shell = document.getElementById("landing-shell");
  const verifyChannel = new URLSearchParams(window.location.hash.split("?")[1] || "").get("channel") === "email" ? "email" : "phone";
  const heroPhotos = [
    { src: "assets/photos/ec0bcb8d362aea87dabea00187ea08e3.jpg", alt: "Women gather for a community meeting outdoors", width: 1200, height: 800, frame: "women-village" },
    { src: "assets/photos/aea0bfc4a71e3a041551a7cf82afb0d7.jpg", alt: "A large community group meets outdoors in a rural setting", width: 1080, height: 871, frame: "outdoor-circle" },
    { src: "assets/photos/fdf18fc6bbc4caff1585cf10da2d12da.jpg", alt: "A community group sits together in a meeting outdoors", width: 1200, height: 1200, frame: "seated-circle" },
    { src: "assets/photos/1bb722a3db4002647cf80e69034d7939.jpg", alt: "A speaker addresses a group at an indoor community meeting", width: 1200, height: 900, frame: "indoor-meeting" }
  ];
  const heroSlideshow = '<div class="landing-visual photo-frame" id="landing-slideshow" role="group" aria-label="Community photos">' + heroPhotos.map((photo, index) => '<div class="hero-slide slide-' + photo.frame + (index === 0 ? ' is-active' : '') + '" aria-hidden="' + (index !== 0) + '"><img class="community-photo hero-slide-image" src="' + photo.src + '" alt="' + photo.alt + '" width="' + photo.width + '" height="' + photo.height + '" ' + (index === 0 ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async"></div>').join("") + '<button class="slideshow-toggle" type="button" data-action="toggle-slideshow" aria-label="Pause photo slideshow" aria-pressed="false" title="Pause photo slideshow"><svg class="slideshow-pause-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg><svg class="slideshow-play-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7z"/></svg></button></div>';
  const publicHeader = '<header class="landing-nav"><a class="landing-brand" href="#home" aria-label="Jamii home"><img class="brand-logo" src="assets/jamii-lockup.png" alt="Jamii — Growing Together"></a>' +
    (signin
      ? '<nav class="landing-nav-links" aria-label="Public navigation"><a class="landing-nav-link" href="#home">Back to home</a></nav>'
      : '<nav class="landing-nav-links" aria-label="Public navigation"><a class="landing-nav-link" href="#features">Features</a><a class="landing-nav-link" href="#group-types">Group types</a><a class="landing-nav-link" href="#how-it-works">How it works</a><a class="landing-nav-link" href="#groups">My groups</a></nav><div class="landing-nav-actions"><a class="button button-secondary" href="#signin">Sign in</a></div>') + '</header>';
  shell.innerHTML = publicHeader +
    (signin ? '<section class="signin-layout' + (verifyPhone ? ' verify-phone-layout' : register ? ' register-layout' : '') + '"><div class="signin-copy"><p class="eyebrow">JAMII ACCOUNT</p><h1>' + (recoverAccount ? "Recover your account." : verifyPhone ? (verifyChannel === "email" ? "Verify your email." : "Verify your phone.") : register ? "Create your account." : "Welcome back.") + '</h1><p class="subhead">' + (recoverAccount ? "Use the phone number on your Jamii account. Recovery email is optional." : verifyPhone ? (verifyChannel === "email" ? "Enter the six-digit code sent to your email. This confirms your email; phone verification is still required before group access." : "Enter the six-digit code sent to your phone to verify your Jamii account.") : register ? "Set up a Jamii profile with your name, phone number and optional email. You can receive the sign-up code by email; phone verification is still required before group access." : "Sign in with your Jamii phone number and choose where to receive the one-time code.") + '</p><form class="signin-card" id="' + (recoverAccount ? "recovery-form" : verifyPhone ? "verify-phone-form" : register ? "register-form" : "signin-form") + '">' + (register ? '<fieldset class="auth-profile-fields"><legend>Your profile</legend>' + field("Full name", "fullName", "text", "", 'autocomplete="name" minlength="2" maxlength="100" required') + field("Name shown to your group (optional)", "displayName", "text", "", 'autocomplete="nickname" maxlength="50"') + '<p class="field-hint">Your full name helps your group identify its members. Add a preferred name if you would like members to use a nickname.</p></fieldset>' : '') + (verifyPhone ? '<span class="auth-label code-label">Verification code</span><div class="auth-code-entry" id="auth-code-entry" data-code-state="empty" role="group" aria-label="Six-digit verification code">' + Array.from({length:6}, (_, index) => '<input class="auth-code-digit" id="verification-digit-' + (index + 1) + '" name="codeDigit' + (index + 1) + '" type="text" inputmode="numeric" pattern="[0-9]" maxlength="1" aria-label="Digit ' + (index + 1) + ' of 6" data-code-digit data-code-index="' + index + '"' + (index === 0 ? ' autocomplete="one-time-code"' : ' autocomplete="off"') + ' required>').join("") + '</div><p class="auth-hint code-entry-hint" id="code-entry-hint">Enter six digits. You can paste the full code into the first box.</p>' : '<label class="auth-label" for="signin-phone">Phone number</label>') + (verifyPhone ? '<input type="hidden" name="code" id="verification-code-value" value="">' : '<div class="phone-entry"><span aria-hidden="true">+254</span><input id="signin-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="7XX XXX XXX" minlength="9" maxlength="12" required></div>') + (recoverAccount ? field("Recovery email (optional)", "recoveryEmail", "email", "", 'autocomplete="email"') : register ? field("Email for account recovery (optional)", "recoveryEmail", "email", "", 'autocomplete="email"') + '<p class="field-hint otp-email-hint">Needed only when email delivery is selected. It can also be used for account recovery.</p>' : '') + (register || (!verifyPhone && !recoverAccount) ? '<fieldset class="otp-method-fields"><legend>' + (register ? "Send the sign-up code to" : "Send the sign-in code to") + '</legend><label><input type="radio" name="otpChannel" value="phone" checked required><span>My phone number</span></label><label><input type="radio" name="otpChannel" value="email" required><span>My email address</span></label><p class="field-hint">' + (register ? "Email is an alternative delivery route. You will still need to verify your phone before accessing group records." : "Email delivery is available only when an email address is already linked to your account.") + '</p></fieldset>' : '') + '<p class="auth-hint">' + (recoverAccount ? "Recovery messages are not connected. No account or email change will be made." : verifyPhone ? "Code verification is not connected yet. Your code has not been checked and your account remains unverified." : "Verification delivery is not connected in this front-end preview. No code will be sent and no account will be created.") + '</p><button class="button button-primary auth-submit" type="submit">' + (recoverAccount ? "Continue recovery" : verifyPhone ? "Verify code" : register ? "Continue to verification" : "Continue to sign in") + ' <span aria-hidden="true">→</span></button><p id="signin-status" class="auth-status" role="status" aria-live="polite" hidden></p></form><p class="signin-switch">' + (recoverAccount ? '<a href="' + "#signin" + authReturnQuery + '">Back to sign in</a>' : verifyPhone ? '<a href="' + "#register" + authReturnQuery + '">Back to account creation</a>' : register ? 'Already have a Jamii account? <a href="' + "#signin" + authReturnQuery + '">Sign in</a> <span>·</span> <a href="' + "#verify-phone" + authReturnQuery + '">View the verification screen</a>' : 'New to Jamii? <a href="' + "#register" + authReturnQuery + '">Create an account</a> <span>·</span> <a href="' + "#recover" + authReturnQuery + '">Recover account</a>') + '</p><p class="signin-switch">Joining a group? <a href="' + (authReturnRoute || "#join") + '">Open the invitation</a></p><section class="preview-access"><h2>Group data stays private</h2><p>Secure sign-in and phone verification are not connected yet. Group records remain locked until authentication is available.</p>' + (!register && !verifyPhone && !recoverAccount ? '<div class="preview-access-links"><button class="button button-secondary" type="button" data-action="start-preview" data-role="member">Explore as a member</button><button class="button button-secondary" type="button" data-action="start-preview" data-role="official">Explore as a group official</button></div><small>These preview accounts use sample records saved in this browser. They do not create a real account or verify identity.</small>' : '') + '</section></div>' + '' + '</section>' :
    '<section class="landing-hero"><div class="landing-copy"><h1>See your group&#39;s money and decisions.<br><span>Keep the records clear.</span></h1><div class="landing-actions"><a class="button button-primary" href="#create-group">Create a group</a><a class="button button-secondary" href="#join">Join with an invitation</a></div></div>' + heroSlideshow + '</section>' +
    '<section class="landing-tools" id="features" aria-labelledby="landing-features-title"><div class="landing-section-inner"><header class="landing-section-heading landing-feature-heading"><h2 id="landing-features-title">Keep your group’s money, meetings and decisions in one place.</h2><p>Everyone can see the latest records and know what comes next.</p></header><div class="landing-tool-grid"><article><span class="feature-number">01</span><h3>Group money</h3><p>Track contributions, payouts, loans and repayments. Jamii does not hold or transfer money.</p></article><article><span class="feature-number">02</span><h3>Meetings and minutes</h3><p>Set meeting dates, record attendance and minutes, and track agreed actions.</p></article><article><span class="feature-number">03</span><h3>Rules and decisions</h3><p>Share the group rules, set voting thresholds and record each result.</p></article></div></div></section>' +
    '<section class="landing-roles" id="group-types"><div class="landing-section-inner landing-roles-inner"><div class="roles-copy"><h2>Bring your group together in one place.</h2><p>Choose everything your group does, then keep its members, rules and records together.</p><p class="group-type-list">Savings · Investment · Welfare · Community associations · Merry-go-rounds · Cooperatives · Business · Projects</p><div class="roles-photo photo-frame"><img class="community-photo" src="assets/photos/aea0bfc4a71e3a041551a7cf82afb0d7.jpg" alt="A large community group meets outdoors in a rural setting" width="1080" height="871" loading="lazy" decoding="async"></div></div><div class="role-cards"><article><span>01</span><h3>Members</h3><p>Check shared records and vote when you are eligible.</p></article><article><span>02</span><h3>Chairperson</h3><p>Review membership requests and guide the group.</p></article><article><span>03</span><h3>Secretary</h3><p>Record meeting minutes, decisions and follow-up tasks.</p></article><article><span>04</span><h3>Treasurer</h3><p>Record contributions, loans and repayments.</p></article></div></div></section>' +
    '<section class="landing-how" id="how-it-works"><div class="landing-section-inner"><header class="landing-section-heading"><h2>Create a group or join one.</h2><p>Starting a group or joining one? Here’s how it works. The Chairperson reviews each request to join.</p></header><div class="journey-routes"><article class="journey-route"><div class="journey-route-heading"><h3>Create a group</h3></div><ol class="journey-steps"><li><span>01</span><div><strong>Visit Jamii</strong><p>Choose <a href="#create-group">Create a group</a> from the home page.</p></div></li><li><span>02</span><div><strong>Sign up or sign in</strong><p>Create your Jamii account with your name and phone number. Choose phone or email for the code, then verify your phone.</p></div></li><li><span>03</span><div><strong>Set up your group</strong><p>Add its name, purposes, location, requirements, and the rules members will follow.</p></div></li><li><span>04</span><div><strong>Your role</strong><p>You’ll start as Chairperson, and Jamii will give your group a reference number.</p></div></li><li><span>05</span><div><strong>Invite your members</strong><p>Create an invitation link, share it, and review requests as people apply.</p></div></li></ol></article><article class="journey-route"><div class="journey-route-heading"><h3>Join a group</h3></div><ol class="journey-steps"><li><span>01</span><div><strong>Open the invitation</strong><p>Follow the link shared by the group and preview its public details.</p></div></li><li><span>02</span><div><strong>Read the group rules</strong><p>Check the group’s purpose, requirements, and rules before you continue.</p></div></li><li><span>03</span><div><strong>Sign up or sign in</strong><p>Sign in, or create a Jamii account with your name and phone number. You can receive the code by phone or email.</p></div></li><li><span>04</span><div><strong>Verify and agree</strong><p>Verify your phone. Read and accept Jamii’s terms and the group rules.</p></div></li><li><span>05</span><div><strong>Request membership</strong><p>Send your request. The Chairperson will approve or decline it.</p></div></li><li><span>06</span><div><strong>Join after approval</strong><p>After approval, find the group and its shared records in My Groups.</p></div></li></ol></article></div></div></section>' +
    '<section class="landing-transparency"><div class="landing-section-inner landing-transparency-inner"><h2>No more chasing group updates.</h2><p>No need to chase someone for an update. Members can check contributions, meeting notes and decisions, while the Chairperson reviews requests to join.</p></div></section>' +
    '<section class="landing-cta"><div class="landing-cta-card"><h2>Create a group or join one.</h2><p>Use an invitation to find a group. Read its rules before you ask to join.</p><div class="landing-actions"><a class="button button-primary" href="#create-group">Create a group</a><a class="button button-secondary" href="#join">Join with an invitation</a></div></div></section>') +
    '<footer class="landing-footer"><div class="landing-footer-inner"><div class="landing-footer-brand"><img class="brand-logo" src="assets/jamii-lockup.png" alt="Jamii"><strong>Your future, your money, your community.</strong><p>Record contributions, plan meetings and keep group rules and decisions in one place.</p></div><nav class="landing-footer-column" aria-label="Explore Jamii"><h2>Explore</h2><a href="#features">Features</a><a href="#group-types">Group types</a><a href="#how-it-works">How it works</a><a href="photo-credits.html">Photography credits</a></nav><nav class="landing-footer-column" aria-label="Group access"><h2>Get started</h2><a href="#create-group">Create a group</a><a href="#join">Join with an invitation</a><a href="#groups">My groups</a><a href="#signin">Sign in</a></nav><section class="landing-footer-column landing-footer-contact"><h2>Contact</h2><p>Jamii support email and phone details are not available yet.</p><p><strong>Initial service area</strong><span>Kenya</span></p></section></div><div class="landing-footer-meta"><small>© 2026 Jamii</small><span>Only approved members can see group records.</span><button class="back-to-top" type="button" data-action="back-to-top" aria-label="Back to top">Back to top <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-7 7 7-7 7 7"/></svg></button></div></footer>';
  if (!signin) { startHeroSlideshow(); setupLandingScrollReveal(); }
  shell.querySelectorAll(".community-photo").forEach(img => img.addEventListener("error", () => {
    img.hidden = true;
    img.parentElement.classList.add("photo-fallback");
    img.parentElement.setAttribute("role", "img");
    img.parentElement.setAttribute("aria-label", "Community photograph unavailable");
  }, { once: true }));
}
function memberNavigationMarkup() {
  const groups = [
    ["Your Jamii", [["member-dashboard", "▦", "Dashboard"], ["my-groups", "♧", "My groups"], ["invitations", "↗", "Invitations"], ["notifications", "◉", "Notifications"]]],
    ["", [["group-overview", "⌂", "Group overview"], ["contributions", "↙", "Contributions and records"], ["merry", "↻", "Merry-go-round"], ["loans", "⌁", "Loans"], ["meetings", "▤", "Meetings and minutes"], ["votes", "◉", "Votes and decisions"], ["group-members", "♧", "Members and officials"], ["rules", "☷", "Group rules"], ["activity", "◷", "Group activity"], ["help", "?", "Help and support"]]],
    ["Account", [["profile", "◎", "My profile"], ["privacy", "⚙", "Privacy and settings"]]]
  ];
  return groups.map(([label, items]) => '<section class="member-nav-section">' + (label ? '<p class="nav-label">' + label + '</p>' : '') + '<nav class="primary-nav" aria-label="' + (label || 'Group pages') + '">' + items.map(([view, icon, name]) => '<button class="nav-item' + (activeView === view ? ' active' : '') + '" data-view="' + view + '"' + (activeView === view ? ' aria-current="page"' : '') + '><span class="nav-icon" aria-hidden="true">' + icon + '</span>' + name + (view === "votes" && data.votes.some(vote => vote.status === "Open" && vote.eligibleMemberIds.includes(currentPreviewMemberId) && !vote.participants.includes(currentPreviewMemberId)) ? '<span class="nav-count">!</span>' : '') + '</button>').join("") + '</nav></section>').join("");
}
function memberPreferences() {
  const defaults = { meetingReminders: true, voteReminders: true, accountUpdates: true };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem("jamii-member-preferences") || "{}") }; }
  catch (_) { return defaults; }
}
function memberCurrent() { return data.members.find(member => Number(member.id) === Number(currentPreviewMemberId)) || data.members[0] || { id: 0, name: "Jamii member", role: "Member" }; }
function memberGroupRole(group) {
  const membership = (group.previewMemberships || []).find(item => Number(item.memberId) === Number(currentPreviewMemberId) && item.status === "Active");
  const workspaceMember = (group.workspace?.members || []).find(item => Number(item.id) === Number(currentPreviewMemberId) && item.status === "Active");
  if (membership || workspaceMember) return (membership || workspaceMember).role || "Member";
  return String(group.id) === String(data.selectedGroupId) ? (memberCurrent().role || "Member") : "Member";
}
function memberGroupsPage() {
  const groups = data.groups.filter(group => {
    const listed = (group.previewMemberships || []).some(item => Number(item.memberId) === Number(currentPreviewMemberId) && item.status === "Active") || (group.workspace?.members || []).some(item => Number(item.id) === Number(currentPreviewMemberId) && item.status === "Active");
    return listed || String(group.id) === String(data.selectedGroupId);
  });
  const cards = groups.map(group => {
    const selected = String(group.id) === String(data.selectedGroupId);
    const memberCount = group.workspace?.members ? group.workspace.members.filter(item => item.status === "Active").length : selected ? activeMembers().length : 0;
    const activities = Array.isArray(group.categories) && group.categories.length ? group.categories.join(" · ") : group.category && group.category !== "Chama" ? group.category : "See group overview";
    const avatar = group.logoData ? '<img src="' + esc(group.logoData) + '" alt="">' : initials(group.name);
    return '<article class="member-group-card' + (selected ? ' is-current' : '') + '"><div class="member-group-card-top"><span class="member-group-avatar">' + avatar + '</span><div class="member-group-status"><span class="member-group-current' + (selected ? ' is-active' : '') + '">' + (selected ? 'CURRENT GROUP' : 'YOUR GROUP') + '</span><span class="member-role-pill">' + esc(memberGroupRole(group)) + '</span></div></div><div class="member-group-card-body"><p class="member-group-label">GROUP MEMBERSHIP</p><h2>' + esc(group.name) + '</h2><p class="member-group-description">' + esc(group.description || 'Your group’s members, rules, and shared records are here.') + '</p><div class="member-group-details"><div><small>REFERENCE</small><strong>' + esc(group.serial || 'Preview') + '</strong></div><div><small>ACTIVITIES</small><strong>' + esc(activities) + '</strong></div><div><small>COUNTRY · CURRENCY</small><strong>' + esc(group.country || 'Kenya') + ' · ' + esc(group.currency || data.settings.currency || 'KES') + '</strong></div><div><small>MEMBERS</small><strong>' + memberCount + ' active</strong></div></div></div><div class="member-group-card-footer">' + (selected ? '<button class="button button-primary" data-view="group-overview">Open group</button><span class="member-group-footer-note">You’re viewing this group now</span>' : '<button class="button button-secondary" data-action="select-member-group" data-id="' + esc(group.id) + '" data-member-id="' + esc(currentPreviewMemberId) + '">Switch to group</button>') + '</div></article>';
  }).join("");
  return '<header class="member-groups-heading"><div><p class="member-section-kicker">YOUR JAMII</p><h1>My groups</h1><p>Switch between your groups and see your role in each one.</p></div><div class="member-groups-heading-actions"><span class="member-groups-count"><strong>' + groups.length + '</strong> ' + (groups.length === 1 ? 'group' : 'groups') + '</span><a class="button button-primary" href="#join">Join with an invitation</a></div></header><div class="member-groups-layout"><div class="member-group-list">' + (cards || '<div class="member-groups-empty"><span class="member-group-empty-icon" aria-hidden="true">♧</span><h2>No groups yet</h2><p>Open an invitation link to find a group. Read its rules, then send a request for the Chairperson to review.</p><a class="button button-primary" href="#join">Open an invitation</a></div>') + '</div><aside class="member-groups-aside"><section class="member-groups-invite-card"><span class="member-aside-icon" aria-hidden="true">↗</span><p class="member-section-kicker">ANOTHER GROUP?</p><h2>Join with an invitation</h2><p>Open a group’s link to read its requirements and rules before you ask to join.</p><a class="text-link" href="#join">Open invitation link <span aria-hidden="true">→</span></a></section><section class="member-groups-note"><h3>Your groups stay separate</h3><p>Each group keeps its own members, rules, meetings, and money records. Switch groups to see the right details.</p></section></aside></div>';
}
function memberInvitationsPage() {
  return '<header class="member-invitations-heading"><div><p class="member-section-kicker">YOUR JAMII</p><h1>Invitations</h1><p>Open a group invitation to learn about the group and ask to join.</p></div></header>' +
    '<section class="member-invitation-start"><div class="member-invitation-start-copy"><span class="member-invitation-icon" aria-hidden="true">↗</span><div><p class="member-section-kicker">READY TO JOIN A GROUP?</p><h2>Have an invitation link?</h2><p>Enter the link or invitation code. You can read the group details and rules before deciding whether to request membership.</p></div></div><a class="button button-primary" href="#join">Enter invitation link <span aria-hidden="true">→</span></a></section>' +
    '<section class="member-invitation-steps" aria-label="How joining works"><div><span>01</span><p><strong>Preview the group</strong><small>Check its purpose and requirements.</small></p></div><div><span>02</span><p><strong>Read and accept the rules</strong><small>Review the group rules before requesting.</small></p></div><div><span>03</span><p><strong>Wait for review</strong><small>The Chairperson confirms membership.</small></p></div></section>' +
    '<div class="member-invitation-status-grid"><section class="member-invitation-status"><div class="member-card-heading"><div><h2>Invitations for you</h2><p>Shared group links appear here when available.</p></div><span class="member-invitation-status-icon" aria-hidden="true">⌁</span></div><div class="member-invitation-empty"><strong>No invitations in this preview</strong><p>If someone sends you a group link, you can open it directly or enter it above.</p></div></section><section class="member-invitation-status"><div class="member-card-heading"><div><h2>Your join requests</h2><p>The Chairperson reviews each request.</p></div><span class="member-invitation-status-icon" aria-hidden="true">◷</span></div><div class="member-invitation-empty"><strong>No requests to show</strong><p>After you request to join a group, its review status will appear here.</p></div></section></div>';
}
function memberNotificationItems() {
  const member = memberCurrent();
  const items = [];
  const preferences = memberPreferences();
  const meeting = upcomingMeeting();
  if (preferences.meetingReminders && meeting) items.push({ icon: "▤", type: "Meeting", title: meeting.title, detail: shortDate(meeting.date) + (meeting.time ? " · " + meeting.time : "") + (meeting.place ? " · " + meeting.place : ""), action: "View meeting", view: "meetings" });
  if (preferences.voteReminders) data.votes.filter(vote => vote.status === "Open" && vote.eligibleMemberIds.includes(member.id) && !vote.participants.includes(member.id)).forEach(vote => items.push({ icon: "◉", type: "Your action", title: vote.question, detail: "Voting closes " + shortDate(vote.closes), action: "Review vote", view: "votes" }));
  if (preferences.accountUpdates) data.loanApplications.filter(application => Number(application.memberId) === Number(member.id)).forEach(application => items.push({ icon: "⌁", type: "Loan update", title: "Loan application " + String(application.status || "updated").toLowerCase(), detail: money(application.amount) + " requested · " + shortDate(application.createdAt || application.requestedDate), action: "View loan", view: "loans" }));
  const payout = (data.payouts || []).find(item => Number(item.memberId) === Number(member.id) && item.status === "Scheduled");
  if (preferences.accountUpdates && payout) items.push({ icon: "↗", type: "Payout update", title: "Your merry-go-round payout is scheduled", detail: money(payout.amount) + " · " + shortDate(payout.date), action: "View payout", view: "merry" });
  return items;
}
function memberNotificationsPage() {
  const items = memberNotificationItems();
  const rows = items.map(item => '<article class="member-notification-card"><span class="member-notification-icon" aria-hidden="true">' + item.icon + '</span><div class="member-notification-copy"><span class="member-notification-type">' + esc(item.type) + '</span><h3>' + esc(item.title) + '</h3><p>' + esc(item.detail) + '</p></div><button class="text-link" data-view="' + item.view + '">' + esc(item.action) + ' <span aria-hidden="true">→</span></button></article>').join("");
  return '<header class="member-notifications-heading"><div><p class="member-section-kicker">YOUR JAMII</p><h1>Notifications</h1><p>Meetings, votes, and account updates that matter to you.</p></div><button class="button button-secondary" data-view="privacy">Manage reminders</button></header>' +
    '<section class="member-notifications-overview"><div><p class="member-notification-overview-label">YOUR UPDATES</p><h2>' + (items.length ? 'A quick look at what’s coming up' : 'Nothing new right now') + '</h2><p>' + (items.length ? 'Open an update to see the related group details.' : 'We’ll show meeting reminders, votes, and account updates here when they’re available.') + '</p></div><span class="member-notification-count"><strong>' + items.length + '</strong><span>' + (items.length === 1 ? 'update' : 'updates') + '</span></span></section>' +
    '<section class="member-notifications-section"><header class="member-notifications-section-head"><div><h2>Your updates</h2><p>Based on the groups you belong to and your reminder choices.</p></div></header>' + (rows ? '<div class="member-notification-list">' + rows + '</div>' : '<div class="member-notifications-empty"><span aria-hidden="true">✓</span><div><h3>You’re all caught up</h3><p>There are no updates to show at the moment. You can change which reminders appear in your settings.</p><button class="text-link" data-view="privacy">Manage reminder settings <span aria-hidden="true">→</span></button></div></div>') + '</section>' +
    '<aside class="member-notification-delivery-note"><span aria-hidden="true">i</span><p>These updates are shown in this browser preview. Email, text, and push notifications are not connected yet.</p></aside>';
}
function memberGroupOverviewPage() {
  const group = currentGroup();
  const ownContributions = data.contributions.filter(item => Number(item.memberId) === Number(currentPreviewMemberId) && item.status === "Confirmed");
  const ownTotal = ownContributions.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const ownLoans = data.loans.filter(item => Number(item.memberId) === Number(currentPreviewMemberId));
  const activeLoans = ownLoans.filter(item => item.status === "Active");
  const meeting = upcomingMeeting();
  const activities = Array.isArray(group.categories) && group.categories.length ? group.categories.join(" · ") : group.category && group.category !== "Chama" ? group.category : "Activities not listed";
  const requirements = group.workspace?.settings?.requirements || group.requirements || "See group rules";
  return '<header class="member-overview-hero"><div class="member-overview-hero-copy"><p class="member-section-kicker">GROUP OVERVIEW</p><h1>' + esc(group.name) + '</h1><p>' + esc(group.description || "Your group’s shared records, meetings, and decisions.") + '</p><span class="member-overview-role"><span aria-hidden="true">✓</span> ' + esc(memberGroupRole(group)) + '</span></div><button class="button button-primary" data-view="my-groups">All my groups <span aria-hidden="true">→</span></button></header>' +
    '<section class="member-overview-section"><header class="member-overview-section-head"><div><p class="member-section-kicker">AT A GLANCE</p><h2>Your place in ' + esc(group.name) + '</h2></div><span class="member-overview-reference">' + esc(group.serial || "Group preview") + '</span></header><div class="member-overview-metrics"><article class="member-overview-metric member-overview-metric-contributions"><span class="member-overview-metric-icon" aria-hidden="true">↙</span><p>My confirmed contributions</p><strong>' + money(ownTotal) + '</strong><small>Confirmed records for you</small></article><article class="member-overview-metric"><span class="member-overview-metric-icon" aria-hidden="true">♧</span><p>Active members</p><strong>' + activeMembers().length + '</strong><small>Members in this group</small></article><article class="member-overview-metric"><span class="member-overview-metric-icon" aria-hidden="true">⌁</span><p>My active loans</p><strong>' + activeLoans.length + '</strong><small>Only your loan details are shown</small></article><article class="member-overview-metric member-overview-metric-meeting"><span class="member-overview-metric-icon" aria-hidden="true">▤</span><p>Next meeting</p><strong>' + esc(meeting ? shortDate(meeting.date) : "Not scheduled") + '</strong><small>' + esc(meeting ? meeting.title : "Check group updates for the next date") + '</small></article></div></section>' +
    '<div class="member-overview-lower"><section class="member-overview-shortcuts"><header class="member-overview-section-head"><div><p class="member-section-kicker">GO TO</p><h2>Group records and activity</h2></div></header><div class="member-overview-shortcut-grid"><button data-view="contributions"><span aria-hidden="true">↙</span><strong>Contributions and records</strong><small>See your confirmed contributions</small><b aria-hidden="true">→</b></button><button data-view="merry"><span aria-hidden="true">↻</span><strong>Merry-go-round</strong><small>View the current rotation</small><b aria-hidden="true">→</b></button><button data-view="loans"><span aria-hidden="true">⌁</span><strong>Loans</strong><small>Check your applications and repayments</small><b aria-hidden="true">→</b></button><button data-view="meetings"><span aria-hidden="true">▤</span><strong>Meetings and minutes</strong><small>See upcoming meetings and records</small><b aria-hidden="true">→</b></button><button data-view="votes"><span aria-hidden="true">◉</span><strong>Votes and decisions</strong><small>Review group votes and outcomes</small><b aria-hidden="true">→</b></button><button data-view="rules"><span aria-hidden="true">☷</span><strong>Group rules</strong><small>Read the group’s shared agreements</small><b aria-hidden="true">→</b></button></div></section><aside class="member-overview-details"><section><p class="member-section-kicker">ABOUT THIS GROUP</p><h2>Group details</h2><dl><div><dt>Activities</dt><dd>' + esc(activities) + '</dd></div><div><dt>Country and currency</dt><dd>' + esc(group.country || "Kenya") + ' · ' + esc(group.currency || data.settings.currency || "KES") + '</dd></div><div><dt>Membership requirements</dt><dd>' + esc(requirements) + '</dd></div></dl><button class="text-link" data-view="rules">Read group rules <span aria-hidden="true">→</span></button></section><p class="member-overview-privacy-note">Jamii records group activity. It does not hold or transfer money.</p></aside></div>';
}
function memberContributionsPage() {
  const memberRows = data.contributions.filter(item => Number(item.memberId) === Number(currentPreviewMemberId)).sort((a, b) => b.date.localeCompare(a.date));
  const canSeeAll = String(data.settings.contributionVisibility || "").toLowerCase().includes("members");
  const rows = canSeeAll ? data.contributions.slice().sort((a, b) => b.date.localeCompare(a.date)) : memberRows;
  const confirmedTotal = memberRows.filter(item => item.status === "Confirmed").reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const rowHtml = rows.map(item => '<tr>' + (canSeeAll ? '<td><div class="member-cell"><span class="mini-avatar">' + initials(item.member) + '</span>' + esc(item.member) + '</div></td>' : '') + '<td>' + shortDate(item.date) + '</td><td>' + esc(item.purpose) + '</td><td>' + money(item.amount) + '</td><td><span class="status-dot ' + (item.status !== "Confirmed" ? "overdue" : "") + '">' + esc(item.status) + '</span></td><td>' + (Number(item.memberId) === Number(currentPreviewMemberId) ? '<button class="text-link" data-action="flag-record" data-id="' + item.id + '">Request correction</button>' : '') + '</td></tr>').join("");
  const table = rows.length ? '<div class="table-wrap"><table class="data-table member-contribution-table"><thead><tr>' + (canSeeAll ? '<th>MEMBER</th>' : '') + '<th>DATE</th><th>TYPE</th><th>AMOUNT</th><th>STATUS</th><th></th></tr></thead><tbody>' + rowHtml + '</tbody></table></div>' : '<div class="member-page-empty"><span aria-hidden="true">↙</span><div><h3>No contribution records yet</h3><p>When your group records a contribution for you, it will appear here.</p></div></div>';
  return '<header class="member-content-heading"><div><p class="member-section-kicker">GROUP RECORDS</p><h1>Contributions and money records</h1><p>' + (canSeeAll ? 'See group contributions and their current status.' : 'Your contributions are private to you and designated group officials.') + '</p></div></header>' +
    '<div class="member-record-summary"><article><span aria-hidden="true">↙</span><div><small>MY CONFIRMED CONTRIBUTIONS</small><strong>' + money(confirmedTotal) + '</strong><p>Confirmed records only</p></div></article><article><span aria-hidden="true">▤</span><div><small>RECORDS SHOWN</small><strong>' + rows.length + '</strong><p>' + (canSeeAll ? 'Group records visible to members' : 'Your records only') + '</p></div></article></div>' +
    '<section class="member-content-section"><header class="member-content-section-head"><div><h2>' + (canSeeAll ? 'Group contribution ledger' : 'My contribution history') + '</h2><p>Each entry records money handled by the group outside Jamii.</p></div><span class="member-section-count">' + rows.length + ' ' + (rows.length === 1 ? 'record' : 'records') + '</span></header>' + table + '</section>' +
    '<aside class="member-content-note"><span aria-hidden="true">i</span><p>Jamii records group activity. It does not hold or transfer money.</p></aside>';
}
function memberMerryPage() {
  const member = memberCurrent();
  const own = data.contributions.filter(item => Number(item.memberId) === Number(member.id) && item.cycleId === data.merryCycle.id);
  const payoutRows = (data.payouts || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const payouts = payoutRows.length ? '<div class="member-payout-list">' + payoutRows.map(item => '<article class="member-payout-row"><span class="member-payout-position">' + String(Number(item.position || 0) + 1).padStart(2, "0") + '</span><div><strong>' + esc(item.member) + '</strong><p>' + shortDate(item.date) + ' · ' + esc(item.status) + '</p></div><b>' + money(item.amount) + '</b></article>').join("") + '</div>' : '<div class="member-page-empty"><span aria-hidden="true">↗</span><div><h3>No payout order yet</h3><p>The group’s agreed payout schedule will appear here.</p></div></div>';
  const canSeeCycleProgress = String(data.settings.contributionVisibility || "").toLowerCase().includes("members");
  const paid = currentCyclePaidMembers();
  const progress = activeMembers().length ? Math.min(100, Math.round(paid / activeMembers().length * 100)) : 0;
  const ownTotal = own.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  return '<header class="member-content-heading"><div><p class="member-section-kicker">GROUP ACTIVITY</p><h1>Merry-go-round</h1><p>Follow this cycle’s contributions and see the agreed payout order.</p></div></header>' +
    '<section class="member-cycle-hero"><div><p class="member-notification-overview-label">CURRENT CYCLE</p><h2>' + esc(data.merryCycle.name) + '</h2><p>' + money(data.merryCycle.contributionAmount) + ' per member</p></div><div class="member-cycle-hero-stat"><strong>' + (canSeeCycleProgress ? paid + ' / ' + activeMembers().length : 'Private') + '</strong><span>' + (canSeeCycleProgress ? 'members paid' : 'Progress follows group privacy') + '</span></div></section>' +
    '<div class="member-record-summary"><article><span aria-hidden="true">↙</span><div><small>MY CYCLE RECORDS</small><strong>' + own.length + '</strong><p>' + money(ownTotal) + ' recorded</p></div></article><article><span aria-hidden="true">↻</span><div><small>GROUP PROGRESS</small><strong>' + (canSeeCycleProgress ? progress + '%' : 'Private') + '</strong><p>' + (canSeeCycleProgress ? paid + ' of ' + activeMembers().length + ' members paid' : 'Progress is limited by group privacy settings') + '</p></div></article></div>' +
    (canSeeCycleProgress ? '<div class="member-cycle-track" role="progressbar" aria-label="Group contribution cycle progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + progress + '"><span style="width:' + progress + '%"></span></div>' : '') +
    '<div class="member-cycle-columns"><section class="member-content-section"><header class="member-content-section-head"><div><h2>My contributions this cycle</h2><p>Your records in the current merry-go-round</p></div><span class="member-section-count">' + own.length + ' records</span></header>' + (own.length ? '<div class="member-cycle-record-list">' + own.map(item => '<article><span class="member-cycle-record-icon" aria-hidden="true">↙</span><div><strong>' + esc(item.purpose) + '</strong><p>' + shortDate(item.date) + ' · ' + esc(item.status) + '</p></div><b>' + money(item.amount) + '</b></article>').join("") + '</div>' : '<div class="member-page-empty"><span aria-hidden="true">↙</span><div><h3>No cycle contributions yet</h3><p>Your records will appear here when the group records them.</p></div></div>') + '</section><section class="member-content-section"><header class="member-content-section-head"><div><h2>Payout rotation</h2><p>Order and dates recorded by your group</p></div></header>' + payouts + '</section></div>';
}
function memberLoansPage() {
  const member = memberCurrent();
  const ownLoans = data.loans.filter(loan => Number(loan.memberId) === Number(member.id));
  const applications = data.loanApplications.filter(item => Number(item.memberId) === Number(member.id));
  const activeLoans = ownLoans.filter(loan => loan.status === "Active");
  const outstanding = activeLoans.reduce((sum, loan) => sum + Number(window.JamiiAPI.loanBalance(loan) || 0), 0);
  const nextLoan = activeLoans.slice().sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")))[0];
  const cards = ownLoans.map(loan => '<article class="member-content-section member-loan-card"><header class="member-loan-card-head"><div><span class="member-notification-type">' + esc(loan.status) + '</span><h2>' + esc(loan.status) + ' loan</h2><p>Loan details visible only to you and designated group officials</p></div><span class="member-loan-head-icon" aria-hidden="true">⌁</span></header><div class="member-loan-facts"><div><small>PRINCIPAL</small><strong>' + money(loan.principal || loan.amount) + '</strong></div><div><small>OUTSTANDING</small><strong>' + money(window.JamiiAPI.loanBalance(loan)) + '</strong></div><div><small>NEXT PAYMENT</small><strong>' + shortDate(loan.due) + '</strong></div></div><details class="loan-details"><summary>Repayment schedule and history</summary><div class="member-loan-schedule">' + (loan.schedule || []).map(item => '<div><span>Due ' + shortDate(item.due) + '</span><strong>' + money(item.amount) + '</strong></div>').join("") + (loan.repayments || []).map(item => '<div><span>Repayment recorded · ' + shortDate(item.date) + '</span><strong>−' + money(item.amount) + '</strong></div>').join("") + '</div></details></article>').join("");
  const applicationsHtml = applications.length ? '<div class="member-application-list">' + applications.map(item => '<article><span class="member-loan-head-icon" aria-hidden="true">⌁</span><div><strong>' + money(item.amount) + ' application</strong><p>Requested ' + shortDate(item.createdAt || item.requestedDate) + '</p></div><span class="status-pill">' + esc(item.status) + '</span></article>').join("") + '</div>' : '<div class="member-page-empty"><span aria-hidden="true">⌁</span><div><h3>No applications</h3><p>When you apply for a group loan, its review status will appear here.</p></div></div>';
  return '<header class="member-content-heading"><div><p class="member-section-kicker">YOUR GROUP</p><h1>Loans</h1><p>Check your applications, agreed terms, and repayments.</p></div><button class="button button-primary" data-action="request-loan">Apply for a loan <span aria-hidden="true">→</span></button></header>' +
    '<div class="member-record-summary"><article><span aria-hidden="true">⌁</span><div><small>MY OUTSTANDING BALANCE</small><strong>' + money(outstanding) + '</strong><p>Active loans only</p></div></article><article><span aria-hidden="true">◷</span><div><small>NEXT PAYMENT</small><strong>' + (nextLoan ? shortDate(nextLoan.due) : 'None due') + '</strong><p>' + (nextLoan ? 'Based on your active loan schedule' : 'No active loan payments') + '</p></div></article></div>' +
    '<section class="member-content-section member-loan-applications"><header class="member-content-section-head"><div><h2>My loan applications</h2><p>Approval follows your group’s loan rules.</p></div><span class="member-section-count">' + applications.length + ' ' + (applications.length === 1 ? 'application' : 'applications') + '</span></header>' + applicationsHtml + '</section>' +
    '<section class="member-loan-records"><header class="member-content-section-head"><div><h2>My loan records</h2><p>Terms and repayment details for loans in your name.</p></div><span class="member-section-count">' + ownLoans.length + ' ' + (ownLoans.length === 1 ? 'loan' : 'loans') + '</span></header>' + (cards || '<div class="member-content-section"><div class="member-page-empty"><span aria-hidden="true">⌁</span><div><h3>No loan records yet</h3><p>If the group approves your application, the agreed terms will appear here.</p></div></div></div>') + '</section>' +
    '<aside class="member-content-note"><span aria-hidden="true">i</span><p>Loan requests and repayments are group records. Jamii does not lend or transfer money.</p></aside>';
}
function memberMeetingsPage() {
  const meetings = data.meetings.slice().sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = meetings.filter(meeting => meeting.date >= localToday());
  const past = meetings.filter(meeting => meeting.date < localToday()).reverse();
  const card = meeting => '<article class="member-meeting-card"><header><span class="member-meeting-date"><strong>' + new Date(meeting.date + "T12:00:00").getDate() + '</strong><small>' + new Date(meeting.date + "T12:00:00").toLocaleDateString("en-KE", {month:"short"}) + '</small></span><div class="member-meeting-title"><span class="member-notification-type">' + (meeting.date >= localToday() ? 'Upcoming' : 'Minutes recorded') + '</span><h3>' + esc(meeting.title) + '</h3><p>' + shortDate(meeting.date) + (meeting.time ? ' · ' + esc(meeting.time) : '') + (meeting.place ? ' · ' + esc(meeting.place) : '') + '</p></div></header><div class="member-meeting-grid"><div><small>ATTENDANCE</small><strong>' + ((meeting.attendees || []).length || Number(meeting.attendance || 0)) + ' members recorded</strong></div><div><small>MINUTES</small><p>' + esc(meeting.notes || 'No minutes added') + '</p></div><div><small>DECISIONS</small><p>' + esc(meeting.decisions || 'No decisions recorded') + '</p></div><div><small>FOLLOW-UP</small><p>' + esc(meeting.actions || 'No action recorded') + '</p></div></div></article>';
  return '<header class="member-content-heading"><div><p class="member-section-kicker">GROUP RECORDS</p><h1>Meetings and minutes</h1><p>Find meeting dates, attendance, notes, decisions, and follow-up actions.</p></div></header>' +
    (meetings.length ? '<div class="member-meeting-summary"><span aria-hidden="true">▤</span><p><strong>' + upcoming.length + ' upcoming</strong><small> · ' + past.length + ' with minutes recorded</small></p></div>' + (upcoming.length ? '<section class="member-meeting-section"><header class="member-content-section-head"><div><h2>Upcoming meetings</h2><p>Dates and details shared by your group</p></div></header><div class="member-meeting-list">' + upcoming.map(card).join("") + '</div></section>' : '') + (past.length ? '<section class="member-meeting-section"><header class="member-content-section-head"><div><h2>Past meetings</h2><p>Minutes and decisions from previous meetings</p></div></header><div class="member-meeting-list">' + past.map(card).join("") + '</div></section>' : '') : '<div class="member-content-section"><div class="member-page-empty"><span aria-hidden="true">▤</span><div><h3>No meeting records yet</h3><p>Meeting dates and minutes will appear here when your group records them.</p></div></div></div>');
}
function memberVotesPage() {
  const member = memberCurrent();
  const votes = data.votes.filter(vote => vote.eligibleMemberIds.includes(member.id));
  const html = votes.map(vote => {
    const voted = vote.participants.includes(member.id);
    const canVote = vote.status === "Open" && vote.closes >= localToday() && !voted;
    const participation = vote.eligibleMemberIds.length ? Math.min(100, Math.round(vote.total / vote.eligibleMemberIds.length * 100)) : 0;
    const controls = canVote ? '<div class="member-vote-options" aria-label="Choose your vote">' + vote.options.map((option, index) => '<button class="vote-option" data-action="cast-vote" data-option="' + index + '" data-vote-id="' + vote.id + '">' + esc(option) + '<span aria-hidden="true">→</span></button>').join("") + '</div>' : '<p class="member-vote-response">' + (voted ? 'Your vote has been recorded.' : 'This vote is closed.') + '</p>';
    const results = vote.status !== "Open" && Array.isArray(vote.counts) ? '<div class="member-vote-results"><strong>Results</strong>' + vote.options.map((option, index) => '<div><span>' + esc(option) + '</span><b>' + Number(vote.counts[index] || 0) + ' votes</b></div>').join("") + '</div>' : '';
    return '<article class="member-vote-card"><header class="member-vote-card-head"><span class="member-vote-symbol" aria-hidden="true">◉</span><div><span class="member-notification-type">' + (canVote ? 'Your action' : esc(vote.status)) + '</span><h2>' + esc(vote.question) + '</h2></div><span class="status-pill ' + (vote.status === "Open" ? "" : "pending") + '">' + esc(vote.status) + '</span></header>' + (vote.description ? '<p class="member-vote-description">' + esc(vote.description) + '</p>' : '') + '<div class="member-vote-meta"><span>' + (vote.anonymous ? 'Anonymous vote' : 'Named vote') + '</span><span>Closes ' + shortDate(vote.closes) + '</span><span>' + vote.total + ' of ' + vote.eligibleMemberIds.length + ' participated</span></div><div class="member-vote-participation"><span style="width:' + participation + '%"></span></div>' + controls + results + '</article>';
  }).join("");
  return '<header class="member-content-heading"><div><p class="member-section-kicker">GROUP DECISIONS</p><h1>Votes and decisions</h1><p>Review proposals and vote when you are eligible.</p></div></header>' + (html ? '<section class="member-vote-list">' + html + '</section>' : '<div class="member-content-section"><div class="member-page-empty"><span aria-hidden="true">◉</span><div><h3>No votes for you right now</h3><p>Group votes you are eligible to take part in will appear here.</p></div></div></div>');
}
function memberDirectoryPage() {
  const members = activeMembers();
  const officialOrder = ["Chairperson", "Treasurer", "Secretary"];
  const officials = members.filter(member => member.role && member.role !== "Member").sort((a, b) => officialOrder.indexOf(a.role) - officialOrder.indexOf(b.role));
  const otherMembers = members.filter(member => !member.role || member.role === "Member");
  const personCard = member => '<article class="member-directory-card' + (member.role && member.role !== "Member" ? ' is-official' : '') + '"><span class="member-directory-avatar">' + initials(member.name) + '</span><div><strong>' + esc(member.name) + '</strong><p>' + (member.role === "Member" ? 'Member' : '<span class="member-official-dot" aria-hidden="true">✓</span> Official · ' + esc(member.role)) + '</p></div></article>';
  return '<header class="member-content-heading"><div><p class="member-section-kicker">YOUR GROUP</p><h1>Members and officials</h1><p>Get to know the people in your group. Contact details are kept private.</p></div><span class="member-section-count">' + members.length + ' active ' + (members.length === 1 ? 'member' : 'members') + '</span></header>' +
    '<section class="member-directory-section"><header class="member-content-section-head"><div><h2>Your officials</h2><p>People responsible for leading and keeping group records.</p></div><span class="member-section-count">' + officials.length + '</span></header>' + (officials.length ? '<div class="member-directory-grid member-official-grid">' + officials.map(personCard).join("") + '</div>' : '<div class="member-page-empty"><span aria-hidden="true">♧</span><div><h3>No officials listed</h3><p>Your group’s officials will appear here when their roles are recorded.</p></div></div>') + '</section>' +
    '<section class="member-directory-section"><header class="member-content-section-head"><div><h2>Group members</h2><p>Active members in ' + esc(currentGroup().name) + '.</p></div><span class="member-section-count">' + otherMembers.length + '</span></header>' + (otherMembers.length ? '<div class="member-directory-grid">' + otherMembers.map(personCard).join("") + '</div>' : '<div class="member-directory-all-officials">All active members are currently listed as group officials.</div>') + '</section>' +
    '<aside class="member-content-note"><span aria-hidden="true">i</span><p>Only names and group roles are shown here. Phone numbers and private loan details aren’t part of the member directory.</p></aside>';
}
function memberActivityPage() {
  const items = [];
  const canSeeAllContributions = String(data.settings.contributionVisibility || "").toLowerCase().includes("members");
  data.contributions.filter(item => canSeeAllContributions || Number(item.memberId) === Number(currentPreviewMemberId)).forEach(item => items.push({ date: item.date, icon: "↙", type: "Contribution", title: item.member + " · " + item.purpose, detail: item.status, amount: item.amount }));
  data.payouts.forEach(item => items.push({ date: item.date, icon: "↗", type: "Merry-go-round", title: item.member + " · payout", detail: item.status, amount: item.amount }));
  data.meetings.forEach(item => items.push({ date: item.date, icon: "▤", type: "Meeting", title: item.title, detail: item.time ? item.time + (item.place ? " · " + item.place : "") : "Meeting and minutes" }));
  data.votes.forEach(item => items.push({ date: item.closes, icon: "◉", type: "Vote", title: item.question, detail: item.status + " · Closes " + shortDate(item.closes) }));
  items.sort((a, b) => b.date.localeCompare(a.date));
  const rows = items.map(item => '<article class="member-activity-card"><span class="member-activity-icon" aria-hidden="true">' + item.icon + '</span><div class="member-activity-copy"><span class="member-notification-type">' + esc(item.type) + '</span><h2>' + esc(item.title) + '</h2><p>' + esc(item.detail) + '</p></div><div class="member-activity-meta"><time datetime="' + esc(item.date) + '">' + shortDate(item.date) + '</time>' + (item.amount != null ? '<strong>' + money(item.amount) + '</strong>' : '') + '</div></article>').join("");
  return '<header class="member-content-heading"><div><p class="member-section-kicker">YOUR GROUP</p><h1>Group activity</h1><p>A timeline of shared group updates and records.</p></div><span class="member-section-count">' + items.length + ' ' + (items.length === 1 ? 'update' : 'updates') + '</span></header>' +
    '<section class="member-content-section"><header class="member-content-section-head"><div><h2>Recent activity</h2><p>' + (canSeeAllContributions ? 'Visible group events and contribution records' : 'Group events and your own contribution records') + '</p></div></header>' + (rows ? '<div class="member-activity-list">' + rows + '</div>' : '<div class="member-page-empty"><span aria-hidden="true">◷</span><div><h3>No activity yet</h3><p>Shared group updates will appear here when they are recorded.</p></div></div>') + '</section>' +
    '<aside class="member-content-note"><span aria-hidden="true">i</span><p>Contribution visibility follows your group’s privacy setting. Your personal loan details aren’t shown in the group activity feed.</p></aside>';
}
function memberHelpPage() {
  return pageHeading("Help", "Help and support", "Find your way around your group and get help with a concern.") + '<div class="member-help-grid"><section class="panel"><div class="panel-head"><div><h2>Using your member account</h2><p>Where to find the things you need</p></div></div><div class="panel-content"><div class="activity-list"><div class="activity-row"><div class="activity-copy"><strong>Check money records</strong><small>Open Contributions and records to review group entries.</small></div><button class="text-link" data-view="contributions">Open</button></div><div class="activity-row"><div class="activity-copy"><strong>Read meeting notes</strong><small>Find attendance, decisions, and follow-up actions.</small></div><button class="text-link" data-view="meetings">Open</button></div><div class="activity-row"><div class="activity-copy"><strong>Take part in a vote</strong><small>Votes lists proposals you are eligible to vote on.</small></div><button class="text-link" data-view="votes">Open</button></div><div class="activity-row"><div class="activity-copy"><strong>Review group rules</strong><small>Check your group’s current rules and procedures.</small></div><button class="text-link" data-view="rules">Open</button></div></div></div></section><section class="panel"><div class="panel-head"><div><h2>Need to flag something?</h2></div></div><div class="panel-content"><p class="subhead">Report a group invitation that seems misleading, unsafe, or shared without permission.</p><a class="button button-secondary" href="#report">Report an invitation</a><p class="field-hint">Support and reporting services are not connected in this browser preview.</p></div></section></div>';
}
function memberProfilePage() {
  const member = memberCurrent();
  const phone = (authAdapter && authAdapter.getSession && authAdapter.getSession()?.phone) || member.phone || "Not verified in this preview";
  return pageHeading("Your Jamii", "My profile", "Keep the name your group sees up to date.") + '<form class="panel member-profile-form" id="member-profile-form"><div class="panel-head"><div><h2>Profile details</h2><p>Your verified phone number is used to identify your Jamii account.</p></div></div><div class="panel-content"><div class="form-row"><div class="field"><label for="member-full-name">Full name</label><input id="member-full-name" name="fullName" value="' + esc(member.fullName || member.name) + '" required maxlength="100" autocomplete="name"></div><div class="field"><label for="member-display-name">Name shown to your group (optional)</label><input id="member-display-name" name="displayName" value="' + esc(member.displayName || "") + '" maxlength="50" autocomplete="nickname"></div></div><div class="form-row"><div class="field"><label for="member-phone">Verified phone</label><input id="member-phone" value="' + esc(phone) + '" readonly></div><div class="field"><label for="member-email">Recovery email</label><input id="member-email" name="email" type="email" value="' + esc(member.email || "") + '" autocomplete="email"></div></div><p class="field-hint">Changing a verified phone requires account verification. This preview cannot change or re-verify it.</p><button class="button button-primary" type="submit">Save profile</button></div></form>';
}
function memberPrivacyPage() {
  const preferences = memberPreferences();
  return pageHeading("Your Jamii", "Privacy and settings", "Choose which in-app updates you want to see.") + '<form class="panel member-preferences-form" id="member-preferences-form"><div class="panel-head"><div><h2>In-app reminders</h2><p>These preferences are saved in this browser preview.</p></div></div><div class="panel-content"><label class="check-row"><input type="checkbox" name="meetingReminders" value="yes" ' + (preferences.meetingReminders ? "checked" : "") + '><span>Show meeting reminders</span></label><label class="check-row"><input type="checkbox" name="voteReminders" value="yes" ' + (preferences.voteReminders ? "checked" : "") + '><span>Show reminders for votes I can take part in</span></label><label class="check-row"><input type="checkbox" name="accountUpdates" value="yes" ' + (preferences.accountUpdates ? "checked" : "") + '><span>Show Jamii account updates</span></label><button class="button button-primary" type="submit">Save preferences</button></div></form><section class="panel"><div class="panel-head"><div><h2>What group members can see</h2><p>Your group’s privacy settings apply to shared records.</p></div></div><div class="panel-content"><ul class="member-privacy-list"><li>Group contribution records follow the group’s contribution visibility setting.</li><li>Your personal loan details are shown to you and designated group officials.</li><li>Your verified phone number is not shown in the member directory.</li></ul></div></section><p class="field-hint">This browser preview is not a production account or privacy service.</p>';
}
function memberPage() {
  const member = memberCurrent();
  const group = currentGroup();
  const ownContributions = data.contributions.filter(item => Number(item.memberId) === Number(member.id)).sort((a, b) => b.date.localeCompare(a.date));
  const confirmedTotal = ownContributions.filter(item => item.status === "Confirmed").reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const myLoan = data.loans.find(item => Number(item.memberId) === Number(member.id) && item.status === "Active");
  const meeting = upcomingMeeting();
  const openVotes = data.votes.filter(vote => vote.status === "Open" && vote.eligibleMemberIds.includes(member.id));
  const actionableVotes = openVotes.filter(vote => vote.closes >= localToday() && !vote.participants.includes(member.id));
  const payout = upcomingPayout();
  const canSeeCycleProgress = String(data.settings.contributionVisibility || "").toLowerCase().includes("members");
  const cycleProgress = activeMembers().length ? Math.min(100, Math.round(currentCyclePaidMembers() / activeMembers().length * 100)) : 0;
  const meetingCard = meeting
    ? '<article class="member-attention-card member-meeting-card"><div class="member-attention-top"><span class="member-card-icon" aria-hidden="true">▤</span><span class="member-card-label">NEXT MEETING</span></div><h3>' + esc(meeting.title) + '</h3><p class="member-event-meta">' + shortDate(meeting.date) + (meeting.time ? ' · ' + esc(meeting.time) : '') + (meeting.place ? ' · ' + esc(meeting.place) : '') + '</p><p class="member-event-detail">' + esc(meeting.notes || "Meeting details and minutes are available in the meeting record.") + '</p><button class="text-link" data-view="meetings">Meeting details <span aria-hidden="true">→</span></button></article>'
    : '<article class="member-attention-card"><div class="member-attention-top"><span class="member-card-icon" aria-hidden="true">▤</span><span class="member-card-label">MEETINGS</span></div><h3>No meeting scheduled</h3><p class="member-event-detail">When your group records a meeting, you’ll find its date and details here.</p><button class="text-link" data-view="meetings">View meeting records <span aria-hidden="true">→</span></button></article>';
  const voteContent = actionableVotes.length
    ? actionableVotes.slice(0, 2).map(vote => '<article class="member-vote-item"><div class="member-vote-copy"><strong>' + esc(vote.question) + '</strong><small>Closes ' + shortDate(vote.closes) + ' · ' + (vote.anonymous ? "Anonymous vote" : "Named vote") + '</small></div><div class="vote-actions">' + vote.options.map((option, index) => '<button class="vote-option" data-action="cast-vote" data-option="' + index + '" data-vote-id="' + vote.id + '">' + esc(option) + '</button>').join("") + '</div></article>').join("")
    : openVotes.length ? openVotes.slice(0, 2).map(vote => '<article class="member-vote-item"><div class="member-vote-copy"><strong>Your vote is recorded</strong><small>' + esc(vote.question) + ' · Closes ' + shortDate(vote.closes) + '</small></div></article>').join("")
    : '<div class="member-empty-inline"><span class="member-card-icon" aria-hidden="true">◉</span><div><strong>No votes waiting for you</strong><p>Eligible group votes will show up here.</p></div></div>';
  const loanBalance = myLoan ? window.JamiiAPI.loanBalance(myLoan) : 0;
  const contributionTable = ownContributions.length ? recordTable(ownContributions.slice(0, 4), "contributions") : '<div class="member-record-empty"><h3>No contributions recorded yet</h3><p>Your confirmed group records will appear here.</p></div>';
  return '<section class="member-dashboard-hero"><div class="member-dashboard-welcome"><p class="member-dashboard-kicker">MEMBER DASHBOARD · ' + esc(group.name) + '</p><h1>Welcome back, ' + esc(member.displayName || member.name) + '</h1><p>Your group’s latest records, meetings, and decisions are all here.</p></div><div class="member-dashboard-hero-actions"><span class="member-role-chip">' + esc(memberGroupRole(group)) + '</span><button class="member-switch-group" data-view="my-groups">Switch group <span aria-hidden="true">↗</span></button></div></section>' +
    '<section class="member-dashboard-section member-snapshot-section"><header class="member-dashboard-section-head"><div><p class="member-section-kicker">AT A GLANCE</p><h2>Your group, this week</h2></div><button class="text-link" data-view="group-overview">Group overview <span aria-hidden="true">→</span></button></header><div class="member-metric-grid"><article class="member-metric-card"><div class="member-metric-top"><span>My confirmed contributions</span><span class="member-metric-icon">↙</span></div><strong>' + money(confirmedTotal) + '</strong><small>Confirmed records only</small></article><article class="member-metric-card"><div class="member-metric-top"><span>My loan balance</span><span class="member-metric-icon">⌁</span></div><strong>' + money(loanBalance) + '</strong><small>' + (myLoan ? esc(myLoan.status) + ' · next due ' + shortDate(myLoan.due) : 'No active loan') + '</small></article><article class="member-metric-card member-metric-accent"><div class="member-metric-top"><span>Next payout</span><span class="member-metric-icon">↗</span></div><strong>' + (payout ? money(payout.amount) : '—') + '</strong><small>' + (payout ? esc(payout.member) + ' · ' + shortDate(payout.date) : 'Not scheduled yet') + '</small></article><article class="member-metric-card"><div class="member-metric-top"><span>Open votes for you</span><span class="member-metric-icon">◉</span></div><strong>' + openVotes.length + '</strong><small>' + (actionableVotes.length ? actionableVotes.length + ' need your response' : openVotes.length ? 'You’ve voted on all open items' : 'No open votes right now') + '</small></article></div></section>' +
    '<section class="member-dashboard-section member-attention-section"><header class="member-dashboard-section-head"><div><p class="member-section-kicker">UP NEXT</p><h2>What needs your attention</h2></div><button class="text-link" data-view="notifications">All updates <span aria-hidden="true">→</span></button></header><div class="member-attention-grid">' + meetingCard + '<article class="member-attention-card member-vote-card"><div class="member-attention-top"><span class="member-card-icon member-vote-icon" aria-hidden="true">◉</span><span class="member-card-label">GROUP DECISIONS</span></div>' + voteContent + '<button class="text-link" data-view="votes">See all votes <span aria-hidden="true">→</span></button></article></div></section>' +
    '<section class="member-dashboard-section member-records-section"><header class="member-dashboard-section-head"><div><p class="member-section-kicker">YOUR RECORDS</p><h2>Money and membership</h2></div></header><div class="member-records-grid"><article class="member-dashboard-card member-contribution-card"><div class="member-card-heading"><div><h3>Contribution history</h3><p>Your latest entries in ' + esc(group.name) + '</p></div><button class="text-link" data-view="contributions">View all <span aria-hidden="true">→</span></button></div>' + contributionTable + '<p class="member-record-note">Jamii records group activity; it does not hold or transfer money.</p></article><article class="member-dashboard-card member-loan-card"><div class="member-card-heading"><div><h3>My loan</h3><p>Your applications and repayment details</p></div><span class="member-metric-icon">⌁</span></div>' + (myLoan ? '<div class="member-loan-balance"><span>Outstanding balance</span><strong>' + money(loanBalance) + '</strong></div><div class="member-loan-next"><span>Next payment due</span><strong>' + shortDate(myLoan.due) + '</strong></div>' : '<div class="member-record-empty"><p>You don’t have an active loan. Your private loan details will appear here if the group approves an application.</p></div>') + '<div class="member-loan-actions"><button class="button button-secondary button-small" data-action="request-loan">Apply for a loan</button><button class="text-link" data-view="loans">Loan details <span aria-hidden="true">→</span></button></div><p class="member-record-note">Your loan details are visible to you and designated group officials.</p></article></div></section>' +
    '<section class="member-dashboard-section member-group-pulse-section"><header class="member-dashboard-section-head"><div><p class="member-section-kicker">FROM YOUR GROUP</p><h2>Shared progress and rules</h2></div></header><div class="member-pulse-grid"><article class="member-dashboard-card member-cycle-card"><div class="member-card-heading"><div><h3>' + esc(data.merryCycle.name) + '</h3><p>' + money(data.merryCycle.contributionAmount) + ' per member this cycle</p></div><span class="member-metric-icon">↻</span></div><div class="member-cycle-caption"><strong>' + (canSeeCycleProgress ? currentCyclePaidMembers() + ' of ' + activeMembers().length + ' members paid' : 'Member progress is private') + '</strong><span>' + (canSeeCycleProgress ? cycleProgress + '%' : '') + '</span></div><div class="member-progress-track" role="progressbar" aria-label="Group contribution cycle progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + (canSeeCycleProgress ? cycleProgress : 0) + '"><span style="width:' + (canSeeCycleProgress ? cycleProgress : 0) + '%"></span></div><button class="text-link" data-view="merry">View merry-go-round <span aria-hidden="true">→</span></button></article><article class="member-dashboard-card member-rules-card"><div class="member-card-heading"><div><h3>Group rules</h3><p>Shared agreements for ' + esc(group.name) + '</p></div><span class="member-metric-icon">☷</span></div><div class="member-rules-count"><strong>' + data.rules.length + '</strong><span>current rules</span></div><button class="text-link" data-view="rules">Read group rules <span aria-hidden="true">→</span></button></article></div></section>' +
    '<div class="member-dashboard-footer"><span>Member access · ' + esc(group.name) + '</span><span>Preview data is saved in this browser.</span></div>';
}
function memberRulesPage() {
  return pageHeading("Member access", "Group rules", "Current rules for " + esc((data.groups.find(group => group.id === data.selectedGroupId) || data.groups[0]).name) + ".", '<a class="button button-secondary" href="#member">← Back to my group</a>') +
    '<div class="rules-grid">' + ["Contributions", "Merry-go-round", "Loans", "Membership"].map(category => '<section>' + panel(category, data.rules.filter(rule => rule.category === category).map(rule => '<article class="rule-card"><h3>' + esc(rule.title) + '</h3><p>' + esc(rule.text) + '</p></article>').join("") || '<p class="subhead">No rules in this category yet.</p>') + '</section>').join("") + '</div>';
}
function renderGroupsPage(createMode) {
  const shell = document.getElementById("groups-shell");
  if (createMode && !hasVerifiedSession()) { shell.innerHTML = '<section class="groups-page"><div class="group-page-heading"><div><p class="eyebrow">VERIFIED JAMII ACCOUNT REQUIRED</p><h1>Create a group</h1><p>First, verify your phone number. You’ll start as the group’s Chairperson.</p></div><a class="button button-secondary" href="#groups">Back to My Groups</a></div><div class="groups-empty"><h2>Sign in or create your Jamii account</h2><p>Account verification is not connected in this front-end preview. Group creation stays locked until the backend can verify and authorize your account.</p><div class="group-page-actions"><a class="button button-primary" href="#register">Create an account</a><a class="button button-secondary" href="#signin">Sign in</a></div></div></section>'; return; }
  const visibleGroups = !hasVerifiedSession() || activeGroupAccountId == null ? [] : data.groups.filter(group => {
    const explicitMembership = (group.previewMemberships || []).find(item => String(item.memberId) === String(activeGroupAccountId) && ["Active", "Pending"].includes(item.status));
    const workspaceMembership = (group.workspace?.members || []).find(item => String(item.id) === String(activeGroupAccountId) && item.status === "Active");
    return Boolean(explicitMembership || workspaceMembership);
  });
  const rows = visibleGroups.map(group => {
    const membership = (group.previewMemberships || []).find(item => String(item.memberId) === String(activeGroupAccountId) && ["Active", "Pending"].includes(item.status));
    const workspaceMembership = (group.workspace?.members || []).find(item => String(item.id) === String(activeGroupAccountId) && item.status === "Active");
    const accountMembership = membership || workspaceMembership;
    const selected = String(group.id) === String(data.selectedGroupId);
    const state = accountMembership.status === "Pending" ? "Pending approval" : accountMembership.role === "Chairperson" ? "Group owner · Chairperson" : "Active member";
    const open = membership && membership.status === "Active" ? '<button class="button button-primary button-small" data-action="select-group" data-id="' + group.id + '">Open group</button>' : membership && membership.status === "Pending" ? '<span class="status-pill pending">Pending approval</span>' : '<span class="status-pill">Invitation required</span>';
    return '<article class="group-card' + (selected ? ' is-current' : '') + '"><div class="group-card-head"><span class="group-avatar">' + (group.logoData ? '<img src="' + esc(group.logoData) + '" alt="">' : initials(group.name)) + '</span><span class="status-pill">' + esc(state) + '</span></div><h2>' + esc(group.name) + (selected ? ' <span class="group-current">Current</span>' : '') + '</h2><p>' + esc(group.description || 'Chama group') + '</p><div class="group-card-meta"><span>Reference ' + esc(group.serial || 'Pending') + '</span><span>' + esc(groupTypeText(group)) + '</span><span>' + esc(group.country || 'Kenya') + ' · ' + esc(group.currency || 'KES') + '</span><span>' + (group.workspace ? group.workspace.members.filter(m => m.status === 'Active').length : 0) + ' members</span></div><div class="group-card-actions">' + open + (hasRole(["Chairperson"]) && selected ? '<a class="text-link" href="#workspace" data-action="close-groups">Manage group</a>' : '') + '</div></article>';
  }).join("");
  const countries = [{value:"Kenya",label:"Kenya · KES"},{value:"Uganda",label:"Uganda · UGX"},{value:"Tanzania",label:"Tanzania · TZS"},{value:"Rwanda",label:"Rwanda · RWF"}];
  const categories = [
    { value: "Merry-go-round", title: "Merry-go-round", detail: "Members contribute regularly and receive the pooled amount in turn." },
    { value: "Savings and lending", title: "Savings and lending", detail: "Build shared savings and lend to members from the group fund." },
    { value: "Investment", title: "Investment", detail: "Pool money for shared assets, ventures or investments." },
    { value: "Welfare and support", title: "Welfare and support", detail: "Help members through emergencies and shared needs." },
    { value: "Community association", title: "Community association", detail: "Organize around a shared place or community." },
    { value: "Cooperative", title: "Cooperative", detail: "Own and operate services or assets together." },
    { value: "Business group", title: "Business group", detail: "Run or grow a shared business together." },
    { value: "Project group", title: "Project group", detail: "Plan and manage a specific community project." },
    { value: "Interest-based group", title: "Shared interest", detail: "Bring people together around a common interest." },
    { value: "Other", title: "Other purpose", detail: "Describe another purpose in your group profile." }
  ];
  const categoryChoices = categories.map(choice => '<label class="group-type-option"><input type="checkbox" name="categories" value="' + esc(choice.value) + '"><span class="group-type-mark" aria-hidden="true"></span><span class="group-type-copy"><strong>' + esc(choice.title) + '</strong><small>' + esc(choice.detail) + '</small></span></label>').join("");
  const creation = '<section class="group-create-card"><div class="group-page-heading"><div><p class="eyebrow">Local preview · English</p><h1>Create a group</h1><p>Add your group’s details, rules, first contribution and chairperson. For now, it’s saved only in this browser.</p></div><a class="button button-secondary" href="#groups">Back to My Groups</a></div><form class="group-form" id="group-create-form">' + field("Group name", "name", "text", "", 'required minlength="2" maxlength="80"') + '<fieldset class="group-type-field" aria-describedby="group-type-hint"><legend>What does your group do?</legend><p id="group-type-hint" class="field-hint">In Kenya, “chama” is a common name for a member group. Choose all the activities your group takes part in.</p><div class="group-type-options">' + categoryChoices + '</div></fieldset>' + field("Description", "description", "text", "", 'required maxlength="300"') + '<div class="form-row">' + selectField("Country and currency", "country", countries, "Kenya") + field("Currency", "currency", "text", "KES", 'readonly aria-describedby="currency-hint"') + '</div><p id="currency-hint" class="field-hint">Currency follows the selected country.</p>' + field("Group logo (optional)", "logo", "file", "", 'accept="image/*"') + '<div class="form-row">' + field("Initial merry-go-round contribution", "contributionAmount", "number", "0", 'min="0" step="0.01" required') + field("Administrator full name (chairperson)", "adminName", "text", "", 'required maxlength="80"') + '</div>' + field("Administrator phone", "adminPhone", "tel", "", 'required maxlength="24" autocomplete="tel"') + field("Membership requirements", "requirements", "text", "", 'required maxlength="500"') + '<div class="field"><label for="create-rules">Group rules (one per line; optional format: Category: Title | Rule)</label><textarea id="create-rules" name="rules" required rows="5" placeholder="Membership: Attend meetings | Members are expected to attend scheduled meetings."></textarea></div><div class="preview-callout">This group exists only in this browser preview. No shared account or access controls are configured.</div><button class="button button-primary" type="submit">Create group</button></form></section>';
  shell.innerHTML = '<header class="groups-nav"><a class="landing-brand" href="#home" aria-label="Jamii home"><img class="brand-logo" src="assets/jamii-lockup.png" alt="Jamii — Growing Together"></a><a class="groups-home-link" href="#home"><span aria-hidden="true">←</span> Back to home</a></header>' + (createMode ? creation : '<section class="groups-page"><div class="group-page-heading"><div><p class="eyebrow">YOUR COMMUNITY</p><h1>My groups</h1><p>See which groups you belong to, your role in each, and the latest records.</p></div><div class="group-page-actions"><a class="button button-primary" href="#create-group"><span aria-hidden="true">+</span> Create a group</a><a class="button button-secondary" href="#join">Join with an invitation</a></div></div><div class="group-list-heading"><div><h2>Your groups</h2><p>Open a group to see its latest activity.</p></div><span class="group-count-badge">' + visibleGroups.length + (visibleGroups.length === 1 ? ' group' : ' groups') + '</span></div><div class="group-grid">' + (rows || '<div class="groups-empty"><span class="groups-empty-mark" aria-hidden="true">＋</span><h2>No groups yet</h2><p>You’re not in a group yet. You can start one or join using an invitation link.</p></div>') + '</div></section>');
}
function renderSupportPage(route) {
  const shell = document.getElementById("groups-shell");
  const header = '<header class="groups-nav"><a class="landing-brand" href="#home" aria-label="Jamii home"><img class="brand-logo" src="assets/jamii-lockup.png" alt="Jamii — Growing Together"></a><a class="groups-home-link" href="#home">Back to Jamii</a></header>';
  if (route === "#report") {
    shell.innerHTML = header + '<section class="groups-page"><div class="group-page-heading"><div><p class="eyebrow">KEEP JAMII SAFE</p><h1>Report an invitation</h1><p>Something seem off about an invitation? Let the Jamii team know if it looks misleading, unsafe, or was shared without permission.</p></div></div><div class="groups-empty"><h2>Report review is being prepared</h2><p>Reports will go to Jamii administration. The secure reporting service is not connected yet, so this page does not send or store a report.</p><p>For urgent safety concerns, contact the person who shared the link and avoid sharing personal or financial information.</p><a class="button button-secondary" href="#join">Return to invitations</a></div></section>';
    return;
  }
  const supportReturn = new URLSearchParams(route.split("?")[1] || "").get("return") || "#join";
  if (route.split("?")[0] === "#terms") {
    shell.innerHTML = header + '<section class="groups-page"><div class="group-page-heading"><div><p class="eyebrow">JAMII TERMS</p><h1>Website terms</h1><p>The terms must be available before someone accepts them to join a group.</p></div></div><div class="groups-empty"><h2>Terms are awaiting approved copy</h2><p>The final Jamii terms have not been supplied or approved yet. Membership requests stay disabled until the published terms and version are available.</p><a class="button button-secondary" href="' + supportReturn + '">Back to the invitation</a></div></section>';
    return;
  }
  if (route === "#appeal") {
    shell.innerHTML = header + '<section class="groups-page"><div class="group-page-heading"><div><p class="eyebrow">REVIEW OUTCOME</p><h1>Appeal a Jamii decision</h1><p>People and groups will be able to ask for a second review of a suspension or enforcement decision.</p></div></div><div class="groups-empty"><h2>Appeals are not open yet</h2><p>Appeals require a secure case reference and an authenticated Jamii account. The appeal service is not connected, so nothing can be submitted here yet.</p><a class="button button-secondary" href="#home">Back to Jamii</a></div></section>';
    return;
  }
  const isAdmin = Boolean(authAdapter && authAdapter.isJamiiAdmin && authAdapter.isJamiiAdmin());
  shell.innerHTML = header + (isAdmin ? '<section class="groups-page"><div class="group-page-heading"><div><p class="eyebrow">JAMII ADMINISTRATION</p><h1>Safety review queue</h1><p>Review reported invitations and group conduct. Permanent enforcement needs a reason and appeal path.</p></div></div><div class="groups-empty"><h2>No review service connected</h2><p>Reports, temporary invitation suspensions, decisions, audit events, and appeals will appear here after the moderation backend is connected.</p></div></section>' : '<section class="groups-page"><div class="groups-empty"><p class="eyebrow">RESTRICTED AREA</p><h1>Jamii administration sign-in required</h1><p>This queue is available only to authenticated Jamii administrators. A regular Jamii account cannot access review tools.</p><a class="button button-secondary" href="#signin">Return to sign in</a></div></section>');
}
function renderJoinPage(token) {
  const shell = document.getElementById("join-shell");
  const memberPreview = demoPreviewRole() === "member";
  const backHref = hasVerifiedSession() || memberPreview ? "#member-invitations" : "#home";
  const backLabel = hasVerifiedSession() || memberPreview ? "Back to invitations" : "Back to Jamii";
  const backLink = '<a class="join-back-link" href="' + backHref + '"><span aria-hidden="true">←</span> ' + backLabel + '</a>';
  const match = token ? window.JamiiAPI.findInvitation(data, token) : null;
  if (!token) {
    shell.innerHTML = '<section class="join-card">' + backLink + '<a class="join-brand" href="#home" aria-label="Jamii home"><img class="brand-logo" src="assets/jamii-lockup.png" alt="Jamii — Growing Together"></a><p class="member-section-kicker">JOIN A GROUP</p><h1>Enter an invitation</h1><p class="subhead">Paste the group’s invitation link or enter its code. You can review the group before deciding to join.</p><form id="join-token-form" class="group-form">' + field("Invitation link or code", "tokenInput", "text", "", 'required autocomplete="url"') + '<button class="button button-primary" type="submit">View group invitation</button></form><p class="preview-callout">You can read about the group and its rules before signing in. Member and money records stay private.</p></section>';
    return;
  }
  if (!match) {
    shell.innerHTML = '<section class="join-card">' + backLink + '<a class="join-brand" href="#home" aria-label="Jamii home"><img class="brand-logo" src="assets/jamii-lockup.png" alt="Jamii — Growing Together"></a><p class="member-section-kicker">INVITATION</p><h1>Invitation not found</h1><p class="subhead">This invitation may be invalid or may not exist in this browser preview.</p><a class="button button-secondary" href="#join">Enter another invitation</a></section>';
    return;
  }
  const {group, invitation} = match;
  const state = window.JamiiAPI.invitationStatus(invitation);
  const workspace = group.workspace;
  const rules = workspace.rules.map((rule,index) => '<article class="join-rule"><span class="meeting-date">' + (index+1) + ' · ' + esc(rule.category) + '</span><strong>' + esc(rule.title) + '</strong><p>' + esc(rule.text) + '</p></article>').join("") || '<p>No group rules have been added.</p>';
  const requestSent = joinRequestSent;
  shell.innerHTML = '<section class="join-card">' + backLink + '<a class="join-brand" href="#home" aria-label="Jamii home"><img class="brand-logo" src="assets/jamii-lockup.png" alt="Jamii — Growing Together"></a>' + (group.logoData ? '<img class="invite-group-logo" src="' + esc(group.logoData) + '" alt="' + esc(group.name) + ' group logo">' : '') + '<p class="eyebrow">Group reference ' + esc(group.serial || 'Pending') + ' · ' + esc(groupTypeText(group)) + ' · ' + esc(group.country || 'Kenya') + ' · ' + esc(group.currency || 'KES') + '</p><h1>' + esc(group.name) + '</h1><p class="subhead">' + esc(group.description || 'Group invitation') + '</p><div class="group-public-details"><strong>Membership requirements</strong><p>' + esc(workspace.settings.requirements || 'No additional requirements listed.') + '</p><span>' + workspace.members.filter(m => m.status === 'Active').length + ' active members · ' + Number(invitation.useCount || 0) + '/' + Number(invitation.maxUses || 0) + ' link uses</span></div><h2>Group rules</h2><div class="join-rules">' + rules + '</div>' + (requestSent ? '<div class="join-success"><span class="summary-icon">✓</span><h2>Request saved</h2><p>Your request is pending. It is stored only in this browser preview and has not been sent to a group official on another device.</p></div>' : state !== 'Active' ? '<div class="preview-callout"><strong>Invitation ' + esc(state.toLowerCase()) + '.</strong> Ask a group official for a new active link.</div>' : hasVerifiedSession() ? '<form class="modal-form" id="join-form"><input type="hidden" name="token" value="' + esc(token) + '"><input type="hidden" name="groupId" value="' + Number(group.id) + '"><div class="status-pill">Phone verified with Jamii</div>' + field("Your name", "name", "text", authAdapter.getSession().name || "", 'required maxlength="80"') + '<p class="field-hint">Verified phone: ' + esc(authAdapter.getSession().phone || "Your Jamii account") + '</p><label class="check-row"><input type="checkbox" name="websiteTerms" value="yes" required><span>I accept the <a href="' + "#terms?return=" + encodeURIComponent("#join/" + token) + '">Jamii website terms</a>.</span></label><label class="check-row"><input type="checkbox" name="groupRules" value="yes" required><span>I accept the ' + esc(group.name) + ' group rules shown above.</span></label><p class="preview-callout">Submitting a request needs the Jamii account and group service. It is not connected in this front-end preview.</p><button class="button button-primary" type="submit" disabled>Request to join (service unavailable)</button></form>' : '<div class="groups-empty invite-access-gate"><h2>Sign in and verify your phone to request membership</h2><p>Review the group rules above first. After signing in, confirm the website terms and these group rules. The chairperson makes the final membership decision.</p><p class="field-hint">Phone verification is not connected in this front-end preview, so this invitation cannot submit a real request yet.</p><div class="group-page-actions"><a class="button button-primary" href="' + inviteAuthUrl("signin", encodeURIComponent(token)) + '">Sign in</a><a class="button button-secondary" href="' + inviteAuthUrl("register", encodeURIComponent(token)) + '">Create Jamii account</a></div></div>') + '<div class="invite-foot-actions"><a class="text-link" href="#report">Report this invitation</a><a class="text-link" href="#join">Enter another invitation</a></div></section>';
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
function syncVerificationCode(focusNext) {
  const entry = document.getElementById("auth-code-entry");
  if (!entry) return "";
  const digits = Array.from(entry.querySelectorAll("[data-code-digit]"));
  const code = digits.map(input => input.value).join("");
  const hidden = document.getElementById("verification-code-value");
  if (hidden) hidden.value = code;
  entry.dataset.codeState = code.length === 6 ? "ready" : code.length ? "partial" : "empty";
  if (focusNext) (digits.find(input => !input.value) || digits[5]).focus();
  return code;
}
window.addEventListener("jamii:verification-result", event => {
  const entry = document.getElementById("auth-code-entry");
  const status = document.getElementById("signin-status");
  if (!entry || !status || typeof event.detail?.verified !== "boolean") return;
  entry.dataset.codeState = event.detail.verified ? "verified" : "invalid";
  status.textContent = event.detail.verified ? "Your phone number is verified." : "That code did not match. Check it and try again.";
  status.classList.toggle("is-error", !event.detail.verified);
  status.classList.remove("is-unavailable");
  status.hidden = false;
});
function selectField(label, name, options, selectedValue) {
  return '<div class="field"><label for="' + name + '">' + label + '</label><select id="' + name + '" name="' + name + '">' + options.map((o,i) => '<option value="' + esc(o.value) + '"' + ((selectedValue == null ? i === 0 : String(o.value) === String(selectedValue)) ? " selected" : "") + '>' + esc(o.label) + '</option>').join("") + '</select></div>';
}
function closeModal() { const layer = document.getElementById("modal-layer"); layer.hidden = true; layer.innerHTML = ""; }
function newId(list) { return Math.max(0, ...list.map(item => Number(item.id) || 0)) + 1; }
function localToday() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}
function reportOperation(result, message, close) {
  if (!result.ok) { showToast(result.error, "error"); return false; }
  if (!saveData()) return false;
  if (close) closeModal();
  render();
  if (message) showToast(message);
  return true;
}
function hasRole(roles) {
  const member = data.members.find(row => row.id === currentPreviewMemberId);
  return previewRole === "official" && member && roles.includes(member.role);
}
function submitForm(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const formData = new FormData(form);
  const values = Object.fromEntries(formData.entries());
  if (form.id === "group-create-form") {
    if (!hasVerifiedSession()) return showToast("A verified Jamii account is required to create a group.", "error");
    values.categories = formData.getAll("categories");
    if (!values.categories.length) {
      showToast("Choose at least one group type.", "error");
      form.querySelector('input[name="categories"]')?.focus();
      return;
    }
    const file = formData.get("logo");
    const finish = logoData => {
      const result = window.JamiiAPI.createGroup(data, { ...values, logoData: logoData || "" });
      if (result.ok) { saveData(); previewRole = "official"; currentPreviewMemberId = data.members[0]?.id || 1; activeGroupAccountId = currentPreviewMemberId; activeView = "overview"; window.location.hash = "#workspace"; showToast("Group created in this browser preview."); }
      else showToast(result.error, "error");
    };
    if (file && file.size && file.size > 250000) return showToast("Choose a group image smaller than 250 KB.", "error");
    if (file && file.size) { const reader = new FileReader(); reader.onload = () => finish(reader.result); reader.onerror = () => showToast("The selected image could not be read.", "error"); reader.readAsDataURL(file); }
    else finish("");
  } else if (form.id === "join-token-form") {
    const token = extractInviteToken(values.tokenInput);
    if (!token || !window.JamiiAPI.findInvitation(data, token)) return showToast("That invitation was not found in this browser preview.", "error");
    window.location.hash = "#join/" + encodeURIComponent(token);
  } else if (form.id === "recovery-form") {
    const status = document.getElementById("signin-status");
    status.textContent = "Account recovery is not connected yet. No recovery message was sent and no account information was changed.";
    status.classList.add("is-error"); status.hidden = false;
  } else if (form.id === "verify-phone-form") {
    const status = document.getElementById("signin-status");
    const code = syncVerificationCode(false);
    if (code.length !== 6) {
      status.textContent = "Enter all six digits before continuing.";
      status.classList.add("is-error"); status.classList.remove("is-unavailable"); status.hidden = false;
      return;
    }
    status.textContent = "Code verification is not connected yet. Your code has not been checked and your account remains unverified.";
    status.classList.remove("is-error"); status.classList.add("is-unavailable"); status.hidden = false;
  } else if (form.id === "register-form") {
    const status = document.getElementById("signin-status");
    const localNumber = String(values.phone || "").replace(/[\s()-]/g, "");
    if (!/^(?:0)?[17]\d{8}$/.test(localNumber)) {
      status.textContent = "Enter a valid Kenyan mobile number, such as 712 345 678.";
      status.classList.add("is-error"); status.classList.remove("is-unavailable"); status.hidden = false;
      return;
    }
    if (values.otpChannel === "email" && !String(values.recoveryEmail || "").trim()) {
      status.textContent = "Enter your email address to receive the code by email.";
      status.classList.add("is-error"); status.classList.remove("is-unavailable"); status.hidden = false;
      form.elements.recoveryEmail.focus();
      return;
    }
    status.textContent = (values.otpChannel === "email" ? "Email code delivery" : "Phone code delivery") + " is not connected yet. No code was sent and your account details were not saved.";
    status.classList.remove("is-error"); status.classList.add("is-unavailable"); status.hidden = false;
  } else if (form.id === "signin-form") {
    const status = document.getElementById("signin-status");
    const localNumber = String(values.phone || "").replace(/[\s()-]/g, "");
    if (!/^(?:0)?[17]\d{8}$/.test(localNumber)) {
      status.textContent = "Enter a valid Kenyan mobile number, such as 712 345 678.";
      status.classList.add("is-error");
      status.hidden = false;
      return;
    }
    status.textContent = (values.otpChannel === "email" ? "Email" : "Phone") + " code delivery is not connected in this front-end preview. No code was sent, and no account was created.";
    status.classList.remove("is-error");
    status.hidden = false;
  } else if (form.id === "contribution-form") {
    if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the treasurer or chairperson preview account to record contributions.", "error");
    reportOperation(window.JamiiAPI.recordContribution(data, values), "Contribution saved in this browser preview.", true);
  } else if (form.id === "loan-request-form") {
    reportOperation(window.JamiiAPI.requestLoan(data, values, currentPreviewMemberId), "Loan application saved in this browser preview.", true);
  } else if (form.id === "loan-approval-form") {
    if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Only a chairperson or treasurer preview account can approve loan terms.", "error");
    if (data.settings.loanApproval === "Group vote") {
      const daysAhead = new Date(); daysAhead.setDate(daysAhead.getDate() + 7);
      const application = data.loanApplications.find(row => row.id === Number(values.applicationId));
      const result = window.JamiiAPI.createVote(data, { question: "Approve the loan for " + (application ? application.member : "member") + "?", description: "Requested " + money(application ? application.amount : 0) + ". Proposed flat rate " + values.rate + "% with " + values.installments + " monthly installments.", options: ["Approve loan", "Decline loan"], counts: [0, 0], legacyCounts: [0, 0], legacyTotal: 0, total: 0, eligible: activeMembers().length, eligibleMemberIds: activeMembers().map(member => member.id), ballots: [], participants: [], anonymous: false, closes: daysAhead.toISOString().slice(0, 10), status: "Open", quorum: Number(data.settings.quorum), threshold: Number(data.settings.approvalThreshold), approvalOptionIndex: 0, loanDecision: { applicationId: Number(values.applicationId), terms: { rate: values.rate, firstDue: values.firstDue, installments: values.installments } } });
      if (reportOperation(result, "Loan terms saved as a group vote. The loan remains pending until the vote passes.", true)) { activeView = "votes"; render(); }
    } else {
      reportOperation(window.JamiiAPI.decideLoanApplication(data, values.applicationId, true, values), "Loan approved and schedule recorded in the preview.", true);
    }
  } else if (form.id === "meeting-form") {
    if (!hasRole(["Chairperson", "Secretary"])) return showToast("Choose the secretary or chairperson preview account to record meeting minutes.", "error");
    const attendees = formData.getAll("attendees").map(Number);
    const actionItems = values.actionDescription.trim() ? [{ description: values.actionDescription.trim(), assignedTo: Number(values.assignedTo) || null, dueOn: values.actionDue || "", status: "Open" }] : [];
    reportOperation(window.JamiiAPI.recordMeeting(data, { title: values.title.trim(), date: values.date, time: values.time, place: values.place.trim(), notes: values.notes.trim(), decisions: values.decisions.trim(), actionItems, attendees, attendance: attendees.length }), "Meeting saved in this browser preview.", true);
  } else if (form.id === "vote-form") {
    if (!hasRole(["Chairperson", "Secretary"])) return showToast("Choose the chairperson or secretary preview account to create a vote.", "error");
    const eligibleMemberIds = formData.getAll("eligibleMemberId").map(Number);
    const options = [values.optionA.trim(), values.optionB.trim()].filter(Boolean);
    if (new Date(values.closes + "T23:59:59") <= new Date()) return showToast("Choose a closing date in the future.", "error");
    if (!eligibleMemberIds.length) return showToast("Select at least one eligible member.", "error");
    if (options.length !== 2 || options[0].toLowerCase() === options[1].toLowerCase()) return showToast("Enter two different voting options.", "error");
    reportOperation(window.JamiiAPI.createVote(data, { question: values.question.trim(), description: values.description.trim(), options, counts: [0, 0], legacyCounts: [0, 0], legacyTotal: 0, total: 0, eligible: eligibleMemberIds.length, eligibleMemberIds, participants: [], ballots: [], anonymous: values.visibility === "anonymous", closes: values.closes, status: "Open", quorum: Number(values.quorum), threshold: Number(values.threshold), approvalOptionIndex: Number(values.approvalOptionIndex), votedHere: false }), "Vote saved in this browser preview.", true);
  } else if (form.id === "rules-form") {
    const lines = values.rules.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const proposedRules = lines.map(line => {
      const categorySplit = line.indexOf(":");
      const category = categorySplit > -1 ? line.slice(0, categorySplit).trim() : "Membership";
      const rule = categorySplit > -1 ? line.slice(categorySplit + 1).trim() : line;
      const split = rule.indexOf("|");
      return { category, title: split > -1 ? rule.slice(0, split).trim() : rule, text: split > -1 ? rule.slice(split + 1).trim() : "" };
    });
    const daysAhead = new Date(); daysAhead.setDate(daysAhead.getDate() + 7);
    const closes = daysAhead.toISOString().slice(0, 10);
    const result = window.JamiiAPI.createVote(data, { question: "Approve the proposed group rule changes?", description: "Review the proposed rule text before voting.", options: ["Approve changes", "Keep current rules"], counts: [0, 0], legacyCounts: [0, 0], legacyTotal: 0, total: 0, eligible: activeMembers().length, eligibleMemberIds: activeMembers().map(member => member.id), ballots: [], participants: [], anonymous: false, closes, status: "Open", quorum: Number(data.settings.quorum), threshold: Number(data.settings.approvalThreshold), approvalOptionIndex: 0, ruleChange: true, proposedRules });
    if (reportOperation(result, "Rule proposal saved as a group vote.", true)) { activeView = "votes"; render(); }
  } else if (form.id === "role-proposal-form") {
    const change = { memberId: Number(values.memberId), role: values.role };
    const daysAhead = new Date(); daysAhead.setDate(daysAhead.getDate() + 7);
    const closes = daysAhead.toISOString().slice(0, 10);
    const result = window.JamiiAPI.createVote(data, { question: "Approve the official role change?", description: "Proposed role: " + values.role + ".", options: ["Approve change", "Keep current roles"], counts: [0, 0], legacyCounts: [0, 0], legacyTotal: 0, total: 0, eligible: activeMembers().length, eligibleMemberIds: activeMembers().map(member => member.id), ballots: [], participants: [], anonymous: false, closes, status: "Open", quorum: Number(data.settings.quorum), threshold: Number(data.settings.approvalThreshold), approvalOptionIndex: 0, roleChange: change });
    if (reportOperation(result, "Official change proposal saved as a group vote.", true)) { activeView = "votes"; render(); }
  } else if (form.id === "join-form") {
    if (!hasVerifiedSession()) return showToast("Sign in with a verified Jamii account before requesting to join.", "error");
    const result = window.JamiiAPI.submitJoinRequest(data, { name: values.name, phone: values.phone, token: values.token, groupId: values.groupId, accountVerified: true, accountId: String(authAdapter.getSession().accountId || authAdapter.getSession().id || ""), phone: authAdapter.getSession().phone, websiteTermsAccepted: values.websiteTerms === "yes", groupRulesAccepted: values.groupRules === "yes", requested: shortDate(localToday()) });
    if (reportOperation(result, "Join request saved in this browser preview.", false)) { joinRequestSent = true; render(); }
  } else if (form.id === "invitation-form") {
    if (!hasRole(["Chairperson"]) && !(hasRole(["Secretary"]) && data.settings.secretaryCanCreateInvites === true)) return showToast("Invitation creation is limited to the chairperson and an authorized secretary.", "error");
    const oldId = Number(values.replaceId || 0);
    const result = window.JamiiAPI.createInvitation(data, { token: newInviteToken(), maxUses: values.maxUses, expiresAt: values.expiresAt });
    if (!result.ok) return showToast(result.error, "error");
    if (oldId) window.JamiiAPI.revokeInvitation(data, oldId);
    saveData(); closeModal(); render();
    const link = inviteLink(result.invitation);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(() => showToast("New invitation created and copied."), () => window.prompt("Copy this invitation link", link));
    else window.prompt("Copy this invitation link", link);
  } else if (form.id === "repayment-form") {
    const loan = data.loans.find(item => item.id === Number(values.id));
    if (!loan) return showToast("This loan record is unavailable.", "error");
    reportOperation(window.JamiiAPI.recordRepayment(data, values.id, values.amount, values.date, values.reference), "Repayment saved as an individual preview record.", true);
  } else if (form.id === "payout-form") {
    const result = window.JamiiAPI.recordPayout(data, values.memberId, values.amount, values.date, "Scheduled");
    reportOperation(result, "Payout schedule saved in the preview. No money was transferred.", true);
  } else if (form.id === "correction-form") {
    reportOperation(window.JamiiAPI.requestContributionCorrection(data, values.contributionId, currentPreviewMemberId, values.reason), "Correction request saved for official review.", true);
  } else if (form.id === "member-profile-form") {
    const member = memberCurrent();
    const fullName = String(values.fullName || "").trim();
    const displayName = String(values.displayName || "").trim();
    if (fullName.length < 2) return showToast("Enter your full name.", "error");
    member.fullName = fullName;
    member.displayName = displayName;
    member.name = displayName || fullName;
    member.email = String(values.email || "").trim();
    data.contributions.forEach(item => { if (Number(item.memberId) === Number(member.id)) item.member = member.name; });
    data.payouts.forEach(item => { if (Number(item.memberId) === Number(member.id)) item.member = member.name; });
    data.loans.forEach(item => { if (Number(item.memberId) === Number(member.id)) item.member = member.name; });
    data.loanApplications.forEach(item => { if (Number(item.memberId) === Number(member.id)) item.member = member.name; });
    if (saveData()) { showToast("Profile saved in this browser preview."); render(); }
  } else if (form.id === "member-preferences-form") {
    const preferences = { meetingReminders: values.meetingReminders === "yes", voteReminders: values.voteReminders === "yes", accountUpdates: values.accountUpdates === "yes" };
    try { localStorage.setItem("jamii-member-preferences", JSON.stringify(preferences)); showToast("Preferences saved in this browser."); render(); }
    catch (_) { showToast("Preferences could not be saved in this browser.", "error"); }
  } else if (form.id === "settings-form") {
    if (!hasRole(["Chairperson"])) return showToast("Only the chairperson preview account can change group settings.", "error");
    if (!window.confirm("Save these group settings to this browser preview?")) return;
    values.secretaryCanCreateInvites = values.secretaryCanCreateInvites === "yes";
    reportOperation(window.JamiiAPI.updateGroupSettings(data, values), "Settings saved in this browser preview.", false);
  }
}
function openContribution() {
  if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the treasurer or chairperson preview account to record contributions.", "error");
  openModal("Record a contribution", "Record a contribution already made outside jamii.", "contribution-form",
    selectField("Member", "memberId", activeMembers().map(member => ({ value: member.id, label: member.name }))) +
    selectField("Contribution type", "purpose", [{value:"Monthly contribution",label:"Monthly contribution"},{value:"Merry-go-round",label:"Merry-go-round"},{value:"Other group contribution",label:"Other group contribution"}]) +
    field("Amount (" + data.settings.currency + ")", "amount", "number", "", 'min="0.01" step="0.01" required') +
    field("Date paid", "date", "date", localToday(), "required") +
    selectField("Record status", "status", [{value:"Confirmed",label:"Confirmed by the group"},{value:"Awaiting confirmation",label:"Awaiting confirmation"}]) +
    '<p class="field-hint">Only confirmed entries count toward received contributions. jamii does not take a payment.</p>', "Save record");
}
function openLoanRequest() {
  const member = data.members.find(row => row.id === currentPreviewMemberId);
  openModal("Request a group loan", "Your group officials review this application before any loan is recorded.", "loan-request-form",
    field("Applicant", "member", "text", member ? member.name : "Preview member", "readonly") +
    field("Amount requested (" + data.settings.currency + ")", "amount", "number", "", 'min="0.01" step="0.01" required') +
    '<div class="field"><label for="reason">Reason for the request</label><textarea id="reason" name="reason" required maxlength="500"></textarea></div>' +
    field("Preferred repayment date", "requestedDate", "date", "", ""), "Send application");
}
function approveLoan(id) {
  const application = data.loanApplications.find(row => row.id === Number(id));
  if (!application || application.status !== "Pending review") return showToast("This application is no longer pending.", "error");
  if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the chairperson or treasurer preview account to review a loan.", "error");
  const firstDue = application.requestedDate && application.requestedDate > localToday() ? application.requestedDate : (() => { const date = new Date(); date.setDate(date.getDate() + 7); return date.toISOString().slice(0, 10); })();
  openModal("Approve loan application", "Agree the flat rate, total, and installments before saving the loan.", "loan-approval-form",
    '<input type="hidden" name="applicationId" value="' + application.id + '"><p><strong>' + esc(application.member) + '</strong> requested ' + money(application.amount) + ' for ' + esc(application.reason) + '.</p>' +
    field("Agreed flat interest rate (%)", "rate", "number", "5", 'min="0" max="1000" step="0.01" required') +
    field("First repayment due", "firstDue", "date", firstDue, "required") +
    field("Number of monthly installments", "installments", "number", "3", 'min="1" max="24" step="1" required') +
    '<p class="field-hint">Total due is calculated in cents using the flat rate. The final installment absorbs any rounding remainder.</p>', "Approve and record loan");
}
function openPayout() {
  const used = data.payouts.filter(row => row.cycleId === data.merryCycle.id && row.status !== "Cancelled").map(row => row.position);
  const remaining = data.merryCycle.positions.map((memberId, position) => ({ memberId, position })).filter(item => !used.includes(item.position));
  if (!remaining.length) return showToast("Every position in this cycle already has a payout record.", "error");
  if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the treasurer or chairperson preview account to schedule payouts.", "error");
  const options = remaining.map(item => {
    const member = data.members.find(row => row.id === item.memberId);
    return { value: item.memberId, label: (item.position + 1) + ". " + (member ? member.name : "Former member") };
  });
  const next = remaining[0].memberId;
  openModal("Schedule a merry-go-round payout", "This records the agreed payout. Any transfer happens outside jamii.", "payout-form",
    selectField("Rotation position and recipient", "memberId", options, next) +
    field("Agreed payout amount (KES)", "amount", "number", "", 'min="0.01" step="0.01" required') +
    field("Planned payout date", "date", "date", localToday(), "required") +
    '<p class="field-hint">A position can only be scheduled once in the current cycle.</p>', "Schedule payout");
}
function openMeeting() {
  if (!hasRole(["Chairperson", "Secretary"])) return showToast("Choose the secretary or chairperson preview account to schedule meetings.", "error");
  openModal("Schedule a group meeting", "Keep the minutes, attendance, and follow-up actions together.", "meeting-form",
    field("Meeting title", "title", "text", "", 'required maxlength="120"') +
    '<div class="form-row">' + field("Date", "date", "date", localToday(), "required") + field("Time", "time", "time", "", "required") + '</div>' +
    field("Location or meeting link", "place", "text", "", 'maxlength="120"') +
    '<div class="field"><label for="notes">Minutes</label><textarea id="notes" name="notes" required maxlength="3000"></textarea></div>' +
    '<div class="field"><label for="decisions">Decisions</label><textarea id="decisions" name="decisions" maxlength="1000"></textarea></div>' +
    '<h3>Action item (optional)</h3>' + field("Description", "actionDescription", "text", "", 'maxlength="500"') +
    '<div class="form-row">' + selectField("Assign to", "assignedTo", [{value:"",label:"Unassigned"}].concat(activeMembers().map(member => ({value:member.id,label:member.name})))) + field("Due date", "actionDue", "date", "", "") + '</div>' +
    '<fieldset class="attendance-field"><legend>Attendance</legend><div class="member-grid">' + activeMembers().map(member => '<label class="check-row"><input type="checkbox" name="attendees" value="' + member.id + '"><span>' + esc(member.name) + '</span></label>').join("") + '</div></fieldset>', "Save meeting");
}
function openVote() {
  if (!hasRole(["Chairperson", "Secretary"])) return showToast("Choose the chairperson or secretary preview account to create a vote.", "error");
  const eligible = activeMembers();
  openModal("Create a group vote", "Set a proposal, eligible members, voting method, and deadline.", "vote-form",
    field("Vote title", "question", "text", "", 'required maxlength="180"') +
    '<div class="field"><label for="description">Proposal details</label><textarea id="description" name="description" maxlength="1000"></textarea></div>' +
    '<div class="form-row">' + field("Option one", "optionA", "text", "Approve", 'required maxlength="50"') + field("Option two", "optionB", "text", "Request a change", 'required maxlength="50"') + '</div>' +
    selectField("Option that counts as approval", "approvalOptionIndex", [{value:0,label:"Option one"},{value:1,label:"Option two"}], 0) +
    selectField("Ballot visibility", "visibility", [{value:"named",label:"Named"},{value:"anonymous",label:"Anonymous"}]) +
    '<fieldset class="attendance-field"><legend>Eligible voters</legend><div class="member-grid">' + eligible.map(member => '<label class="check-row"><input type="checkbox" name="eligibleMemberId" value="' + member.id + '" checked><span>' + esc(member.name) + ' · ' + esc(member.role) + '</span></label>').join("") + '</div></fieldset>' +
    '<div class="form-row">' + field("Closes on", "closes", "date", "", "required") + field("Quorum (%)", "quorum", "number", data.settings.quorum, 'min="1" max="100" required') + '</div>' + field("Approval threshold (%)", "threshold", "number", data.settings.approvalThreshold, 'min="1" max="100" required'), "Create vote");
}
function openRulesEdit() {
  if (!hasRole(["Chairperson", "Secretary"])) return showToast("Choose the chairperson or secretary preview account to propose rule changes.", "error");
  const lines = data.rules.map(item => item.category + ": " + item.title + " | " + item.text).join("\n");
  openModal("Propose group rule changes", "Use one line per rule: Category: title | rule text. A group vote is required.", "rules-form",
    '<div class="field"><label for="rules">Proposed rules</label><textarea id="rules" name="rules" required>' + esc(lines) + '</textarea><span class="field-hint">Categories: Contributions, Merry-go-round, Loans, Membership</span></div>', "Create proposal");
}
function openCorrection(id) {
  openModal("Request a contribution correction", "The original record remains in the history while the group reviews your request.", "correction-form",
    '<input type="hidden" name="contributionId" value="' + Number(id) + '">' +
    '<div class="field"><label for="reason">What needs correcting?</label><textarea id="reason" name="reason" required minlength="3" maxlength="500"></textarea></div>', "Send correction request");
}
function openRoleProposal(memberId) {
  if (!hasRole(["Chairperson"])) return showToast("Choose the chairperson preview account to propose an official change.", "error");
  const member = data.members.find(row => row.id === Number(memberId));
  if (!member) return showToast("Member record not found.", "error");
  openModal("Propose an official role", "Role changes take effect only after the group vote passes.", "role-proposal-form",
    '<input type="hidden" name="memberId" value="' + member.id + '"><p>Proposed member: <strong>' + esc(member.name) + '</strong></p>' +
    selectField("Proposed role", "role", ["Chairperson", "Secretary", "Treasurer", "Member"].map(role => ({value:role,label:role})), member.role), "Create vote");
}
function openAccountMenu() {
  const member = data.members.find(row => row.id === currentPreviewMemberId);
  openModal("Preview account", "This local preview does not authenticate or verify this account.", "account-form",
    '<p><strong>' + esc(member ? member.name : "Preview member") + '</strong><br>' + esc(previewRole === "member" ? "Member view" : (member ? member.role + " workspace" : "Group official screen preview")) + '</p>' +
    (previewRole === "member" ? '<button class="button button-secondary" type="button" data-view="profile">My profile</button><button class="button button-secondary" type="button" data-view="privacy">Privacy and settings</button>' : '<button class="button button-secondary" type="button" data-view="settings">Group settings</button>') + '<a class="button button-secondary" href="#signin" data-action="close-modal">Switch account or sign out</a>', "Close");
}
function handleAction(action, element) {
  if (action === "start-preview") {
    const role = element.dataset.role;
    if (!["member", "official"].includes(role)) return;
    try { sessionStorage.setItem("jamiiPreviewRole", role); }
    catch (_) { return showToast("Preview mode is unavailable in this browser tab.", "error"); }
    window.location.hash = role === "member" ? "#member" : "#workspace";
    return;
  }
  if (action === "toggle-slideshow") { toggleHeroSlideshow(element); return; }
  if (action === "open-groups") { if (previewRole === "member") { activeView = "my-groups"; render(); } else window.location.hash = "#groups"; return; }
  if (action === "close-groups") { window.location.hash = "#workspace"; return; }
  if (action === "select-member-group") {
    const result = window.JamiiAPI.selectGroup(data, element.dataset.id);
    if (!result.ok) return showToast(result.error, "error");
    currentPreviewMemberId = Number(element.dataset.memberId) || currentPreviewMemberId;
    activeGroupAccountId = currentPreviewMemberId;
    previewRole = "member";
    saveData();
    activeView = "group-overview";
    render();
    return;
  }
  if (action === "select-group") {
    const result = window.JamiiAPI.selectGroup(data, element.dataset.id);
    if (!result.ok) return showToast(result.error, "error");
    saveData(); previewRole = "official"; currentPreviewMemberId = (data.members.find(member => member.role === "Chairperson") || data.members[0] || {}).id || 1; activeView = "overview"; window.location.hash = "#workspace"; return;
  }
  if (action === "new-invitation" || action === "replace-invitation") {
    if (!hasRole(["Chairperson"]) && !(hasRole(["Secretary"]) && data.settings.secretaryCanCreateInvites === true)) return showToast("Invitation creation is limited to the chairperson and an authorized secretary.", "error");
    const replaceId = action === "replace-invitation" ? Number(element.dataset.id) : 0;
    const defaultExpiry = new Date(); defaultExpiry.setDate(defaultExpiry.getDate() + 7);
    openModal(replaceId ? "Replace invitation link" : "Create invitation link", "Set a single-use or reusable request limit. New invitation links expire after seven days by default.", "invitation-form", '<input type="hidden" name="replaceId" value="' + replaceId + '">' + field("Maximum requests", "maxUses", "number", "20", 'min="1" max="1000" required') + field("Expiry date", "expiresAt", "date", defaultExpiry.toISOString().slice(0,10), 'min="' + localToday() + '" required') + '<p class="preview-callout">The preview cannot securely issue a production invitation. The backend will issue a separate revocable token.</p>', replaceId ? "Create replacement" : "Create invitation"); return;
  }
  if (action === "copy-invitation") {
    const inv = currentGroup().invitations.find(item => item.id === Number(element.dataset.id));
    if (!inv || !window.JamiiAPI.recordInvitationCopy(data, inv.id).ok) return showToast("This invitation is no longer active.", "error");
    saveData(); const link = inviteLink(inv);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(() => showToast("Invitation link copied."), () => window.prompt("Copy this invitation link", link)); else window.prompt("Copy this invitation link", link);
    render(); return;
  }
  if (action === "share-invitation") {
    const inv = currentGroup().invitations.find(item => item.id === Number(element.dataset.id));
    if (!inv || window.JamiiAPI.invitationStatus(inv) !== "Active") return showToast("This invitation is no longer active.", "error");
    const link = inviteLink(inv);
    if (navigator.share) navigator.share({ title: currentGroup().name + " invitation", text: "Request to join " + currentGroup().name + " on jamii.", url: link }).then(() => { inv.activity.unshift({ type: "Shared", at: new Date().toISOString() }); saveData(); render(); }, error => { if (error.name !== "AbortError") showToast("The invitation could not be shared from this browser.", "error"); });
    else if (navigator.clipboard?.writeText) navigator.clipboard.writeText(link).then(() => showToast("Sharing is unavailable here. Invitation link copied."), () => window.prompt("Copy this invitation link", link));
    else window.prompt("Copy this invitation link", link);
    return;
  }
  if (action === "revoke-invitation") {
    if (!hasRole(["Chairperson"])) return showToast("Only the chairperson preview account can revoke invitations.", "error");
    if (!window.confirm("Revoke this invitation link? Anyone who has not submitted a request will no longer be able to use it.")) return;
    return reportOperation(window.JamiiAPI.revokeInvitation(data, element.dataset.id), "Invitation revoked.", false);
  }
  if (action === "reject-member") {
    if (!hasRole(["Chairperson"])) return showToast("Only the chairperson preview account can reject join requests.", "error");
    if (!window.confirm("Reject this membership request?")) return;
    return reportOperation(window.JamiiAPI.rejectJoinRequest(data, element.dataset.id), "Membership request rejected.", false);
  }
  if (action === "add-contribution") return openContribution();
  if (action === "request-loan") return openLoanRequest();
  if (action === "new-meeting") return openMeeting();
  if (action === "new-vote") return openVote();
  if (action === "close-modal") return closeModal();
  if (action === "edit-rules") return openRulesEdit();
  if (action === "approve-member") {
    if (!hasRole(["Chairperson"])) return showToast("Only the chairperson preview account can approve join requests.", "error");
    if (!window.confirm("Approve this applicant for the group? They will be added as an ordinary member in this browser preview.")) return;
    reportOperation(window.JamiiAPI.approveJoinRequest(data, element.dataset.id), "Membership approved in this browser preview.", false);
  }
  if (action === "approve-loan") return approveLoan(element.dataset.id);
  if (action === "reject-loan") {
    if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the chairperson or treasurer preview account to review a loan.", "error");
    const id = Number(element.dataset.id);
    if (!window.confirm("Reject this loan application? This decision will be recorded in the preview.")) return;
    const result = window.JamiiAPI.decideLoanApplication(data, id, false);
    return reportOperation(result, "Loan application rejected in this browser preview.", false);
  }
  if (action === "cast-vote") {
    const result = window.JamiiAPI.castVote(data, element.dataset.voteId, element.dataset.option, currentPreviewMemberId);
    return reportOperation(result, "Vote saved in this browser preview.", false);
  }
  if (action === "close-vote") {
    const vote = data.votes.find(row => row.id === Number(element.dataset.id));
    if (!hasRole(["Chairperson"])) return showToast("Only the chairperson preview account can close a vote.", "error");
    if (!vote || vote.closes > localToday()) return showToast("This vote remains open until its deadline.", "error");
    if (!window.confirm("Close this vote and record its result?")) return;
    const result = window.JamiiAPI.closeVote(data, vote);
    return reportOperation(result, result.ok ? "Vote closed: " + vote.status + "." : result.error, false);
  }
  if (action === "flag-record") return openCorrection(element.dataset.id);
  if (action === "resolve-correction") {
    if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the treasurer or chairperson preview account to review corrections.", "error");
    const decision = element.dataset.decision;
    if (!window.confirm((decision === "Accepted" ? "Resolve" : "Decline") + " this correction request? The original contribution will remain in the history.")) return;
    return reportOperation(window.JamiiAPI.resolveContributionCorrection(data, element.dataset.id, decision), "Correction request marked " + decision.toLowerCase() + ".", false);
  }
  if (action === "loan-repayment") {
    if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the chairperson or treasurer preview account to record repayments.", "error");
    const loan = data.loans.find(row => row.id === Number(element.dataset.id));
    if (!loan || loan.status !== "Active") return showToast("Only active loans can receive repayments.", "error");
    const balance = window.JamiiAPI.loanBalance(loan);
    return openModal("Record a repayment", "This creates an individual record for a payment made outside jamii.", "repayment-form",
      '<input type="hidden" name="id" value="' + loan.id + '">' + field("Borrower", "member", "text", loan.member, "readonly") +
      field("Remaining balance", "balance", "text", money(balance), "readonly") + field("Amount (" + data.settings.currency + ")", "amount", "number", "", 'min="0.01" max="' + balance + '" step="0.01" required') +
      field("Date received", "date", "date", localToday(), "required") + field("Reference (optional)", "reference", "text", "", 'maxlength="120"'), "Save repayment");
  }
  if (action === "record-payout") return openPayout();
  if (action === "confirm-payout") {
    if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the treasurer or chairperson preview account to confirm a payout.", "error");
    if (!window.confirm("Confirm that this payout has been made outside jamii?")) return;
    return reportOperation(window.JamiiAPI.markPayoutPaid(data, element.dataset.id), "Payout marked paid in the local preview. No transfer was made.", false);
  }
  if (action === "copy-join-link") {
    const link = window.location.href.split("#")[0] + "#join";
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => showToast("Demo join link copied. Requests are saved only in this browser preview.")).catch(() => window.prompt("Copy the demo join link", link));
    else window.prompt("Copy the demo join link", link);
  }
  if (action === "back-to-top") { window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
  if (action === "account-menu") return openAccountMenu();
  if (action === "member-options") return openRoleProposal(element.dataset.id);
  if (action === "notifications") {
    if (previewRole === "member") { activeView = "notifications"; render(); return; }
    const layer = document.getElementById("modal-layer");
    layer.innerHTML = '<section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><h2 id="modal-title">Notifications</h2><p>Group activity and Jamii account updates.</p></div><button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></div><div class="modal-content"><div class="empty-state"><div class="empty-icon">♧</div><h3>Notifications are not connected yet</h3><p>Join approvals, account security events, and group updates will appear here once Jamii notification services are connected. Phone verification and security alerts are planned for SMS; other SMS alerts can be configured by each group.</p></div></div><div class="modal-actions"><button class="button button-secondary" type="button" data-action="close-modal">Close</button></div></section>';
    layer.hidden = false;
    layer.querySelector("button").focus();
  }
}
document.addEventListener("click", event => {
  const nav = event.target.closest("[data-view]");
  if (nav) {
    closeModal();
    activeView = nav.dataset.view;
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("mobile-menu").setAttribute("aria-expanded", "false");
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  const actionElement = event.target.closest("[data-action]");
  if (actionElement) handleAction(actionElement.dataset.action, actionElement);
});
document.addEventListener("input", event => {
  if (event.target.matches("[data-code-digit]")) {
    const rawDigits = event.target.value.replace(/\D/g, "");
    const entry = event.target.closest(".auth-code-entry");
    const digits = Array.from(entry.querySelectorAll("[data-code-digit]"));
    const start = Number(event.target.dataset.codeIndex);
    if (rawDigits.length > 1) Array.from(rawDigits.slice(0, 6 - start)).forEach((digit, offset) => { digits[start + offset].value = digit; });
    else event.target.value = rawDigits;
    const status = document.getElementById("signin-status");
    if (status) { status.hidden = true; status.classList.remove("is-error", "is-unavailable"); }
    syncVerificationCode(Boolean(event.target.value));
    return;
  }
  if (event.target.id !== "contribution-search") return;
  contributionSearch = event.target.value;
  const cursor = event.target.selectionStart;
  render();
  const nextInput = document.getElementById("contribution-search");
  if (nextInput) { nextInput.focus(); nextInput.setSelectionRange(cursor, cursor); }
});
document.addEventListener("paste", event => {
  const input = event.target.closest("[data-code-digit]");
  if (!input) return;
  const entry = input.closest(".auth-code-entry");
  const digits = Array.from(entry.querySelectorAll("[data-code-digit]"));
  const start = Number(input.dataset.codeIndex);
  const pasted = (event.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6 - start);
  if (!pasted) return;
  event.preventDefault();
  Array.from(pasted).forEach((digit, offset) => { digits[start + offset].value = digit; });
  syncVerificationCode(true);
});
document.addEventListener("keydown", event => {
  const input = event.target.closest("[data-code-digit]");
  if (!input) return;
  const digits = Array.from(input.closest(".auth-code-entry").querySelectorAll("[data-code-digit]"));
  const index = Number(input.dataset.codeIndex);
  if (event.key === "Backspace" && !input.value && index > 0) { digits[index - 1].focus(); return; }
  if (event.key === "ArrowLeft" && index > 0) { event.preventDefault(); digits[index - 1].focus(); }
  if (event.key === "ArrowRight" && index < digits.length - 1) { event.preventDefault(); digits[index + 1].focus(); }
});
document.addEventListener("change", event => {
  if (event.target.id === "contribution-status") { contributionStatus = event.target.value; render(); }
  if (event.target.name === "otpChannel" && event.target.form?.id === "register-form") {
    const email = event.target.form.elements.recoveryEmail;
    const label = email?.previousElementSibling;
    if (email) email.required = event.target.value === "email";
    if (label) label.textContent = event.target.value === "email" ? "Email address (required for code delivery)" : "Email for account recovery (optional)";
  }
  if (event.target.name === "country" && ["group-create-form", "settings-form"].includes(event.target.form?.id)) {
    const currencies = { Kenya: "KES", Uganda: "UGX", Tanzania: "TZS", Rwanda: "RWF" };
    const currency = event.target.form.elements.currency;
    if (currency) currency.value = currencies[event.target.value] || "";
  }
});
document.addEventListener("submit", submitForm);
document.getElementById("modal-layer").addEventListener("click", event => { if (event.target.id === "modal-layer") closeModal(); });
document.getElementById("mobile-menu").addEventListener("click", () => {
  const sidebar = document.getElementById("sidebar");
  const open = sidebar.classList.toggle("open");
  document.getElementById("mobile-menu").setAttribute("aria-expanded", String(open));
});
document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });
document.getElementById("today-label").textContent = new Date().toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
try { render(); } catch (error) { dismissInitialSkeleton(); throw error; }
window.addEventListener("hashchange", () => {
  if (window.location.hash === "#signin") activeGroupAccountId = null;
  if (["#features", "#group-types", "#how-it-works", "#landing-shell", "#join-shell", "#groups-shell", "#main"].includes(window.location.hash)) return;
  joinRequestSent = false;
  render();
});
