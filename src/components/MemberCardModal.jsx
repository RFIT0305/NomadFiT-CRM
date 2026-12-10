import React, { useEffect, useState } from 'react';
import {
  X,
  Snowflake,
  Play,
  RefreshCw,
  Trash2,
  Edit3,
  Clock,
  CreditCard,
  StickyNote,
  RotateCcw,
  Receipt,
  MessageCircle,
  Repeat,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const PAY_LABELS = {
  kaspi: 'Kaspi',
  cash: 'Наличные',
  card: 'Карта',
  transfer: 'Перевод',
};

export default function MemberCardModal({
  member,
  membership,
  statusMeta,
  tariffs = [],
  subscriptions = [],
  isAdmin = false,
  onClose,
  onRefresh,
  onToast,
  onError,
  onReceipt,
}) {
  const [visits, setVisits] = useState([]);
  const [payments, setPayments] = useState([]);
  const [freezes, setFreezes] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [busy, setBusy] = useState(false);

  // Продление
  const [isRenewOpen, setIsRenewOpen] = useState(false);
  const [renewPlan, setRenewPlan] = useState('Безлимит 1 мес');
  const [renewDays, setRenewDays] = useState(30);
  const [renewVisits, setRenewVisits] = useState('');
  const [renewPrice, setRenewPrice] = useState('15000');
  const [renewMethod, setRenewMethod] = useState('kaspi');

  // Подписка (автосписание)
  const [isSubOpen, setIsSubOpen] = useState(false);
  const [subPlan, setSubPlan] = useState('Подписка 12 мес (ежемесячно)');
  const [subAmount, setSubAmount] = useState('15000');
  const [subCycles, setSubCycles] = useState('12');
  const [subInterval, setSubInterval] = useState('30');
  const [subCardLast4, setSubCardLast4] = useState('4242');

  // Возврат
  const [isRefundOpen, setIsRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState('kaspi');

  // Редактирование
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const loadHistory = async (memberId) => {
    setLoadingHistory(true);
    try {
      const [{ data: vData }, { data: pData }, { data: fData }] = await Promise.all([
        supabase
          .from('visits')
          .select('*')
          .eq('member_id', memberId)
          .order('visited_at', { ascending: false })
          .limit(25),
        supabase
          .from('payments')
          .select('*')
          .eq('member_id', memberId)
          .order('paid_at', { ascending: false })
          .limit(25),
        supabase
          .from('membership_freezes')
          .select('*')
          .eq('member_id', memberId)
          .order('created_at', { ascending: false })
          .limit(15),
      ]);
      setVisits(vData || []);
      setPayments(pData || []);
      setFreezes(fData || []);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (!member) return;
    setIsRenewOpen(false);
    setIsSubOpen(false);
    setIsRefundOpen(false);
    setIsEditOpen(false);
    setEditName(member.full_name || '');
    setEditPhone(member.phone || '');
    setEditNotes(member.notes || '');
    setRefundAmount(String(membership?.price || '15000'));
    loadHistory(member.id);
  }, [member?.id]);

  if (!member) return null;

  const activeSub = (subscriptions || []).find(
    (s) => s.member_id === member.id && (s.status === 'active' || s.status === 'past_due')
  );
  const usedFreezeDays = freezes.reduce((sum, f) => sum + Number(f.added_days || 0), 0);
  const waPhone = String(member.phone || '').replace(/\D/g, '');

  const closeAllForms = () => {
    setIsRenewOpen(false);
    setIsSubOpen(false);
    setIsRefundOpen(false);
    setIsEditOpen(false);
  };

  const handleCreateSubscription = async (e) => {
    e.preventDefault();
    setBusy(true);
    onError('');
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let baseDate = today;
      if (membership && membership.end_date) {
        const existingEnd = new Date(`${membership.end_date}T00:00:00`);
        if (existingEnd > today) baseDate = existingEnd;
      }

      const intervalDays = Number(subInterval || 30);
      const numericAmount = Number(subAmount || 0);
      const totalCycles = Number(subCycles || 12);

      const firstEnd = new Date(baseDate);
      firstEnd.setDate(firstEnd.getDate() + intervalDays);
      const firstEndStr = firstEnd.toISOString().slice(0, 10);

      const nextCharge = new Date();
      nextCharge.setDate(nextCharge.getDate() + intervalDays);
      const nextChargeStr = nextCharge.toISOString().slice(0, 10);

      // 1. Выдаём первый месяц абонемента
      const { data: createdMs, error: msErr } = await supabase
        .from('memberships')
        .insert([
          {
            member_id: member.id,
            plan_name: subPlan.trim() || 'Подписка',
            total_visits: null,
            remaining_visits: null,
            start_date: today.toISOString().slice(0, 10),
            end_date: firstEndStr,
            status: 'active',
            price: numericAmount,
          },
        ])
        .select()
        .single();
      if (msErr) throw msErr;

      // 2. Проводим первый платёж в кассу
      let createdPayment = null;
      if (numericAmount > 0) {
        const { data: pData, error: pErr } = await supabase
          .from('payments')
          .insert([
            {
              member_id: member.id,
              membership_id: createdMs.id,
              amount: numericAmount,
              method: 'card',
              entry_type: 'payment',
            },
          ])
          .select()
          .single();
        if (pErr) throw pErr;
        createdPayment = pData;
      }

      // 3. Создаём подписку в таблице subscriptions
      const cleanLast4 = String(subCardLast4 || '4242').replace(/\D/g, '').slice(-4) || '4242';
      const { error: subErr } = await supabase.from('subscriptions').insert([
        {
          member_id: member.id,
          plan_name: subPlan.trim() || 'Подписка',
          amount: numericAmount,
          interval_days: intervalDays,
          total_cycles: totalCycles,
          completed_cycles: 1,
          next_charge_date: nextChargeStr,
          status: 'active',
          provider: 'sandbox',
          card_mask: `•••• ${cleanLast4}`,
          card_token: `tok_test_${Date.now()}`,
        },
      ]);
      if (subErr) throw subErr;

      setIsSubOpen(false);
      onToast(`Подписка оформлена (${numericAmount.toLocaleString('ru-RU')} ₸ / мес)`);
      await onRefresh();
      await loadHistory(member.id);

      if (createdPayment && onReceipt) {
        onReceipt({
          ...createdPayment,
          memberName: member.full_name,
          phone: member.phone,
          planName: `${subPlan} (платёж 1/${totalCycles})`,
          endDate: firstEndStr,
        });
      }
    } catch (err) {
      onError(err.message || 'Не удалось оформить подписку');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFreeze = async () => {
    if (!membership) return;
    setBusy(true);
    onError('');
    try {
      const todayStr = new Date().toISOString().slice(0, 10);

      if (membership.status === 'frozen') {
        const frozenStart = membership.frozen_at
          ? new Date(`${membership.frozen_at}T00:00:00`)
          : new Date();
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const frozenDays = Math.max(0, Math.round((now - frozenStart) / (1000 * 60 * 60 * 24)));

        const currentEnd = new Date(`${membership.end_date}T00:00:00`);
        currentEnd.setDate(currentEnd.getDate() + frozenDays);
        const nextEndStr = currentEnd.toISOString().slice(0, 10);

        const { error: uErr } = await supabase
          .from('memberships')
          .update({
            status: 'active',
            frozen_at: null,
            end_date: nextEndStr,
          })
          .eq('id', membership.id);
        if (uErr) throw uErr;

        await supabase.from('membership_freezes').insert([
          {
            membership_id: membership.id,
            member_id: member.id,
            frozen_from: membership.frozen_at || todayStr,
            unfrozen_at: todayStr,
            added_days: frozenDays,
          },
        ]);

        onToast(`Разморожен (+${frozenDays} дн. к сроку)`);
      } else {
        const { error: uErr } = await supabase
          .from('memberships')
          .update({
            status: 'frozen',
            frozen_at: todayStr,
          })
          .eq('id', membership.id);
        if (uErr) throw uErr;

        onToast('Абонемент заморожен');
      }

      await onRefresh();
      await loadHistory(member.id);
    } catch (err) {
      onError(err.message || 'Ошибка изменения статуса заморозки');
    } finally {
      setBusy(false);
    }
  };

  const handleRenew = async (e) => {
    e.preventDefault();
    setBusy(true);
    onError('');
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let baseDate = today;
      if (membership && membership.end_date) {
        const existingEnd = new Date(`${membership.end_date}T00:00:00`);
        if (existingEnd > today) baseDate = existingEnd;
      }

      const newEnd = new Date(baseDate);
      newEnd.setDate(newEnd.getDate() + Number(renewDays || 30));
      const newEndStr = newEnd.toISOString().slice(0, 10);

      const totalV = renewVisits ? Number(renewVisits) : null;
      const numericPrice = Number(renewPrice || 0);

      const { data: createdMs, error: msErr } = await supabase
        .from('memberships')
        .insert([
          {
            member_id: member.id,
            plan_name: renewPlan.trim() || 'Продление',
            total_visits: totalV,
            remaining_visits: totalV,
            start_date: today.toISOString().slice(0, 10),
            end_date: newEndStr,
            status: 'active',
            price: numericPrice,
          },
        ])
        .select()
        .single();
      if (msErr) throw msErr;

      let createdPayment = null;
      if (numericPrice > 0) {
        const { data: pData, error: pErr } = await supabase
          .from('payments')
          .insert([
            {
              member_id: member.id,
              membership_id: createdMs.id,
              amount: numericPrice,
              method: renewMethod,
              entry_type: 'payment',
            },
          ])
          .select()
          .single();
        if (pErr) throw pErr;
        createdPayment = pData;
      }

      setIsRenewOpen(false);
      setRenewVisits('');
      onToast('Абонемент продлён');
      await onRefresh();
      await loadHistory(member.id);

      if (createdPayment && onReceipt) {
        onReceipt({
          ...createdPayment,
          memberName: member.full_name,
          phone: member.phone,
          planName: createdMs.plan_name,
          endDate: newEndStr,
        });
      }
    } catch (err) {
      onError(err.message || 'Ошибка при продлении');
    } finally {
      setBusy(false);
    }
  };

  const handleRefund = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    const amt = Math.abs(Number(refundAmount || 0));
    if (!amt) return;

    setBusy(true);
    onError('');
    try {
      const { data: rData, error: rErr } = await supabase
        .from('payments')
        .insert([
          {
            member_id: member.id,
            membership_id: membership?.id || null,
            amount: -amt,
            method: refundMethod,
            entry_type: 'refund',
          },
        ])
        .select()
        .single();
      if (rErr) throw rErr;

      setIsRefundOpen(false);
      onToast(`Возврат ${amt.toLocaleString('ru-RU')} ₸ зафиксирован`);
      await onRefresh();
      await loadHistory(member.id);

      if (onReceipt) {
        onReceipt({
          ...rData,
          memberName: member.full_name,
          phone: member.phone,
          planName: membership?.plan_name,
        });
      }
    } catch (err) {
      onError(err.message || 'Ошибка при оформлении возврата');
    } finally {
      setBusy(false);
    }
  };

  const handleUndoVisit = async (visit) => {
    setBusy(true);
    onError('');
    try {
      const { error: dErr } = await supabase.from('visits').delete().eq('id', visit.id);
      if (dErr) throw dErr;

      if (visit.membership_id && membership && membership.id === visit.membership_id && membership.remaining_visits !== null) {
        await supabase
          .from('memberships')
          .update({
            remaining_visits: Number(membership.remaining_visits) + 1,
            status: membership.status === 'expired' ? 'active' : membership.status,
          })
          .eq('id', membership.id);
      }

      onToast('Визит отменён');
      await onRefresh();
      await loadHistory(member.id);
    } catch (err) {
      onError(err.message || 'Не удалось отменить визит');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePayment = async (paymentId) => {
    if (!isAdmin) return;
    setBusy(true);
    onError('');
    try {
      const { error: dErr } = await supabase.from('payments').delete().eq('id', paymentId);
      if (dErr) throw dErr;

      onToast('Операция удалена из кассы');
      await onRefresh();
      await loadHistory(member.id);
    } catch (err) {
      onError(err.message || 'Не удалось удалить операцию');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editName.trim() || !editPhone.trim()) return;
    setBusy(true);
    onError('');
    try {
      const { error: uErr } = await supabase
        .from('members')
        .update({
          full_name: editName.trim(),
          phone: editPhone.trim(),
          notes: editNotes.trim(),
        })
        .eq('id', member.id);
      if (uErr) throw uErr;

      setIsEditOpen(false);
      onToast('Карточка клиента обновлена');
      await onRefresh();
    } catch (err) {
      onError(err.message || 'Не удалось обновить профиль');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!isAdmin) return;
    if (!window.confirm(`Удалить клиента «${member.full_name}» и всю его историю?`)) return;
    setBusy(true);
    try {
      const { error: dErr } = await supabase.from('members').delete().eq('id', member.id);
      if (dErr) throw dErr;

      onClose();
      onToast('Клиент удалён');
      await onRefresh();
    } catch (err) {
      onError(err.message || 'Не удалось удалить клиента');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-zinc-800">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold">{member.full_name}</h2>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusMeta.cls}`}>
                {statusMeta.label}
              </span>
            </div>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-xs text-zinc-400">{member.phone}</span>
              {waPhone && (
                <a
                  href={`https://wa.me/${waPhone}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:underline"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
            {member.notes && (
              <p className="text-xs text-yellow-300/90 mt-1.5 flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5 shrink-0" />
                <span>{member.notes}</span>
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Статус активной подписки */}
        {activeSub && (
          <div className="mt-4 p-3 rounded-xl bg-violet-500/10 border border-violet-500/30 text-xs flex items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-violet-300 flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5" />
                <span>
                  Подписка ({activeSub.completed_cycles}/{activeSub.total_cycles}) ·{' '}
                  {Number(activeSub.amount).toLocaleString('ru-RU')} ₸
                </span>
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                Карта {activeSub.card_mask} · След. списание: {activeSub.next_charge_date}
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] border ${
                activeSub.status === 'past_due'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              }`}
            >
              {activeSub.status === 'past_due' ? 'Ошибка оплаты' : 'Активна'}
            </span>
          </div>
        )}

        {/* Текущий абонемент */}
        {membership && (
          <div className="my-4 p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-zinc-400">Тариф:</span>
              <span className="font-semibold text-zinc-100">{membership.plan_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Период действия:</span>
              <span className="text-zinc-200">
                {membership.start_date} — {membership.end_date}
              </span>
            </div>
            {membership.remaining_visits !== null && (
              <div className="flex justify-between">
                <span className="text-zinc-400">Остаток визитов:</span>
                <span className="font-semibold text-yellow-400">
                  {membership.remaining_visits} из {membership.total_visits}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-zinc-400">Использовано заморозки:</span>
              <span className="text-sky-300">{usedFreezeDays} дн.</span>
            </div>
            {membership.status === 'frozen' && membership.frozen_at && (
              <div className="flex justify-between text-sky-400">
                <span>На паузе с:</span>
                <span>{membership.frozen_at}</span>
              </div>
            )}
          </div>
        )}

        {/* Действия */}
        <div className="grid grid-cols-2 gap-2.5 my-4">
          <button
            onClick={() => {
              const next = !isRenewOpen;
              closeAllForms();
              setIsRenewOpen(next);
            }}
            className="flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-semibold py-2.5 px-3 rounded-xl text-xs transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Продлить разово</span>
          </button>

          <button
            onClick={() => {
              const next = !isSubOpen;
              closeAllForms();
              setIsSubOpen(next);
            }}
            className="flex items-center justify-center gap-2 bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 border border-violet-500/30 font-semibold py-2.5 px-3 rounded-xl text-xs transition"
          >
            <Repeat className="w-4 h-4" />
            <span>Подписка (авто)</span>
          </button>

          {membership && statusMeta.key !== 'expired' && (
            <button
              disabled={busy}
              onClick={handleToggleFreeze}
              className="flex items-center justify-center gap-2 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 font-semibold py-2.5 px-3 rounded-xl text-xs transition"
            >
              {membership.status === 'frozen' ? (
                <>
                  <Play className="w-4 h-4" />
                  <span>Разморозить</span>
                </>
              ) : (
                <>
                  <Snowflake className="w-4 h-4" />
                  <span>Заморозить</span>
                </>
              )}
            </button>
          )}

          <button
            onClick={() => {
              const next = !isEditOpen;
              closeAllForms();
              setIsEditOpen(next);
            }}
            className="flex items-center justify-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 py-2.5 px-3 rounded-xl text-xs transition"
          >
            <Edit3 className="w-4 h-4" />
            <span>Профиль / Заметки</span>
          </button>

          {isAdmin && (
            <div className="col-span-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const next = !isRefundOpen;
                  closeAllForms();
                  setIsRefundOpen(next);
                }}
                className="flex items-center justify-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 py-2.5 px-2 rounded-xl text-xs transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Возврат средств</span>
              </button>
              <button
                disabled={busy}
                onClick={handleDelete}
                className="flex items-center justify-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 py-2.5 px-2 rounded-xl text-xs transition"
              >
                <Trash2 className="w-4 h-4" />
                <span>Удалить клиента</span>
              </button>
            </div>
          )}
        </div>

        {/* Форма оформления подписки */}
        {isSubOpen && (
          <form
            onSubmit={handleCreateSubscription}
            className="my-4 p-4 rounded-xl bg-zinc-950 border border-violet-500/40 space-y-3"
          >
            <div className="text-xs font-bold text-violet-300">
              Оформить рекуррентную подписку (Sandbox)
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Название подписки</label>
              <input
                type="text"
                required
                value={subPlan}
                onChange={(e) => setSubPlan(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-violet-400"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Списание в мес. (₸)</label>
                <input
                  type="number"
                  required
                  value={subAmount}
                  onChange={(e) => setSubAmount(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Всего месяцев</label>
                <input
                  type="number"
                  required
                  min="2"
                  max="36"
                  value={subCycles}
                  onChange={(e) => setSubCycles(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Период (дней)</label>
                <input
                  type="number"
                  required
                  value={subInterval}
                  onChange={(e) => setSubInterval(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">4 цифры карты (тест)</label>
                <input
                  type="text"
                  maxLength={4}
                  value={subCardLast4}
                  onChange={(e) => setSubCardLast4(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-violet-400"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-violet-500 hover:bg-violet-400 text-white font-bold py-2.5 rounded-lg text-xs"
            >
              {busy ? 'Оформляем...' : 'Активировать подписку (списать 1-й месяц)'}
            </button>
          </form>
        )}

        {/* Форма разового продления */}
        {isRenewOpen && (
          <form
            onSubmit={handleRenew}
            className="my-4 p-4 rounded-xl bg-zinc-950 border border-yellow-400/40 space-y-3"
          >
            <div className="text-xs font-bold text-yellow-400">Продление абонемента</div>
            {tariffs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tariffs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setRenewPlan(t.plan_name);
                      setRenewDays(t.days_count);
                      setRenewVisits(t.visits_limit ? String(t.visits_limit) : '');
                      setRenewPrice(String(t.price ?? 0));
                    }}
                    className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-300"
                  >
                    {t.title} · {Number(t.price || 0).toLocaleString('ru-RU')}₸
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Тариф</label>
                <input
                  type="text"
                  value={renewPlan}
                  onChange={(e) => setRenewPlan(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Дней</label>
                <input
                  type="number"
                  value={renewDays}
                  onChange={(e) => setRenewDays(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Визиты (пусто = безлим)</label>
                <input
                  type="number"
                  value={renewVisits}
                  onChange={(e) => setRenewVisits(e.target.value)}
                  placeholder="Безлимит"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Сумма (₸)</label>
                <input
                  type="number"
                  value={renewPrice}
                  onChange={(e) => setRenewPrice(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Способ оплаты</label>
              <select
                value={renewMethod}
                onChange={(e) => setRenewMethod(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
              >
                <option value="kaspi">Kaspi QR / Перевод</option>
                <option value="cash">Наличные</option>
                <option value="card">Банковская карта</option>
                <option value="transfer">Перевод</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
            >
              {busy ? 'Сохраняем...' : 'Подтвердить продление'}
            </button>
          </form>
        )}

        {/* Форма возврата */}
        {isRefundOpen && isAdmin && (
          <form
            onSubmit={handleRefund}
            className="my-4 p-4 rounded-xl bg-zinc-950 border border-amber-500/40 space-y-3"
          >
            <div className="text-xs font-bold text-amber-300">Возврат средств клиенту</div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Сумма возврата (₸)</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Способ возврата</label>
                <select
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-amber-400"
                >
                  <option value="kaspi">Kaspi QR / Перевод</option>
                  <option value="cash">Наличные</option>
                  <option value="card">Банковская карта</option>
                  <option value="transfer">Перевод</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
            >
              {busy ? 'Проводим...' : 'Зафиксировать возврат'}
            </button>
          </form>
        )}

        {/* Форма редактирования */}
        {isEditOpen && (
          <form
            onSubmit={handleSaveEdit}
            className="my-4 p-4 rounded-xl bg-zinc-950 border border-zinc-700 space-y-3"
          >
            <div className="text-xs font-bold text-zinc-200">Редактировать профиль и заметки</div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">ФИО</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Телефон</label>
              <input
                type="tel"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Заметка / Тренер / Программа</label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-zinc-100 text-zinc-950 font-bold py-2 rounded-lg text-xs"
            >
              Сохранить изменения
            </button>
          </form>
        )}

        {/* История */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-zinc-800">
          <div>
            <h3 className="text-xs font-semibold text-zinc-300 mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Визиты ({visits.length})</span>
            </h3>
            {loadingHistory ? (
              <p className="text-xs text-zinc-500">Загрузка...</p>
            ) : visits.length === 0 ? (
              <p className="text-xs text-zinc-500">Визитов пока нет</p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {visits.map((v) => (
                  <div
                    key={v.id}
                    className="text-[11px] text-zinc-300 bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-zinc-800/80 flex items-center justify-between gap-1"
                  >
                    <span>
                      {new Date(v.visited_at).toLocaleString('ru-RU', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <button
                      disabled={busy}
                      onClick={() => handleUndoVisit(v)}
                      title="Отменить ошибочный визит"
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-zinc-300 mb-2 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-sky-400" />
              <span>Оплаты и возвраты ({payments.length})</span>
            </h3>
            {loadingHistory ? (
              <p className="text-xs text-zinc-500">Загрузка...</p>
            ) : payments.length === 0 ? (
              <p className="text-xs text-zinc-500">Операций пока нет</p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {payments.map((p) => {
                  const isRef = p.entry_type === 'refund' || Number(p.amount) < 0;
                  return (
                    <div
                      key={p.id}
                      className="text-[11px] bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-zinc-800/80 flex items-center justify-between gap-1.5"
                    >
                      <span className={isRef ? 'text-rose-400 font-semibold' : 'text-zinc-200 font-semibold'}>
                        {Number(p.amount).toLocaleString('ru-RU')} ₸
                      </span>
                      <div className="flex items-center gap-1.5 text-zinc-400">
                        <span>{PAY_LABELS[p.method] || p.method}</span>
                        <button
                          onClick={() =>
                            onReceipt?.({
                              ...p,
                              memberName: member.full_name,
                              phone: member.phone,
                              planName: membership?.plan_name,
                            })
                          }
                          title="Открыть чек"
                          className="text-zinc-400 hover:text-yellow-400"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            disabled={busy}
                            onClick={() => handleDeletePayment(p.id)}
                            title="Удалить ошибочную запись"
                            className="text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
