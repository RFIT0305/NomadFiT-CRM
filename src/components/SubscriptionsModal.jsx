import React, { useState } from 'react';
import {
  X,
  Repeat,
  AlertTriangle,
  Ban,
  Play,
  CreditCard,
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

  if (!isOpen) return null;

  const memberMap = Object.fromEntries((members || []).map((m) => [m.id, m]));

  const filtered = subscriptions.filter((s) => {
    if (filter === 'all') return true;
    return s.status === filter;
  });

  const handleSimulateSuccessCharge = async (sub) => {
    setBusyId(sub.id);
    onError?.('');
    try {
      const member = memberMap[sub.member_id];
      const nextCycle = Number(sub.completed_cycles || 0) + 1;
      const isFinished = nextCycle >= Number(sub.total_cycles || 12);

      const { error: pErr } = await supabase.from('payments').insert([
        {
          member_id: sub.member_id,
          amount: Number(sub.amount || 0),
          method: 'card',
          entry_type: 'payment',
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
