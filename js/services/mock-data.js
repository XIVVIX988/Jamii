(function () {
  const day = offset => {
    const value = new Date();
    value.setDate(value.getDate() + offset);
    return value.toISOString().slice(0, 10);
  };
  const members = [
    { id: 1, name: "Member 01", role: "Chairperson", status: "Active" },
    { id: 2, name: "Member 02", role: "Secretary", status: "Active" },
    { id: 3, name: "Member 03", role: "Treasurer", status: "Active" },
    ...Array.from({ length: 7 }, (_, i) => ({ id: i + 4, name: "Member " + String(i + 4).padStart(2, "0"), role: "Member", status: "Active" }))
  ];
  window.JamiiSeed = {
    version: 2,
    groups: [{ id: 1, name: "Umoja Circle", currency: "KES", language: "English" }],
    selectedGroupId: 1,
    contributions: [
      { id: 1, cycleId: 1, memberId: 1, member: "Member 01", purpose: "Monthly contribution", amount: 5000, date: day(-3), status: "Confirmed" },
      { id: 2, cycleId: 1, memberId: 2, member: "Member 02", purpose: "Monthly contribution", amount: 5000, date: day(-4), status: "Confirmed" },
      { id: 3, cycleId: 1, memberId: 3, member: "Member 03", purpose: "Monthly contribution", amount: 5000, date: day(-5), status: "Review requested" },
      { id: 4, cycleId: 1, memberId: 4, member: "Member 04", purpose: "Monthly contribution", amount: 5000, date: day(-6), status: "Confirmed" },
      { id: 5, cycleId: 1, memberId: 5, member: "Member 05", purpose: "Monthly contribution", amount: 5000, date: day(-7), status: "Confirmed" }
    ],
    contributionCorrections: [],
    merryCycle: { id: 1, name: "Current monthly cycle", contributionAmount: 5000, startsOn: day(-10), positions: [6,7,8,9,10,1,2,3,4,5], nextPosition: 0 },
    payouts: [{ id: 1, cycleId: 1, memberId: 6, member: "Member 06", position: 0, amount: 50000, date: day(3), status: "Scheduled" }],
    members,
    pending: [{ id: 101, name: "New applicant", phone: "+254 7•• ••• •••", requested: "Today", acceptedTerms: true }],
    loanApplications: [{ id: 1, memberId: 5, member: "Member 05", amount: 10000, reason: "School fees", requestedDate: day(30), status: "Pending review", createdAt: day(-1) }],
    loans: [
      { id: 1, memberId: 4, member: "Member 04", principal: 25000, amount: 25000, rateBps: 500, totalDue: 26250, due: day(7), status: "Active", schedule: [{ due: day(7), amount: 8750 }, { due: day(37), amount: 8750 }, { due: day(67), amount: 8750 }], repayments: [{ id: 1, amount: 11250, date: day(-12), reference: "Seeded preview" }] },
      { id: 2, memberId: 7, member: "Member 07", principal: 18000, amount: 18000, rateBps: 500, totalDue: 18900, due: day(11), status: "Active", schedule: [{ due: day(11), amount: 6300 }, { due: day(41), amount: 6300 }, { due: day(71), amount: 6300 }], repayments: [{ id: 1, amount: 12900, date: day(-20), reference: "Seeded preview" }] },
      { id: 3, memberId: 9, member: "Member 09", principal: 30000, amount: 30000, rateBps: 500, totalDue: 31500, due: day(25), status: "Active", schedule: [{ due: day(25), amount: 10500 }, { due: day(55), amount: 10500 }, { due: day(85), amount: 10500 }], repayments: [] }
    ],
    meetings: [
      { id: 1, title: "Monthly group meeting", date: day(3), time: "3:00 PM", place: "Group venue", notes: "Review contributions, confirm this cycle's payout, and discuss open loan requests.", decisions: "Confirm the payout order.", actions: "Treasurer to reconcile contribution records.", attendees: members.slice(0, 8).map(member => member.id) },
      { id: 2, title: "Previous group meeting", date: day(-25), time: "2:00 PM", place: "Group venue", notes: "Minutes and attendance recorded by the secretary.", decisions: "", actions: "", attendees: members.slice(0, 9).map(member => member.id) }
    ],
    votes: [{ id: 1, question: "Approve the merry-go-round payout order?", options: ["Approve", "Request a change"], counts: [6, 2], legacyCounts: [6, 2], legacyTotal: 8, total: 8, eligible: 10, eligibleMemberIds: members.map(member => member.id), ballots: [], participants: [], anonymous: false, closes: day(2), status: "Open", quorum: 50, threshold: 50, approvalOptionIndex: 0, votedHere: false }],
    rules: [
      { category: "Contributions", title: "Monthly contribution", text: "Each member contributes KES 5,000 by the 8th of the month." },
      { category: "Merry-go-round", title: "Payout rotation", text: "The group agrees the payout order and records changes through a vote." },
      { category: "Loans", title: "Loan terms", text: "Loan limits, interest or fees, repayment schedules, and approvals follow the terms recorded for each loan." },
      { category: "Membership", title: "Missed contributions", text: "The group reviews missed contributions at a meeting and records any agreed action." }
    ],
    settings: { contributionVisibility: "Members and group officials", language: "English", currency: "KES", loanApproval: "Official decision", quorum: 50, approvalThreshold: 50 }
  };
}());
