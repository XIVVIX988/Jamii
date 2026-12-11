const seed = window.JamiiSeed;
let data = window.JamiiAPI.load(seed);
let activeView = "overview";
let joinRequestSent = false;
let previewRole = "member";
let currentPreviewMemberId = 4;
let contributionSearch = "";
let contributionStatus = "all";
function saveData() {
  const result = window.JamiiAPI.save(data);
  if (!result.ok) showToast(result.error, "error");
  return result.ok;
}
function esc(value) { return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
function money(value) { return "KES " + (Math.round(Number(value || 0) * 100) / 100).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function shortDate(value) {
  if (!value) return "—";
  const date = new Date(value + "T12:00:00");
  return date.toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
}
function initials(name) { return String(name).split(/\s+/).map(part => part[0] || "").join("").slice(0, 2).toUpperCase(); }
function totalContributions() { return data.contributions.filter(item => item.status === "Confirmed").reduce((sum, item) => sum + Number(item.amount || 0), 0); }
function totalLoans() { return data.loans.filter(item => item.status === "Active").reduce((sum, item) => sum + window.JamiiAPI.loanBalance(item), 0); }
function estimatedGroupSavings() {
  const paidPayouts = data.payouts.filter(item => item.status === "Paid").reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const disbursedPrincipals = data.loans.reduce((sum, item) => sum + Number(item.principal || item.amount || 0), 0);
  const receivedRepayments = data.loans.reduce((sum, loan) => sum + loan.repayments.reduce((sub, repayment) => sub + Number(repayment.amount || 0), 0), 0);
  return Math.round((totalContributions() - paidPayouts - disbursedPrincipals + receivedRepayments) * 100) / 100;
}
function currentCycleContributions() { return data.contributions.filter(item => item.cycleId === data.merryCycle.id && item.status === "Confirmed"); }
function currentCyclePaidMembers() {
  const amounts = new Map();
  currentCycleContributions().forEach(item => amounts.set(item.memberId, (amounts.get(item.memberId) || 0) + Number(item.amount || 0)));
  return Array.from(amounts.values()).filter(value => value >= Number(data.merryCycle.contributionAmount)).length;
}
function activeMembers() { return data.members.filter(item => item.status === "Active"); }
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
  const chart = '<svg class="chart" viewBox="0 0 620 190" role="img" aria-label="Confirmed contribution totals over the last six months"><defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#70a77b" stop-opacity=".22"/><stop offset="1" stop-color="#70a77b" stop-opacity="0"/></linearGradient></defs><line class="chart-grid" x1="38" y1="48" x2="610" y2="48"/><line class="chart-grid" x1="38" y1="103" x2="610" y2="103"/><line class="chart-grid" x1="38" y1="158" x2="610" y2="158"/><text class="chart-label" x="2" y="51">' + money(maxValue) + '</text><text class="chart-label" x="3" y="106">' + money(Math.round(maxValue / 2)) + '</text><text class="chart-label" x="20" y="161">0</text><path class="chart-fill" d="' + areaPath + '"/><path class="chart-line" d="' + linePath + '"/>' + points.map(point => '<circle class="chart-point" cx="' + point.x + '" cy="' + point.y + '" r="3"/>').join("") + trend.map((item, index) => '<text class="chart-label" text-anchor="middle" x="' + points[index].x + '" y="180">' + esc(item.label) + '</text>').join("") + '</svg>';
  const activity = activityRows();
  const voteCard = vote
    ? '<div class="vote-card"><div class="vote-topline"><span class="status-pill">Voting open</span><span class="vote-meta">Closes ' + shortDate(vote.closes) + '</span></div><p class="vote-question">' + esc(vote.question) + '</p><div class="vote-meta">' + vote.total + ' of ' + vote.eligibleMemberIds.length + ' members have voted · ' + (vote.anonymous ? "Anonymous" : "Named") + '</div><div class="vote-actions">' + vote.options.map((option, index) => '<button class="vote-option" data-action="cast-vote" data-option="' + index + '" data-vote-id="' + vote.id + '">' + esc(option) + '</button>').join("") + '</div></div>'
    : '<div class="empty-state"><div class="empty-icon">◉</div><h3>No open votes</h3><p>New group decisions will appear here.</p><button class="button button-secondary button-small" data-action="new-vote">Create a vote</button></div>';
  const cyclePercent = active.length ? Math.min(100, Math.round(paid / active.length * 100)) : 0;
  const payoutLabel = payout ? esc(payout.member) + " · " + shortDate(payout.date) : "Not scheduled";
  const meetingLabel = meeting ? esc(meeting.title) + " · " + shortDate(meeting.date) + " · " + esc(meeting.time) : "No upcoming meeting";
  const rows = data.contributions.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  return pageHeading(new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long" }), "Group overview", "A clear picture of " + esc(data.groups.find(group => group.id === data.selectedGroupId).name) + ".", '<button class="button button-primary" data-action="add-contribution"><span class="plus">+</span>Record contribution</button>') +
    '<div class="summary-grid"><article class="summary-card"><div class="summary-card-head"><span>Total contributions</span><span class="summary-icon">↙</span></div><div class="summary-value">' + money(totalContributions()) + '</div><p class="summary-foot">Confirmed records only</p></article><article class="summary-card"><div class="summary-card-head"><span>Active members</span><span class="summary-icon">♧</span></div><div class="summary-value">' + active.length + '</div><p class="summary-foot">' + data.members.length + ' total member records</p></article><article class="summary-card"><div class="summary-card-head"><span>Loans outstanding</span><span class="summary-icon">↗</span></div><div class="summary-value">' + money(totalLoans()) + '</div><p class="summary-foot">' + data.loans.filter(item => item.status === "Active").length + ' active loans</p></article><article class="summary-card"><div class="summary-card-head"><span>Upcoming payout</span><span class="summary-icon">◎</span></div><div class="summary-value" style="font-size:18px">' + (payout ? money(payout.amount) : "—") + '</div><p class="summary-foot">' + payoutLabel + '</p></article></div>' +
    '<div class="metrics-row"><div class="metric-box"><small>Estimated savings from recorded activity</small><strong>' + money(estimatedGroupSavings()) + '</strong></div><div class="metric-box"><small>Contribution amount still due this cycle</small><strong>' + money(dueTotal) + '</strong></div><div class="metric-box"><small>Pending approvals</small><strong>' + pendingApprovals + '</strong></div></div>' +
    '<p class="field-hint">Estimated savings use recorded contribution, paid payout, loan principal, and repayment entries. They do not represent a bank balance.</p>' +
    '<div class="dashboard-grid"><div>' +
      panel("Contribution trend", trend.some(item => item.total > 0) ? '<div class="chart-wrap">' + chart + '</div><div class="chart-footer"><span class="chart-legend"></span>Confirmed contributions · KES' : '<div class="empty-state"><h3>No confirmed contributions yet</h3><p>Confirm contribution records to see the monthly trend.</p></div>', '<button class="text-link" data-view="merry">View contributions →</button>') +
      panel('<span class="section-heading">Recent group activity <span class="count">' + rows.length + '</span></span>', activity, '<button class="text-link" data-view="merry">View all →</button>') +
    '</div><div>' +
      panel("Merry-go-round progress", '<div class="cycle-card"><div class="cycle-date"><b>' + paid + '</b><small>of ' + active.length + '</small></div><div class="cycle-copy"><strong>' + esc(data.merryCycle.name) + '</strong><small>' + money(data.merryCycle.contributionAmount) + ' per member · ' + money(dueTotal) + ' outstanding this cycle</small><div class="progress-track"><span style="width:' + cyclePercent + '%"></span></div><div class="progress-caption"><span>' + paid + ' members fully paid</span><span>' + cyclePercent + '%</span></div></div></div>') +
      panel("Pending approvals", '<div class="metric-box"><small>Join requests and loan applications</small><strong>' + pendingApprovals + '</strong></div><div style="margin-top:12px"><button class="button button-secondary button-small" data-view="members">Review group requests</button></div>') +
      panel("Next meeting", '<p class="subhead">' + meetingLabel + '</p><div style="margin-top:12px"><button class="button button-secondary button-small" data-view="meetings">Open meeting records</button></div>') +
      panel("Pending vote", voteCard, '<button class="text-link" data-view="votes">All votes →</button>') +
    '</div></div>' +
    '<div class="page-section">' + panel("Latest contribution records", rows.length ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>MEMBER</th><th>DATE</th><th>TYPE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>' + rows.map(row => '<tr><td><div class="member-cell"><span class="mini-avatar">' + initials(row.member) + '</span>' + esc(row.member) + '</div></td><td>' + shortDate(row.date) + '</td><td>' + esc(row.purpose) + '</td><td>' + money(row.amount) + '</td><td><span class="status-dot ' + (row.status !== "Confirmed" ? "overdue" : "") + '">' + esc(row.status) + '</span></td></tr>').join("") + '</tbody></table></div>' : '<div class="empty-state"><h3>No contribution records</h3><p>Record a contribution to start this group’s history.</p><button class="button button-primary button-small" data-action="add-contribution">Add contribution</button></div>') + '</div>';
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
  if (!rows.length) return '<div class="empty-state"><h3>No loan applications</h3><p>New applications will appear here for officer review.</p></div>';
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
      controls = '<div class="vote-actions">' + vote.options.map((option, index) => '<button class="vote-option" ' + (canVote ? "" : "disabled") + ' data-action="cast-vote" data-option="' + index + '" data-vote-id="' + vote.id + '">' + esc(option) + '</button>').join("") + '</div>' + (!canVote ? '<p class="field-hint">' + (vote.closes < today ? 'This vote is being closed.' : !vote.eligibleMemberIds.includes(currentPreviewMemberId) ? 'This demo account is not eligible for this vote.' : vote.participants.includes(currentPreviewMemberId) ? 'You have already voted from this demo account.' : 'Choose an option to record your vote.') + '</p>' : '') + (previewRole === "officer" ? '<button class="text-link" data-action="close-vote" data-id="' + vote.id + '" ' + (vote.closes > today ? 'disabled title="Available after the deadline"' : '') + '>Close vote and record outcome</button>' : '');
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
  return pageHeading("Group administration", "Members", "Manage membership requests and officer roles.", '<button class="button button-primary" data-action="copy-join-link"><span class="plus">+</span>Copy join link</button>') +
    '<div class="rules-note">Anyone with the group link can request to join. Applicants must accept the website terms and group rules. The chairperson confirms each request before access is granted.</div>' +
    '<div class="split-panels"><div>' + panel('<span class="section-heading">Join requests <span class="count">' + data.pending.length + '</span></span>', data.pending.length ? data.pending.map(p => '<div class="member-card"><span class="mini-avatar">?</span><div class="member-info"><strong>' + esc(p.name) + '</strong><small>' + esc(p.phone) + ' · ' + esc(p.requested) + ' · Terms accepted</small></div>' + (hasRole(["Chairperson"]) ? '<button class="button button-primary button-small" data-action="approve-member" data-id="' + p.id + '">Review request</button>' : '<span class="status-pill pending">Pending chairperson</span>') + '</div>').join("") : '<div class="empty-state"><div class="empty-icon">♧</div><h3>No pending requests</h3><p>New join requests will appear here for chairperson review.</p></div>') + '</div><div>' + panel("Officer roles", '<div class="activity-list">' + data.members.filter(m => m.role !== "Member").map(m => '<div class="activity-row"><span class="mini-avatar">' + initials(m.name) + '</span><div class="activity-copy"><strong>' + esc(m.role) + '</strong><small>' + esc(m.name) + '</small></div><span class="status-pill">Officer</span></div>').join("") + '</div><p class="field-hint" style="margin-top:12px">Select a member below to propose a role change for a group vote.</p>') + '</div></div>' +
    '<div class="page-section">' + panel('<span class="section-heading">Group members <span class="count">' + activeMembers().length + '</span></span>', '<div class="member-grid">' + activeMembers().map(m => '<div class="member-card"><span class="mini-avatar">' + initials(m.name) + '</span><div class="member-info"><strong>' + esc(m.name) + '</strong><small>' + esc(m.role) + '</small></div>' + (previewRole === "officer" && hasRole(["Chairperson"]) ? '<button class="member-menu" type="button" data-action="member-options" data-id="' + m.id + '" aria-label="Propose a role change for ' + esc(m.name) + '">···</button>' : '') + '</div>').join("") + '</div>') + '</div>';
}
function rulesPage() {
  return pageHeading("Group administration", "Group rules", "The current rules are available to every member.", '<button class="button button-primary" data-action="edit-rules"><span class="plus">+</span>Propose a rule change</button>') +
    '<div class="rules-note">Applicants must accept these rules before the chairperson can approve their membership. Changes are recorded and require a group vote.</div>' +
    '<div class="rules-grid">' + ["Contributions", "Merry-go-round", "Loans", "Membership"].map(category => '<section>' + panel(category, data.rules.filter(rule => rule.category === category).map(rule => '<article class="rule-card"><h3>' + esc(rule.title) + '</h3><p>' + esc(rule.text) + '</p></article>').join("") || '<p class="subhead">No rules in this category yet.</p>') + '</section>').join("") + '</div>' +
    '<div class="page-section split-panels">' + panel("Group settings", '<div class="activity-list"><div class="activity-row"><span class="activity-icon">▣</span><div class="activity-copy"><strong>Language</strong><small>English</small></div></div><div class="activity-row"><span class="activity-icon">K</span><div class="activity-copy"><strong>Currency</strong><small>KES · Kenyan shillings</small></div></div><div class="activity-row"><span class="activity-icon">◉</span><div class="activity-copy"><strong>Contribution visibility</strong><small>' + esc(data.settings.contributionVisibility) + '</small></div></div><div class="activity-row"><span class="activity-icon">☷</span><div class="activity-copy"><strong>Loan approval</strong><small>' + esc(data.settings.loanApproval) + '</small></div></div></div>') + panel("Rule history", '<div class="activity-row"><span class="activity-icon">✓</span><div class="activity-copy"><strong>Current rules adopted</strong><small>Version history is prepared for votes.</small></div></div><p class="subhead" style="margin:10px 0 0">Published rule text is available to members and applicants in this preview.</p>') + '</div>';
}
function settingsPage() {
  return pageHeading("Group administration", "Group settings", "Set contribution visibility and decision thresholds for this preview group.") +
    '<form id="settings-form" class="settings-form"><section class="panel"><div class="panel-head"><div><h2>Group information</h2><p>Preview group identity and locale</p></div></div><div class="panel-content"><div class="form-row">' + field("Group name", "groupName", "text", data.groups.find(group => group.id === data.selectedGroupId).name, 'required minlength="2" maxlength="100"') + selectField("Currency", "currency", [{value:"KES",label:"KES · Kenyan shillings"}], data.settings.currency) + '</div><p class="field-hint">English is the only interface language in this build.</p></div></section>' +
    '<section class="panel"><div class="panel-head"><div><h2>Financial visibility</h2><p>Control which contribution details members can see</p></div></div><div class="panel-content">' + selectField("Contribution visibility", "contributionVisibility", [{value:"Members and officers",label:"All active members and officers"},{value:"Self and officers",label:"Each member and group officers"}], data.settings.contributionVisibility) + '</div></section>' +
    '<section class="panel"><div class="panel-head"><div><h2>Voting rules</h2><p>Thresholds apply to newly created group decisions</p></div></div><div class="panel-content"><div class="form-row">' + field("Quorum (%)", "quorum", "number", data.settings.quorum, 'min="1" max="100" required') + field("Approval threshold (%)", "approvalThreshold", "number", data.settings.approvalThreshold, 'min="1" max="100" required') + '</div>' + selectField("Loan approval", "loanApproval", [{value:"Officer decision",label:"Designated officers"},{value:"Group vote",label:"Group vote"}], data.settings.loanApproval) + '</div></section>' +
    '<div class="settings-submit"><span class="field-hint">Changes are saved in this browser’s preview only.</span><button class="button button-primary" type="submit">Save settings</button></div></form>';
}
function render() {
  const route = window.location.hash || "#home";
  const isJoinRequest = route === "#join";
  const isLanding = route === "#home";
  const isSignin = route === "#signin";
  const isMember = route === "#member" || route === "#member-rules";
  const isMemberRules = route === "#member-rules";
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
  if (isMember) { previewRole = "member"; activeView = isMemberRules ? "rules" : "overview"; }
  if (isWorkspace) previewRole = "officer";
  const today = new Date().toISOString().slice(0, 10);
  let expiredVote = false;
  data.votes.filter(vote => vote.status === "Open" && vote.closes < today).forEach(vote => {
    if (window.JamiiAPI.closeVote(data, vote).ok) expiredVote = true;
  });
  if (expiredVote) saveData();
  document.querySelector(".app-shell").classList.toggle("member-mode", previewRole === "member");
  const accountMember = data.members.find(member => member.id === currentPreviewMemberId);
  const group = data.groups.find(item => item.id === data.selectedGroupId) || data.groups[0];
  document.querySelector(".group-label strong").textContent = group.name;
  document.querySelector(".group-label small").textContent = activeMembers().length + " members · " + group.currency + " · preview";
  document.querySelector(".group-preview-tag").textContent = "Single preview group";
  document.querySelector(".sidebar .profile-name strong").textContent = accountMember ? accountMember.name : "Preview member";
  document.querySelector(".sidebar .profile-name small").textContent = previewRole === "member" ? "Member preview" : (accountMember ? accountMember.role : "Officer preview");
  updateHeading();
  const container = document.getElementById("page-content");
  const views = { overview, merry: merryPage, loans: loansPage, meetings: meetingsPage, votes: votesPage, members: membersPage, rules: rulesPage, settings: settingsPage };
  container.innerHTML = isMemberRules ? memberRulesPage() : previewRole === "member" ? memberPage() : (views[activeView] || overview)();
  document.getElementById("vote-count").textContent = data.votes.filter(v => v.status === "Open").length || "";
  document.getElementById("vote-count").style.display = data.votes.some(v => v.status === "Open") ? "" : "none";
}
function renderLanding(signin) {
  const shell = document.getElementById("landing-shell");
  shell.innerHTML = '<header class="landing-nav"><a class="landing-brand" href="#home" aria-label="jamii home"><span class="landing-brand-mark">J</span><span><strong>jamii</strong><small>Growing Together</small></span></a><a class="button button-secondary" href="#signin">Sign in</a></header>' +
    (signin ? '<section class="signin-layout"><div class="signin-copy"><p class="eyebrow">Member access</p><h1>Welcome back.</h1><p class="subhead">Enter the phone number linked to your group account. After verification, jamii will open the right view for your approved group role.</p><form class="signin-card" id="signin-form"><label class="auth-label" for="signin-phone">Phone number</label><div class="phone-entry"><span aria-hidden="true">+254</span><input id="signin-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="7XX XXX XXX" minlength="9" maxlength="12" required></div><p class="auth-hint">Use the Kenyan number registered with your chama.</p><button class="button button-primary auth-submit" type="submit">Continue with phone <span aria-hidden="true">→</span></button><p id="signin-status" class="auth-status" role="status" aria-live="polite" hidden></p></form><p class="signin-switch">Joining a group for the first time? <a href="#join">Use your group invitation</a></p><a class="signin-back" href="#home">← Back to jamii home</a></div><aside class="signin-aside"><img src="assets/jamii-logo.png" alt="jamii logo with the Growing Together tagline"><div class="signin-aside-copy"><span class="eyebrow">Growing Together</span><p>Stay connected to your group’s contributions, meetings, and decisions.</p></div></aside></section>' :
    '<section class="landing-hero"><div class="landing-copy"><p class="eyebrow">For chamas moving forward together</p><h1>Bring your group’s money and decisions into view.</h1><p class="landing-lede">jamii gives chama members one place to follow merry-go-round contributions and payouts, loan requests, meetings, group rules, and votes. Members can see where the group stands, while chairpersons, secretaries, and treasurers manage shared records.</p><div class="landing-actions"><a class="button button-primary" href="#signin">Sign in to your group <span aria-hidden="true">→</span></a><a class="button button-secondary" href="#join">Request to join a group</a></div><p class="landing-note">For members and group officers · English · Kenyan shillings (KES)</p></div><div class="landing-visual"><img src="assets/jamii-logo.png" alt="jamii logo with the Growing Together tagline"><div class="visual-caption"><span class="visual-spark">✳</span><span><strong>Your group, in sync.</strong><small>Contribute · decide · grow together</small></span></div></div></section>' +
    '<section class="landing-intro"><p class="eyebrow">One shared picture</p><h2>Less chasing updates. More confidence in the plan.</h2><p>When contribution dates, loan terms, minutes, and decisions live in separate notebooks and chat threads, it can be hard for everyone to know what has happened. jamii brings these group records into a single, organized workspace that members can check and officers can keep up to date.</p></section>' +
    '<section class="landing-tools"><article><span class="tool-index">01 / SAVE TOGETHER</span><div class="tool-icon">↻</div><h3>Merry-go-rounds</h3><p>Keep the agreed contribution amount, cycle dates, member order, and payout schedule together. Review who has a confirmed contribution and which payouts are scheduled or recorded as paid.</p><ul><li>See cycle progress at a glance</li><li>Keep each member’s place in the rotation visible</li><li>Record a payout after the group makes it outside the app</li></ul></article><article><span class="tool-index">02 / SUPPORT MEMBERS</span><div class="tool-icon">↗</div><h3>Loans with clear terms</h3><p>Members can submit a loan request for officers to review. An approved request can record the agreed flat rate, total due, installment dates, and each repayment as its own entry.</p><ul><li>Keep requests separate from approved loans</li><li>Review principal, total due, paid amount, and balance</li><li>Choose officer approval or a group vote</li></ul></article><article><span class="tool-index">03 / KEEP THE RECORD</span><div class="tool-icon">▤</div><h3>Meetings and minutes</h3><p>Keep meeting dates, attendance, discussion notes, decisions, and assigned action items in the group workspace so members can return to what was agreed.</p><ul><li>See upcoming meetings and previous notes</li><li>Record who attended</li><li>Capture decisions and the person responsible for each next step</li></ul></article><article><span class="tool-index">04 / DECIDE AS A GROUP</span><div class="tool-icon">◉</div><h3>Votes and group rules</h3><p>Put a group question to a vote with options, a closing date, eligible voters, and configurable quorum and approval thresholds. Keep the current rules available to members.</p><ul><li>Set named or anonymous voting for each vote</li><li>Make quorum and approval rules configurable</li><li>Propose rule changes for a group decision</li></ul></article></section>' +
    '<section class="landing-how"><div class="landing-section-heading"><p class="eyebrow">Getting started</p><h2>A clear path from group link to group updates.</h2><p>Joining is designed around your group’s own rules and its chosen officers.</p></div><div class="how-steps"><article><span>1</span><h3>Get your group link</h3><p>A member shares the group’s invitation link with someone who wants to join.</p></article><article><span>2</span><h3>Review and request access</h3><p>The applicant reads the website terms and the group rules. Both must be accepted before a request can be submitted.</p></article><article><span>3</span><h3>Chairperson confirms</h3><p>The chairperson reviews pending requests and confirms who may join the group.</p></article><article><span>4</span><h3>Follow the group together</h3><p>After joining, members can check the records, meeting notes, rules, and eligible group votes.</p></article></div></section>' +
    '<section class="landing-roles"><div class="roles-copy"><p class="eyebrow">A place for every role</p><h2>Members stay informed. Officers keep the group moving.</h2><p>jamii is organized around the responsibilities many chamas already have. Everyone can share a clearer view of group activity, while administrative tasks sit with the officers assigned to them.</p><a class="text-link" href="#signin">Choose your view <span aria-hidden="true">→</span></a></div><div class="role-cards"><article><h3>Members</h3><p>Check your confirmed contributions, personal loan information, upcoming meetings, current group rules, and votes you are eligible to take part in.</p></article><article><h3>Chairperson</h3><p>Review join requests, coordinate group administration, and keep group decisions and rules moving through the agreed process.</p></article><article><h3>Secretary</h3><p>Maintain meeting records, attendance, decisions, and action items so the group can refer back to them.</p></article><article><h3>Treasurer</h3><p>Maintain contribution, payout, loan, and repayment records so members can see the group’s recorded financial activity.</p></article></div></section>' +
    '<section class="landing-transparency"><div><p class="eyebrow">Clear records matter</p><h2>Know what a number means.</h2><p>Contribution totals include records marked confirmed. Loan balances come from the agreed repayment total and the repayment entries recorded against it. A scheduled payout is not the same as a payout marked paid.</p><p>jamii helps organize records and decisions. The group still agrees its rules and terms, confirms entries, and makes any money transfer through its chosen method outside the current preview.</p></div><aside><strong>Built for the way your group works</strong><ul><li>English interface</li><li>Kenyan shillings (KES)</li><li>Configurable group voting</li><li>Group rules alongside group records</li><li>Responsive website experience</li></ul></aside></section>' +
    '<section class="landing-faq"><div class="landing-section-heading"><p class="eyebrow">Good to know</p><h2>Questions groups may have.</h2></div><details><summary>Can members see group information without asking an officer?</summary><p>The member view is intended to bring relevant group updates, meeting records, rules, and eligible votes into one place. Contribution visibility can be set for members and officers or limited to each member and officers.</p></details><details><summary>Does jamii move or hold our money?</summary><p>No. The current website preview records contributions, payouts, and repayments that a group says happened outside the site. It does not accept deposits, issue loans, or transfer money.</p></details><details><summary>Can our group decide how votes work?</summary><p>Yes. The preview supports vote-by-vote choices for named or anonymous ballots and group settings for quorum and approval thresholds. Your group should agree its rules before using them for real decisions.</p></details><details><summary>Is this preview ready for real group accounts?</summary><p>No. This build uses sample accounts and browser-local data. It does not yet provide shared accounts, phone verification, server-enforced officer permissions, or delivery of join requests to a chairperson.</p></details></section>' +
    '<section class="landing-cta"><p class="eyebrow">Your future, your money, your community.</p><h2>Bring your group into the conversation.</h2><p>Open the preview to explore a member or officer view, or request to join a group using its invitation link.</p><div class="landing-actions"><a class="button button-primary" href="#signin">Explore the preview</a><a class="button button-secondary" href="#join">Request to join a group</a></div><small>Sample information only · No live accounts · No payments</small></section>') +
    '<footer class="landing-footer"><span>jamii</span><span>Growing Together · Your future, your money, your community.</span><span>Preview only · No accounts or payments</span></footer>';
}
function memberPage() {
  const member = data.members.find(item => item.id === currentPreviewMemberId) || data.members[data.members.length - 1];
  const myContribution = data.contributions.filter(item => item.member === member.name).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const myLoan = data.loans.find(item => item.memberId === member.id && item.status === "Active");
  const meeting = upcomingMeeting();
  const myVotes = data.votes.filter(vote => vote.status === "Open" && vote.eligibleMemberIds.includes(member.id));
  return '<section class="member-welcome"><div><p class="eyebrow">Member view · Umoja Circle</p><h1>Welcome, ' + esc(member.name) + '</h1><p class="subhead">Here’s the latest from your group.</p></div><a class="button button-secondary" href="#signin">Switch account view</a></section>' +
    '<section class="summary-grid"><article class="summary-card"><div class="summary-card-head">My confirmed contributions <span class="summary-icon">↗</span></div><div class="summary-value">' + money(myContribution) + '</div><p class="summary-foot">Confirmed records only</p></article><article class="summary-card"><div class="summary-card-head">My loan balance <span class="summary-icon">⌁</span></div><div class="summary-value">' + money(myLoan ? window.JamiiAPI.loanBalance(myLoan) : 0) + '</div><p class="summary-foot">' + (myLoan ? esc(myLoan.status) + ' · total due ' + money(myLoan.totalDue) : 'No active loan') + '</p></article><article class="summary-card"><div class="summary-card-head">Next group meeting <span class="summary-icon">▤</span></div><div class="summary-value member-date">' + esc(meeting ? shortDate(meeting.date) : '—') + '</div><p class="summary-foot">' + esc(meeting ? meeting.title : 'No upcoming meeting') + '</p></article><article class="summary-card"><div class="summary-card-head">Open votes <span class="summary-icon">◉</span></div><div class="summary-value">' + myVotes.length + '</div><p class="summary-foot">Your voice helps shape the group</p></article></section>' +
    '<section class="member-columns"><div class="panel"><div class="panel-head"><div><h2>Group updates</h2><p>Recent activity shared with members</p></div></div><div class="panel-content"><div class="member-update"><span class="update-icon">↻</span><span><strong>' + esc(data.merryCycle.name) + '</strong><small>Monthly contribution and payout rotation</small></span></div><div class="member-update"><span class="update-icon">▤</span><span><strong>' + esc(meeting ? meeting.title : 'Group meetings') + '</strong><small>' + esc(meeting ? shortDate(meeting.date) + ' · ' + ((meeting.attendees || []).length || meeting.attendance || 0) + ' members recorded' + (meeting.notes ? ' · ' + meeting.notes : '') : 'No upcoming meeting.') + '</small></span></div><div class="member-update"><span class="update-icon">☷</span><span><strong>Group rules</strong><small>' + data.rules.length + ' current rules guide how your group works.</small></span><a class="text-link" href="#member-rules">View</a></div></div></div><div class="panel"><div class="panel-head"><div><h2>Votes to review</h2><p>Group decisions in progress</p></div></div><div class="panel-content">' + (myVotes.map(vote => '<div class="member-update"><span class="update-icon">◉</span><span><strong>' + esc(vote.question) + '</strong><small>Closes ' + esc(shortDate(vote.closes)) + '</small><span class="vote-actions">' + vote.options.map((option, index) => '<button class="vote-option" ' + (vote.participants.includes(member.id) || vote.closes < localToday() ? 'disabled' : '') + ' data-action="cast-vote" data-option="' + index + '" data-vote-id="' + vote.id + '">' + esc(option) + '</button>').join("") + '</span></span></div>').join('') || '<p class="subhead">No open votes are available to your account.</p>') + '</div></div></section>' +
    '<section class="member-columns"><div>' + panel("My contribution history", data.contributions.filter(item => item.memberId === member.id).length ? recordTable(data.contributions.filter(item => item.memberId === member.id).sort((a,b) => b.date.localeCompare(a.date)), "contributions") : '<div class="empty-state"><h3>No contributions recorded for you yet</h3><p>Your group’s confirmed contribution records will appear here.</p></div>') + '</div><div>' + panel("Request a group loan", '<p class="subhead">Send an application for the group officers to review.</p><button class="button button-secondary button-small" data-action="request-loan">Apply for a loan</button>') + panel("Privacy", '<p class="subhead">Private loan details are visible only to you and designated group officers.</p>') + '</div></section>' +
    '<div class="member-footer"><span>Member access</span><span>Preview data is stored only in this browser.</span></div>';
}
function memberRulesPage() {
  return pageHeading("Member access", "Group rules", "Current rules for " + esc((data.groups.find(group => group.id === data.selectedGroupId) || data.groups[0]).name) + ".", '<a class="button button-secondary" href="#member">← Back to my group</a>') +
    '<div class="rules-grid">' + ["Contributions", "Merry-go-round", "Loans", "Membership"].map(category => '<section>' + panel(category, data.rules.filter(rule => rule.category === category).map(rule => '<article class="rule-card"><h3>' + esc(rule.title) + '</h3><p>' + esc(rule.text) + '</p></article>').join("") || '<p class="subhead">No rules in this category yet.</p>') + '</section>').join("") + '</div>';
}
function renderJoinPage() {
  const shell = document.getElementById("join-shell");
  const rules = data.rules.map((rule, index) => '<article class="join-rule"><span class="meeting-date">' + (index + 1) + ' · ' + esc(rule.category) + '</span><strong>' + esc(rule.title) + '</strong><p>' + esc(rule.text) + '</p></article>').join("");
  shell.innerHTML = '<section class="join-card"><a class="join-brand" href="#home"><span class="brand-mark" aria-hidden="true">J</span><span><strong>jamii</strong><small>Growing Together</small></span></a>' +
    (joinRequestSent ? '<div class="join-success"><span class="summary-icon">✓</span><h1>Request saved</h1><p>This browser preview saved your request locally. The chairperson will not receive it until jamii is connected to a shared backend.</p></div>' :
    '<p class="eyebrow">Umoja Circle · KES</p><h1>Request to join this chama</h1><p class="subhead">Review the group rules and accept both sets of terms. The chairperson confirms requests before group records are available.</p><div class="join-rules">' + rules + '</div><form class="modal-form" id="join-form">' +
    field("Your name", "name", "text", "", 'required maxlength="80"') + field("Phone number", "phone", "tel", "", 'required maxlength="24" autocomplete="tel"') +
    '<label class="check-row"><input type="checkbox" name="websiteTerms" value="yes" required><span>I accept the website terms.</span></label>' +
    '<label class="check-row"><input type="checkbox" name="groupRules" value="yes" required><span>I accept the Umoja Circle group rules shown above.</span></label>' +
    '<p class="preview-callout">Preview only: website terms need approved text, and this request stays in this browser.</p><div class="modal-actions"><button class="button button-primary" type="submit">Save demo request</button></div></form>') +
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
  return previewRole === "officer" && member && roles.includes(member.role);
}
function submitForm(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  event.preventDefault();
  const formData = new FormData(form);
  const values = Object.fromEntries(formData.entries());
  if (form.id === "signin-form") {
    const status = document.getElementById("signin-status");
    const localNumber = String(values.phone || "").replace(/[\s()-]/g, "");
    if (!/^(?:0)?[17]\d{8}$/.test(localNumber)) {
      status.textContent = "Enter a valid Kenyan mobile number, such as 712 345 678.";
      status.classList.add("is-error");
      status.hidden = false;
      return;
    }
    status.textContent = "Phone verification is not connected yet. No code was sent, and your number was not saved.";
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
    const result = window.JamiiAPI.createVote(data, { question: "Approve the officer role change?", description: "Proposed role: " + values.role + ".", options: ["Approve change", "Keep current roles"], counts: [0, 0], legacyCounts: [0, 0], legacyTotal: 0, total: 0, eligible: activeMembers().length, eligibleMemberIds: activeMembers().map(member => member.id), ballots: [], participants: [], anonymous: false, closes, status: "Open", quorum: Number(data.settings.quorum), threshold: Number(data.settings.approvalThreshold), approvalOptionIndex: 0, roleChange: change });
    if (reportOperation(result, "Officer change proposal saved as a group vote.", true)) { activeView = "votes"; render(); }
  } else if (form.id === "join-form") {
    const result = window.JamiiAPI.submitJoinRequest(data, { name: values.name, phone: values.phone, websiteTermsAccepted: values.websiteTerms === "yes", groupRulesAccepted: values.groupRules === "yes", requested: shortDate(localToday()) });
    if (reportOperation(result, "Join request saved in this browser preview.", false)) { joinRequestSent = true; render(); }
  } else if (form.id === "repayment-form") {
    const loan = data.loans.find(item => item.id === Number(values.id));
    if (!loan) return showToast("This loan record is unavailable.", "error");
    reportOperation(window.JamiiAPI.recordRepayment(data, values.id, values.amount, values.date, values.reference), "Repayment saved as an individual preview record.", true);
  } else if (form.id === "payout-form") {
    const result = window.JamiiAPI.recordPayout(data, values.memberId, values.amount, values.date, "Scheduled");
    reportOperation(result, "Payout schedule saved in the preview. No money was transferred.", true);
  } else if (form.id === "correction-form") {
    reportOperation(window.JamiiAPI.requestContributionCorrection(data, values.contributionId, currentPreviewMemberId, values.reason), "Correction request saved for officer review.", true);
  } else if (form.id === "settings-form") {
    if (!hasRole(["Chairperson"])) return showToast("Only the chairperson preview account can change group settings.", "error");
    if (!window.confirm("Save these group settings to this browser preview?")) return;
    reportOperation(window.JamiiAPI.updateGroupSettings(data, values), "Settings saved in this browser preview.", false);
  }
}
function openContribution() {
  if (!hasRole(["Chairperson", "Treasurer"])) return showToast("Choose the treasurer or chairperson preview account to record contributions.", "error");
  openModal("Record a contribution", "Record a contribution already made outside jamii.", "contribution-form",
    selectField("Member", "memberId", activeMembers().map(member => ({ value: member.id, label: member.name }))) +
    selectField("Contribution type", "purpose", [{value:"Monthly contribution",label:"Monthly contribution"},{value:"Merry-go-round",label:"Merry-go-round"},{value:"Other group contribution",label:"Other group contribution"}]) +
    field("Amount (KES)", "amount", "number", "", 'min="0.01" step="0.01" required') +
    field("Date paid", "date", "date", localToday(), "required") +
    selectField("Record status", "status", [{value:"Confirmed",label:"Confirmed by the group"},{value:"Awaiting confirmation",label:"Awaiting confirmation"}]) +
    '<p class="field-hint">Only confirmed entries count toward received contributions. jamii does not take a payment.</p>', "Save record");
}
function openLoanRequest() {
  const member = data.members.find(row => row.id === currentPreviewMemberId);
  openModal("Request a group loan", "Your group officers review this application before any loan is recorded.", "loan-request-form",
    field("Applicant", "member", "text", member ? member.name : "Preview member", "readonly") +
    field("Amount requested (KES)", "amount", "number", "", 'min="0.01" step="0.01" required') +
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
  if (!hasRole(["Chairperson"])) return showToast("Choose the chairperson preview account to propose an officer change.", "error");
  const member = data.members.find(row => row.id === Number(memberId));
  if (!member) return showToast("Member record not found.", "error");
  openModal("Propose an officer role", "Role changes take effect only after the group vote passes.", "role-proposal-form",
    '<input type="hidden" name="memberId" value="' + member.id + '"><p>Proposed member: <strong>' + esc(member.name) + '</strong></p>' +
    selectField("Proposed role", "role", ["Chairperson", "Secretary", "Treasurer", "Member"].map(role => ({value:role,label:role})), member.role), "Create vote");
}
function openAccountMenu() {
  const member = data.members.find(row => row.id === currentPreviewMemberId);
  openModal("Preview account", "This local preview does not authenticate or verify this account.", "account-form",
    '<p><strong>' + esc(member ? member.name : "Preview member") + '</strong><br>' + esc(previewRole === "member" ? "Member view" : (member ? member.role + " workspace" : "Officer view")) + '</p>' +
    '<button class="button button-secondary" type="button" data-view="settings">Group settings</button><a class="button button-secondary" href="#signin" data-action="close-modal">Switch account or sign out</a>', "Close");
}
function handleAction(action, element) {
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
      field("Remaining balance", "balance", "text", money(balance), "readonly") + field("Amount (KES)", "amount", "number", "", 'min="0.01" max="' + balance + '" step="0.01" required') +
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
  if (action === "account-menu") return openAccountMenu();
  if (action === "member-options") return openRoleProposal(element.dataset.id);
  if (action === "notifications") {
    const items = data.pending.length + data.loanApplications.filter(row => row.status === "Pending review").length;
    showToast(items ? items + " requests are waiting for officer review." : "No pending requests right now.");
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
    return;
  }
  const actionElement = event.target.closest("[data-action]");
  if (actionElement) handleAction(actionElement.dataset.action, actionElement);
});
document.addEventListener("input", event => {
  if (event.target.id !== "contribution-search") return;
  contributionSearch = event.target.value;
  const cursor = event.target.selectionStart;
  render();
  const nextInput = document.getElementById("contribution-search");
  if (nextInput) { nextInput.focus(); nextInput.setSelectionRange(cursor, cursor); }
});
document.addEventListener("change", event => {
  if (event.target.id === "contribution-status") { contributionStatus = event.target.value; render(); }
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
render();
window.addEventListener("hashchange", () => { joinRequestSent = false; render(); });
