import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Calendar,
  CreditCard,
  Smartphone,
  X,
} from 'lucide-react';
import { CurrencyCode } from '../utils/branding';
import {
  Member,
  PaymentMode,
  RenewalStartMode,
  computeMemberStatus,
  extendRenewalDate,
  formatCurrency,
  formatDisplayDate,
  formatRelativeRenewal,
  getMonthlyFee,
  getOverdueSummary,
  getPlanMonths,
  toIsoDateString,
} from '../utils/memberLogic';

interface QuickPayModalProps {
  member: Member | null;
  currency: CurrencyCode;
  onClose: () => void;
  onConfirm: (
    memberId: string,
    paymentMode: PaymentMode,
    monthsToAdd: number,
    startMode: RenewalStartMode
  ) => void;
}

const STANDARD_DURATIONS = [1, 2, 3, 6, 12] as const;

function buildDurationOptions(planMonths: number, overdueMonths: number): number[] {
  const set = new Set<number>([1, planMonths]);
  if (planMonths === 1) {
    set.add(3);
  }
  if (
    overdueMonths > 1 &&
    (STANDARD_DURATIONS as readonly number[]).includes(overdueMonths)
  ) {
    set.add(overdueMonths);
  }
  return Array.from(set).sort((a, b) => a - b);
}

function resolveDefaultMonths(
  planMonths: number,
  isOverdue: boolean,
  overdueMonths: number,
  options: number[]
): number {
  if (!isOverdue) return planMonths;
  if (options.includes(overdueMonths)) return overdueMonths;
  return 1;
}

