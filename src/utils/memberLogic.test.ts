import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Member,
  addMonthsToIsoDate,
  buildMailtoUrl,
  buildWhatsAppUrl,
  calculateRenewalFromPaidDate,
  computeDashboardMetrics,
  computeMemberStatus,
  computeRenewalProgress,
  computeRevenueSummary,
  extendRenewalDate,
  filterAndSortMembers,
  formatCurrency,
  formatRelativeRenewal,
  getDaysUntilRenewal,
  getMemberBalanceDue,
  getMemberInitials,
  getMessageTemplates,
  getMonthlyFee,
  getOverdueSummary,
  getPlanCycleDays,
  getPlanMonths,
  migrateStoredMember,
  monthsToMembershipPlan,
  normalizeMembershipPlan,
  normalizePaymentMode,
  recordQuickPayment,
  validateMemberInput,
} from './memberLogic';

const REF_DATE = new Date(2026, 10, 21); // Nov 21, 2026

const SAMPLE_MEMBERS: Member[] = [
  {
    id: '1',
    name: 'Marcus Reyes',
    phone: '+1 310 555 0142',
    email: 'marcus@gym.io',
    plan: '12 Months',
    fees: 12000,
    amountPaid: 12000,
    paymentMode: 'Card',
    manualStatus: 'active',
    paidDate: '2025-11-24',
    renewalDate: '2026-11-24', // +3 days -> expiring_soon
    joinedDate: '2025-11-24',
  },
  {
    id: '2',
    name: 'Darius Cole',
    phone: '+1 213 555 0194',
    email: 'darius@gym.io',
    plan: '1 Month',
    fees: 1500,
    amountPaid: 1000, // 500 balance due
    paymentMode: 'Cash',
    manualStatus: 'active',
    paidDate: '2026-10-17',
    renewalDate: '2026-11-17', // -4 days -> expired
    joinedDate: '2026-06-17',
  },
  {
    id: '3',
    name: 'Hannah Lindqvist',
    phone: '+1 310 555 0167',
    plan: '3 Months',
    fees: 4000,
    amountPaid: 3000, // 1000 balance due, paid in Nov 2026
    paymentMode: 'UPI',
    manualStatus: 'active',
    paidDate: '2026-11-15',
    renewalDate: '2027-02-15', // +86 days -> active (no email)
    joinedDate: '2026-08-15',
  },
  {
    id: '4',
    name: 'Nadia Al-Mansoor',
    phone: '+1 213 555 0155',
    email: 'nadia@gym.io',
    plan: '1 Month',
    fees: 1000,
    amountPaid: 1000,
    paymentMode: 'UPI',
    manualStatus: 'paused',
    paidDate: '2026-11-05', // paid in Nov 2026
    renewalDate: '2026-11-10', // past date, but manually paused -> paused
    joinedDate: '2026-05-10',
  },
];

test('plan and payment mode helpers normalize and calculate due dates cleanly', () => {
  assert.equal(getPlanMonths('1 Month'), 1);
  assert.equal(getPlanMonths('2 Months'), 2);
  assert.equal(getPlanMonths('3 Months'), 3);
  assert.equal(getPlanMonths('6 Months'), 6);
  assert.equal(getPlanMonths('12 Months'), 12);

  assert.equal(calculateRenewalFromPaidDate('2026-11-24', '1 Month'), '2026-12-24');
  assert.equal(calculateRenewalFromPaidDate('2026-11-24', '2 Months'), '2027-01-24');
  assert.equal(calculateRenewalFromPaidDate('2026-11-24', '3 Months'), '2027-02-24');
  assert.equal(calculateRenewalFromPaidDate('2026-11-24', '6 Months'), '2027-05-24');
  assert.equal(calculateRenewalFromPaidDate('2026-11-24', '12 Months'), '2027-11-24');
  assert.equal(addMonthsToIsoDate('2027-01-31', 1), '2027-02-28');

  assert.equal(normalizeMembershipPlan('Annual Pro'), '12 Months');
  assert.equal(normalizeMembershipPlan('Quarterly Flex'), '3 Months');
  assert.equal(normalizeMembershipPlan('6m'), '6 Months');
  assert.equal(normalizePaymentMode('cash'), 'Cash');
  assert.equal(normalizePaymentMode('Credit Card'), 'Card');
  assert.equal(normalizePaymentMode('gpay'), 'UPI');

  assert.equal(formatCurrency(1000, 'INR'), '₹1,000');
  assert.equal(formatCurrency(1500, 'USD'), '$1,500');
});

