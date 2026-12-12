// Журнал поломок и хоззадач NomadFiT: заявки, чек-лист закупок,
// связка с расходами категории «Хозяйство».
import React, { useEffect, useState } from 'react';
import {
  Wrench,
  Plus,
  Trash2,
  Pencil,
  Search,
  Save,
  X,
  ShoppingCart,
  Receipt,
  PlayCircle,
  CheckCircle2,
  XCircle,
  CalendarDays,
  MapPin,
  User,
} from 'lucide-react';
import { listTickets, createTicket, patchTicket, createExpense, listExpenses } from '../lib/api';
import { updateDb, subscribe } from '../lib/mockdb';
import { Card, StatusBadge, Field, inputCls, Money, Empty } from '../components/ui.jsx';

const PLACES = ['Зал силовой', 'Зал кардио', 'Душевые', 'Ресепшен', 'Бар', 'Подсобка', 'Весь клуб'];

const STATUS_META = {
  open: { label: 'Открыта', kind: 'freeze' },
  in_progress: { label: 'В работе', kind: 'nc' },
  done: { label: 'Готово', kind: 'ok' },
};

const PRIORITY_META = {
  high: { label: 'Высокий', cls: 'text-red-400 border-red-500/30 bg-red-500/10' },
  mid: { label: 'Средний', cls: 'text-yellow-400 border-yellow-400/30 bg-yellow-400/10' },
  low: { label: 'Низкий', cls: 'text-zinc-400 border-zinc-700 bg-zinc-800/60' },
};

const fmtDate = (iso) => (iso ? String(iso).split('-').reverse().join('.') : '—');

const lineSum = (p) => Number(p.qty || 1) * Number(p.approxPrice || 0);

const emptyPurchaseForm = () => ({ name: '', qty: '1', approxPrice: '' });

