import React, { useEffect, useState } from 'react';
import { X, UserPlus, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function ClientSignupModal({
  isOpen,
  onClose,
  tariffs = [],
  existingMembers = [],
  onSuccess,
  onError,
  onReceipt,
}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedTariffId, setSelectedTariffId] = useState('');
  const [planName, setPlanName] = useState('Безлимит 1 мес');
  const [daysCount, setDaysCount] = useState('30');
  const [visitsLimit, setVisitsLimit] = useState('');
  const [price, setPrice] = useState('15000');
  const [method, setMethod] = useState('kaspi');
  const [activateNow, setActivateNow] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (tariffs.length > 0 && !selectedTariffId) {
      const first = tariffs[0];
      setSelectedTariffId(first.id);
      setPlanName(first.plan_name || first.title || 'Абонемент');
      setDaysCount(String(first.days_count ?? 30));
      setVisitsLimit(first.visits_limit ? String(first.visits_limit) : '');
      setPrice(String(first.price ?? 0));
    }
  }, [isOpen, tariffs, selectedTariffId]);

  if (!isOpen) return null;

  const handleTariffSelect = (id) => {
    setSelectedTariffId(id);
    const t = tariffs.find((item) => item.id === id);
    if (!t) return;
    setPlanName(t.plan_name || t.title || 'Абонемент');
    setDaysCount(String(t.days_count ?? 30));
    setVisitsLimit(t.visits_limit ? String(t.visits_limit) : '');
    setPrice(String(t.price ?? 0));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    if (!cleanName || !cleanPhone) return;

    const digits = cleanPhone.replace(/\D/g, '');
    const duplicate = existingMembers.find(
      (m) => String(m.phone || '').replace(/\D/g, '') === digits && digits.length >= 7
    );
    if (duplicate) {
      onError?.(`Клиент с номером ${cleanPhone} уже есть в базе: ${duplicate.full_name}`);
      return;
    }

    setSaving(true);
    onError?.('');

    try {
      const { data: member, error: mErr } = await supabase
        .from('members')
        .insert([
          {
            full_name: cleanName,
            phone: cleanPhone,
            notes: notes.trim(),
          },
        ])
        .select()
        .single();
      if (mErr) throw mErr;

      let createdPayment = null;
      let endDateStr = null;

      if (activateNow) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const endDate = new Date(today);
        endDate.setDate(endDate.getDate() + Number(daysCount || 30));
        endDateStr = endDate.toISOString().slice(0, 10);

        const totalV = visitsLimit ? Number(visitsLimit) : null;
        const numPrice = Number(price || 0);

        const { data: ms, error: msErr } = await supabase
          .from('memberships')
          .insert([
            {
              member_id: member.id,
              plan_name: planName.trim() || 'Абонемент',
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
                amount: numPrice,
                method,
                entry_type: 'payment',
                sale_category: 'membership',
                notes: `Регистрация: ${planName.trim() || 'Абонемент'}`,
              },
            ])
            .select()
            .single();
          if (pErr) throw pErr;
          createdPayment = pay;
        }
      }

      setFullName('');
      setPhone('');
      setNotes('');
      onClose();
      onSuccess?.(`Клиент «${cleanName}» зарегистрирован`);

      if (createdPayment && onReceipt) {
        onReceipt({
          ...createdPayment,
          memberName: cleanName,
          phone: cleanPhone,
          planName: planName.trim(),
          endDate: endDateStr,
        });
      }
    } catch (err) {
      onError?.(err.message || 'Ошибка при регистрации клиента');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-yellow-400 shrink-0" />
            <div>
              <h2 className="text-lg font-bold leading-tight">Регистрация клиента</h2>
              <p className="text-xs text-zinc-400">Анкета и оформление первого абонемента</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 shrink-0"
          >
            Закрыть
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Имя и фамилия</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Иван Петров"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Телефон (WhatsApp)</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 777 000 00 00"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Цель / пожелания / заметка</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Например: похудение, силовые, вечернее время"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs font-semibold text-zinc-200">
                Сразу оформить абонемент при регистрации
              </span>
              <input
                type="checkbox"
                checked={activateNow}
                onChange={(e) => setActivateNow(e.target.checked)}
                className="w-4 h-4 accent-yellow-400"
              />
            </label>

            {activateNow && (
              <>
                {tariffs.length > 0 && (
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Выбор тарифа</label>
                    <select
                      value={selectedTariffId}
                      onChange={(e) => handleTariffSelect(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs outline-none focus:border-yellow-400"
                    >
                      {tariffs.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title || t.plan_name} — {Number(t.price || 0).toLocaleString('ru-RU')} ₸ ({t.days_count} дн.)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="col-span-2">
                    <label className="block text-[11px] text-zinc-400 mb-1">Название тарифа</label>
                    <input
                      type="text"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Срок (дн.)</label>
                    <input
                      type="number"
                      value={daysCount}
                      onChange={(e) => setDaysCount(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Сумма (₸)</label>
                    <input
                      type="number"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Лимит визитов (пусто = безлимит)
                    </label>
                    <input
                      type="number"
                      value={visitsLimit}
                      onChange={(e) => setVisitsLimit(e.target.value)}
                      placeholder="Безлимит"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Способ оплаты</label>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    >
                      <option value="kaspi">Kaspi QR / Перевод</option>
                      <option value="cash">Наличные</option>
                      <option value="card">Банковская карта</option>
                      <option value="transfer">Перевод</option>
                    </select>
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-3 rounded-xl text-sm transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Регистрируем...' : 'Зарегистрировать клиента'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
