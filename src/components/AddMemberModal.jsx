import React, { useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../lib/supabase';

const PLAN_PRESETS = [
  { label: '1 мес Безлимит', name: 'Безлимит 1 мес', days: 30, visits: '', price: '15000' },
  { label: '3 мес Безлимит', name: 'Безлимит 3 мес', days: 90, visits: '', price: '39000' },
  { label: '6 мес Безлимит', name: 'Безлимит 6 мес', days: 180, visits: '', price: '69000' },
  { label: '12 мес Безлимит', name: 'Безлимит 12 мес', days: 365, visits: '', price: '119000' },
  { label: '12 тренировок', name: '12 тренировок', days: 30, visits: '12', price: '13000' },
  { label: 'Разовый визит', name: 'Разовый визит', days: 1, visits: '1', price: '2500' },
];

export default function AddMemberModal({ isOpen, onClose, onSuccess, onError }) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [planName, setPlanName] = useState('Безлимит 1 мес');
  const [daysCount, setDaysCount] = useState(30);
  const [visitsLimit, setVisitsLimit] = useState('');
  const [price, setPrice] = useState('15000');
  const [payMethod, setPayMethod] = useState('kaspi');
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const applyPreset = (p) => {
    setPlanName(p.name);
    setDaysCount(p.days);
    setVisitsLimit(p.visits);
    setPrice(p.price);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) return;

    setSaving(true);
    onError('');

    try {
      const { data: newMember, error: mErr } = await supabase
        .from('members')
        .insert([{ full_name: fullName.trim(), phone: phone.trim(), notes: notes.trim() }])
        .select()
        .single();
      if (mErr) throw mErr;

      const startDate = new Date();
      const endDate = new Date();
      endDate.setDate(startDate.getDate() + Number(daysCount || 30));

      const totalV = visitsLimit ? Number(visitsLimit) : null;
      const numericPrice = Number(price || 0);

      const { data: newMs, error: msErr } = await supabase
        .from('memberships')
        .insert([
          {
            member_id: newMember.id,
            plan_name: planName.trim() || 'Абонемент',
            total_visits: totalV,
            remaining_visits: totalV,
            start_date: startDate.toISOString().slice(0, 10),
            end_date: endDate.toISOString().slice(0, 10),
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
            member_id: newMember.id,
            membership_id: newMs.id,
            amount: numericPrice,
            method: payMethod,
          },
        ]);
        if (pErr) throw pErr;
      }

      setFullName('');
      setPhone('');
      setNotes('');
      setVisitsLimit('');
      onClose();
      onSuccess(`Клиент ${newMember.full_name} добавлен`);
    } catch (err) {
      onError(err.message || 'Не удалось сохранить клиента');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">Новый клиент + абонемент</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Быстрые пресеты тарифов */}
        <div className="mb-4">
          <div className="text-[11px] text-zinc-400 mb-1.5">Быстрый выбор тарифа:</div>
          <div className="flex flex-wrap gap-1.5">
            {PLAN_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p)}
                className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                  planName === p.name
                    ? 'bg-yellow-400 text-zinc-950 border-yellow-400 font-semibold'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">ФИО клиента *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Например: Алексей Смирнов"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Телефон *</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+7 777 000 00 00"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Тариф</label>
              <input
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Срок (дней)</label>
              <input
                type="number"
                value={daysCount}
                onChange={(e) => setDaysCount(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Визиты (пусто = безлимит)</label>
              <input
                type="number"
                value={visitsLimit}
                onChange={(e) => setVisitsLimit(e.target.value)}
                placeholder="Безлимит"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Оплата (₸)</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Способ оплаты</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            >
              <option value="kaspi">Kaspi QR / Перевод</option>
              <option value="cash">Наличные</option>
              <option value="card">Банковская карта</option>
              <option value="transfer">Перевод</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Заметка / Тренер / Цель (необязательно)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Например: Персональные у Романа, вечерняя группа"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full mt-2 bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-zinc-950 font-bold py-3 rounded-xl text-sm transition"
          >
            {saving ? 'Сохраняем...' : 'Создать клиента и абонемент'}
          </button>
        </form>
      </div>
    </div>
  );
}
