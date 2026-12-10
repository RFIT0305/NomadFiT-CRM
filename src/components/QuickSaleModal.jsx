import React, { useState } from 'react';
import { X, ShoppingBag, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

const QUICK_ITEMS = [
  { label: 'Вода 0.5л', name: 'Вода 0.5л', amount: '500', category: 'upsell' },
  { label: 'Изотоник', name: 'Изотоник', amount: '1200', category: 'upsell' },
  { label: 'Протеиновый батончик', name: 'Протеиновый батончик', amount: '1500', category: 'upsell' },
  { label: 'Доплата долга', name: 'Доплата по абонементу', amount: '5000', category: 'debt_payment' },
];

export default function QuickSaleModal({
  isOpen,
  onClose,
  members = [],
  onSuccess,
  onError,
  onReceipt,
}) {
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [itemTitle, setItemTitle] = useState('Вода 0.5л');
  const [amount, setAmount] = useState('500');
  const [debtAmount, setDebtAmount] = useState('0');
  const [method, setMethod] = useState('kaspi');
  const [saleCategory, setSaleCategory] = useState('upsell');
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const selectedMember = members.find((m) => m.id === selectedMemberId) || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numAmount = Number(amount || 0);
    const numDebt = Number(debtAmount || 0);
    if (numAmount <= 0 && numDebt <= 0) return;

    setSaving(true);
    onError?.('');

    try {
      const { data: created, error } = await supabase
        .from('payments')
        .insert([
          {
            member_id: selectedMemberId || null,
            amount: numAmount,
            debt_amount: numDebt,
            method,
            entry_type: 'payment',
            sale_category: saleCategory,
            notes: itemTitle.trim(),
          },
        ])
        .select()
        .single();
      if (error) throw error;

      setDebtAmount('0');
      onClose();
      onSuccess?.(`Операция проведена: ${itemTitle.trim()} (${numAmount.toLocaleString('ru-RU')} ₸)`);

      if (onReceipt) {
        onReceipt({
          ...created,
          memberName: selectedMember?.full_name || 'Гость / Допродажа',
          phone: selectedMember?.phone,
          planName: itemTitle.trim(),
        });
      }
    } catch (err) {
      onError?.(err.message || 'Не удалось провести продажу');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-yellow-400" />
            <h2 className="text-lg font-bold">Быстрая продажа / Долг</h2>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-4">
          <div className="text-[11px] text-zinc-400 mb-1.5">Быстрые позиции:</div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setItemTitle(item.name);
                  setAmount(item.amount);
                  setSaleCategory(item.category);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200"
              >
                {item.label} · {Number(item.amount).toLocaleString('ru-RU')}₸
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Клиент (необязательно)</label>
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            >
              <option value="">Без привязки к клиенту (касса зала)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.phone})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Товар / услуга / комментарий</label>
            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Оплачено сейчас (₸)</label>
              <input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Остаток долга (₸)</label>
              <input
                type="number"
                min="0"
                value={debtAmount}
                onChange={(e) => setDebtAmount(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Способ оплаты</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
            >
              <option value="kaspi">Kaspi QR / Перевод</option>
              <option value="cash">Наличные</option>
              <option value="card">Банковская карта</option>
              <option value="transfer">Перевод</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full mt-2 flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-3 rounded-xl text-sm transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Проводим...' : 'Провести в кассу'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
