// Склад NomadFiT: два контура (А — товарный, Б — хозяйственный),
// приёмка/списание/ревизия, техкарты списания и чек-лист закупки по порогу.
import React, { useEffect, useState } from 'react';
import {
  Package,
  Plus,
  Minus,
  Trash2,
  Pencil,
  Search,
  Save,
  X,
  ArrowDownToLine,
  ClipboardCheck,
  ShoppingCart,
  ChefHat,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { listInventory, restockItem, reviseInventory, sellRecipe } from '../lib/api';
import { getDb, updateDb, subscribe, uid } from '../lib/mockdb';
import { Card, Stat, StatusBadge, Field, inputCls, Money, Empty } from '../components/ui.jsx';

const CONTOURS = [
  { id: 'A', label: 'Контур А — товарный', hint: 'спортпит, напитки, бар, экипировка' },
  { id: 'B', label: 'Контур Б — хозяйственный', hint: 'химия, текстиль, расходники' },
];

const ITEM_CATEGORIES = {
  A: ['Спортпит', 'Напитки', 'Бар', 'Экипировка', 'Инвентарь', 'Прочее'],
  B: ['Химия', 'Текстиль', 'Расходники', 'Инвентарь', 'Прочее'],
};

const UNITS = ['шт', 'кг', 'л', 'уп', 'порц', 'м', 'компл'];

const SORT_OPTIONS = [
  { id: 'name', label: 'По названию' },
  { id: 'qty', label: 'По остатку' },
  { id: 'price', label: 'По цене' },
];

const emptyItemForm = (contour) => ({
  contour,
  name: '',
  category: ITEM_CATEGORIES[contour][0],
  qty: '0',
  unit: UNITS[0],
  minQty: '0',
  price: '0',
});

const emptyRecipeForm = () => ({
  name: '',
  price: '',
  yield: '1',
  items: [{ invId: '', qty: '1' }],
});

export default function Warehouse({ user }) {
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const [contour, setContour] = useState('A');
  const [msg, setMsg] = useState(null); // { kind: 'ok' | 'bad', text }
  const [qty, setQty] = useState({}); // id -> { restock, revise }
  const [checked, setChecked] = useState({}); // id -> bool (по умолчанию true)

  const [search, setSearch] = useState('');
  const [fCat, setFCat] = useState('all');
  const [sortKey, setSortKey] = useState('name');
  const [sortDir, setSortDir] = useState('asc');

  const [showItemForm, setShowItemForm] = useState(false);
  const [itemForm, setItemForm] = useState(emptyItemForm('A'));
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', category: '', minQty: '', price: '' });

  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [recipeForm, setRecipeForm] = useState(emptyRecipeForm());
  const [sellCount, setSellCount] = useState({}); // recipeId -> count

  const actor = user?.name || 'Ресепшен';
  const allItems = listInventory();
  const items = listInventory(contour);
  const recipes = getDb().recipes || [];
  const invById = (id) => allItems.find((i) => i.id === id);

  // ---- Фильтр + сортировка (живые итоги) ----
  const q = search.trim().toLowerCase();
  const viewItems = items
    .filter(
      (i) =>
        (fCat === 'all' || i.category === fCat) &&
        (!q ||
          String(i.name).toLowerCase().includes(q) ||
          String(i.category).toLowerCase().includes(q))
    )
    .slice()
    .sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'qty') return (Number(a.qty) - Number(b.qty)) * dir;
      if (sortKey === 'price') return (Number(a.price) - Number(b.price)) * dir;
      return String(a.name).localeCompare(String(b.name), 'ru') * dir;
    });

  const catOptions = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));

  const below = items.filter((i) => Number(i.qty) < Number(i.minQty));
  const stockSum = viewItems.reduce((s, i) => s + Number(i.qty) * Number(i.price), 0);
  const toBuy = below.filter((i) => checked[i.id] !== false);
  const buySum = toBuy.reduce((s, i) => s + Math.max(0, Number(i.minQty) - Number(i.qty)) * Number(i.price), 0);

  const setField = (id, field, value) =>
    setQty((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [field]: value } }));

  const resetFilters = () => {
    setSearch('');
    setFCat('all');
  };

  // ---- Приёмка / ревизия / степперы ----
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

  const onStepPlus = (item) => {
    const res = restockItem(item.id, 1, actor);
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Ошибка приёмки' });
      return;
    }
    setMsg({ kind: 'ok', text: `Приёмка: «${item.name}» +1 ${item.unit}` });
  };

  const onStepMinus = (item) => {
    const cur = Number(item.qty) || 0;
    if (cur <= 0) {
      setMsg({ kind: 'bad', text: `«${item.name}»: остаток и так нулевой` });
      return;
    }
    if (!window.confirm(`Списать 1 ${item.unit} «${item.name}»? Остаток станет ${cur - 1}.`)) return;
    const res = reviseInventory(item.id, cur - 1, actor);
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Ошибка списания' });
      return;
    }
    setMsg({ kind: 'ok', text: `Списание: «${item.name}» −1 ${item.unit}` });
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

  // ---- Создание / редактирование / удаление позиции ----
  const openItemForm = () => {
    setItemForm(emptyItemForm(contour));
    setShowItemForm(true);
  };

  const onCreateItem = (e) => {
    e.preventDefault();
    const name = itemForm.name.trim();
    const qtyV = Number(itemForm.qty);
    const minV = Number(itemForm.minQty);
    const priceV = Number(itemForm.price);
    if (!name) {
      setMsg({ kind: 'bad', text: 'Укажите название позиции' });
      return;
    }
    if (Number.isNaN(qtyV) || qtyV < 0 || Number.isNaN(minV) || minV < 0 || Number.isNaN(priceV) || priceV < 0) {
      setMsg({ kind: 'bad', text: 'Количество, минимум и цена должны быть неотрицательными числами' });
      return;
    }
    const item = {
      id: uid('inv'),
      contour: itemForm.contour,
      name,
      category: itemForm.category || 'Прочее',
      qty: qtyV,
      unit: itemForm.unit || 'шт',
      minQty: minV,
      price: priceV,
    };
    updateDb((db) => {
      db.inventory.unshift(item);
      return db;
    });
    setContour(item.contour);
    setShowItemForm(false);
    setItemForm(emptyItemForm(item.contour));
    setMsg({ kind: 'ok', text: `Позиция «${name}» добавлена на склад` });
  };

  const startEdit = (item) => {
    setEditId(item.id);
    setEditForm({
      name: item.name,
      category: item.category,
      minQty: String(item.minQty ?? 0),
      price: String(item.price ?? 0),
    });
  };

  const onSaveEdit = (item) => {
    const name = editForm.name.trim();
    const minV = Number(editForm.minQty);
    const priceV = Number(editForm.price);
    if (!name) {
      setMsg({ kind: 'bad', text: 'Название не может быть пустым' });
      return;
    }
    if (Number.isNaN(minV) || minV < 0 || Number.isNaN(priceV) || priceV < 0) {
      setMsg({ kind: 'bad', text: 'Минимум и цена — неотрицательные числа' });
      return;
    }
    updateDb((db) => {
      db.inventory = db.inventory.map((i) =>
        i.id === item.id ? { ...i, name, category: editForm.category || i.category, minQty: minV, price: priceV } : i
      );
      return db;
    });
    setEditId(null);
    setMsg({ kind: 'ok', text: `Позиция «${name}» обновлена` });
  };

  const onDeleteItem = (item) => {
    if (!window.confirm(`Удалить позицию «${item.name}» со склада? Действие необратимо.`)) return;
    updateDb((db) => {
      db.inventory = db.inventory.filter((i) => i.id !== item.id);
      // вычистить ссылку из техкарт, чтобы продажа не падала
      db.recipes = (db.recipes || []).map((r) => ({
        ...r,
        items: (r.items || []).filter((it) => it.invId !== item.id),
      }));
      return db;
    });
    setMsg({ kind: 'ok', text: `Позиция «${item.name}» удалена` });
  };

  // ---- Техкарты ----
  const openRecipeForm = () => {
    setRecipeForm(emptyRecipeForm());
    setShowRecipeForm(true);
  };

  const setRecipeItem = (idx, field, value) =>
    setRecipeForm((f) => ({
      ...f,
      items: f.items.map((it, i) => (i === idx ? { ...it, [field]: value } : it)),
    }));

  const onCreateRecipe = (e) => {
    e.preventDefault();
    const name = recipeForm.name.trim();
    const priceV = Number(recipeForm.price);
    const yieldV = Number(recipeForm.yield) || 1;
    if (!name) {
      setMsg({ kind: 'bad', text: 'Укажите название техкарты' });
      return;
    }
    if (Number.isNaN(priceV) || priceV < 0) {
      setMsg({ kind: 'bad', text: 'Цена техкарты — неотрицательное число' });
      return;
    }
    const items2 = recipeForm.items
      .filter((it) => it.invId && Number(it.qty) > 0)
      .map((it) => ({ invId: it.invId, qty: Number(it.qty) }));
    if (!items2.length) {
      setMsg({ kind: 'bad', text: 'Добавьте хотя бы один ингредиент с количеством' });
      return;
    }
    updateDb((db) => {
      db.recipes = db.recipes || [];
      db.recipes.unshift({
        id: uid('rc'),
        name,
        price: priceV,
        yield: yieldV,
        items: items2,
      });
      return db;
    });
    setShowRecipeForm(false);
    setRecipeForm(emptyRecipeForm());
    setMsg({ kind: 'ok', text: `Техкарта «${name}» создана` });
  };

  const onDeleteRecipe = (r) => {
    if (!window.confirm(`Удалить техкарту «${r.name}»?`)) return;
    updateDb((db) => {
      db.recipes = (db.recipes || []).filter((x) => x.id !== r.id);
      return db;
    });
    setMsg({ kind: 'ok', text: `Техкарта «${r.name}» удалена` });
  };

  const onSell = (recipe) => {
    const count = Number(sellCount[recipe.id]) || 1;
    if (count <= 0) {
      setMsg({ kind: 'bad', text: 'Количество продажи должно быть больше нуля' });
      return;
    }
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
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h2 className="section-title">Склад</h2>
          <p className="text-xs text-zinc-400 mt-0.5">Двухконтурный учёт: товарный и хозяйственный</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {CONTOURS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setContour(c.id);
                setFCat('all');
              }}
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
        <Stat value={viewItems.length} label="Позиций" hint={CONTOURS.find((c) => c.id === contour)?.hint} tone="plain" />
        <Stat value={below.length} label="Ниже порога" hint="требуют закупки" tone={below.length ? 'bad' : 'ok'} />
        <Stat value={<Money value={stockSum} />} label="Сумма остатков" hint="по фильтру и ценам позиций" tone="accent" />
      </div>

      <Card
        title="Позиции склада"
        sub={`${CONTOURS.find((c) => c.id === contour)?.label}: остаток / минимум, цена`}
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={openItemForm}>
            <Plus size={14} /> Новая позиция
          </button>
        }
      >
        {showItemForm && (
          <form className="rounded-2xl border border-yellow-400/30 bg-zinc-950/40 p-3 sm:p-4 mb-4" onSubmit={onCreateItem}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="text-sm font-extrabold text-yellow-400">Новая позиция склада</h4>
              <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={() => setShowItemForm(false)} title="Закрыть">
                <X size={16} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Контур">
                <select
                  className={inputCls}
                  value={itemForm.contour}
                  onChange={(e) => {
                    const c = e.target.value;
                    setItemForm((f) => ({ ...f, contour: c, category: ITEM_CATEGORIES[c][0] }));
                  }}
                >
                  {CONTOURS.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Название">
                <input
                  className={inputCls}
                  placeholder="Например: Протеин Whey 1 кг"
                  value={itemForm.name}
                  onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))}
                />
              </Field>
              <Field label="Категория">
                <select
                  className={inputCls}
                  value={itemForm.category}
                  onChange={(e) => setItemForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {(ITEM_CATEGORIES[itemForm.contour] || ITEM_CATEGORIES.A).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Количество">
                <input
                  type="number"
                  min="0"
                  className={inputCls}
                  value={itemForm.qty}
                  onChange={(e) => setItemForm((f) => ({ ...f, qty: e.target.value }))}
                />
              </Field>
              <Field label="Единица">
                <select
                  className={inputCls}
                  value={itemForm.unit}
                  onChange={(e) => setItemForm((f) => ({ ...f, unit: e.target.value }))}
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </Field>
              <Field label="Минимум (порог)">
                <input
                  type="number"
                  min="0"
                  className={inputCls}
                  value={itemForm.minQty}
                  onChange={(e) => setItemForm((f) => ({ ...f, minQty: e.target.value }))}
                />
              </Field>
              <Field label="Цена, ₸">
                <input
                  type="number"
                  min="0"
                  className={inputCls}
                  value={itemForm.price}
                  onChange={(e) => setItemForm((f) => ({ ...f, price: e.target.value }))}
                />
              </Field>
            </div>
            <div className="flex items-center gap-2 mt-3">
              <button type="submit" className="btn btn-primary btn-sm">
                <Save size={14} /> Создать позицию
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowItemForm(false)}>
                Отмена
              </button>
            </div>
          </form>
        )}

        {/* Фильтры и сортировка */}
        <div className="flex items-center gap-2 flex-wrap mb-4">
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
            <input
              className={`${inputCls} pl-9`}
              placeholder="Поиск по названию…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className={`${inputCls} w-auto max-w-[180px]`} value={fCat} onChange={(e) => setFCat(e.target.value)}>
            <option value="all">Все категории</option>
            {catOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select className={`${inputCls} w-auto max-w-[170px]`} value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
            {SORT_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            title="Сменить направление сортировки"
          >
            {sortDir === 'asc' ? 'А→Я / ↑' : 'Я→А / ↓'}
          </button>
          {(search || fCat !== 'all') && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
              <X size={14} /> Сбросить
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <Empty text="В этом контуре пока нет позиций">
            <button type="button" className="btn btn-primary btn-sm" onClick={openItemForm}>
              <Plus size={14} /> Добавить первую позицию
            </button>
          </Empty>
        ) : viewItems.length === 0 ? (
          <Empty text="По фильтру ничего не найдено">
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              Сбросить фильтры
            </button>
          </Empty>
        ) : (
          <div className="space-y-3">
            {viewItems.map((item) => {
              const low = Number(item.qty) < Number(item.minQty);
              const editing = editId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-zinc-950/40 p-3 sm:p-4 ${
                    low ? 'border-red-400/60' : 'border-zinc-800'
                  }`}
                >
                  {editing ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Field label="Название">
                        <input
                          className={inputCls}
                          value={editForm.name}
                          onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                        />
                      </Field>
                      <Field label="Категория">
                        <select
                          className={inputCls}
                          value={editForm.category}
                          onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                        >
                          {(ITEM_CATEGORIES[item.contour] || ITEM_CATEGORIES.A).map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Минимум (порог)">
                        <input
                          type="number"
                          min="0"
                          className={inputCls}
                          value={editForm.minQty}
                          onChange={(e) => setEditForm((f) => ({ ...f, minQty: e.target.value }))}
                        />
                      </Field>
                      <Field label="Цена, ₸">
                        <input
                          type="number"
                          min="0"
                          className={inputCls}
                          value={editForm.price}
                          onChange={(e) => setEditForm((f) => ({ ...f, price: e.target.value }))}
                        />
                      </Field>
                      <div className="flex items-center gap-2 sm:col-span-2">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onSaveEdit(item)}>
                          <Save size={14} /> Сохранить
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditId(null)}>
                          Отмена
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold truncate max-w-[220px] sm:max-w-sm">{item.name}</span>
                            <StatusBadge kind="muted">{item.category}</StatusBadge>
                            {low && (
                              <StatusBadge kind="debt">
                                <AlertTriangle size={11} className="mr-1 shrink-0" />
                                Ниже порога
                              </StatusBadge>
                            )}
                          </div>
                          <div className="text-xs text-zinc-400 mt-1">
                            Минимум: <b className="text-zinc-200 tabular-nums">{item.minQty} {item.unit}</b>
                            {' · '}Цена: <Money value={item.price} />
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Степпер остатка: − списание / + приёмка */}
                          <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-1.5 py-1">
                            <button
                              type="button"
                              className="btn btn-danger btn-sm btn-icon"
                              title="Списать 1 ед."
                              onClick={() => onStepMinus(item)}
                            >
                              <Minus size={14} />
                            </button>
                            <span className="text-sm font-extrabold tabular-nums min-w-[3.5rem] text-center px-1">
                              {item.qty} {item.unit}
                            </span>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm btn-icon"
                              title="Приёмка +1 ед."
                              onClick={() => onStepPlus(item)}
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                          <button type="button" className="btn btn-secondary btn-sm btn-icon" title="Изменить" onClick={() => startEdit(item)}>
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm btn-icon"
                            title="Удалить позицию"
                            onClick={() => onDeleteItem(item)}
                          >
                            <Trash2 size={14} />
                          </button>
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
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {contour === 'A' && (
        <Card
          title="Техкарты списания"
          sub="Списание ингредиентов при продаже"
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={openRecipeForm}>
              <Plus size={14} /> Новая техкарта
            </button>
          }
        >
          {showRecipeForm && (
            <form className="rounded-2xl border border-yellow-400/30 bg-zinc-950/40 p-3 sm:p-4 mb-4" onSubmit={onCreateRecipe}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h4 className="text-sm font-extrabold text-yellow-400">Новая техкарта</h4>
                <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={() => setShowRecipeForm(false)} title="Закрыть">
                  <X size={16} />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Название">
                  <input
                    className={inputCls}
                    placeholder="Например: Протеиновый коктейль"
                    value={recipeForm.name}
                    onChange={(e) => setRecipeForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </Field>
                <Field label="Цена продажи, ₸">
                  <input
                    type="number"
                    min="0"
                    className={inputCls}
                    placeholder="0"
                    value={recipeForm.price}
                    onChange={(e) => setRecipeForm((f) => ({ ...f, price: e.target.value }))}
                  />
                </Field>
                <Field label="Выход, шт">
                  <input
                    type="number"
                    min="1"
                    className={inputCls}
                    value={recipeForm.yield}
                    onChange={(e) => setRecipeForm((f) => ({ ...f, yield: e.target.value }))}
                  />
                </Field>
              </div>

              <div className="mt-3">
                <div className="text-[11px] font-semibold text-zinc-400 mb-1.5">Ингредиенты из склада</div>
                {allItems.length === 0 ? (
                  <Empty text="Сначала добавьте позиции склада — из них собирается техкарта" />
                ) : (
                  <div className="space-y-2">
                    {recipeForm.items.map((it, idx) => (
                      <div key={idx} className="flex items-end gap-2 flex-wrap">
                        <div className="flex-1 min-w-[180px]">
                          <select
                            className={inputCls}
                            value={it.invId}
                            onChange={(e) => setRecipeItem(idx, 'invId', e.target.value)}
                          >
                            <option value="">— выберите позицию —</option>
                            {allItems.map((inv) => (
                              <option key={inv.id} value={inv.id}>
                                [{inv.contour}] {inv.name} ({inv.unit})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="w-24">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            className={inputCls}
                            placeholder="кол-во"
                            value={it.qty}
                            onChange={(e) => setRecipeItem(idx, 'qty', e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm btn-icon"
                          title="Убрать ингредиент"
                          onClick={() =>
                            setRecipeForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setRecipeForm((f) => ({ ...f, items: [...f.items, { invId: '', qty: '1' }] }))
                      }
                    >
                      <Plus size={14} /> Добавить ингредиент
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 mt-3">
                <button type="submit" className="btn btn-primary btn-sm" disabled={allItems.length === 0}>
                  <Save size={14} /> Создать техкарту
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowRecipeForm(false)}>
                  Отмена
                </button>
              </div>
            </form>
          )}

          {recipes.length === 0 ? (
            <Empty text="Техкарт пока нет — создайте, чтобы быстро списывать ингредиенты при продаже">
              <button type="button" className="btn btn-primary btn-sm" onClick={openRecipeForm}>
                <Plus size={14} /> Создать техкарту
              </button>
            </Empty>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {recipes.map((r) => (
                <div key={r.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <ChefHat size={15} className="text-yellow-400 shrink-0" />
                        <span className="text-sm font-bold truncate">{r.name}</span>
                      </div>
                      <div className="text-xs text-zinc-400 mt-1">
                        Цена: <Money value={r.price} /> · выход {r.yield} шт
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm btn-icon shrink-0"
                      title="Удалить техкарту"
                      onClick={() => onDeleteRecipe(r)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="mt-2 space-y-1">
                    {(r.items || []).length === 0 ? (
                      <div className="text-xs text-zinc-400">Ингредиенты не заданы</div>
                    ) : (
                      r.items.map((it) => {
                        const inv = invById(it.invId);
                        return (
                          <div key={it.invId} className="flex items-center justify-between gap-2 text-xs text-zinc-300">
                            <span className="truncate">{inv ? inv.name : 'позиция удалена'}</span>
                            <span className="tabular-nums text-zinc-400 whitespace-nowrap">
                              {it.qty} {inv ? inv.unit : ''}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="flex items-end gap-2 mt-3">
                    <Field label="Кол-во продаж">
                      <input
                        type="number"
                        min="1"
                        className={`${inputCls} w-24`}
                        value={sellCount[r.id] ?? 1}
                        onChange={(e) => setSellCount((c) => ({ ...c, [r.id]: e.target.value }))}
                      />
                    </Field>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onSell(r)}>
                      <Package size={14} /> Продать / списать
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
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
                      className="size-4 accent-yellow-400 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold truncate">{item.name}</div>
                      <div className="text-[11px] text-zinc-400">
                        До минимума: {need} {item.unit} × <Money value={item.price} />
                      </div>
                    </div>
                    <div className="text-sm font-bold tabular-nums text-yellow-400 whitespace-nowrap">
                      <Money value={need * Number(item.price)} />
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t border-zinc-800 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <ShoppingCart size={14} className="text-yellow-400 shrink-0" />
                Позиций к закупке: <b className="text-zinc-200">{toBuy.length}</b>
              </div>
              <div className="text-sm font-extrabold text-yellow-400 whitespace-nowrap">
                Ориентировочно: <Money value={buySum} />
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
