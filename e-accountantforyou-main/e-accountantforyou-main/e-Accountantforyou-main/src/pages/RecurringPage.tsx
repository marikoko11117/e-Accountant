import React, { useState, useEffect, useMemo } from 'react';
import {
  Repeat,
  Plus,
  Play,
  Pause,
  Trash2,
  Edit3,
  CheckCircle2,
  Clock,
  ArrowRightLeft,
  AlertCircle,
  History,
  X,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Account } from '../types/account';
import {
  RecurringSchedule,
  RecurringFrequency,
  RecurringCategory,
  RecurringLineItem,
} from '../types/recurring';
import { getAccounts } from '../services/accountService';
import {
  getRecurringSchedules,
  saveRecurringSchedule,
  deleteRecurringSchedule,
  toggleRecurringScheduleActive,
  executeRecurringSchedule,
  calculateAutoReversalDate,
} from '../services/recurringService';
import { EmptyRecurringState } from '../components/common/EmptyState';
import { Modal } from '../components/common/Modal';
import { formatMoney } from '../utils/formatMoney';
import { getCurrencySymbol, usePreferredCurrency } from '../utils/money';
import { todayLocalISO } from '../utils/dates';

export const RecurringPage: React.FC = () => {
  const { user, isDemo } = useAuth();
  const [activeCurrency] = usePreferredCurrency();
  const currencySymbol = getCurrencySymbol(activeCurrency);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [schedules, setSchedules] = useState<RecurringSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Modals
  const [showModal, setShowModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<RecurringSchedule | null>(null);
  const [historyModalSchedule, setHistoryModalSchedule] = useState<RecurringSchedule | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RecurringCategory>('accrual');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [startDate, setStartDate] = useState(() => todayLocalISO());
  const [nextRunDate, setNextRunDate] = useState(() => todayLocalISO());
  const [endDate, setEndDate] = useState<string>('');
  const [description, setDescription] = useState('');
  const [referencePrefix, setReferencePrefix] = useState('REC');

  // Lines
  const [lines, setLines] = useState<
    Array<{
      id: string;
      accountId: string;
      lineDescription: string;
      debit: number;
      credit: number;
    }>
  >([]);

  // Accrual Auto-Reversal State
  const [autoReversalEnabled, setAutoReversalEnabled] = useState(false);
  const [autoReversalTiming, setAutoReversalTiming] = useState<'first_day_next_month' | 'days_offset' | 'specific_date'>('first_day_next_month');
  const [daysOffset, setDaysOffset] = useState<number>(15);
  const [specificDate, setSpecificDate] = useState<string>('');

  // Processing state
  const [processingScheduleId, setProcessingScheduleId] = useState<string | null>(null);
  const [alertMessage, setAlertMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadData = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const [fetchedAccounts, fetchedSchedules] = await Promise.all([
        getAccounts(user.uid, isDemo),
        getRecurringSchedules(user.uid, accounts, isDemo),
      ]);
      setAccounts(fetchedAccounts);
      setSchedules(fetchedSchedules);
    } catch (err) {
      console.error('Failed to load recurring schedules:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user, isDemo]);

  const todayIso = todayLocalISO();

  // Overdue schedules check
  const dueSchedules = useMemo(() => {
    return schedules.filter((s) => s.isActive && s.nextRunDate <= todayIso);
  }, [schedules, todayIso]);

  // Totals calculations
  const totalDebit = lines.reduce((sum, l) => sum + (l.debit || 0), 0);
  const totalCredit = lines.reduce((sum, l) => sum + (l.credit || 0), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingSchedule(null);
    setTitle('');
    setCategory('accrual');
    setFrequency('monthly');
    setStartDate(todayIso);
    setNextRunDate(todayIso);
    setEndDate('');
    setDescription('Monthly recurring accrual transaction.');
    setReferencePrefix('ACCR');
    setAutoReversalEnabled(true);
    setAutoReversalTiming('first_day_next_month');
    setDaysOffset(15);
    setSpecificDate('');

    if (accounts.length >= 2) {
      setLines([
        {
          id: `line-${Date.now()}-1`,
          accountId: accounts[0].id,
          lineDescription: 'Debit line',
          debit: 1000,
          credit: 0,
        },
        {
          id: `line-${Date.now()}-2`,
          accountId: accounts[1].id,
          lineDescription: 'Credit offset line',
          debit: 0,
          credit: 1000,
        },
      ]);
    } else {
      setLines([]);
    }
    setFormError(null);
    setShowModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (sched: RecurringSchedule) => {
    setEditingSchedule(sched);
    setTitle(sched.title);
    setCategory(sched.category);
    setFrequency(sched.frequency);
    setStartDate(sched.startDate);
    setNextRunDate(sched.nextRunDate);
    setEndDate(sched.endDate || '');
    setDescription(sched.description);
    setReferencePrefix(sched.referencePrefix);
    setAutoReversalEnabled(sched.autoReversal?.enabled || false);
    setAutoReversalTiming(sched.autoReversal?.timing || 'first_day_next_month');
    setDaysOffset(sched.autoReversal?.daysOffset || 15);
    setSpecificDate(sched.autoReversal?.specificDate || '');

    setLines(
      sched.lines.map((l) => ({
        id: l.id,
        accountId: l.accountId,
        lineDescription: l.lineDescription,
        debit: l.debit,
        credit: l.credit,
      }))
    );
    setFormError(null);
    setShowModal(true);
  };

  // Template Quick Fill Presets
  const handleApplyTemplate = (type: string) => {
    if (type === 'rent') {
      setTitle('Monthly Office Lease');
      setCategory('rent');
      setFrequency('monthly');
      setReferencePrefix('RENT');
      setDescription('Commercial lease payment for office premises.');
      setAutoReversalEnabled(false);
      const rentAcc = accounts.find((a) => a.type === 'expense' && a.code.startsWith('52')) || accounts[0];
      const cashAcc = accounts.find((a) => a.type === 'asset' && a.code.startsWith('10')) || accounts[1];
      setLines([
        { id: `l-${Date.now()}-1`, accountId: rentAcc.id, lineDescription: 'Commercial office rent', debit: 1850, credit: 0 },
        { id: `l-${Date.now()}-2`, accountId: cashAcc.id, lineDescription: 'Disbursement via wire transfer', debit: 0, credit: 1850 },
      ]);
    } else if (type === 'accrued_revenue') {
      setTitle('Accrued Unbilled Consulting Revenue');
      setCategory('accrual');
      setFrequency('monthly');
      setReferencePrefix('ACCR-REV');
      setDescription('Accrual of earned but unbilled monthly client retainer with next-period auto-reversal.');
      setAutoReversalEnabled(true);
      setAutoReversalTiming('first_day_next_month');
      const arAcc = accounts.find((a) => a.type === 'asset' && a.code.startsWith('11')) || accounts[0];
      const revAcc = accounts.find((a) => a.type === 'income') || accounts[1];
      setLines([
        { id: `l-${Date.now()}-1`, accountId: arAcc.id, lineDescription: 'Accrued unbilled consulting', debit: 3200, credit: 0 },
        { id: `l-${Date.now()}-2`, accountId: revAcc.id, lineDescription: 'Accrued consulting revenue recognition', debit: 0, credit: 3200 },
      ]);
    } else if (type === 'accrued_expense') {
      setTitle('Accrued Utility & Audit Expense');
      setCategory('accrual');
      setFrequency('monthly');
      setReferencePrefix('ACCR-EXP');
      setDescription('Estimated monthly utilities and professional audit fees with automatic day-1 reversal.');
      setAutoReversalEnabled(true);
      setAutoReversalTiming('first_day_next_month');
      const expAcc = accounts.find((a) => a.type === 'expense' && a.code.startsWith('54')) || accounts[0];
      const apAcc = accounts.find((a) => a.type === 'liability' && a.code.startsWith('20')) || accounts[1];
      setLines([
        { id: `l-${Date.now()}-1`, accountId: expAcc.id, lineDescription: 'Estimated monthly utilities', debit: 650, credit: 0 },
        { id: `l-${Date.now()}-2`, accountId: apAcc.id, lineDescription: 'Accrued liabilities offset', debit: 0, credit: 650 },
      ]);
    } else if (type === 'depreciation') {
      setTitle('Quarterly POS & Computer Depreciation');
      setCategory('depreciation');
      setFrequency('quarterly');
      setReferencePrefix('DEP');
      setDescription('Straight-line depreciation amortization on computers and equipment.');
      setAutoReversalEnabled(false);
      const depAcc = accounts.find((a) => a.type === 'expense' && a.code.startsWith('55')) || accounts[0];
      const accumAcc = accounts.find((a) => a.type === 'asset' && a.code.startsWith('18')) || accounts[1];
      setLines([
        { id: `l-${Date.now()}-1`, accountId: depAcc.id, lineDescription: 'Quarterly hardware depreciation', debit: 450, credit: 0 },
        { id: `l-${Date.now()}-2`, accountId: accumAcc.id, lineDescription: 'Accumulated depreciation contra-account', debit: 0, credit: 450 },
      ]);
    }
  };

  // Save Schedule Handler
  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormError(null);
    if (!isBalanced) {
      setFormError('Debit and Credit totals must balance exactly before saving.');
      return;
    }

    const mappedLines: RecurringLineItem[] = lines.map((l) => {
      const acc = accounts.find((a) => a.id === l.accountId);
      return {
        id: l.id,
        accountId: l.accountId,
        accountCode: acc?.code || '',
        accountName: acc?.name || '',
        accountType: acc?.type || 'expense',
        lineDescription: l.lineDescription,
        debit: l.debit,
        credit: l.credit,
      };
    });

    const autoReversalConfig: RecurringSchedule['autoReversal'] = {
      enabled: autoReversalEnabled,
      timing: autoReversalTiming,
    };
    if (autoReversalTiming === 'days_offset') {
      autoReversalConfig.daysOffset = daysOffset;
    } else if (autoReversalTiming === 'specific_date' && specificDate) {
      autoReversalConfig.specificDate = specificDate;
    }

    const scheduleData: RecurringSchedule = {
      id: editingSchedule ? editingSchedule.id : `sched-${Date.now()}`,
      userId: user.uid,
      title,
      category,
      frequency,
      startDate,
      nextRunDate,
      endDate: endDate || null,
      isActive: editingSchedule ? editingSchedule.isActive : true,
      description,
      referencePrefix: referencePrefix || 'REC',
      totalAmount: totalDebit,
      lines: mappedLines,
      autoReversal: autoReversalConfig,
      history: editingSchedule ? editingSchedule.history : [],
      createdAt: editingSchedule ? editingSchedule.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await saveRecurringSchedule(user.uid, scheduleData, isDemo);
      setShowModal(false);
      setAlertMessage({
        type: 'success',
        text: `Schedule "${title}" successfully saved! Next run set for ${nextRunDate}.`,
      });
      setTimeout(() => setAlertMessage(null), 5000);
      await loadData();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save recurring schedule.');
    }
  };

  // Run / Execute Schedule occurrence
  const handleExecute = async (schedule: RecurringSchedule) => {
    if (!user) return;
    setProcessingScheduleId(schedule.id);
    try {
      const result = await executeRecurringSchedule(user.uid, schedule, schedule.nextRunDate, isDemo);
      let msg = `Successfully posted entry ${result.originalEntryNumber} for "${schedule.title}". Next occurrence scheduled for ${result.updatedSchedule.nextRunDate}.`;
      if (result.reversalEntryNumber) {
        msg += ` ⚡ Auto-Reversal entry ${result.reversalEntryNumber} was automatically generated for accrual reversal!`;
      }
      setAlertMessage({ type: 'success', text: msg });
      setTimeout(() => setAlertMessage(null), 7000);
      await loadData();
    } catch (err: unknown) {
      setAlertMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to post recurring entry.',
      });
    } finally {
      setProcessingScheduleId(null);
    }
  };

  // Toggle Active State
  const handleToggleActive = async (scheduleId: string, currentStatus: boolean) => {
    if (!user) return;
    await toggleRecurringScheduleActive(user.uid, scheduleId, !currentStatus, isDemo);
    await loadData();
  };

  // Delete Schedule (inline 2-step confirm without window.confirm)
  const handleConfirmDelete = async (scheduleId: string, scheduleTitle: string) => {
    if (!user) return;
    try {
      await deleteRecurringSchedule(user.uid, scheduleId, isDemo);
      setConfirmDeleteId(null);
      setAlertMessage({
        type: 'success',
        text: `Deleted recurring schedule "${scheduleTitle}".`,
      });
      setTimeout(() => setAlertMessage(null), 4000);
      await loadData();
    } catch (err: unknown) {
      setAlertMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete schedule.',
      });
    }
  };

  // Filtered list
  const filteredSchedules = useMemo(() => {
    return schedules.filter((s) => {
      if (filterCategory !== 'all' && s.category !== filterCategory) return false;
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.referencePrefix.toLowerCase().includes(q)
      );
    });
  }, [schedules, filterCategory, search]);

  return (
    <div className="space-y-6 pb-24">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="w-9 h-9 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                <span>Recurring Entries & Accruals Manager</span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                  AUTO-REVERSAL
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automate repeating journal entries with automated accrual reversals on the first of next period
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-lg shadow-brand-500/25 transition-all bubble-btn"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>New Recurring Schedule</span>
          </button>
        </div>
      </div>

      {/* Alert Banner */}
      {alertMessage && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between shadow-lg animate-in fade-in duration-200 ${
            alertMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400/40 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-400/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            {alertMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{alertMessage.text}</span>
          </div>
          <button onClick={() => setAlertMessage(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Overdue / Due Now Notification Banner */}
      {dueSchedules.length > 0 && (
        <div className="p-4 rounded-3xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400/40 text-xs flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center space-x-3 text-amber-800 dark:text-amber-200">
            <Clock className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-bold block">
                {dueSchedules.length} Recurring {dueSchedules.length === 1 ? 'Transaction is' : 'Transactions are'} Due for Posting
              </span>
              <span className="text-[11px] text-amber-700 dark:text-amber-400">
                Scheduled runs have reached or passed their target posting dates.
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {dueSchedules.map((sched) => (
              <button
                key={sched.id}
                type="button"
                onClick={() => handleExecute(sched)}
                disabled={processingScheduleId === sched.id}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-sm transition-all bubble-btn"
              >
                {processingScheduleId === sched.id ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>Post {sched.title.slice(0, 16)}…</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Schedules', value: schedules.length, color: 'text-slate-900 dark:text-white' },
          { label: 'Active Repeaters', value: schedules.filter((s) => s.isActive).length, color: 'text-emerald-500 dark:text-emerald-300' },
          { label: 'Auto-Reversing Accruals', value: schedules.filter((s) => s.autoReversal?.enabled).length, color: 'text-purple-600 dark:text-purple-400' },
          {
            label: 'Monthly Recurring Volume',
            value: formatMoney(schedules.filter((s) => s.isActive).reduce((sum, s) => sum + s.totalAmount, 0)),
            color: 'text-brand-600 dark:text-brand-400',
            mono: true,
          },
        ].map((card, i) => (
          <div key={i} className="p-4 rounded-3xl liquid-glass border border-white/15 dark:border-white/10 shadow-lg hover:liquid-glass-elevated transition-all press-bounce">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{card.label}</p>
            <p className={`mt-1.5 text-xl font-bold font-display ${card.color} ${card.mono ? 'font-mono text-base' : 'font-mono tabular-nums'}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl liquid-glass border border-white/15 dark:border-white/10 shadow-sm">
          {[
            { id: 'all', label: 'All Schedules' },
            { id: 'accrual', label: 'Accruals (Auto-Reversing)' },
            { id: 'rent', label: 'Lease & Rent' },
            { id: 'depreciation', label: 'Depreciation' },
            { id: 'payroll', label: 'Payroll' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all bubble-btn ${
                filterCategory === cat.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/10'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <input
            type="text"
            placeholder="Search recurring schedules..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-3.5 py-2 text-xs rounded-2xl liquid-glass border border-white/15 dark:border-white/10 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/40 shadow-sm"
          />
        </div>
      </div>

      {/* Schedules Cards List */}
      <div className="space-y-4">
        {loading ? (
          <div className="text-center py-20 text-slate-400 text-xs">
            Loading recurring schedules...
          </div>
        ) : filteredSchedules.length === 0 ? (
          <EmptyRecurringState onAction={handleOpenCreate} />
        ) : (
          filteredSchedules.map((sched) => {
            const isDue = sched.isActive && sched.nextRunDate <= todayIso;
            const hasAutoReversal = sched.autoReversal?.enabled;
            const isExecuting = processingScheduleId === sched.id;

            return (
              <div
                key={sched.id}
                className={`p-5 rounded-3xl liquid-glass border transition-all shadow-lg hover:liquid-glass-elevated space-y-4 ${
                  !sched.isActive
                    ? 'border-slate-300/40 dark:border-slate-800 opacity-70'
                    : isDue
                    ? 'border-amber-400/50 bg-amber-50/20'
                    : 'border-white/15 dark:border-white/10'
                }`}
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
                  <div className="flex items-center space-x-3">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0 ${
                        sched.isActive
                          ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Repeat className="w-5 h-5" />
                    </div>

                    <div>
                      <div className="flex items-center space-x-2 flex-wrap">
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          {sched.title}
                        </h3>
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 capitalize">
                          {sched.frequency}
                        </span>
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-brand-600 dark:text-brand-400 uppercase">
                          Ref: {sched.referencePrefix}
                        </span>
                        {hasAutoReversal && (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-300">
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>Auto-Reversing Accrual</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{sched.description}</p>
                    </div>
                  </div>

                  {/* Actions & Schedule timing */}
                  <div className="flex items-center space-x-2 shrink-0 flex-wrap">
                    <div className="text-right mr-2">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Next Run Date</span>
                      <span className={`font-mono text-xs font-bold ${isDue ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                        {sched.nextRunDate} {isDue ? '(Due Now)' : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleExecute(sched)}
                      disabled={isExecuting || !sched.isActive}
                      className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-emerald-500/25 transition-all bubble-btn"
                      title="Post this occurrence immediately"
                    >
                      {isExecuting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      <span>Post Now</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleActive(sched.id, sched.isActive)}
                      className={`p-2 rounded-xl text-xs font-bold transition-colors ${
                        sched.isActive
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 hover:bg-slate-200'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700'
                      }`}
                      title={sched.isActive ? 'Pause schedule' : 'Resume schedule'}
                    >
                      {sched.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setHistoryModalSchedule(sched)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900 dark:hover:text-white transition-colors"
                      title="View execution and auto-reversal history"
                    >
                      <History className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(sched)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-brand-600 transition-colors"
                      title="Edit schedule"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === sched.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(sched.id, sched.title)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sched.id)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-rose-600 transition-colors"
                        title="Delete schedule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub-table: Debit and Credit Lines preview */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-slate-400 text-[10px] uppercase tracking-wider">
                        <th className="py-1 px-2">Account</th>
                        <th className="py-1 px-2">Line Memo</th>
                        <th className="py-1 px-2 text-right text-emerald-600">Debit ({currencySymbol})</th>
                        <th className="py-1 px-2 text-right text-blue-600">Credit ({currencySymbol})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                      {sched.lines.map((l, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                          <td className="py-1.5 px-2 text-slate-800 dark:text-slate-200">
                            <span className="text-slate-400 mr-1.5">{l.accountCode}</span>
                            <span className="font-sans font-semibold">{l.accountName}</span>
                          </td>
                          <td className="py-1.5 px-2 font-sans text-slate-500">{l.lineDescription || '—'}</td>
                          <td className="py-1.5 px-2 text-right font-bold text-emerald-600 dark:text-emerald-400">
                            {l.debit > 0 ? formatMoney(l.debit) : '—'}
                          </td>
                          <td className="py-1.5 px-2 text-right font-bold text-blue-600 dark:text-blue-400">
                            {l.credit > 0 ? formatMoney(l.credit) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-200 dark:border-slate-800 font-bold text-xs">
                        <td colSpan={2} className="py-1.5 px-2 font-sans text-slate-500">
                          Total Balanced Recurring Sum
                        </td>
                        <td className="py-1.5 px-2 text-right text-emerald-600 font-mono">
                          {formatMoney(sched.totalAmount)}
                        </td>
                        <td className="py-1.5 px-2 text-right text-blue-600 font-mono">
                          {formatMoney(sched.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Accrual Auto-Reversal Notification Note */}
                {hasAutoReversal && (
                  <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-[11px] text-purple-900 dark:text-purple-300 flex items-center justify-between">
                    <span className="flex items-center space-x-1.5">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-purple-600" />
                      <span>
                        <strong>GAAP Auto-Reversal Logic Active:</strong> When posted, an inverted reversal entry (Debit & Credit accounts swapped) will automatically be booked on day 1 of the following month.
                      </span>
                    </span>
                    <span className="font-mono font-bold text-[10px]">
                      Reversal Target: {calculateAutoReversalDate(sched.nextRunDate, sched.autoReversal)}
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        titleId="recurring-schedule-modal-title"
        backdropClassName="bg-black/80 backdrop-blur-md"
        overlayClassName="!p-3 sm:!p-5"
        panelClassName="w-full max-w-3xl"
      >
        <div className="w-full bg-white dark:bg-slate-950 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
          {/* Modal Header */}
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center space-x-2">
              <Repeat className="w-5 h-5 text-brand-600" />
              <h2 id="recurring-schedule-modal-title" className="font-bold text-base text-slate-900 dark:text-white">
                {editingSchedule ? 'Edit Recurring Schedule' : 'Create Recurring Journal Schedule'}
              </h2>
            </div>

              {/* Template Presets Dropdown */}
              <div className="flex items-center space-x-2">
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleApplyTemplate(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-brand-600 cursor-pointer max-w-[200px] sm:max-w-none"
                >
                  <option value="" disabled>⚡ Load Preset Template…</option>
                  <option value="accrued_revenue">Accrued Unbilled Revenue (Auto-Reversal)</option>
                  <option value="accrued_expense">Accrued Utilities / Audit (Auto-Reversal)</option>
                  <option value="rent">Monthly Office Rent Lease</option>
                  <option value="depreciation">Quarterly POS & Computer Depreciation</option>
                </select>

                <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <form onSubmit={handleSaveSchedule} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 scrollbar-thin">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Schedule Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Monthly Office Lease or Accrued Retainer"
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Frequency
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs font-bold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Bi-weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="semiannually">Semi-Annually</option>
                    <option value="annually">Annually</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Next Run Date
                  </label>
                  <input
                    type="date"
                    required
                    value={nextRunDate}
                    onChange={(e) => setNextRunDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono font-bold text-brand-600 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Reference Code Prefix
                  </label>
                  <input
                    type="text"
                    value={referencePrefix}
                    onChange={(e) => setReferencePrefix(e.target.value)}
                    placeholder="e.g. REC-RENT"
                    className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Accrual Auto-Reversal Section */}
              <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border-2 border-purple-300/50 dark:border-purple-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="flex items-center space-x-2 font-bold text-xs text-purple-900 dark:text-purple-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoReversalEnabled}
                      onChange={(e) => setAutoReversalEnabled(e.target.checked)}
                      className="rounded text-purple-600 focus:ring-purple-500 cursor-pointer w-4 h-4"
                    />
                    <ArrowRightLeft className="w-4 h-4 text-purple-600" />
                    <span>Enable Accrual Auto-Reversal (Automatic Next-Period Reversing Entry)</span>
                  </label>
                </div>

                {autoReversalEnabled && (
                  <div className="space-y-3 pt-2 border-t border-purple-200 dark:border-purple-800 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-purple-800 dark:text-purple-300 mb-1">
                          Reversal Timing Logic
                        </label>
                        <select
                          value={autoReversalTiming}
                          onChange={(e) => setAutoReversalTiming(e.target.value as any)}
                          className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 font-semibold"
                        >
                          <option value="first_day_next_month">First Day of Next Period (GAAP Standard)</option>
                          <option value="days_offset">Days Offset After Run Date</option>
                          <option value="specific_date">Specific Calendar Date</option>
                        </select>
                      </div>

                      {autoReversalTiming === 'days_offset' && (
                        <div>
                          <label className="block text-[11px] font-bold text-purple-800 dark:text-purple-300 mb-1">
                            Days Offset
                          </label>
                          <input
                            type="number"
                            inputMode="numeric"
                            enterKeyHint="next"
                            value={daysOffset}
                            onChange={(e) => setDaysOffset(parseInt(e.target.value, 10) || 15)}
                            className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-purple-300 font-mono"
                          />
                        </div>
                      )}

                      {autoReversalTiming === 'specific_date' && (
                        <div>
                          <label className="block text-[11px] font-bold text-purple-800 dark:text-purple-300 mb-1">
                            Specific Reversal Date
                          </label>
                          <input
                            type="date"
                            value={specificDate}
                            onChange={(e) => setSpecificDate(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-purple-300 font-mono"
                          />
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-purple-700 dark:text-purple-400 italic">
                      ✨ On posting, a mirrored entry with inverted debits and credits will automatically be created on{' '}
                      <strong>{calculateAutoReversalDate(nextRunDate, { enabled: true, timing: autoReversalTiming, daysOffset, specificDate })}</strong>.
                    </p>
                  </div>
                )}
              </div>

              {/* Debit & Credit Line Items Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Debit & Credit Accounting Lines
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setLines((prev) => [
                        ...prev,
                        {
                          id: `line-${Date.now()}`,
                          accountId: accounts[0]?.id || '',
                          lineDescription: '',
                          debit: 0,
                          credit: 0,
                        },
                      ]);
                    }}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-brand-600 font-bold text-xs hover:bg-slate-200"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Line</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {lines.map((line, idx) => (
                    <div key={line.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="sm:col-span-5">
                        <select
                          value={line.accountId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, accountId: val } : l)));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                        >
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} · {acc.name} ({acc.type})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          placeholder="Line Memo"
                          value={line.lineDescription}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, lineDescription: val } : l)));
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <input
                          type="number"
                          inputMode="decimal"
                          enterKeyHint="next"
                          step="0.01"
                          placeholder="Debit $"
                          value={line.debit || ''}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, debit: val, credit: val > 0 ? 0 : l.credit } : l)));
                          }}
                          className="w-full px-2 py-1.5 text-xs font-mono font-bold text-emerald-600 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right"
                        />
                      </div>

                      <div className="sm:col-span-2 flex items-center space-x-1">
                        <input
                          type="number"
                          inputMode="decimal"
                          enterKeyHint="next"
                          step="0.01"
                          placeholder="Credit $"
                          value={line.credit || ''}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, credit: val, debit: val > 0 ? 0 : l.debit } : l)));
                          }}
                          className="w-full px-2 py-1.5 text-xs font-mono font-bold text-blue-600 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-right"
                        />

                        {lines.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Equality validation footer */}
                <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-between text-xs font-bold font-mono">
                  <span className="font-sans text-slate-600 dark:text-slate-300">
                    Equality Verification: {isBalanced ? 'Balanced (DR = CR)' : 'Unbalanced!'}
                  </span>
                  <div className="flex items-center space-x-4">
                    <span className="text-emerald-600 dark:text-emerald-400">Total DR: {formatMoney(totalDebit)}</span>
                    <span className="text-blue-600 dark:text-blue-400">Total CR: {formatMoney(totalCredit)}</span>
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end space-x-2 pt-4 border-t border-slate-200 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!isBalanced}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white shadow-md bubble-btn"
                >
                  {editingSchedule ? 'Save Changes' : 'Create Recurring Schedule'}
                </button>
              </div>
            </form>
        </div>
      </Modal>

      {/* EXECUTION & AUTO-REVERSAL HISTORY MODAL */}
      <Modal
        isOpen={Boolean(historyModalSchedule)}
        onClose={() => setHistoryModalSchedule(null)}
        titleId="recurring-history-modal-title"
        backdropClassName="bg-black/80 backdrop-blur-md"
        panelClassName="w-full max-w-2xl"
      >
        {historyModalSchedule && (
          <div className="w-full bg-white dark:bg-slate-950 rounded-3xl border border-slate-300 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center space-x-2">
                <History className="w-5 h-5 text-brand-600" />
                <h3 id="recurring-history-modal-title" className="font-bold text-base text-slate-900 dark:text-white">
                  Execution History for {historyModalSchedule.title}
                </h3>
              </div>
              <button type="button" onClick={() => setHistoryModalSchedule(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin">
              {(!historyModalSchedule.history || historyModalSchedule.history.length === 0) ? (
                <div className="text-center py-12 text-slate-400 text-xs">
                  No occurrences posted yet for this schedule.
                </div>
              ) : (
                historyModalSchedule.history.map((log) => (
                  <div key={log.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold font-mono text-brand-600">{log.postedEntryNumber}</span>
                      <span className="text-slate-400 font-mono text-[11px]">{new Date(log.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 font-medium">
                      Executed for posting date: <strong className="font-mono">{log.runDate}</strong>
                    </p>

                    {log.reversalEntryNumber && (
                      <div className="mt-1 pt-1 border-t border-purple-200 dark:border-purple-800 text-[11px] text-purple-700 dark:text-purple-300 font-bold flex items-center space-x-1.5">
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Auto-Reversal Booked: {log.reversalEntryNumber} (Dated: {log.reversalDate})</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setHistoryModalSchedule(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RecurringPage;
