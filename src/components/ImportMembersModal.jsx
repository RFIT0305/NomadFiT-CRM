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
  onClose,
  onRefresh,
  onToast,
  onError,
}) {
  const [visits, setVisits] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [busy, setBusy] = useState(false);

  // Продление
  const [isRenewOpen, setIsRenewOpen] = useState(false);
  const [renewPlan, setRenewPlan] = useState('Безлимит 1 мес');
  const [renewDays, setRenewDays] = useState(30);
  const [renewVisits, setRenewVisits] = useState('');
  const [renewPrice, setRenewPrice] = useState('15000');
  const [renewMethod, setRenewMethod] = useState('kaspi');

  // Редактирование и заметки
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');

  useEffect(() => {
    if (!member) return;
    setIsRenewOpen(false);
    setIsEditOpen(false);
    setEditName(member.full_name || '');
    setEditPhone(member.phone || '');
    setEditNotes(member.notes || '');

    let cancelled = false;
    const loadHistory = async () => {
      setLoadingHistory(true);
      try {
        const [{ data: vData }, { data: pData }] = await Promise.all([
          supabase
            .from('visits')
            .select('*')
            .eq('member_id', member.id)
            .order('visited_at', { ascending: false })
            .limit(25),
          supabase
            .from('payments')
            .select('*')
            .eq('member_id', member.id)
            .order('paid_at', { ascending: false })
            .limit(25),
        ]);
        if (!cancelled) {
          setVisits(vData || []);
          setPayments(pData || []);
        }
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    };

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [member]);

  if (!member) return null;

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
            end_date: newEnd.toISOString().slice(0, 10),
            status: 'active',
            price: numericPrice,
          },
        ])
        .select()
        .single();
      if (msErr) throw msErr;

      if (numericPrice > 0) {
        const { error: pErr } = await supabase.from('payments').insert([
          {
            member_id: member.id,
            membership_id: createdMs.id,
            amount: numericPrice,
            method: renewMethod,
          },
        ]);
        if (pErr) throw pErr;
      }

      setIsRenewOpen(false);
      setRenewVisits('');
      onToast('Абонемент продлён');
      await onRefresh();
    } catch (err) {
      onError(err.message || 'Ошибка при продлении');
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
            <p className="text-xs text-zinc-400 mt-1">{member.phone}</p>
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
            {membership.status === 'frozen' && membership.frozen_at && (
              <div className="flex justify-between text-sky-400">
                <span>Заморожен с:</span>
                <span>{membership.frozen_at}</span>
              </div>
            )}
          </div>
        )}

        {/* Действия */}
        <div className="grid grid-cols-2 gap-2.5 my-4">
          <button
            onClick={() => {
              setIsRenewOpen(!isRenewOpen);
              setIsEditOpen(false);
            }}
            className="flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-semibold py-2.5 px-3 rounded-xl text-xs transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Продлить абонемент</span>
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
              setIsEditOpen(!isEditOpen);
              setIsRenewOpen(false);
            }}
            className="flex items-center justify-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 py-2.5 px-3 rounded-xl text-xs transition"
          >
            <Edit3 className="w-4 h-4" />
            <span>Профиль / Заметки</span>
          </button>

          <button
            disabled={busy}
            onClick={handleDelete}
            className="flex items-center justify-center gap-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 py-2.5 px-3 rounded-xl text-xs transition"
          >
            <Trash2 className="w-4 h-4" />
            <span>Удалить клиента</span>
          </button>
        </div>

        {/* Форма продления */}
        {isRenewOpen && (
          <form
            onSubmit={handleRenew}
            className="my-4 p-4 rounded-xl bg-zinc-950 border border-yellow-400/40 space-y-3"
          >
            <div className="text-xs font-bold text-yellow-400">Продление абонемента</div>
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
                placeholder="Например: Персоналки Вт/Чт/Сб, травма плеча..."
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
              <span>Последние визиты ({visits.length})</span>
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
                    className="text-[11px] text-zinc-300 bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-zinc-800/80"
                  >
                    {new Date(v.visited_at).toLocaleString('ru-RU', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-zinc-300 mb-2 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-sky-400" />
              <span>Оплаты ({payments.length})</span>
            </h3>
            {loadingHistory ? (
              <p className="text-xs text-zinc-500">Загрузка...</p>
            ) : payments.length === 0 ? (
              <p className="text-xs text-zinc-500">Оплат пока нет</p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="text-[11px] text-zinc-300 bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-zinc-800/80 flex justify-between"
                  >
                    <span>{Number(p.amount).toLocaleString('ru-RU')} ₸</span>
                    <span className="text-zinc-400">
                      {PAY_LABELS[p.method] || p.method} ·{' '}
                      {new Date(p.paid_at).toLocaleDateString('ru-RU', {
                        day: '2-digit',
                        month: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