export default function MaintenanceLog({ user }) {
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const [fStatus, setFStatus] = useState('all');
  const [fPriority, setFPriority] = useState('all');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({ title: '', place: PLACES[0], priority: 'mid' });

  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState({ title: '', priority: 'mid' });
  const [purchaseFor, setPurchaseFor] = useState(null); // id заявки с открытой формой закупки
  const [purchaseForm, setPurchaseForm] = useState(emptyPurchaseForm());

  const actor = user?.name || 'Администратор';
  const tickets = listTickets();

  const q = search.trim().toLowerCase();
  const filtered = tickets.filter(
    (t) =>
      (fStatus === 'all' || t.status === fStatus) &&
      (fPriority === 'all' || t.priority === fPriority) &&
      (!q ||
        String(t.title).toLowerCase().includes(q) ||
        String(t.place).toLowerCase().includes(q) ||
        String(t.createdBy || '').toLowerCase().includes(q))
  );

  const houseExpenses = listExpenses().filter((e) => e.category === 'Хозяйство').slice(0, 5);

  const resetFilters = () => {
    setFStatus('all');
    setFPriority('all');
    setSearch('');
  };

  const onCreate = (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setMsg({ kind: 'bad', text: 'Укажите заголовок заявки' });
      return;
    }
    const res = createTicket({
      title: form.title.trim(),
      place: form.place,
      priority: form.priority,
      createdBy: actor,
    });
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось создать заявку' });
      return;
    }
    setForm({ title: '', place: PLACES[0], priority: 'mid' });
    setMsg({ kind: 'ok', text: 'Заявка создана' });
  };

  const startEdit = (t) => {
    setEditId(t.id);
    setEditForm({ title: t.title, priority: t.priority || 'mid' });
  };

  const onSaveEdit = (t) => {
    const title = editForm.title.trim();
    if (!title) {
      setMsg({ kind: 'bad', text: 'Заголовок не может быть пустым' });
      return;
    }
    const res = patchTicket(t.id, { title, priority: editForm.priority });
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось сохранить заявку' });
      return;
    }
    setEditId(null);
    setMsg({ kind: 'ok', text: `Заявка «${title}» обновлена` });
  };

  const onDelete = (t) => {
    if (!window.confirm(`Удалить заявку «${t.title}»? Действие необратимо.`)) return;
    updateDb((db) => {
      db.tickets = db.tickets.filter((x) => x.id !== t.id);
      return db;
    });
    setMsg({ kind: 'ok', text: 'Заявка удалена' });
  };

  const setStatus = (ticket, status) => {
    const res = patchTicket(ticket.id, { status });
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось изменить статус' });
      return;
    }
    setMsg({ kind: 'ok', text: `Заявка «${ticket.title}»: статус — ${STATUS_META[status].label}` });
  };

  const toggleBought = (ticket, idx) => {
    const purchases = (ticket.purchases || []).map((p, i) => (i === idx ? { ...p, bought: !p.bought } : p));
    const res = patchTicket(ticket.id, { purchases });
    if (res?.ok === false) setMsg({ kind: 'bad', text: res.reason || 'Не удалось обновить закупку' });
  };

  const onAddPurchase = (t) => {
    const name = purchaseForm.name.trim();
    const qty = Number(purchaseForm.qty);
    const approxPrice = Number(purchaseForm.approxPrice) || 0;
    if (!name) {
      setMsg({ kind: 'bad', text: 'Укажите название позиции закупки' });
      return;
    }
    if (!qty || qty <= 0) {
      setMsg({ kind: 'bad', text: 'Количество должно быть больше нуля' });
      return;
    }
    const purchases = [...(t.purchases || []), { name, qty, approxPrice, bought: false }];
    const res = patchTicket(t.id, { purchases });
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось добавить позицию' });
      return;
    }
    setPurchaseForm(emptyPurchaseForm());
    setMsg({ kind: 'ok', text: `Позиция «${name}» добавлена в закупку` });
  };

  const onRemovePurchase = (t, idx) => {
    const purchases = (t.purchases || []).filter((_, i) => i !== idx);
    const res = patchTicket(t.id, { purchases });
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось удалить позицию' });
      return;
    }
    setMsg({ kind: 'ok', text: 'Позиция закупки удалена' });
  };

  const toExpense = (ticket) => {
    const bought = (ticket.purchases || []).filter((p) => p.bought);
    const amount = bought.reduce((s, p) => s + lineSum(p), 0);
    if (!bought.length || amount <= 0) {
      setMsg({ kind: 'bad', text: 'Нет купленных позиций для проведения в расходы' });
      return;
    }
    const res = createExpense({
      category: 'Хозяйство',
      title: `Закупка по заявке «${ticket.title}»`,
      amount,
      method: 'Наличные',
      linkedTicket: ticket.id,
    }, actor);
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось провести расход' });
      return;
    }
    patchTicket(ticket.id, { status: 'done', cost: amount });
    setMsg({ kind: 'ok', text: `Расход проведён: ${amount.toLocaleString('ru-RU')} ₸ · заявка закрыта` });
  };

  return (
    <div className="space-y-4">
      <header>
        <h2 className="section-title">Поломки и хоззадачи</h2>
        <p className="text-xs text-zinc-400 mt-0.5">Заявки, закупки и проведение в расходы</p>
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

      <Card title="Новая заявка" sub="Работает и на пустой базе — создайте первую заявку">
        <form className="grid gap-3 sm:grid-cols-[1fr_180px_150px_auto] sm:items-end" onSubmit={onCreate}>
          <Field label="Заголовок">
            <input
              className={inputCls}
              placeholder="Например: не крутится вентилятор"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </Field>
          <Field label="Место">
            <select
              className={inputCls}
              value={form.place}
              onChange={(e) => setForm((f) => ({ ...f, place: e.target.value }))}
            >
              {PLACES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </Field>
          <Field label="Приоритет">
            <select
              className={inputCls}
              value={form.priority}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
            >
              <option value="high">Высокий</option>
              <option value="mid">Средний</option>
              <option value="low">Низкий</option>
            </select>
          </Field>
          <button type="submit" className="btn btn-primary">
            <Plus size={16} /> Создать
          </button>
        </form>
      </Card>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
          <input
            className={`${inputCls} pl-9`}
            placeholder="Поиск по заявке, месту, автору…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {[
          { id: 'all', label: 'Все статусы' },
          { id: 'open', label: 'Открыта' },
          { id: 'in_progress', label: 'В работе' },
          { id: 'done', label: 'Готово' },
        ].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setFStatus(s.id)}
            className={`chip ${fStatus === s.id ? 'chip-active' : ''}`}
          >
            {s.label}
          </button>
        ))}
        <span className="w-px h-5 bg-zinc-800 mx-1" />
        {[
          { id: 'all', label: 'Любой приоритет' },
          { id: 'high', label: 'Высокий' },
          { id: 'mid', label: 'Средний' },
          { id: 'low', label: 'Низкий' },
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setFPriority(p.id)}
            className={`chip ${fPriority === p.id ? 'chip-active' : ''}`}
          >
            {p.label}
          </button>
        ))}
        {(search || fStatus !== 'all' || fPriority !== 'all') && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
            <X size={14} /> Сбросить
          </button>
        )}
      </div>

      <Card title="Заявки" sub={`Показано: ${filtered.length} из ${tickets.length}`}>
        {tickets.length === 0 ? (
          <Empty text="Заявок пока нет — создайте первую в форме выше">
            <span className="text-xs text-zinc-400">Пустая база — это нормально: журнал наполняется вашими заявками</span>
          </Empty>
        ) : filtered.length === 0 ? (
          <Empty text="Заявок по фильтру нет">
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              Сбросить фильтры
            </button>
          </Empty>
        ) : (
          <div className="space-y-3">
            {filtered.map((t) => {
              const st = STATUS_META[t.status] || STATUS_META.open;
              const pr = PRIORITY_META[t.priority] || PRIORITY_META.low;
              const purchases = t.purchases || [];
              const boughtList = purchases.filter((p) => p.bought);
              const boughtSum = boughtList.reduce((s, p) => s + lineSum(p), 0);
              const toBuyList = purchases.filter((p) => !p.bought);
              const toBuySum = toBuyList.reduce((s, p) => s + lineSum(p), 0);
              const editing = editId === t.id;
              return (
                <div key={t.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 sm:p-4">
                  {editing ? (
                    <div className="grid gap-2 sm:grid-cols-[1fr_160px_auto] sm:items-end">
                      <Field label="Заголовок">
                        <input
                          className={inputCls}
                          value={editForm.title}
                          onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                        />
                      </Field>
                      <Field label="Приоритет">
                        <select
                          className={inputCls}
                          value={editForm.priority}
                          onChange={(e) => setEditForm((f) => ({ ...f, priority: e.target.value }))}
                        >
                          <option value="high">Высокий</option>
                          <option value="mid">Средний</option>
                          <option value="low">Низкий</option>
                        </select>
                      </Field>
                      <div className="flex items-center gap-2">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => onSaveEdit(t)}>
                          <Save size={14} /> Сохранить
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditId(null)}>
                          Отмена
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold truncate max-w-full">{t.title}</div>
                        <div className="flex items-center gap-3 text-[11px] text-zinc-400 mt-1 flex-wrap">
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <MapPin size={11} className="shrink-0" /> {t.place}
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <CalendarDays size={11} className="shrink-0" /> {fmtDate(t.createdAt)}
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <User size={11} className="shrink-0" /> {t.createdBy}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <span className={`badge whitespace-nowrap ${pr.cls}`}>{pr.label}</span>
                        <StatusBadge kind={st.kind}>{st.label}</StatusBadge>
                        <button type="button" className="btn btn-secondary btn-sm btn-icon" title="Изменить заявку" onClick={() => startEdit(t)}>
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="btn btn-danger btn-sm btn-icon" title="Удалить заявку" onClick={() => onDelete(t)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                        <ShoppingCart size={13} className="text-yellow-400 shrink-0" /> Что нужно купить
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setPurchaseFor(purchaseFor === t.id ? null : t.id);
                          setPurchaseForm(emptyPurchaseForm());
                        }}
                      >
                        {purchaseFor === t.id ? (
                          <>
                            <X size={14} /> Закрыть
                          </>
                        ) : (
                          <>
                            <Plus size={14} /> Позиция закупки
                          </>
                        )}
                      </button>
                    </div>

                    {purchases.length > 0 && (
                      <div className="space-y-1.5">
                        {purchases.map((p, idx) => (
                          <div key={`${t.id}-${idx}`} className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={!!p.bought}
                              onChange={() => toggleBought(t, idx)}
                              className="size-4 accent-yellow-400 shrink-0"
                            />
                            <span className={`flex-1 truncate ${p.bought ? 'line-through text-zinc-500' : 'text-zinc-200'}`}>
                              {p.name} · {p.qty} шт
                            </span>
                            <span className="tabular-nums text-zinc-400 text-xs whitespace-nowrap">
                              ~<Money value={lineSum(p)} />
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm btn-icon"
                              title="Убрать позицию"
                              onClick={() => onRemovePurchase(t, idx)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {purchaseFor === t.id && (
                      <form
                        className="grid gap-2 sm:grid-cols-[1fr_90px_110px_auto] sm:items-end mt-2 pt-2 border-t border-zinc-800"
                        onSubmit={(e) => {
                          e.preventDefault();
                          onAddPurchase(t);
                        }}
                      >
                        <Field label="Что купить">
                          <input
                            className={inputCls}
                            placeholder="Например: лампа LED"
                            value={purchaseForm.name}
                            onChange={(e) => setPurchaseForm((f) => ({ ...f, name: e.target.value }))}
                          />
                        </Field>
                        <Field label="Кол-во">
                          <input
                            type="number"
                            min="1"
                            className={inputCls}
                            value={purchaseForm.qty}
                            onChange={(e) => setPurchaseForm((f) => ({ ...f, qty: e.target.value }))}
                          />
                        </Field>
                        <Field label="Цена, ₸">
                          <input
                            type="number"
                            min="0"
                            className={inputCls}
                            placeholder="0"
                            value={purchaseForm.approxPrice}
                            onChange={(e) => setPurchaseForm((f) => ({ ...f, approxPrice: e.target.value }))}
                          />
                        </Field>
                        <button type="submit" className="btn btn-primary btn-sm">
                          <Plus size={14} /> Добавить
                        </button>
                      </form>
                    )}

                    {purchases.length === 0 && purchaseFor !== t.id && (
                      <div className="text-[11px] text-zinc-400">
                        Позиций нет — добавьте, если по заявке нужна закупка
                      </div>
                    )}

                    {purchases.length > 0 && (
                      <div className="flex items-center justify-between gap-3 mt-2 pt-2 border-t border-zinc-800 text-xs flex-wrap">
                        <span className="text-zinc-400">
                          К закупке: <b className="text-zinc-200">{toBuyList.length}</b> поз. на{' '}
                          <b className="text-zinc-200"><Money value={toBuySum} /></b>
                        </span>
                        <span className="text-zinc-400">
                          Куплено: <b className="text-emerald-400">{boughtList.length}</b> поз. на{' '}
                          <b className="text-emerald-400"><Money value={boughtSum} /></b>
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    {t.status !== 'in_progress' && t.status !== 'done' && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStatus(t, 'in_progress')}>
                        <PlayCircle size={14} /> В работу
                      </button>
                    )}
                    {t.status !== 'done' && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setStatus(t, 'done')}>
                        <CheckCircle2 size={14} /> Готово
                      </button>
                    )}
                    {boughtList.length > 0 && t.status !== 'done' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => toExpense(t)}>
                        <Receipt size={14} /> Провести в расходы
                      </button>
                    )}
                    {t.cost > 0 && (
                      <span className="text-[11px] text-zinc-400 ml-auto whitespace-nowrap">
                        Проведено: <Money value={t.cost} />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="Последние расходы: Хозяйство" sub="Связка заявок с журналом расходов">
        {houseExpenses.length === 0 ? (
          <Empty text="Расходов категории «Хозяйство» пока нет">
            <span className="text-xs text-zinc-400">Появятся после проведения закупок по заявкам</span>
          </Empty>
        ) : (
          <div className="space-y-2">
            {houseExpenses.map((e) => (
              <div
                key={e.id}
                className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5"
              >
                <Wrench size={14} className="text-yellow-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate">{e.title}</div>
                  <div className="text-[11px] text-zinc-400">
                    {fmtDate(e.date)} · {e.method}
                  </div>
                </div>
                <div className="text-sm font-bold tabular-nums whitespace-nowrap">
                  <Money value={e.amount} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