test('computeRevenueSummary aggregates monthly collected, pending/overdue, plan breakdown, and payment modes', () => {
  const rev = computeRevenueSummary(SAMPLE_MEMBERS, REF_DATE);
  assert.equal(rev.monthLabel, 'Nov 2026');
  // Paid in Nov 2026: Hannah (3000) + Nadia (1000) = 4000
  assert.equal(rev.monthlyCollected, 4000);
  assert.equal(rev.monthlyPaymentsCount, 2);
  // Total collected across all members: 12000 + 1000 + 3000 + 1000 = 17000
  assert.equal(rev.totalCollectedAll, 17000);
  // Partial balances due: Darius (500) + Hannah (1000) = 1500
  assert.equal(rev.balanceDueTotal, 1500);
  assert.equal(rev.balanceDueCount, 2);
  // Overdue renewals: Darius (expired, fee 1500)
  assert.equal(rev.overdueRenewalTotal, 1500);
  assert.equal(rev.overdueRenewalCount, 1);
  assert.equal(rev.pendingAndOverdueTotal, 3000);

  // Breakdown by plan has all 5 durations
  assert.equal(rev.byPlan.length, 5);
  const oneMonth = rev.byPlan.find((p) => p.plan === '1 Month')!;
  assert.equal(oneMonth.memberCount, 2);
  assert.equal(oneMonth.collected, 2000);
  assert.equal(oneMonth.balanceDue, 500);

  const twelveMonth = rev.byPlan.find((p) => p.plan === '12 Months')!;
  assert.equal(twelveMonth.memberCount, 1);
  assert.equal(twelveMonth.collected, 12000);

  // Breakdown by payment mode has Cash, UPI, Card
  assert.equal(rev.byPaymentMode.length, 3);
  assert.equal(rev.byPaymentMode.find((m) => m.mode === 'Cash')!.collected, 1000);
  assert.equal(rev.byPaymentMode.find((m) => m.mode === 'UPI')!.collected, 4000);
  assert.equal(rev.byPaymentMode.find((m) => m.mode === 'Card')!.collected, 12000);
});

test('getDaysUntilRenewal calculates exact local calendar day deltas', () => {
  assert.equal(getDaysUntilRenewal('2026-11-21', REF_DATE), 0);
  assert.equal(getDaysUntilRenewal('2026-11-24', REF_DATE), 3);
  assert.equal(getDaysUntilRenewal('2026-11-17', REF_DATE), -4);
});

test('computeMemberStatus classifies active, expiring_soon, expired, and paused accurately', () => {
  assert.equal(computeMemberStatus(SAMPLE_MEMBERS[0], REF_DATE), 'expiring_soon');
  assert.equal(computeMemberStatus(SAMPLE_MEMBERS[1], REF_DATE), 'expired');
  assert.equal(computeMemberStatus(SAMPLE_MEMBERS[2], REF_DATE), 'active');
  assert.equal(computeMemberStatus(SAMPLE_MEMBERS[3], REF_DATE), 'paused');
});

test('computeDashboardMetrics aggregates counts and active standing rate', () => {
  const metrics = computeDashboardMetrics(SAMPLE_MEMBERS, REF_DATE);
  assert.equal(metrics.total, 4);
  assert.equal(metrics.active, 1);
  assert.equal(metrics.expiringSoon, 1);
  assert.equal(metrics.expired, 1);
  assert.equal(metrics.paused, 1);
  assert.equal(metrics.activeStanding, 2);
  assert.equal(metrics.activeRate, 50);
});

test('filterAndSortMembers filters by balanceOnly, paymentMode, fees, and search query', () => {
  const withBalance = filterAndSortMembers(
    SAMPLE_MEMBERS,
    { query: '', statusFilter: 'all', sortBy: 'renewal_soonest', balanceOnly: true },
    REF_DATE
  );
  assert.deepEqual(
    withBalance.map((m) => m.id),
    ['2', '3']
  );

  const cashOnly = filterAndSortMembers(
    SAMPLE_MEMBERS,
    { query: '', statusFilter: 'all', sortBy: 'renewal_soonest', paymentModeFilter: 'Cash' },
    REF_DATE
  );
  assert.equal(cashOnly.length, 1);
  assert.equal(cashOnly[0].id, '2');

  assert.equal(getMemberBalanceDue(SAMPLE_MEMBERS[1]), 500);
  assert.equal(getMemberBalanceDue(SAMPLE_MEMBERS[0]), 0);
});

