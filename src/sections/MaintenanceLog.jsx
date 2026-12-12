// Журнал поломок и хоззадач NomadFiT: заявки, чек-лист закупок,
// связка с расходами категории «Хозяйство».
import React, { useEffect, useState } from 'react';
import {
  Wrench,
  Plus,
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
import { subscribe } from '../lib/mockdb';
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

export default function MaintenanceLog({ user }) {
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const [fStatus, setFStatus] = useState('all');
  const [fPriority, setFPriority] = useState('all');
  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({ title: '', place: PLACES[0], priority: 'mid' });

  const actor = user?.name || 'Администратор';
  const tickets = listTickets();

  const filtered = tickets.filter(
    (t) => (fStatus === 'all' || t.status === fStatus) && (fPriority === 'all' || t.priority === fPriority)
  );

  const houseExpenses = listExpenses().filter((e) => e.category === 'Хозяйство').slice(0, 5);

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

  const setStatus = (ticket, status) => {
    const res = patchTicket(ticket.id, { status });
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось изменить статус' });
      return;
    }
    setMsg({ kind: 'ok', text: `Заявка «${ticket.title}»: статус — ${STATUS_META[status].label}` });
  };

  const toggleBought = (ticket, idx) => {
    const purchases = ticket.purchases.map((p, i) => (i === idx ? { ...p, bought: !p.bought } : p));
    const res = patchTicket(ticket.id, { purchases });
    if (res?.ok === false) setMsg({ kind: 'bad', text: res.reason || 'Не удалось обновить закупку' });
  };

  const toExpense = (ticket) => {
    const bought = ticket.purchases.filter((p) => p.bought);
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

      <Card title="Новая заявка">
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
      </div>

      <Card title="Заявки" sub={`Показано: ${filtered.length} из ${tickets.length}`}>
        {filtered.length === 0 ? (
          <Empty text="Заявок по фильтру нет" />
        ) : (
          <div className="space-y-3">
            {filtered.map((t) => {
              const st = STATUS_META[t.status] || STATUS_META.open;
              const pr = PRIORITY_META[t.priority] || PRIORITY_META.low;
              const boughtList = (t.purchases || []).filter((p) => p.bought);
              const boughtSum = boughtList.reduce((s, p) => s + lineSum(p), 0);
              const toBuyList = (t.purchases || []).filter((p) => !p.bought);
              const toBuySum = toBuyList.reduce((s, p) => s + lineSum(p), 0);
              return (
                <div key={t.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-sm font-bold">{t.title}</div>
                      <div className="flex items-center gap-3 text-[11px] text-zinc-400 mt-1 flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={11} /> {t.place}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays size={11} /> {fmtDate(t.createdAt)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User size={11} /> {t.createdBy}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`badge ${pr.cls}`}>{pr.label}</span>
                      <StatusBadge kind={st.kind}>{st.label}</StatusBadge>
                    </div>
                  </div>

                  {(t.purchases || []).length > 0 && (
                    <div className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 mb-2">
                        <ShoppingCart size={13} className="text-yellow-400" /> Что нужно купить
                      </div>
                      <div className="space-y-1.5">
                        {t.purchases.map((p, idx) => (
                          <label key={`${t.id}-${idx}`} className="flex items-center gap-3 text-sm cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!!p.bought}
                              onChange={() => toggleBought(t, idx)}
                              className="size-4 accent-yellow-400"
                            />
                            <span className={`flex-1 truncate ${p.bought ? 'line-through text-zinc-500' : 'text-zinc-200'}`}>
                              {p.name} · {p.qty} шт
                            </span>
                            <span className="tabular-nums text-zinc-400 text-xs">
                              ~<Money value={lineSum(p)} />
                            </span>
                          </label>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-3 mt-2 pt-2 border-t border-zinc-800 text-xs">
                        <span className="text-zinc-400">
                          К закупке: <b className="text-zinc-200">{toBuyList.length}</b> поз. на ~
                          <b className="text-zinc-200"> <Money value={toBuySum} /></b>
                        </span>
                        <span className="text-zinc-400">
                          Куплено: <b className="text-emerald-400">{boughtList.length}</b> поз. на{' '}
                          <b className="text-emerald-400"><Money value={boughtSum} /></b>
                        </span>
                      </div>
                    </div>
                  )}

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
                      <span className="text-[11px] text-zinc-500 ml-auto">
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
          <Empty text="Расходов категории «Хозяйство» пока нет" />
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
                <div className="text-sm font-bold tabular-nums">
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
