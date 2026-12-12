(function () {
  const storageKey = "jamii-workspace-preview-v2";
  const clone = value => JSON.parse(JSON.stringify(value));
  const cents = amount => Math.round(Number(amount) * 100);
  const idFor = rows => Math.max(0, ...rows.map(row => Number(row.id) || 0)) + 1;
  const makeGroupSerial = groups => {
    const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let code;
    do {
      const bytes = new Uint8Array(8);
      if (!window.crypto?.getRandomValues) throw new Error("Secure random generation is unavailable.");
      window.crypto.getRandomValues(bytes);
      const body = Array.from(bytes, byte => alphabet[byte % alphabet.length]).join("");
      code = "JAM-" + body.slice(0, 4) + "-" + body.slice(4);
    } while (groups.some(group => group.serial === code));
    return code;
  };
  const workspaceKeys = ["members", "contributions", "contributionCorrections", "pending", "membershipHistory", "loanApplications", "loans", "payouts", "meetings", "votes", "rules", "settings", "merryCycle"];
  const emptyWorkspace = () => ({ members: [], contributions: [], contributionCorrections: [], pending: [], membershipHistory: [], loanApplications: [], loans: [], payouts: [], meetings: [], votes: [], rules: [], settings: { contributionVisibility: "Members and group officials", language: "English", currency: "KES", loanApproval: "Official decision", quorum: 50, approvalThreshold: 50 }, merryCycle: { id: 1, name: "First cycle", contributionAmount: 0, startsOn: new Date().toISOString().slice(0, 10), positions: [], nextPosition: 0 } });
  const captureWorkspace = data => Object.fromEntries(workspaceKeys.map(key => [key, clone(data[key])]));
  const findGroup = (data, groupId) => data.groups.find(group => String(group.id) === String(groupId));
  function workspaceFor(data, group) { return String(group.id) === String(data.selectedGroupId) ? data : group.workspace; }
  function saveCurrentWorkspace(data) {
    const group = findGroup(data, data.selectedGroupId);
    if (!group) return;
    group.workspace = captureWorkspace(data);
    group.name = group.name || "Untitled group";
    group.currency = data.settings.currency || group.currency || "KES";
    group.settings = { country: data.settings.country || group.country || "Kenya", currency: group.currency };
  }

  function normalize(data) {
    data.version = 2;
    data.members = data.members || [];
    data.contributions = data.contributions || [];
    data.loanApplications = data.loanApplications || [];
    data.contributionCorrections = data.contributionCorrections || [];
    data.pending = data.pending || [];
    data.loans = data.loans || [];
    data.payouts = data.payouts || [];
    data.meetings = data.meetings || [];
    data.votes = data.votes || [];
    data.rules = data.rules || [];
    data.settings = data.settings || {};
    data.membershipHistory = data.membershipHistory || [];
    data.merryCycle = data.merryCycle || { id: 1, name: "Current cycle", contributionAmount: 5000, startsOn: new Date().toISOString().slice(0, 10), positions: data.members.map(member => member.id), nextPosition: 0 };
    data.groups = data.groups || [{ id: 1, name: "Umoja Circle", currency: "KES", language: "English" }];
    data.selectedGroupId = data.selectedGroupId || data.groups[0].id;
    data.groups.forEach(group => {
      group.serial = group.serial || makeGroupSerial(data.groups.filter(item => item !== group));
      group.invitations = group.invitations || [];
      group.membershipHistory = group.membershipHistory || [];
      group.previewMemberships = group.previewMemberships || [];
      if (!group.workspace) group.workspace = String(group.id) === String(data.selectedGroupId) ? captureWorkspace(data) : emptyWorkspace();
      group.country = group.country || group.settings?.country || "Kenya";
      group.currency = group.currency || group.settings?.currency || group.workspace.settings?.currency || "KES";
      group.settings = { ...(group.settings || {}), country: group.country, currency: group.currency };
    });
    if (!findGroup(data, data.selectedGroupId)) data.selectedGroupId = data.groups[0].id;
    Object.assign(data, clone(findGroup(data, data.selectedGroupId).workspace));
    data.membershipHistory = data.membershipHistory || [];
    if (!findGroup(data, data.selectedGroupId).previewMemberships.length && data.members.some(member => member.id === 4)) {
      findGroup(data, data.selectedGroupId).previewMemberships.push({ name: data.members.find(member => member.id === 4).name, memberId: 4, role: "Member", status: "Active", source: "Existing preview group" });
    }
    data.merryCycle = data.merryCycle || { id: 1, name: "Current cycle", contributionAmount: 5000, startsOn: new Date().toISOString().slice(0, 10), positions: data.members.map(member => member.id), nextPosition: 0 };
    data.contributions.forEach(item => { item.memberId = item.memberId || (data.members.find(member => member.name === item.member) || {}).id; });
    data.contributions.forEach(item => { item.cycleId = item.cycleId || data.merryCycle.id; });
    data.loans.forEach(loan => {
      const legacyBalance = loan.balance == null ? null : Number(loan.balance);
      loan.memberId = loan.memberId || (data.members.find(member => member.name === loan.member) || {}).id;
      loan.principal = Number(loan.principal == null ? loan.amount : loan.principal);
      loan.rateBps = Number(loan.rateBps == null ? parseFloat(loan.rate || "0") * 100 : loan.rateBps);
      loan.totalDue = Number(loan.totalDue == null ? Math.round(loan.principal * (10000 + loan.rateBps) / 10000 * 100) / 100 : loan.totalDue);
      loan.repayments = loan.repayments || [];
      loan.status = loan.status === "Repaid" ? "Completed" : loan.status === "Repaying" || loan.status === "Due soon" ? "Active" : loan.status;
      if (!loan.repayments.length && legacyBalance != null && legacyBalance < loan.totalDue) loan.repayments.push({ id: 1, amount: Math.round((loan.totalDue - legacyBalance) * 100) / 100, date: new Date().toISOString().slice(0, 10), reference: "Imported opening balance" });
      if (loan.due && !/^\d{4}-\d{2}-\d{2}$/.test(loan.due)) {
        const parsed = new Date(loan.due);
        if (!Number.isNaN(parsed.getTime())) loan.due = parsed.toISOString().slice(0, 10);
      }
      loan.schedule = loan.schedule || [{ due: loan.due || new Date().toISOString().slice(0, 10), amount: loan.totalDue }];
    });
    const migratedRequests = data.loans.filter(loan => loan.status === "Pending review").map(loan => ({ id: loan.id, memberId: loan.memberId, member: loan.member, amount: loan.amount, reason: loan.requestReason || "No reason entered", requestedDate: "", status: "Pending review", createdAt: new Date().toISOString().slice(0, 10) }));
    if (migratedRequests.length) {
      data.loanApplications = data.loanApplications.concat(migratedRequests);
      data.loans = data.loans.filter(loan => loan.status !== "Pending review");
    }
    data.votes.forEach(vote => {
      vote.eligibleMemberIds = vote.eligibleMemberIds || data.members.slice(0, Number(vote.eligible || data.members.length)).map(member => member.id);
      vote.participants = vote.participants || [];
      vote.ballots = vote.ballots || [];
      vote.legacyCounts = vote.legacyCounts || vote.counts.slice();
      vote.legacyTotal = Number(vote.legacyTotal == null ? vote.total || 0 : vote.legacyTotal);
      vote.approvalOptionIndex = Number.isInteger(vote.approvalOptionIndex) ? vote.approvalOptionIndex : 0;
    });
    data.payouts.forEach(payout => {
      payout.status = payout.status || "Paid";
      payout.cycleId = payout.cycleId || data.merryCycle.id;
      payout.memberId = payout.memberId || (data.members.find(member => member.name === payout.member) || {}).id;
      if (payout.position == null) payout.position = data.merryCycle.positions.indexOf(payout.memberId);
    });
    data.meetings.forEach(meeting => {
      if (Array.isArray(meeting.attendees)) meeting.attendees = meeting.attendees.map(attendee => typeof attendee === "number" ? attendee : (data.members.find(member => member.name === attendee) || {}).id).filter(Boolean);
    });
    saveCurrentWorkspace(data);
    return data;
  }
  function load(seed) {
    try {
      const saved = localStorage.getItem(storageKey) || localStorage.getItem("jami-workspace-preview-v1");
      return normalize(saved ? JSON.parse(saved) : clone(seed));
    } catch (_) {
      return clone(seed);
    }
  }
  function save(data) {
    try { saveCurrentWorkspace(data); localStorage.setItem(storageKey, JSON.stringify(data)); return { ok: true }; }
    catch (_) { return { ok: false, error: "This browser could not save the preview. Check local storage and try again." }; }
  }
  function selectGroup(data, groupId) {
    const target = findGroup(data, groupId);
    if (!target || !target.workspace) return { ok: false, error: "That group is not available in this browser preview." };
    saveCurrentWorkspace(data);
    data.selectedGroupId = target.id;
    Object.assign(data, clone(target.workspace));
    return { ok: true };
  }
  function createGroup(data, values) {
    const name = String(values.name || "").trim();
    const description = String(values.description || "").trim();
    const adminName = String(values.adminName || "").trim();
    const adminPhone = String(values.adminPhone || "").trim();
    const contributionAmount = Number(values.contributionAmount);
    const allowedCategories = ["Merry-go-round", "Savings and lending", "Investment", "Welfare and support", "Community association", "Cooperative", "Business group", "Project group", "Interest-based group", "Other", "Savings group", "Investment group"];
    const selectedCategories = values.categories ?? values.category;
    const categories = Array.from(new Set((Array.isArray(selectedCategories) ? selectedCategories : [selectedCategories]).map(value => String(value || "").trim()).filter(Boolean)));
    const currencyByCountry = { Kenya: "KES", Uganda: "UGX", Tanzania: "TZS", Rwanda: "RWF" };
    if (name.length < 2 || name.length > 80 || !description || !categories.length || categories.some(category => !allowedCategories.includes(category)) || !currencyByCountry[values.country] || currencyByCountry[values.country] !== values.currency || adminName.length < 2 || !adminPhone || !Number.isFinite(contributionAmount) || contributionAmount < 0 || !String(values.rules || "").trim() || !String(values.requirements || "").trim() || (values.logoData && (!/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(values.logoData) || values.logoData.length > 350000))) return { ok: false, error: "Choose at least one group purpose and complete the group details, rules, requirements, administrator, and contribution amount. Group images must be a supported image under 250 KB." };
    const rules = String(values.rules).split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
      const split = line.indexOf(":");
      return { category: split > 0 ? line.slice(0, split).trim() : "Membership", title: split > 0 ? line.slice(split + 1).split("|")[0].trim() : line, text: split > 0 && line.includes("|") ? line.slice(line.indexOf("|") + 1).trim() : "" };
    });
    const id = idFor(data.groups);
    const member = { id: 1, name: adminName, phone: adminPhone, role: "Chairperson", status: "Active" };
    const workspace = emptyWorkspace();
    workspace.members = [member];
    workspace.rules = rules;
    workspace.settings = { ...workspace.settings, country: values.country, currency: values.currency, language: "English", groupDescription: description, category: categories.join(" · "), categories: categories.slice(), requirements: String(values.requirements).trim(), logoData: values.logoData || "", loanApproval: "Official decision" };
    workspace.merryCycle = { id: 1, name: "First cycle", contributionAmount, startsOn: new Date().toISOString().slice(0, 10), positions: [member.id], nextPosition: 0 };
    const group = { id, serial: makeGroupSerial(data.groups), name, description, category: categories.join(" · "), categories, country: values.country, currency: values.currency, logoData: values.logoData || "", language: "English", ownerName: adminName, ownerPhone: adminPhone, ownerMemberId: member.id, invitations: [], membershipHistory: [], previewMemberships: [{ name: adminName, phone: adminPhone, memberId: member.id, role: "Chairperson", status: "Active", source: "Created this group" }], workspace };
    data.groups.push(group);
    const switched = selectGroup(data, id);
    return switched.ok ? { ok: true, group } : switched;
  }
  function invitationStatus(invitation) {
    if (invitation.revokedAt || invitation.status === "Revoked") return "Revoked";
    if (invitation.expiresAt && invitation.expiresAt < new Date().toISOString().slice(0, 10)) return "Expired";
    if (Number(invitation.useCount || 0) >= Number(invitation.maxUses || 0)) return "Exhausted";
    return "Active";
  }
  function createInvitation(data, values) {
    const group = findGroup(data, data.selectedGroupId);
    const token = String(values.token || "");
    const maxUses = Number(values.maxUses);
    const defaultExpiry = new Date(); defaultExpiry.setDate(defaultExpiry.getDate() + 7);
    const expiresAt = String(values.expiresAt || defaultExpiry.toISOString().slice(0, 10));
    const validDate = !expiresAt || (!Number.isNaN(new Date(expiresAt + "T23:59:59").getTime()) && expiresAt >= new Date().toISOString().slice(0, 10));
    if (!group || !/^[A-Za-z0-9_-]{32,128}$/.test(token) || data.groups.some(item => item.invitations.some(invite => invite.token === token)) || !Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000 || !validDate) return { ok: false, error: "Generate a unique invitation token and choose valid use and expiry limits." };
    const invitation = { id: idFor(group.invitations), token, createdAt: new Date().toISOString(), expiresAt, maxUses, useCount: 0, status: "Active", activity: [{ type: "Created", at: new Date().toISOString() }] };
    group.invitations.unshift(invitation);
    return { ok: true, invitation };
  }
  function findInvitation(data, token) {
    for (const group of data.groups) {
      const invitation = (group.invitations || []).find(item => item.token === token);
      if (invitation) return { group, invitation };
    }
    return null;
  }
  function recordInvitationCopy(data, invitationId) {
    const group = findGroup(data, data.selectedGroupId);
    const invitation = group?.invitations.find(item => item.id === Number(invitationId));
    if (!invitation || invitationStatus(invitation) !== "Active") return { ok: false, error: "This invitation is no longer active." };
    invitation.activity.unshift({ type: "Copied", at: new Date().toISOString() });
    return { ok: true };
  }
  function revokeInvitation(data, invitationId) {
    const group = findGroup(data, data.selectedGroupId);
    const invitation = group?.invitations.find(item => item.id === Number(invitationId));
    if (!invitation || invitationStatus(invitation) !== "Active") return { ok: false, error: "Only active invitations can be revoked." };
    invitation.status = "Revoked";
    invitation.revokedAt = new Date().toISOString();
    invitation.activity.unshift({ type: "Revoked", at: invitation.revokedAt });
    return { ok: true };
  }
  function loanBalance(loan) {
    const repaid = loan.repayments.reduce((sum, repayment) => sum + cents(repayment.amount), 0);
    return Math.max(0, cents(loan.totalDue) - repaid) / 100;
  }
  function recordContribution(data, values) {
    const member = data.members.find(row => row.id === Number(values.memberId) && row.status === "Active");
    const amount = Number(values.amount);
    if (!member || !Number.isFinite(amount) || amount <= 0 || !values.date) return { ok: false, error: "Choose an active member and enter a valid amount and date." };
    if (data.contributions.some(row => row.memberId === member.id && row.purpose === values.purpose && row.date === values.date && cents(row.amount) === cents(amount))) return { ok: false, error: "This contribution is already recorded. Check its existing record first." };
    data.contributions.unshift({ id: idFor(data.contributions), cycleId: data.merryCycle.id, memberId: member.id, member: member.name, purpose: values.purpose, amount, date: values.date, status: values.status || "Confirmed" });
    return { ok: true };
  }
  function requestContributionCorrection(data, contributionId, requesterId, reason) {
    const record = data.contributions.find(item => item.id === Number(contributionId));
    if (!record || !reason || reason.trim().length < 3) return { ok: false, error: "Describe the correction you need in at least three characters." };
    if (data.contributionCorrections.some(item => item.contributionId === record.id && item.status === "Pending")) return { ok: false, error: "A correction request for this record is already pending." };
    data.contributionCorrections.unshift({ id: idFor(data.contributionCorrections), contributionId: record.id, requesterId: Number(requesterId), reason: reason.trim(), status: "Pending", createdAt: new Date().toISOString() });
    return { ok: true };
  }
  function recordMeeting(data, meeting) {
    if (!meeting.title || !meeting.date || !meeting.time || !meeting.notes) return { ok: false, error: "Enter a title, date, time, and minutes for this meeting." };
    if (data.meetings.some(row => row.title.toLowerCase() === meeting.title.toLowerCase() && row.date === meeting.date && row.time === meeting.time)) return { ok: false, error: "A meeting with this title and time is already recorded." };
    data.meetings.unshift({ id: idFor(data.meetings), ...meeting });
    return { ok: true };
  }
  function createVote(data, vote) {
    if (!vote.question || vote.question.trim().length < 3 || !Array.isArray(vote.options) || vote.options.length < 2 || vote.options.length > 8) return { ok: false, error: "Enter a title and between two and eight options." };
    if (new Date(vote.closes + "T23:59:59") <= new Date() || !vote.eligibleMemberIds || !vote.eligibleMemberIds.length) return { ok: false, error: "Choose a future closing date and at least one eligible voter." };
    if (new Set(vote.eligibleMemberIds).size !== vote.eligibleMemberIds.length || vote.eligibleMemberIds.some(id => !data.members.some(member => member.id === id && member.status === "Active"))) return { ok: false, error: "Eligible voters must be unique active members of this group." };
    if (vote.options.some(option => !option.trim()) || new Set(vote.options.map(option => option.trim().toLowerCase())).size !== vote.options.length) return { ok: false, error: "Enter distinct, non-empty voting options." };
    if (![Number(vote.quorum), Number(vote.threshold)].every(value => Number.isInteger(value) && value >= 1 && value <= 100)) return { ok: false, error: "Quorum and approval threshold must be whole percentages from 1 to 100." };
    vote.id = idFor(data.votes);
    data.votes.unshift(vote);
    return { ok: true };
  }
  function submitJoinRequest(data, request) {
    const match = findInvitation(data, request.token || "");
    if (!match || match.group.id !== Number(request.groupId || match.group.id) || invitationStatus(match.invitation) !== "Active") return { ok: false, error: "This invitation is invalid, expired, exhausted, or revoked." };
    const { group, invitation } = match;
    const workspace = workspaceFor(data, group);
    const name = String(request.name || "").trim();
    const phone = String(request.phone || "").trim();
    if (!request.accountVerified || !request.accountId || !name || !phone || !request.websiteTermsAccepted || !request.groupRulesAccepted) return { ok: false, error: "Sign in with a verified account, accept both sets of terms, and complete your profile." };
    if (workspace.members.some(item => item.status === "Active" && item.phone && item.phone === phone)) return { ok: false, error: "This phone number is already an active member of the group." };
    if (workspace.pending.some(item => item.phone === phone)) return { ok: false, error: "A request from this phone is already pending for the group." };
    const requestExpires = new Date(); requestExpires.setDate(requestExpires.getDate() + 30);
    const pending = { id: idFor(workspace.pending), name, phone, accountId: String(request.accountId), requested: request.requested, expiresAt: requestExpires.toISOString().slice(0, 10), acceptedTerms: true, acceptedRules: true, invitationId: invitation.id, invitationToken: invitation.token, invitationSource: "Invitation link", groupId: group.id, status: "Pending" };
    workspace.pending.push(pending);
    group.previewMemberships = group.previewMemberships || [];
    group.previewMemberships = group.previewMemberships.filter(item => item.phone !== phone);
    group.previewMemberships.push({ name, phone, role: "Member", status: "Pending", source: "Invitation link" });
    invitation.useCount += 1;
    invitation.activity = invitation.activity || [];
    invitation.activity.unshift({ type: "Request submitted", at: new Date().toISOString() });
    return { ok: true };
  }
  function approveJoinRequest(data, requestId) {
    const request = data.pending.find(item => item.id === Number(requestId) && item.acceptedTerms && item.acceptedRules);
    if (!request) return { ok: false, error: "This request is no longer pending or did not accept the required terms." };
    data.membershipHistory = data.membershipHistory || [];
    const member = { id: idFor(data.members), name: request.name, phone: request.phone, role: "Member", status: "Active" };
    data.members.push(member);
    data.pending = data.pending.filter(item => item.id !== request.id);
    data.membershipHistory.unshift({ ...request, status: "Approved", resolvedAt: new Date().toISOString() });
    const group = findGroup(data, data.selectedGroupId);
    group.previewMemberships = group.previewMemberships || [];
    group.membershipHistory = group.membershipHistory || [];
    const membership = group.previewMemberships.find(item => item.phone === request.phone);
    if (membership) Object.assign(membership, { memberId: member.id, role: "Member", status: "Active" });
    group.membershipHistory.unshift({ name: request.name, phone: request.phone, source: request.invitationSource, status: "Approved", at: new Date().toISOString() });
    return { ok: true };
  }
  function rejectJoinRequest(data, requestId) {
    const request = data.pending.find(item => item.id === Number(requestId));
    if (!request) return { ok: false, error: "This request is no longer pending." };
    data.membershipHistory = data.membershipHistory || [];
    data.pending = data.pending.filter(item => item.id !== request.id);
    data.membershipHistory.unshift({ ...request, status: "Rejected", resolvedAt: new Date().toISOString() });
    const group = findGroup(data, data.selectedGroupId);
    group.previewMemberships = group.previewMemberships || [];
    group.membershipHistory = group.membershipHistory || [];
    const membership = group.previewMemberships.find(item => item.phone === request.phone);
    if (membership) membership.status = "Rejected";
    group.membershipHistory.unshift({ name: request.name, phone: request.phone, source: request.invitationSource, status: "Rejected", at: new Date().toISOString() });
    return { ok: true };
  }
  function updateGroupSettings(data, values) {
    const group = data.groups.find(item => item.id === data.selectedGroupId);
    const currencyByCountry = { Kenya: "KES", Uganda: "UGX", Tanzania: "TZS", Rwanda: "RWF" };
    if (!group || !values.groupName || values.groupName.trim().length < 2 || currencyByCountry[values.country || group.country] !== (values.currency || group.currency)) return { ok: false, error: "Enter a group name and choose the currency used in the selected country." };
    group.name = values.groupName.trim();
    group.country = values.country || group.country;
    group.currency = values.currency || group.currency;
    group.settings = { ...(group.settings || {}), country: group.country, currency: group.currency };
    data.settings.country = group.country;
    data.settings.currency = group.currency;
    data.settings.contributionVisibility = values.contributionVisibility;
    data.settings.loanApproval = values.loanApproval;
    data.settings.quorum = Number(values.quorum);
    data.settings.approvalThreshold = Number(values.approvalThreshold);
    data.settings.secretaryCanCreateInvites = values.secretaryCanCreateInvites === true;
    return { ok: true };
  }
  function markPayoutPaid(data, payoutId) {
    const payout = data.payouts.find(row => row.id === Number(payoutId) && row.status === "Scheduled");
    if (!payout) return { ok: false, error: "This payout is not scheduled." };
    payout.status = "Paid";
    payout.paidAt = new Date().toISOString();
    return { ok: true };
  }
  function resolveContributionCorrection(data, correctionId, decision) {
    const request = data.contributionCorrections.find(item => item.id === Number(correctionId) && item.status === "Pending");
    if (!request || !["Accepted", "Declined"].includes(decision)) return { ok: false, error: "This correction request is no longer pending." };
    request.status = decision;
    request.resolvedAt = new Date().toISOString();
    return { ok: true };
  }
  function requestLoan(data, values, memberId) {
    const member = data.members.find(row => row.id === Number(memberId) && row.status === "Active");
    const amount = Number(values.amount);
    if (!member || !Number.isFinite(amount) || amount <= 0 || !values.reason.trim()) return { ok: false, error: "Enter a valid amount and a reason for the loan request." };
    data.loanApplications.unshift({ id: idFor(data.loanApplications), memberId: member.id, member: member.name, amount, reason: values.reason.trim(), requestedDate: values.requestedDate || "", status: "Pending review", createdAt: new Date().toISOString().slice(0, 10) });
    return { ok: true };
  }
  function decideLoanApplication(data, applicationId, approve, terms) {
    const application = data.loanApplications.find(row => row.id === Number(applicationId));
    if (!application || application.status !== "Pending review") return { ok: false, error: "This loan application has already been reviewed." };
    if (!approve) { application.status = "Rejected"; return { ok: true }; }
    const rateBps = Math.round(Number(terms.rate) * 100);
    const principalCents = cents(application.amount);
    const totalCents = Math.round(principalCents * (10000 + rateBps) / 10000);
    const count = Number(terms.installments);
    const base = Math.floor(totalCents / count);
    const firstDue = new Date(terms.firstDue + "T12:00:00");
    if (!Number.isFinite(rateBps) || rateBps < 0 || rateBps > 100000 || !Number.isInteger(count) || count < 1 || count > 24 || !terms.firstDue || Number.isNaN(firstDue.getTime()) || terms.firstDue < new Date().toISOString().slice(0, 10) || totalCents > 99999999999999) return { ok: false, error: "Enter valid approved loan terms, installments, and a future repayment date." };
    const schedule = Array.from({ length: count }, (_, index) => {
      const day = firstDue.getDate();
      const due = new Date(firstDue.getFullYear(), firstDue.getMonth() + index, 1, 12);
      due.setDate(Math.min(day, new Date(due.getFullYear(), due.getMonth() + 1, 0).getDate()));
      return { due: due.toISOString().slice(0, 10), amount: (base + (index === count - 1 ? totalCents - base * count : 0)) / 100 };
    });
    application.status = "Approved";
    data.loans.unshift({ id: idFor(data.loans), memberId: application.memberId, member: application.member, principal: application.amount, amount: application.amount, rateBps, totalDue: totalCents / 100, due: schedule[0].due, status: "Active", schedule, repayments: [] });
    return { ok: true };
  }
  function recordRepayment(data, loanId, amount, date, reference) {
    const loan = data.loans.find(row => row.id === Number(loanId) && row.status === "Active");
    const value = Number(amount);
    if (!loan || !Number.isFinite(value) || value <= 0 || !date || Number.isNaN(new Date(date + "T12:00:00").getTime()) || date > new Date().toISOString().slice(0, 10)) return { ok: false, error: "Choose an active loan and enter a valid repayment amount and date no later than today." };
    if (cents(value) > cents(loanBalance(loan))) return { ok: false, error: "Repayment cannot exceed the outstanding balance." };
    loan.repayments.push({ id: idFor(loan.repayments), amount: value, date, reference: reference || "" });
    if (loanBalance(loan) === 0) loan.status = "Completed";
    return { ok: true };
  }
  function recordPayout(data, memberId, amount, date, status) {
    const member = data.members.find(row => row.id === Number(memberId) && row.status === "Active");
    const value = Number(amount);
    if (!member || !Number.isFinite(value) || value <= 0 || !date) return { ok: false, error: "Choose an active member and enter a valid payout amount and date." };
    const position = data.merryCycle.positions.indexOf(member.id);
    if (position < 0) return { ok: false, error: "This member does not have a position in the current cycle." };
    if (data.payouts.some(row => row.cycleId === data.merryCycle.id && row.status !== "Cancelled" && row.position === position)) return { ok: false, error: "That rotation position already has a scheduled or completed payout." };
    const firstUnscheduled = data.merryCycle.positions.findIndex((memberId, index) => !data.payouts.some(row => row.cycleId === data.merryCycle.id && row.status !== "Cancelled" && row.position === index));
    if (position !== firstUnscheduled) return { ok: false, error: "Schedule payout positions in the agreed rotation order." };
    data.payouts.push({ id: idFor(data.payouts), cycleId: data.merryCycle.id, memberId: member.id, member: member.name, position, amount: value, date, status: status || "Scheduled" });
    return { ok: true };
  }
  function voteCounts(vote) {
    return vote.options.map((_, index) => Number(vote.legacyCounts[index] || 0) + vote.ballots.filter(ballot => ballot.optionIndex === index).length);
  }
  function castVote(data, voteId, optionIndex, memberId) {
    const vote = data.votes.find(row => row.id === Number(voteId));
    if (!vote || vote.status !== "Open" || new Date(vote.closes + "T23:59:59") < new Date()) return { ok: false, error: "This vote is closed." };
    if (!vote.eligibleMemberIds.includes(Number(memberId))) return { ok: false, error: "This member is not eligible to vote." };
    if (vote.participants.includes(Number(memberId))) return { ok: false, error: "This member has already voted." };
    if (!Number.isInteger(Number(optionIndex)) || !vote.options[Number(optionIndex)]) return { ok: false, error: "Choose one of the available options." };
    vote.participants.push(Number(memberId));
    vote.ballots.push({ optionIndex: Number(optionIndex), memberId: vote.anonymous ? null : Number(memberId) });
    vote.counts = voteCounts(vote);
    vote.total = Number(vote.legacyTotal || 0) + vote.participants.length;
    return { ok: true };
  }
  function closeVote(data, vote) {
    if (!vote || vote.status !== "Open") return { ok: false, error: "This vote is already closed." };
    if (new Date(vote.closes + "T23:59:59") > new Date()) return { ok: false, error: "This vote remains open until its deadline." };
    const counts = voteCounts(vote);
    const total = counts.reduce((sum, value) => sum + value, 0);
    const eligible = vote.eligibleMemberIds.length || Number(vote.eligible);
    const quorumMet = eligible > 0 && total / eligible * 100 >= Number(vote.quorum);
    const approvalMet = total > 0 && (counts[vote.approvalOptionIndex] || 0) / total * 100 >= Number(vote.threshold);
    vote.counts = counts;
    vote.total = total;
    vote.status = quorumMet && approvalMet ? "Passed" : "Did not pass";
    vote.closedAt = new Date().toISOString();
    if (vote.status === "Passed" && vote.ruleChange && vote.proposedRules) data.rules = vote.proposedRules;
    if (vote.status === "Passed" && vote.roleChange) {
      const target = data.members.find(row => row.id === Number(vote.roleChange.memberId));
      if (target) {
        if (vote.roleChange.role !== "Member") data.members.forEach(row => { if (row.id !== target.id && row.role === vote.roleChange.role) row.role = "Member"; });
        target.role = vote.roleChange.role;
      }
    }
    if (vote.loanDecision) {
      const decision = decideLoanApplication(data, vote.loanDecision.applicationId, vote.status === "Passed", vote.loanDecision.terms);
      if (!decision.ok) return decision;
    }
    return { ok: true };
  }
  window.JamiiAPI = { load, save, selectGroup, createGroup, createInvitation, findInvitation, invitationStatus, recordInvitationCopy, revokeInvitation, loanBalance, recordContribution, requestContributionCorrection, resolveContributionCorrection, recordMeeting, createVote, submitJoinRequest, approveJoinRequest, rejectJoinRequest, updateGroupSettings, markPayoutPaid, requestLoan, decideLoanApplication, recordRepayment, recordPayout, castVote, closeVote };
}());