test('validateMemberInput validates partial amountPaid bounds and treats email as optional', () => {
  const overpaid = validateMemberInput({
    name: 'Rohan Verma',
    phone: '+91 98765 43210',
    email: '',
    plan: '1 Month',
    fees: 1000,
    amountPaid: 1200,
    paymentMode: 'Cash',
    manualStatus: 'active',
    paidDate: '2026-11-24',
  });
  assert.equal(overpaid.valid, false);
  assert.ok(overpaid.errors.amountPaid);

  const partialValid = validateMemberInput({
    name: 'Rohan Verma',
    phone: '+91 98765 43210',
    email: '',
    plan: '3 Months',
    fees: 3500,
    amountPaid: 2000,
    paymentMode: 'UPI',
    manualStatus: 'active',
    paidDate: '2026-11-24',
  });
  assert.equal(partialValid.valid, true);
  assert.deepEqual(partialValid.errors, {});
});

test('getMessageTemplates includes balance reminder and respects custom gym name & currency', () => {
  const templates = getMessageTemplates(
    SAMPLE_MEMBERS[1],
    'expired',
    REF_DATE,
    { gymName: 'Titan Gym', currency: 'USD' }
  );
  assert.equal(templates[0].id, 'balance');
  assert.ok(templates[0].body.includes('$500'));
  assert.ok(templates[0].body.includes('Titan Gym'));
});

test('buildWhatsAppUrl, buildMailtoUrl, extendRenewalDate, formatRelativeRenewal, and renewal progress work cleanly', () => {
  assert.equal(
    buildWhatsAppUrl('+1 (310) 555-0142', 'Hi'),
    'https://wa.me/13105550142?text=Hi'
  );
  assert.equal(
    buildMailtoUrl('marcus@gym.io', 'Hi', 'Body'),
    'mailto:marcus@gym.io?subject=Hi&body=Body'
  );
  // Continuous billing starts from the pending due date by default; 'today' starts fresh
  assert.equal(extendRenewalDate('2026-11-10', 1, REF_DATE), '2026-12-10');
  assert.equal(extendRenewalDate('2026-11-10', 1, REF_DATE, 'today'), '2026-12-21');
  assert.equal(formatRelativeRenewal('2026-11-21', 'expiring_soon', REF_DATE), 'Due today');
  assert.equal(getMemberInitials('Marcus Reyes'), 'MR');
  assert.equal(getPlanCycleDays('6 Months'), 180);
  assert.equal(
    computeRenewalProgress(
      { plan: '1 Month', renewalDate: '2026-11-21', manualStatus: 'active' },
      REF_DATE
    ),
    100
  );
});

test('migrateStoredMember cleanly upgrades legacy localStorage records with paymentMode and amountPaid', () => {
  const migrated = migrateStoredMember({
    id: 'old-1',
    name: 'Legacy Client',
    phone: '+1 555 000 1111',
    email: '',
    plan: 'Quarterly Flex',
    manualStatus: 'active',
    renewalDate: '2027-02-24',
  });
  assert.equal(migrated.plan, '3 Months');
  assert.equal(migrated.paidDate, '2026-11-24');
  assert.equal(migrated.fees, 4000);
  assert.equal(migrated.amountPaid, 4000);
  assert.equal(migrated.paymentMode, 'UPI');
  assert.equal(migrated.email, undefined);
});

test('recordQuickPayment counts continuously from pending due date, clears balance, and sorts funds by Cash/UPI', () => {
  // Expired member with partial balance (due Nov 17, ref date Nov 21) -> paid via UPI (+1 month from pending due date)
  const renewedExpired = recordQuickPayment(SAMPLE_MEMBERS[1], 'UPI', 1, REF_DATE);
  assert.equal(renewedExpired.paidDate, '2026-11-21');
  assert.equal(renewedExpired.renewalDate, '2026-12-17');
  assert.equal(renewedExpired.paymentMode, 'UPI');
  assert.equal(renewedExpired.amountPaid, renewedExpired.fees);
  assert.equal(renewedExpired.manualStatus, 'active');
  assert.equal(getMemberBalanceDue(renewedExpired), 0);
  assert.equal(computeMemberStatus(renewedExpired, REF_DATE), 'active');

  // Active member (due Feb 15, 2027, 3 Months plan) -> paid via Cash (default plan cycle = +3 months)
  const renewedActive = recordQuickPayment(SAMPLE_MEMBERS[2], 'Cash', undefined, REF_DATE);
  assert.equal(renewedActive.paidDate, '2026-11-21');
  assert.equal(renewedActive.renewalDate, '2027-05-15');
  assert.equal(renewedActive.paymentMode, 'Cash');
  assert.equal(renewedActive.amountPaid, renewedActive.fees);

  // Verify funds sort into Cash and UPI buckets cleanly in computeRevenueSummary
  const summary = computeRevenueSummary([renewedExpired, renewedActive], REF_DATE);
  const cashMode = summary.byPaymentMode.find((m) => m.mode === 'Cash');
  const upiMode = summary.byPaymentMode.find((m) => m.mode === 'UPI');
  assert.equal(cashMode?.collected, 4000);
  assert.equal(upiMode?.collected, 1500);
});