export function QuickPayModal({
  member,
  currency,
  onClose,
  onConfirm,
}: QuickPayModalProps) {
  const [selectedMonths, setSelectedMonths] = useState<number>(1);
  const [startMode, setStartMode] = useState<RenewalStartMode>('due_date');

  useEffect(() => {
    if (!member) return;
    const planMonths = getPlanMonths(member.plan);
    const overdue = getOverdueSummary(member);
    const options = buildDurationOptions(planMonths, overdue.overdueMonths);
    setSelectedMonths(
      resolveDefaultMonths(
        planMonths,
        overdue.isOverdue,
        overdue.overdueMonths,
        options
      )
    );
    setStartMode('due_date');
  }, [member]);

  useEffect(() => {
    if (!member) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [member, onClose]);

  if (!member) return null;

  const today = new Date();
  const todayIso = toIsoDateString(today);
  const planMonths = getPlanMonths(member.plan);
  const monthlyFee = getMonthlyFee(member);
  const overdue = getOverdueSummary(member, today);
  const durationOptions = buildDurationOptions(planMonths, overdue.overdueMonths);

  const collectedAmount =
    selectedMonths === planMonths
      ? Math.max(0, Math.round(member.fees))
      : monthlyFee * selectedMonths;

  const nextDueIso = extendRenewalDate(
    member.renewalDate,
    selectedMonths,
    today,
    startMode
  );
  const nextDueFormatted = formatDisplayDate(nextDueIso);
  const previewStatus = computeMemberStatus(
    { renewalDate: nextDueIso, manualStatus: 'active' },
    today
  );
  const previewRelative = formatRelativeRenewal(nextDueIso, previewStatus, today);
  const cycleOriginFormatted = formatDisplayDate(
    startMode === 'due_date' ? member.renewalDate : todayIso
  );
  const firstName = member.name.trim().split(/\s+/)[0] || member.name;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-pay-title"
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#11151B] shadow-2xl overflow-hidden pb-safe"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] px-5 py-4 sm:px-6 shrink-0">
          <div className="min-w-0">
            <h2
              id="quick-pay-title"
              className="font-display text-2xl font-bold tracking-wide text-slate-950 dark:text-[#F3F5F7]"
            >
              Mark Fee Paid
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#8A97AB] truncate">
              {member.name} · {member.plan} ·{' '}
              <span className="font-mono font-semibold text-lime-800 dark:text-[#C8FF00]">
                {formatCurrency(member.fees, currency)}
              </span>
              {planMonths > 1 && (
                <span className="font-mono text-slate-500 dark:text-[#7E8B9E]">
                  {' '}
                  ({formatCurrency(monthlyFee, currency)}/mo)
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="flex h-10 w-10 -mr-2 -mt-1 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-[#8A97AB] dark:hover:bg-white/[0.06] dark:hover:text-[#F3F5F7] transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
          {/* Overdue Pending Breakdown */}
          {overdue.isOverdue && (
            <div
              data-testid="quick-pay-overdue-banner"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-3 text-xs"
            >
              <AlertCircle
                className="h-4 w-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold text-rose-900 dark:text-rose-200 tabular-nums">
                  Overdue since {formatDisplayDate(member.renewalDate)} ·{' '}
                  {overdue.overdueMonths}{' '}
                  {overdue.overdueMonths === 1 ? 'month' : 'months'} pending (
                  {formatCurrency(overdue.pendingAmount, currency)})
                </p>
                <p className="mt-0.5 text-[11px] text-rose-800/85 dark:text-rose-200/75 tabular-nums">
                  Monthly rate: {formatCurrency(monthlyFee, currency)}/mo · Starts
                  from pending due date so unpaid time isn&apos;t skipped.
                </p>
              </div>
            </div>
          )}

          {/* Duration Selector */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-slate-800 dark:text-[#CBD5E1]">
                Months Paying Now
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-[#7E8B9E] tabular-nums">
                {formatCurrency(monthlyFee, currency)} / month
              </span>
            </div>
            <div
              role="group"
              aria-label="Payment duration"
              className={`grid gap-2 ${
                durationOptions.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {durationOptions.map((monthsOpt) => {
                const isSelected = selectedMonths === monthsOpt;
                const amountOpt =
                  monthsOpt === planMonths
                    ? Math.max(0, Math.round(member.fees))
                    : monthlyFee * monthsOpt;
                const badgeText =
                  overdue.isOverdue && monthsOpt === overdue.overdueMonths
                    ? 'Pending'
                    : monthsOpt === planMonths
                      ? 'Current plan'
                      : null;

                return (
                  <button
                    key={monthsOpt}
                    type="button"
                    data-testid={`quick-pay-months-${monthsOpt}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedMonths(monthsOpt)}
                    className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-slate-950 bg-slate-950 text-white dark:border-[#C8FF00] dark:bg-[#C8FF00]/15 dark:text-[#F3F5F7]'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400 dark:border-white/[0.1] dark:bg-[#0B0E13] dark:text-[#CBD5E1] dark:hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-xs font-bold whitespace-nowrap">
                        {monthsOpt} {monthsOpt === 1 ? 'Month' : 'Months'}
                      </span>
                      {badgeText && (
                        <span
                          className={`text-[10px] font-semibold whitespace-nowrap ${
                            isSelected
                              ? 'text-[#C8FF00]'
                              : 'text-slate-500 dark:text-[#7E8B9E]'
                          }`}
                        >
                          {badgeText}
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                        isSelected
                          ? 'text-[#C8FF00]'
                          : 'text-slate-950 dark:text-[#F3F5F7]'
                      }`}
                    >
                      {formatCurrency(amountOpt, currency)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cycle Start Toggle (Shown when overdue so owner can confirm pending-date billing) */}
          {overdue.isOverdue && (
            <div>
              <span className="block text-xs font-semibold text-slate-800 dark:text-[#CBD5E1] mb-1.5">
                Start Cycle From
              </span>
              <div
                role="group"
                aria-label="Cycle start date"
                className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#0B0E13] p-1"
              >
                <button
                  type="button"
                  data-testid="quick-pay-start-due"
                  aria-pressed={startMode === 'due_date'}
                  onClick={() => setStartMode('due_date')}
                  className={`min-h-[38px] rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors truncate ${
                    startMode === 'due_date'
                      ? 'bg-slate-950 text-[#C8FF00] dark:bg-[#1D2430] dark:text-[#C8FF00]'
                      : 'text-slate-600 hover:text-slate-950 dark:text-[#8A97AB] dark:hover:text-[#F3F5F7]'
                  }`}
                >
                  Pending Date ({formatDisplayDate(member.renewalDate)})
                </button>
                <button
                  type="button"
                  data-testid="quick-pay-start-today"
                  aria-pressed={startMode === 'today'}
                  onClick={() => setStartMode('today')}
                  className={`min-h-[38px] rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors truncate ${
                    startMode === 'today'
                      ? 'bg-slate-950 text-[#C8FF00] dark:bg-[#1D2430] dark:text-[#C8FF00]'
                      : 'text-slate-600 hover:text-slate-950 dark:text-[#8A97AB] dark:hover:text-[#F3F5F7]'
                  }`}
                >
                  Fresh Today ({formatDisplayDate(todayIso)})
                </button>
              </div>
            </div>
          )}

          {/* Next Due Date Preview */}
          <div
            data-testid="quick-pay-preview"
            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E13] px-4 py-3"
          >
            <div className="min-w-0">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-[#7E8B9E] truncate">
                From {cycleOriginFormatted} (+{selectedMonths}{' '}
                {selectedMonths === 1 ? 'Month' : 'Months'})
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-sm font-bold text-slate-950 dark:text-[#F3F5F7] tabular-nums">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Calendar
                    className="h-4 w-4 text-lime-700 dark:text-[#C8FF00] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Next Due: {nextDueFormatted}</span>
                </span>
                <span
                  className={`text-[11px] font-sans font-bold ${
                    previewStatus === 'expired'
                      ? 'text-rose-700 dark:text-rose-400'
                      : previewStatus === 'expiring_soon'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  · {previewRelative}
                </span>
              </span>
            </div>
            <span className="font-mono text-lg font-bold tabular-nums text-lime-800 dark:text-[#C8FF00] shrink-0">
              {formatCurrency(collectedAmount, currency)}
            </span>
          </div>

          {/* Payment Mode Prompt */}
          <div>
            <p className="text-sm font-semibold text-slate-950 dark:text-[#F3F5F7]">
              How did {firstName} pay {formatCurrency(collectedAmount, currency)}?
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#8A97AB]">
              Choose Cash or UPI so your funds stay sorted automatically.
            </p>

            {/* Primary Cash & UPI Choices */}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="quick-pay-cash"
                onClick={() =>
                  onConfirm(member.id, 'Cash', selectedMonths, startMode)
                }
                className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0D1117] px-4 py-3.5 text-center hover:border-slate-950 hover:bg-slate-950 hover:text-[#C8FF00] dark:hover:border-[#C8FF00] dark:hover:bg-[#C8FF00] dark:hover:text-[#090B0E] transition-colors duration-150 group"
              >
                <Banknote
                  className="h-6 w-6 text-emerald-700 dark:text-[#C8FF00] group-hover:text-[#C8FF00] dark:group-hover:text-[#090B0E]"
                  aria-hidden="true"
                />
                <span className="text-sm font-bold">Paid by Cash</span>
              </button>

              <button
                type="button"
                data-testid="quick-pay-upi"
                onClick={() =>
                  onConfirm(member.id, 'UPI', selectedMonths, startMode)
                }
                className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0D1117] px-4 py-3.5 text-center hover:border-slate-950 hover:bg-slate-950 hover:text-[#C8FF00] dark:hover:border-[#C8FF00] dark:hover:bg-[#C8FF00] dark:hover:text-[#090B0E] transition-colors duration-150 group"
              >
                <Smartphone
                  className="h-6 w-6 text-emerald-700 dark:text-[#C8FF00] group-hover:text-[#C8FF00] dark:group-hover:text-[#090B0E]"
                  aria-hidden="true"
                />
                <span className="text-sm font-bold">Paid by UPI</span>
              </button>
            </div>

            {/* Optional Card Choice */}
            <button
              type="button"
              data-testid="quick-pay-card"
              onClick={() =>
                onConfirm(member.id, 'Card', selectedMonths, startMode)
              }
              className="mt-2.5 flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E13] px-4 py-2 text-xs font-semibold text-slate-700 hover:border-slate-950 hover:text-slate-950 dark:text-[#94A3B8] dark:hover:border-[#C8FF00]/60 dark:hover:text-[#C8FF00] transition-colors"
            >
              <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Or mark Paid by Card</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
