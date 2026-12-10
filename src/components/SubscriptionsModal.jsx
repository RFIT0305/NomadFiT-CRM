import React, { useState } from 'react';
import {
  X,
  Repeat,
  AlertTriangle,
  Ban,
  Play,
  CreditCard,
  CalendarClock,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const STATUS_META = {
  active: {
    label: 'Активна',
    cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
  },
  past_due: {
    label: 'Ошибка оплаты',
    cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  canceled: {
    label: 'Отменена',
    cls: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  },
  completed: {
    label: 'Завершена (12/12)',
    cls: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
  },
};

export default function SubscriptionsModal({
  isOpen,
  onClose,
  subscriptions = [],
  members = [],
  onRefresh,
  onToast,
  onError,
}) {
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [batchRunning, setBatchRunning] = useState(false);

  if (!isOpen) return null;

  const memberMap = Object.fromEntries((members || []).map((m) => [m.id, m]));
  const todayStr = new Date().toISOString().slice(0, 10);

  const dueSubs = subscriptions.filter(
    (s) => s.status === 'active' && s.next_charge_date && s.next_charge_date <= todayStr
  );

  const filtered = subscriptions.filter((s) => {
    if (filter === 'all') return true;
    return s.status === filter;
  });

  const chargeSingleSub = async (sub) => {
    const member = memberMap[sub.member_id];
    const nextCycle = Number(sub.completed_cycles || 0) + 1;
    const isFinished = nextCycle >= Number(sub.total_cycles || 12);

    const { error: pErr } = await supabase.from('payments').insert([
      {
        member_id: sub.member_id,
        amount: Number(sub.amount || 0),
        method: 'card',
        entry_type: 'payment',
        sale_category: 'subscription',
        notes: `Автосписание: ${sub.plan_name}`,
      },
    ]);
    if (pErr) throw pErr;

    const existingMs = (member?.memberships || []).sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    )[0];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let baseDate = today;
    if (existingMs?.end_date) {
      const end = new Date(`${existingMs.end_date}T00:00:00`);
      if (end > today) baseDate = end;
    }

    const nextEnd = new Date(baseDate);
    nextEnd.setDate(nextEnd.getDate() + Number(sub.interval_days || 30));
    const nextEndStr = nextEnd.toISOString().slice(0, 10);

    if (existingMs) {
      const { error: msErr } = await supabase
        .from('memberships')
        .update({
          end_date: nextEndStr,
          status: 'active',
        })
        .eq('id', existingMs.id);
      if (msErr) throw msErr;
    } else {
      const { error: newMsErr } = await supabase.from('memberships').insert([
        {
          member_id: sub.member_id,
          plan_name: sub.plan_name,
          start_date: today.toISOString().slice(0, 10),
          end_date: nextEndStr,
          status: 'active',
          price: Number(sub.amount || 0),
        },
      ]);
      if (newMsErr) throw newMsErr;
    }

    const nextCharge = new Date();
    nextCharge.setDate(nextCharge.getDate() + Number(sub.interval_days || 30));

    const { error: sErr } = await supabase
      .from('subscriptions')
      .update({
        completed_cycles: nextCycle,
        status: isFinished ? 'completed' : 'active',
        next_charge_date: nextCharge.toISOString().slice(0, 10),
        last_error: null,
      })
      .eq('id', sub.id);
    if (sErr) throw sErr;

    return nextEndStr;
  };

  const handleSimulateSuccessCharge = async (sub) => {
    setBusyId(sub.id);
    onError?.('');
    try {
      const nextEndStr = await chargeSingleSub(sub);
      onToast(
        `Списано ${Number(sub.amount).toLocaleString('ru-RU')} ₸ · Продлено до ${nextEndStr}`
      );
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Ошибка симуляции списания');
    } finally {
      setBusyId(null);
    }
  };

  const handleRunDueBatch = async () => {
    if (!dueSubs.length) return;
    setBatchRunning(true);
    onError?.('');
    try {
      for (const sub of dueSubs) {
        await chargeSingleSub(sub);
      }
      onToast(`Обработано списаний за сегодня: ${dueSubs.length}`);
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Ошибка пакетного списания');
    } finally {
      setBatchRunning(false);
    }
  };

  const handleSimulateFailedCharge = async (sub) => {
    setBusyId(sub.id);
    onError?.('');
    try {
      const { error: sErr } = await supabase
        .from('subscriptions')
        .update({
          status: 'past_due',
          last_error: 'Недостаточно средств на карте (тест)',
        })
        .eq('id', sub.id);
      if (sErr) throw sErr;

      onToast('Зафиксирован отказ оплаты — абонемент не продлён');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Ошибка при обновлении подписки');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelSubscription = async (sub) => {
    setBusyId(sub.id);
    onError?.('');
    try {
      const { error: sErr } = await supabase
        .from('subscriptions')
        .update({
          status: 'canceled',
          last_error: null,
        })
        .eq('id', sub.id);
      if (sErr) throw sErr;

      onToast('Автосписание отменено');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось отменить подписку');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4 gap-2">
          <div className="flex items-center gap-2">
            <Repeat className="w-5 h-5 text-yellow-400" />
            <div>
              <h2 className="text-lg font-bold">Рекуррентные подписки</h2>
              <p className="text-[11px] text-zinc-400">
                Песочница (sandbox) · к списанию сегодня: {dueSubs.length}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {dueSubs.length > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-violet-500/10 border border-violet-500/30 flex items-center justify-between gap-2">
            <div className="text-xs text-violet-200 flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-violet-300 shrink-0" />
              <span>Наступила дата списания для {dueSubs.length} подписок</span>
            </div>
            <button
              disabled={batchRunning}
              onClick={handleRunDueBatch}
              className="px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold shrink-0"
            >
              {batchRunning ? 'Списываем...' : 'Списать все за сегодня'}
            </button>
          </div>
        )}

        <div className="flex gap-2 overflow-x-auto pb-3 mb-3">
          {[
            { id: 'all', label: `Все (${subscriptions.length})` },
            {
              id: 'active',
              label: `Активные (${subscriptions.filter((s) => s.status === 'active').length})`,
            },
            {
              id: 'past_due',
              label: `Ошибки оплаты (${subscriptions.filter((s) => s.status === 'past_due').length})`,
            },
            {
              id: 'canceled',
              label: `Отменённые (${subscriptions.filter((s) => s.status === 'canceled').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border transition ${
                filter === tab.id
                  ? 'bg-yellow-400 text-zinc-950 border-yellow-400 font-semibold'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-10 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
            Подписок в этом разделе пока нет. Оформить подписку можно в карточке любого клиента.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((sub) => {
              const member = memberMap[sub.member_id];
              const meta = STATUS_META[sub.status] || STATUS_META.active;
              const isBusy = busyId === sub.id || batchRunning;

              return (
                <div
                  key={sub.id}
                  className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-zinc-100">
                          {member?.full_name || 'Клиент'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] border ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-400 mt-1 flex flex-wrap gap-3">
                        <span>{sub.plan_name}</span>
                        <span className="text-yellow-400 font-semibold">
                          {Number(sub.amount).toLocaleString('ru-RU')} ₸ / {sub.interval_days} дн.
                        </span>
                        <span>
                          Платежей: {sub.completed_cycles} из {sub.total_cycles}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-1 flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <CreditCard className="w-3 h-3" />
                          {sub.card_mask || '•••• 4242'} ({sub.provider})
                        </span>
                        <span>След. списание: {sub.next_charge_date}</span>
                      </div>
                      {sub.last_error && (
                        <div className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{sub.last_error}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {(sub.status === 'active' || sub.status === 'past_due') && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800/80">
                      <button
                        disabled={isBusy}
                        onClick={() => handleSimulateSuccessCharge(sub)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] font-medium"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Тест: Списать месяц (+30 дн.)</span>
                      </button>

                      <button
                        disabled={isBusy}
                        onClick={() => handleSimulateFailedCharge(sub)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-[11px] font-medium"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Тест: Отказ карты</span>
                      </button>

                      <button
                        disabled={isBusy}
                        onClick={() => handleCancelSubscription(sub)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border border-zinc-800 text-[11px]"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Отменить</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
