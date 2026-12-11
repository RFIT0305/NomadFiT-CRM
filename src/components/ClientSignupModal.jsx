import React, { useEffect, useMemo, useState } from 'react';
import { X, UserPlus, AlertTriangle, SlidersHorizontal } from 'lucide-react';
import { supabase } from '../lib/supabase';

const METHODS = [
  { id: 'kaspi', label: 'Kaspi QR' },
  { id: 'cash', label: 'Наличные' },
  { id: 'card', label: 'Карта' },
];

const digitsOf = (s) => String(s || '').replace(/\D/g, '');
const money = (n) => `${Number(n || 0).toLocaleString('ru-RU')} ₸`;

export default function ClientSignupModal({
  isOpen,
  onClose,
  tariffs = [],
  existingMembers = [],
  onSuccess,
  onError,
  onReceipt,
  onOpenMember,
}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [activateNow, setActivateNow] = useState(true);
  const [selectedTariffId, setSelectedTariffId] = useState('');
  const [planName, setPlanName] = useState('Безлимит 1 мес');
  const [daysCount, setDaysCount] = useState('30');
  const [visitsLimit, setVisitsLimit] = useState('');
  const [price, setPrice] = useState('15000');
  const [showCustom, setShowCustom] = useState(false);
  const [method, setMethod] = useState('kaspi');
  const [paidNow, setPaidNow] = useState('15000');
  const [saving, setSaving] = useState(false);

  const applyTariff = (t) => {
    setSelectedTariffId(t.id);
    setPlanName(t.plan_name || t.title || 'Абонемент');
    setDaysCount(String(t.days_count ?? 30));
    setVisitsLimit(t.visits_limit ? String(t.visits_limit) : '');
    setPrice(String(t.price ?? 0));
    setPaidNow(String(t.price ?? 0));
  };

  useEffect(() => {
    if (!isOpen) return;
    if (tariffs.length > 0 && !selectedTariffId) applyTariff(tariffs[0]);
    if (tariffs.length === 0) setShowCustom(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, tariffs]);

  const duplicate = useMemo(() => {
    const d = digitsOf(phone);
    if (d.length < 7) return null;
    const tail = d.slice(-10);
    return existingMembers.find((m) => digitsOf(m.phone).slice(-10) === tail) || null;
  }, [phone, existingMembers]);

  if (!isOpen) return null;

  const numPrice = Math.max(0, Number(price || 0));
  const numPaid = Math.min(numPrice, Math.max(0, Number(paidNow || 0)));
  const debt = numPrice - numPaid;
  const canSubmit = fullName.trim() && phone.trim() && !duplicate && !saving;

  const resetForm = () => {
    setFullName('');
    setPhone('');
    setNotes('');
    setSelectedTariffId('');
    setShowCustom(false);
    setMethod('kaspi');
  };

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!canSubmit) return;
    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();

    setSaving(true);
    onError?.('');

    try {
      const { data: member, error: mErr } = await supabase
        .from('members')
        .insert([{ full_name: cleanName, phone: cleanPhone, notes: notes.trim() }])
        .select()
        .single();
      if (mErr) throw mErr;

      let createdPayment = null;
      let endDateStr = null;
      const cleanPlan = planName.trim() || 'Абонемент';

      if (activateNow) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const endDate = new Date(today);
        endDate.setDate(endDate.getDate() + Number(daysCount || 30));
        endDateStr = endDate.toISOString().slice(0, 10);
        const totalV = visitsLimit ? Number(visitsLimit) : null;

        const { data: ms, error: msErr } = await supabase
          .from('memberships')
          .insert([
            {
              member_id: member.id,
              plan_name: cleanPlan,
              total_visits: totalV,
              remaining_visits: totalV,
              start_date: today.toISOString().slice(0, 10),
              end_date: endDateStr,
              status: 'active',
              price: numPrice,
            },
          ])
          .select()
          .single();
        if (msErr) throw msErr;

        if (numPrice > 0) {
          const { data: pay, error: pErr } = await supabase
            .from('payments')
            .insert([
              {
                member_id: member.id,
                membership_id: ms.id,
                amount: numPaid,
                debt_amount: debt,
                method,
                entry_type: 'payment',
                sale_category: 'membership',
                notes: `Регистрация: ${cleanPlan}${debt > 0 ? ` (долг ${money(debt)})` : ''}`,
              },
            ])
            .select()
            .single();
          if (pErr) throw pErr;
          createdPayment = pay;
        }
      }

      resetForm();
      onClose();
      onSuccess?.(
        debt > 0 && activateNow
          ? `Клиент «${cleanName}» зарегистрирован, долг ${money(debt)}`
          : `Клиент «${cleanName}» зарегистрирован`
      );

      if (createdPayment && onReceipt) {
        onReceipt({
          ...createdPayment,
          memberName: cleanName,
          phone: cleanPhone,
          planName: cleanPlan,
          endDate: endDateStr,
        });
      }
    } catch (err) {
      onError?.(err.message || 'Ошибка при регистрации клиента');
    } finally {
      setSaving(false);
    }
  };

  let submitLabel = 'Зарегистрировать';
  if (saving) submitLabel = 'Сохраняем…';
  else if (activateNow && numPrice > 0) {
    submitLabel = debt > 0
      ? numPaid > 0
        ? `Принять ${money(numPaid)} + долг ${money(debt)}`
        : `Оформить в долг ${money(debt)}`
      : `Принять ${money(numPaid)}`;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-lg bg-zinc-900 border border-zinc-800 rounded-t-2xl sm:rounded-2xl flex flex-col h-[100dvh] sm:h-auto sm:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Шапка */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserPlus className="w-5 h-5 text-yellow-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-tight">Регистрация клиента</h2>
              <p className="text-xs text-zinc-400 truncate">Анкета и первый абонемент</p>
            </div>
          </div>
          <button type="button" onClick={handleClose} className="btn btn-ghost btn-icon" aria-label="Закрыть">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Содержимое */}
        <form id="signup-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Имя и фамилия</label>
              <input
                type="text"
                required
                autoFocus
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Иван Петров"
                className="input w-full"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Телефон (WhatsApp)</label>
              <input
                type="tel"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 777 000 00 00"
                className="input w-full"
              />
            </div>
          </div>

          {duplicate && (
            <div className="card p-3 border-red-500/50 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold">Этот номер уже есть в базе</div>
                <div className="text-xs text-zinc-400 truncate">
                  {duplicate.full_name} · {duplicate.phone}
                </div>
              </div>
              {onOpenMember && (
                <button
                  type="button"
                  onClick={() => onOpenMember(duplicate.id)}
                  className="btn btn-outline btn-sm shrink-0"
                >
                  Открыть
                </button>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Цель / заметка (необязательно)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Похудение, силовые, вечернее время"
              className="input w-full"
            />
          </div>

          {/* Абонемент */}
          <div className="card p-3.5 space-y-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer min-h-[44px]">
              <span className="text-sm font-semibold">Сразу оформить абонемент</span>
              <input
                type="checkbox"
                checked={activateNow}
                onChange={(e) => setActivateNow(e.target.checked)}
                className="w-5 h-5 accent-yellow-400"
              />
            </label>

            {activateNow && (
              <>
                {tariffs.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    {tariffs.map((t) => {
                      const active = t.id === selectedTariffId;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => applyTariff(t)}
                          className={`chip ${active ? 'chip-active' : ''} !h-auto min-h-[56px] flex-col !items-start text-left py-2 px-3`}
                        >
                          <span className="text-xs font-semibold leading-tight line-clamp-2">
                            {t.title || t.plan_name}
                          </span>
                          <span className="text-[11px] opacity-80">
                            {money(t.price)} · {t.days_count} дн.
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {tariffs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCustom((v) => !v)}
                    className="btn btn-ghost btn-sm w-full"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    {showCustom ? 'Скрыть параметры' : 'Изменить параметры / свой тариф'}
                  </button>
                )}

                {showCustom && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="col-span-2">
                      <label className="block text-[11px] text-zinc-400 mb-1">Название</label>
                      <input
                        type="text"
                        value={planName}
                        onChange={(e) => setPlanName(e.target.value)}
                        className="input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Срок (дн.)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={daysCount}
                        onChange={(e) => setDaysCount(e.target.value)}
                        className="input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Визиты (пусто = безлимит)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={visitsLimit}
                        onChange={(e) => setVisitsLimit(e.target.value)}
                        placeholder="Безлимит"
                        className="input w-full"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] text-zinc-400 mb-1">Цена (₸)</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={price}
                        onChange={(e) => {
                          setPrice(e.target.value);
                          setPaidNow(e.target.value);
                        }}
                        className="input w-full"
                      />
                    </div>
                  </div>
                )}

                {numPrice > 0 && (
                  <div className="space-y-2.5 pt-1">
                    <div className="text-xs text-zinc-400">Оплата</div>
                    <div className="grid grid-cols-3 gap-2">
                      {METHODS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMethod(m.id)}
                          className={`chip ${method === m.id ? 'chip-active' : ''} justify-center min-h-[44px]`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] text-zinc-400 mb-1">Оплачено сейчас (₸)</label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={paidNow}
                          onChange={(e) => setPaidNow(e.target.value)}
                          className="input w-full"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setPaidNow(debt === numPrice ? String(numPrice) : '0')}
                        className={`btn btn-sm ${debt === numPrice ? 'btn-secondary' : 'btn-outline'} shrink-0`}
                      >
                        {debt === numPrice ? 'Оплатить всё' : 'Всё в долг'}
                      </button>
                    </div>

                    {debt > 0 && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-zinc-400">Запишется в долг</span>
                        <span className="font-bold text-red-500">{money(debt)}</span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </form>

        {/* Закреплённая кнопка */}
        <div className="px-4 py-3 border-t border-zinc-800 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="submit" form="signup-form" disabled={!canSubmit} className="btn btn-primary w-full">
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