test('multi-month plan derives monthly fee, calculates exact pending overdue months, and starts renewal from pending day', () => {
  const NOV_30 = new Date(2026, 10, 30); // Nov 30, 2026
  const member3Mo: Member = {
    id: 'm-3mo',
    name: 'Vikram Singh',
    phone: '+91 98765 11111',
    plan: '3 Months',
    fees: 3000, // 1000/month
    amountPaid: 3000,
    paymentMode: 'UPI',
    manualStatus: 'active',
    paidDate: '2026-07-30', // Paid 4 months ago
    renewalDate: '2026-10-30', // Due 1 month ago -> 1 month pending
    joinedDate: '2026-07-30',
  };

  assert.equal(getMonthlyFee(member3Mo), 1000);
  assert.equal(monthsToMembershipPlan(1), '1 Month');
  assert.equal(monthsToMembershipPlan(2), '2 Months');
  assert.equal(monthsToMembershipPlan(3), '3 Months');

  // 1 month overdue -> pending amount is 1000 (not full 3000!)
  const overdue1 = getOverdueSummary(member3Mo, NOV_30);
  assert.equal(overdue1.isOverdue, true);
  assert.equal(overdue1.overdueDays, 31);
  assert.equal(overdue1.overdueMonths, 1);
  assert.equal(overdue1.monthlyFee, 1000);
  assert.equal(overdue1.pendingAmount, 1000);

  const revBefore = computeRevenueSummary([member3Mo], NOV_30);
  assert.equal(revBefore.overdueRenewalTotal, 1000);
  assert.equal(revBefore.pendingAndOverdueTotal, 1000);

  // Paying 1 pending month (1000) starts from Oct 30 -> Next Due is Nov 30 (Due today!)
  const paidPending1Mo = recordQuickPayment(member3Mo, 'Cash', 1, NOV_30, 'due_date');
  assert.equal(paidPending1Mo.paidDate, '2026-11-30');
  assert.equal(paidPending1Mo.renewalDate, '2026-11-30');
  assert.equal(paidPending1Mo.fees, 1000);
  assert.equal(paidPending1Mo.amountPaid, 1000);
  assert.equal(paidPending1Mo.plan, '1 Month');
  assert.equal(getMonthlyFee(paidPending1Mo), 1000);
  assert.equal(computeMemberStatus(paidPending1Mo, NOV_30), 'expiring_soon');
  assert.equal(formatRelativeRenewal(paidPending1Mo.renewalDate, 'expiring_soon', NOV_30), 'Due today');

  // Paying full 3 months (3000) from pending day Oct 30 -> Jan 30, 2027 (3 months total, NOT 4 months Feb 28!)
  const paidFull3Mo = recordQuickPayment(member3Mo, 'UPI', 3, NOV_30, 'due_date');
  assert.equal(paidFull3Mo.renewalDate, '2027-01-30');
  assert.equal(paidFull3Mo.fees, 3000);
  assert.equal(paidFull3Mo.amountPaid, 3000);
  assert.equal(paidFull3Mo.plan, '3 Months');

  // Explicit 'today' override starts fresh from Nov 30 -> Feb 28, 2027
  const paidFreshToday = recordQuickPayment(member3Mo, 'UPI', 3, NOV_30, 'today');
  assert.equal(paidFreshToday.renewalDate, '2027-02-28');

  // 2 months overdue (due Sep 30, today Nov 30) -> 2 months pending = 2000
  const overdue2 = getOverdueSummary(
    { ...member3Mo, renewalDate: '2026-09-30' },
    NOV_30
  );
  assert.equal(overdue2.overdueMonths, 2);
  assert.equal(overdue2.pendingAmount, 2000);
});
