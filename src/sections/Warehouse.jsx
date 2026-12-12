// Склад NomadFiT: два контура (А — товарный, Б — хозяйственный),
// приёмка/ревизия, техкарты списания и чек-лист закупки по порогу.
import React, { useEffect, useState } from 'react';
import {
  Package,
  ArrowDownToLine,
  ClipboardCheck,
  ShoppingCart,
  ChefHat,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { listInventory, restockItem, reviseInventory, sellRecipe } from '../lib/api';
import { getDb, subscribe } from '../lib/mockdb';
import { Card, Stat, StatusBadge, Field, inputCls, Money, Empty } from '../components/ui.jsx';

const CONTOURS = [
  { id: 'A', label: 'Контур А — товарный', hint: 'спортпит, напитки, бар, экипировка' },
  { id: 'B', label: 'Контур Б — хозяйственный', hint: 'химия, текстиль, расходники' },
];

export default function Warehouse({ user }) {
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const [contour, setContour] = useState('A');
  const [msg, setMsg] = useState(null); // { kind: 'ok' | 'bad', text }
  const [qty, setQty] = useState({}); // id -> { restock, revise }
  const [checked, setChecked] = useState({}); // id -> bool (по умолчанию true)

  const actor = user?.name || 'Ресепшен';
  const items = listInventory(contour);
  const allItems = listInventory();
  const recipes = getDb().recipes || [];
  const invById = (id) => allItems.find((i) => i.id === id);

  const below = items.filter((i) => Number(i.qty) < Number(i.minQty));
  const stockSum = items.reduce((s, i) => s + Number(i.qty) * Number(i.price), 0);
  const toBuy = below.filter((i) => checked[i.id] !== false);
  const buySum = toBuy.reduce((s, i) => s + Math.max(0, Number(i.minQty) - Number(i.qty)) * Number(i.price), 0);

  const setField = (id, field, value) =>
    setQty((q) => ({ ...q, [id]: { ...(q[id] || {}), [field]: value } }));

  const onRestock = (item) => {
    const v = Number(qty[item.id]?.restock);
    if (!v || v <= 0) {
      setMsg({ kind: 'bad', text: 'Укажите количество для приёмки' });
      return;
    }
    const res = restockItem(item.id, v, actor);
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Ошибка приёмки' });
      return;
    }
    setField(item.id, 'restock', '');
    setMsg({ kind: 'ok', text: `Приёмка: «${item.name}» +${v} ${item.unit}` });
  };

  const onRevise = (item) => {
    const raw = qty[item.id]?.revise;
    if (raw === '' || raw === undefined || raw === null) {
      setMsg({ kind: 'bad', text: 'Укажите фактическое количество для ревизии' });
      return;
    }
    const v = Number(raw);
    if (Number.isNaN(v) || v < 0) {
      setMsg({ kind: 'bad', text: 'Некорректное фактическое количество' });
      return;
    }
    if (!window.confirm(`Ревизия «${item.name}»: зафиксировать факт ${v} ${item.unit} (было ${item.qty})?`)) return;
    const res = reviseInventory(item.id, v, actor);
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Ошибка ревизии' });
      return;
    }
    setField(item.id, 'revise', '');
    setMsg({ kind: 'ok', text: `Ревизия зафиксирована: «${item.name}» — ${v} ${item.unit}` });
  };

  const onSell = (recipe, count) => {
    const res = sellRecipe(recipe.id, count, actor);
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось списать по техкарте' });
      return;
    }
    setMsg({
      kind: 'ok',
      text: `«${recipe.name}» × ${count}: выручка ${Number(res.revenue || 0).toLocaleString('ru-RU')} ₸`,
    });
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="section-title">Склад</h2>
          <p className="text-xs text-zinc-400 mt-0.5">Двухконтурный учёт: товарный и хозяйственный</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {CONTOURS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setContour(c.id)}
              className={`chip ${contour === c.id ? 'chip-active' : ''}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </header>

      {msg && (
        <div
          className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm ${
            msg.kind === 'bad'
              ? 'border-red-500/30 bg-red-500/10 text-red-400'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
          }`}
        >
          {msg.kind === 'bad' ? <XCircle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <Stat value={items.length} label="Позиций" hint={CONTOURS.find((c) => c.id === contour)?.hint} tone="plain" />
        <Stat value={below.length} label="Ниже порога" hint="требуют закупки" tone={below.length ? 'bad' : 'ok'} />
        <Stat value={<Money value={stockSum} />} label="Сумма остатков" hint="по ценам позиций" tone="accent" />
      </div>

      <Card title="Позиции склада" sub={`${CONTOURS.find((c) => c.id === contour)?.label}: остаток / минимум, цена`}>
        {items.length === 0 ? (
          <Empty text="Позиций в этом контуре нет" />
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const low = Number(item.qty) < Number(item.minQty);
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-zinc-950/40 p-3 sm:p-4 ${
                    low ? 'border-red-400/60' : 'border-zinc-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold">{item.name}</span>
                        <StatusBadge kind="muted">{item.category}</StatusBadge>
                        {low && (
                          <StatusBadge kind="debt">
                            <AlertTriangle size={11} className="mr-1" />
                            Ниже порога
                          </StatusBadge>
                        )}
                      </div>
                      <div className="text-xs text-zinc-400 mt-1">
                        Остаток: <b className="text-zinc-200 tabular-nums">{item.qty} {item.unit}</b>
                        {' · '}Минимум: <b className="text-zinc-200 tabular-nums">{item.minQty} {item.unit}</b>
                        {' · '}Цена: <Money value={item.price} />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 mt-3">
                    <div className="flex items-end gap-2">
                      <Field label="Приёмка, кол-во">
                        <input
                          type="number"
                          min="1"
                          className={inputCls}
                          placeholder="0"
                          value={qty[item.id]?.restock ?? ''}
                          onChange={(e) => setField(item.id, 'restock', e.target.value)}
                        />
                      </Field>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => onRestock(item)}>
                        <ArrowDownToLine size={14} /> Приёмка
                      </button>
                    </div>
                    <div className="flex items-end gap-2">
                      <Field label="Ревизия, факт">
                        <input
                          type="number"
                          min="0"
                          className={inputCls}
                          placeholder={String(item.qty)}
                          value={qty[item.id]?.revise ?? ''}
                          onChange={(e) => setField(item.id, 'revise', e.target.value)}
                        />
                      </Field>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onRevise(item)}>
                        <ClipboardCheck size={14} /> Ревизия
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {contour === 'A' && (
        <Card title="Техкарты списания" sub="Списание ингредиентов контура А при продаже">
          <div className="grid gap-3 md:grid-cols-2">
            {recipes.map((r) => (
              <div key={r.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <ChefHat size={15} className="text-yellow-400" />
                      <span className="text-sm font-bold">{r.name}</span>
                    </div>
                    <div className="text-xs text-zinc-400 mt-1">
                      Цена: <Money value={r.price} /> · выход {r.yield} шт
                    </div>
                  </div>
                </div>
                <div className="mt-2 space-y-1">
                  {r.items.map((it) => {
                    const inv = invById(it.invId);
                    return (
                      <div key={it.invId} className="flex items-center justify-between text-xs text-zinc-300">
                        <span className="truncate">{inv ? inv.name : it.invId}</span>
                        <span className="tabular-nums text-zinc-400">
                          {it.qty} {inv ? inv.unit : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 mt-3">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => onSell(r, 1)}>
                    <Package size={14} /> Продать 1 шт
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => onSell(r, 5)}>
                    Списать 5
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="Чек-лист закупки по порогу" sub="Позиции ниже minQty: до минимума × цена">
        {below.length === 0 ? (
          <Empty text="Все позиции выше порога — закупка не требуется" />
        ) : (
          <>
            <div className="space-y-2">
              {below.map((item) => {
                const need = Math.max(0, Number(item.minQty) - Number(item.qty));
                const isOn = checked[item.id] !== false;
                return (
                  <label
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={isOn}
                      onChange={(e) => setChecked((c) => ({ ...c, [item.id]: e.target.checked }))}
                      className="size-4 accent-yellow-400"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold truncate">{item.name}</div>
                      <div className="text-[11px] text-zinc-400">
                        До минимума: {need} {item.unit} × <Money value={item.price} />
                      </div>
                    </div>
                    <div className="text-sm font-bold tabular-nums text-yellow-400">
                      <Money value={need * Number(item.price)} />
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t border-zinc-800">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <ShoppingCart size={14} className="text-yellow-400" />
                Позиций к закупке: <b className="text-zinc-200">{toBuy.length}</b>
              </div>
              <div className="text-sm font-extrabold text-yellow-400">
                Ориентировочно: <Money value={buySum} />
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
