const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const apiSource = fs.readFileSync(path.join(__dirname, "local-api.js"), "utf8");

function makeApi() {
  const saved = new Map();
  const window = {};
  vm.runInNewContext(apiSource, {
    window,
    localStorage: {
      getItem: key => saved.has(key) ? saved.get(key) : null,
      setItem: (key, value) => saved.set(key, String(value))
    },
    Date,
    Math,
    Number,
    String,
    JSON,
    Array,
    Set
  });
  return window.JamiiAPI;
}

function state() {
  const members = [
    { id: 1, name: "A", role: "Chairperson", status: "Active" },
    { id: 2, name: "B", role: "Member", status: "Active" },
    { id: 3, name: "C", role: "Member", status: "Active" }
  ];
  return {
    groups: [{ id: 1, name: "Test Circle", currency: "KES", language: "English", invitations: [{ id: 1, token: "test-invite-token", useCount: 0, maxUses: 3, status: "Active" }], previewMemberships: [] }], selectedGroupId: 1,
    members, contributions: [], contributionCorrections: [], pending: [], membershipHistory: [], loanApplications: [],
    loans: [], payouts: [], meetings: [], votes: [], rules: [],
    merryCycle: { id: 1, positions: [1, 2, 3], contributionAmount: 100, startsOn: "2026-01-01" },
    settings: { currency: "KES", contributionVisibility: "Members and officials", loanApproval: "Official decision", quorum: 50, approvalThreshold: 50 }
  };
}

test("contributions reject exact duplicates and preserve confirmation status", () => {
  const api = makeApi();
  const data = state();
  const values = { memberId: "2", purpose: "Monthly", amount: "100.10", date: "2026-01-01", status: "Awaiting confirmation" };
  assert.equal(api.recordContribution(data, values).ok, true);
  assert.equal(data.contributions[0].status, "Awaiting confirmation");
  assert.equal(api.recordContribution(data, values).ok, false);
});

test("loan schedules round to cents and repayments are append-only and bounded", () => {
  const api = makeApi();
  const data = state();
  data.loanApplications.push({ id: 1, memberId: 2, member: "B", amount: 100.01, status: "Pending review" });
  assert.equal(api.decideLoanApplication(data, 1, true, { rate: "5", installments: "3", firstDue: "2027-01-31" }).ok, true);
  const loan = data.loans[0];
  assert.equal(loan.totalDue, 105.01);
  assert.equal(loan.schedule.reduce((sum, part) => sum + Math.round(part.amount * 100), 0), 10501);
  assert.equal(loan.schedule[1].due, "2027-02-28");
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(api.recordRepayment(data, loan.id, 105.02, today, "x").ok, false);
  assert.equal(api.recordRepayment(data, loan.id, 105.01, today, "x").ok, true);
  assert.equal(loan.status, "Completed");
  assert.equal(loan.repayments.length, 1);
});

test("payout positions must be scheduled in rotation order and only once", () => {
  const api = makeApi();
  const data = state();
  assert.equal(api.recordPayout(data, 3, 300, "2027-01-01").ok, false);
  assert.equal(api.recordPayout(data, 1, 100, "2027-01-01").ok, true);
  assert.equal(api.recordPayout(data, 1, 100, "2027-02-01").ok, false);
  assert.equal(api.recordPayout(data, 2, 100, "2027-02-01").ok, true);
});

test("votes enforce eligibility, one ballot, anonymity, quorum and deadline", () => {
  const api = makeApi();
  const data = state();
  const close = new Date(); close.setDate(close.getDate() + 2);
  const vote = { question: "Approve this?", description: "", options: ["Yes", "No"], counts: [0, 0], legacyCounts: [0, 0], legacyTotal: 0, total: 0, eligible: 2, eligibleMemberIds: [2, 3], participants: [], ballots: [], anonymous: true, closes: close.toISOString().slice(0, 10), status: "Open", quorum: 50, threshold: 50, approvalOptionIndex: 0 };
  assert.equal(api.createVote(data, vote).ok, true);
  assert.equal(api.castVote(data, vote.id, 0, 1).ok, false);
  assert.equal(api.castVote(data, vote.id, 0, 2).ok, true);
  assert.equal(vote.ballots[0].memberId, null);
  assert.equal(api.castVote(data, vote.id, 1, 2).ok, false);
  assert.equal(api.closeVote(data, vote).ok, false);
  vote.closes = "2000-01-01";
  assert.equal(api.closeVote(data, vote).ok, true);
  assert.equal(vote.status, "Passed");
});

test("join requests require acceptance of both term sets before they are saved", () => {
  const api = makeApi();
  const data = state();
  const request = { name: "New member", phone: "+254700000000", requested: "Today", token: "test-invite-token", groupId: 1, websiteTermsAccepted: true, groupRulesAccepted: false };
  assert.equal(api.submitJoinRequest(data, request).ok, false);
  assert.equal(data.pending.length, 0);
  request.groupRulesAccepted = true;
  assert.equal(api.submitJoinRequest(data, request).ok, true);
  assert.equal(api.approveJoinRequest(data, data.pending[0].id).ok, true);
  assert.equal(data.members.at(-1).name, "New member");
});

test("creating and switching groups keeps each group's records separate", () => {
  const api = makeApi();
  const data = state();
  data.contributions.push({ id: 1, memberId: 2, member: "B", purpose: "Monthly", amount: 100, date: "2026-01-01", status: "Confirmed" });
  const created = api.createGroup(data, {
    name: "Mwangaza Welfare", description: "A neighbourhood support group", category: "Welfare and support",
    country: "Kenya", currency: "KES", adminName: "Amina Example", adminPhone: "+254700000111",
    contributionAmount: "0", requirements: "Attend the monthly meeting", rules: "Membership: Attendance | Attend monthly meetings"
  });
  assert.equal(created.ok, true);
  assert.equal(data.selectedGroupId, created.group.id);
  assert.equal(created.group.category, "Welfare and support");
  assert.equal(data.members[0].role, "Chairperson");
  assert.equal(data.contributions.length, 0);
  assert.equal(api.recordContribution(data, { memberId: 1, purpose: "Emergency fund", amount: "50", date: "2026-01-02", status: "Confirmed" }).ok, true);
  assert.equal(api.selectGroup(data, 1).ok, true);
  assert.equal(data.contributions.length, 1);
  assert.equal(data.contributions[0].member, "B");
  assert.equal(api.selectGroup(data, created.group.id).ok, true);
  assert.equal(data.contributions.length, 1);
  assert.equal(data.contributions[0].purpose, "Emergency fund");
});

test("invitation limits allow one join request and block later requests", () => {
  const api = makeApi();
  const data = state();
  const token = "9f3a73d0ac324ad58cfbe3a8e9b691ef";
  const created = api.createInvitation(data, { token, maxUses: "1", expiresAt: "" });
  assert.equal(created.ok, true);
  const request = { name: "New member", phone: "+254700000222", requested: "Today", token, groupId: 1, websiteTermsAccepted: true, groupRulesAccepted: true };
  assert.equal(api.submitJoinRequest(data, request).ok, true);
  assert.equal(created.invitation.useCount, 1);
  assert.equal(api.submitJoinRequest(data, { ...request, phone: "+254700000333" }).ok, false);
  assert.equal(data.pending.length, 1);
});
