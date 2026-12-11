import React, { useMemo, useState } from 'react';
import { X, ShoppingBag, Search, Plus, Minus, UserRound, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

// Быстрые позиции. На этапе 4 заменятся товарами со склада.
const QUICK_ITEMS = [
  { name: 'Вода 0.5л', price: 500 },
  { name: 'Изотоник', price: 1200 },
  { name: 'Протеиновый батончик', price: 1500 },
  { name: 'Разовое посещение', price: 2000 },
];

const METHODS = [
  { id: 'kaspi', label: 'Kaspi QR' },
  { id: 'cash', label: 'Наличные' },
  { id: 'card', label: 'Карта' },
];

const digitsOf = (s) => String(s || '').replace(/\D/g, '');
const money = (n) => `${Number(n || 0).toLocaleString('ru-RU')} ₸`;

export default function QuickSaleModal({
  isOpen,
  onClose,
  members = [],
  onSuccess,
  onError,
  onReceipt,
  onOpenMember,
}) {
  const [mode, setMode] = useState('sale'); // sale | debt
  const [query, setQuery] = useState('');
  const [member, setMember] = useState(null);
  const [cart, setCart] = useState([]); // [{ name, price, qty }]
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [method, setMethod] = useState('kaspi');
  const [toDebt, setToDebt] = useState(false);
  const [debtPayAmount, setDebtPayAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const qDigits = digitsOf(q);
    return members
      .filter((m) => {
        const byName = String(m.full_name || '').toLowerCase().includes(q);
        const byPhone = qDigits.length >= 2 && digitsOf(m.phone).includes(qDigits);
        return byName || byPhone;
      })
      .slice(0, 6);
  }, [query, members]);

  if (!isOpen) return null;

  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const debtPay = Math.max(0, Number(debtPayAmount || 0));

  const addItem = (name, price) => {
    setCart((prev) => {
      const found = prev.find((i) => i.name === name && i.price === price);
      if (found) return prev.map((i) => (i === found ? { ...i, qty: i.qty + 1 } : i));
      return [...prev, { name, price, qty: 1 }];
    });
  };

  const changeQty = (idx, delta) => {
    setCart((prev) =>
      prev
        .map((i, k) => (k === idx ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const addCustom = () => {
    const name = customName.trim();
    const price = Number(customPrice || 0);
    if (!name || price <= 0) return;
    addItem(name, price);
    setCustomName('');
    setCustomPrice('');
  };

  const pickMember = (m) => {
    setMember(m);
    setQuery('');
  };

  const resetAll = () => {
    setMode('sale');
    setQuery('');
    setMember(null);
    setCart([]);
    setCustomName('');
    setCustomPrice('');
    setMethod('kaspi');
    setToDebt(false);
    setDebtPayAmount('');
  };

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  // Проверки перед проведением
  let blockReason = '';
  if (mode === 'sale') {
    if (cart.length === 0) blockReason = 'Добавьте товар в чек';
    else if (toDebt && !member) blockReason = 'Для долга выберите клиента';
  } else {
    if (!member) blockReason = 'Выберите клиента';
    else if (debtPay <= 0) blockReason = 'Введите сумму';
  }

  const handleSubmit = async () => {
    if (blockReason || saving) return;
    setSaving(true);
    onError?.('');

    const isSale = mode === 'sale';
    const notes = isSale
      ? cart.map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(', ')
      : 'Погашение долга';
    const row = isSale
      ? {
          member_id: member?.id || null,
          amount: toDebt ? 0 : total,
          debt_amount: toDebt ? total : 0,
          method,
          entry_type: 'payment',
          sale_category: 'upsell',
          notes: toDebt ? `${notes} (в долг)` : notes,
        }
      : {
          member_id: member.id,
          amount: debtPay,
          debt_amount: 0,
          method,
          entry_type: 'payment',
          sale_category: 'debt_payment',
          notes,
        };

    try {
      const { data: created, error } = await supabase.from('payments').insert([row]).select().single();
      if (error) throw error;

      const who = member?.full_name || 'Касса зала';
      const msg = isSale
        ? toDebt
          ? `${who}: в долг ${money(total)}`
          : `Продажа проведена: ${money(total)}`
        : `${who}: погашено ${money(debtPay)}`;

      resetAll();
      onClose();
      onSuccess?.(msg);

      if (onReceipt) {
        onReceipt({
          ...created,
          memberName: member?.full_name || 'Гость / Допродажа',
          phone: member?.phone,
          planName: notes,
        });
      }
    } catch (err) {
      onError?.(err.message || 'Не удалось провести операцию');
    } finally {
      setSaving(false);
    }
  };

  let submitLabel;
  if (saving) submitLabel = 'Проводим…';
  else if (blockReason) submitLabel = blockReason;
  else if (mode === 'debt') submitLabel = `Принять ${money(debtPay)}`;
  else if (toDebt) submitLabel = `Записать в долг ${money(total)}`;
  else submitLabel = `Принять ${money(total)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-md bg-zinc-900 border border-zinc-800 rounded-t-2xl sm:rounded-2xl flex flex-col h-[100dvh] sm:h-auto sm:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Шапка */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-yellow-400 shrink-0" />
            <h2 className="text-base font-bold">Продажа / Долг</h2>
          </div>
          <button type="button" onClick={handleClose} className="btn btn-ghost btn-icon" aria-label="Закрыть">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Вкладки */}
        <div className="flex gap-2 px-4 pt-3">
          <button
            type="button"
            onClick={() => setMode('sale')}
            className={`tab flex-1 ${mode === 'sale' ? 'tab-active' : ''}`}
          >
            Продажа
          </button>
          <button
            type="button"
            onClick={() => setMode('debt')}
            className={`tab flex-1 ${mode === 'debt' ? 'tab-active' : ''}`}
          >
            Погасить долг
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Клиент */}
          <div>
            <div className="text-xs text-zinc-400 mb-1.5">
              Клиент {mode === 'sale' && !toDebt ? '(необязательно)' : ''}
            </div>
            {member ? (
              <div className="card p-3 flex items-center gap-3">
                <UserRound className="w-5 h-5 text-yellow-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{member.full_name}</div>
                  <div className="text-xs text-zinc-400">{member.phone}</div>
                </div>
                {onOpenMember && (
                  <button
                    type="button"
                    onClick={() => onOpenMember(member.id)}
                    className="btn btn-ghost btn-sm shrink-0"
                  >
                    Карточка
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMember(null)}
                  className="btn btn-ghost btn-icon btn-sm shrink-0"
                  aria-label="Убрать клиента"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Имя или последние цифры телефона"
                    className="input w-full !pl-9"
                  />
                </div>
                {query.trim().length >= 2 && (
                  <div className="mt-2 space-y-1.5">
                    {results.length === 0 ? (
                      <div className="text-xs text-zinc-500 px-1">Никого не нашли</div>
                    ) : (
                      results.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => pickMember(m)}
                          className="card card-hover w-full text-left px-3 py-2.5 min-h-[44px] flex items-center justify-between gap-2"
                        >
                          <span className="text-sm truncate">{m.full_name}</span>
                          <span className="text-xs text-zinc-400 shrink-0">{m.phone}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {mode === 'sale' ? (
            <>
              {/* Быстрые позиции */}
              <div>
                <div className="text-xs text-zinc-400 mb-1.5">Нажмите, чтобы добавить в чек</div>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_ITEMS.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => addItem(item.name, item.price)}
                      className="chip !h-auto min-h-[56px] flex-col !items-start text-left py-2 px-3"
                    >
                      <span className="text-xs font-semibold leading-tight">{item.name}</span>
                      <span className="text-[11px] text-yellow-400">{money(item.price)}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Своя позиция */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Своя позиция"
                  className="input flex-1 min-w-0"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder="₸"
                  className="input w-24"
                />
                <button
                  type="button"
                  onClick={addCustom}
                  disabled={!customName.trim() || Number(customPrice || 0) <= 0}
                  className="btn btn-secondary btn-icon shrink-0"
                  aria-label="Добавить позицию"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              {/* Чек */}
              {cart.length > 0 && (
                <div className="card divide-y divide-zinc-800">
                  {cart.map((i, idx) => (
                    <div key={`${i.name}-${i.price}`} className="flex items-center gap-2 px-3 py-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm truncate">{i.name}</div>
                        <div className="text-xs text-zinc-400">{money(i.price)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => changeQty(idx, -1)}
                        className="btn btn-ghost btn-icon btn-sm"
                        aria-label="Меньше"
                      >
                        {i.qty === 1 ? <Trash2 className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">{i.qty}</span>
                      <button
                        type="button"
                        onClick={() => changeQty(idx, 1)}
                        className="btn btn-ghost btn-icon btn-sm"
                        aria-label="Больше"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <span className="text-sm text-zinc-400">Итого</span>
                    <span className="text-lg font-bold text-yellow-400">{money(total)}</span>
                  </div>
                </div>
              )}

              {/* Оплата */}
              <div className="space-y-2">
                <div className="text-xs text-zinc-400">Оплата</div>
                <div className="grid grid-cols-4 gap-2">
                  {METHODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMethod(m.id);
                        setToDebt(false);
                      }}
                      className={`chip ${!toDebt && method === m.id ? 'chip-active' : ''} justify-center min-h-[44px] text-xs`}
                    >
                      {m.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setToDebt(true)}
                    className={`chip ${toDebt ? 'chip-active' : ''} justify-center min-h-[44px] text-xs`}
                  >
                    В долг
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Сумма погашения (₸)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={debtPayAmount}
                  onChange={(e) => setDebtPayAmount(e.target.value)}
                  placeholder="5000"
                  className="input w-full"
                />
              </div>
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
              <p className="text-xs text-zinc-500">
                Текущий остаток долга клиента будет виден в карточке клиента (этап 3).
              </p>
            </div>
          )}
        </div>

        {/* Закреплённая кнопка */}
        <div className="px-4 py-3 border-t border-zinc-800 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={Boolean(blockReason) || saving}
            className="btn btn-primary w-full"
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
