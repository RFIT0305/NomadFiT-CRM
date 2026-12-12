// Панель руководителя NomadFiT: P&L, ARPU/LTV, доход Sonka SK-X60,
// журнал расходов, платёжный календарь и аудит.
import React, { useEffect, useState } from 'react';
import { ScanLine, Plus, Landmark, XCircle, CheckCircle2 } from 'lucide-react';
import {
  directorStats,
  listScans,
  listExpenses,
  createExpense,
  listContracts,
  listAudit,
  listMembers,
  EXPENSE_CATEGORIES,
} from '../lib/api';
import { subscribe } from '../lib/mockdb';
import { Card, Stat, StatusBadge, Field, inputCls, Money, Empty } from '../components/ui.jsx';

const METHODS = ['Наличные', 'Карта', 'Перевод'];

const fmtDate = (iso) => (iso ? String(iso).split('-').reverse().join('.') : '—');

const fmtMoney = (v) => `${Number(v || 0).toLocaleString('ru-RU')} ₸`;

const startOfToday = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

const daysUntil = (date) => Math.round((date.getTime() - startOfToday().getTime()) / 86400000);

const nextDayOfMonth = (day) => {
  const d = new Date();
  const candidate = new Date(d.getFullYear(), d.getMonth(), day);
  if (candidate < startOfToday()) candidate.setMonth(candidate.getMonth() + 1);
  return candidate;
};

export default function DirectorPanel({ user }) {
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const [msg, setMsg] = useState(null);
  const [form, setForm] = useState({ category: EXPENSE_CATEGORIES[0], title: '', amount: '', method: METHODS[0] });

  const actor = user?.name || 'Владелец';
  const s = directorStats();
  const scans = listScans();
  const members = listMembers();
  const expenses = listExpenses();
  const contracts = listContracts();
  const audit = listAudit();
  const memberName = (id) => members.find((m) => m.id === id)?.name || id;

  const maxCat = Math.max(1, ...s.byCategory.map((c) => c.total));

  const onCreateExpense = (e) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.title.trim() || !amount || amount <= 0) {
      setMsg({ kind: 'bad', text: 'Укажите название и сумму расхода' });
      return;
    }
    const res = createExpense({
      category: form.category,
      title: form.title.trim(),
      amount,
      method: form.method,
    }, actor);
    if (res?.ok === false) {
      setMsg({ kind: 'bad', text: res.reason || 'Не удалось создать расход' });
      return;
    }
    setForm((f) => ({ ...f, title: '', amount: '' }));
    setMsg({ kind: 'ok', text: `Расход «${form.title.trim()}» на ${fmtMoney(amount)} проведён` });
  };

  // Платёжный календарь: договоры + абстрактные регулярные платежи
  const lastAmountOf = (cat) => {
    const list = expenses.filter((e) => e.category === cat).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return list[0]?.amount || 0;
  };

  const payments = [
    ...contracts.map((c) => {
      const date = new Date(`${String(c.paidUntil).slice(0, 10)}T00:00:00`);
      const amount = c.type === 'rent' ? Number(c.rate) : Math.round((Number(c.incomeForecast) * Number(c.rate)) / 100);
      return {
        key: `c-${c.id}`,
        label: `Тренер: ${c.trainerName}`,
        hint: c.type === 'rent' ? 'Договор · аренда зала' : `Договор · ${c.rate}% от выручки`,
        date,
        dateLabel: fmtDate(c.paidUntil),
        amount,
        days: daysUntil(date),
      };
    }),
    ...[
      { label: 'Аренда помещения', day: 1, cat: 'Аренда' },
      { label: 'Зарплата персонала', day: 10, cat: 'Зарплата' },
      { label: 'Коммунальные платежи', day: 15, cat: 'Коммунальные' },
    ].map((p) => {
      const date = nextDayOfMonth(p.day);
      return {
        key: `r-${p.cat}`,
        label: p.label,
        hint: `Регулярный · ${p.day}-е число`,
        date,
        dateLabel: `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`,
        amount: lastAmountOf(p.cat),
        days: daysUntil(date),
      };
    }),
  ].sort((a, b) => a.days - b.days);

  return (
    <div className="space-y-4">
      <header>
        <h2 className="section-title">Панель руководителя</h2>
        <p className="text-xs text-zinc-400 mt-0.5">Финансы, обязательства и аудит чувствительных операций</p>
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

      {/* Верх: ключевые показатели */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <Stat value={fmtMoney(s.revenue)} label="Выручка" hint="абонементы + бар + замеры" tone="accent" />
        <Stat value={fmtMoney(s.expensesTotal)} label="Расходы" hint="все статьи" tone="bad" />
        <Stat
          value={fmtMoney(s.profit)}
          label="Прибыль"
          hint={s.profit >= 0 ? 'положительная динамика' : 'убыточный период'}
          tone={s.profit >= 0 ? 'ok' : 'bad'}
        />
        <Stat value={`${s.margin}%`} label="Рентабельность" hint="маржа по прибыли" tone="info" />
        <Stat value={fmtMoney(s.arpu)} label="ARPU" hint={`на ${s.activeMembers} активных клиентов`} tone="violet" />
        <Stat value={fmtMoney(s.ltv)} label="LTV" hint="расчёт на 8 месяцев жизни" tone="accent" />
      </div>

      {/* Доход Sonka SK-X60 — отдельная строка, личный актив владельца */}
      <Card
        title="Доход Sonka SK-X60"
        sub="Личный актив владельца, учитывается отдельно"
        accent
      >
        <div className="grid gap-3 lg:grid-cols-[240px_1fr]">
          <div>
            <Stat value={fmtMoney(s.scansRevenue)} label="Выручка с замеров" hint={`${scans.length} замеров`} tone="violet" />
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 mb-2">
              <ScanLine size={13} className="text-purple-400" /> Последние замеры
            </div>
            {scans.length === 0 ? (
              <Empty text="Замеров пока нет" />
            ) : (
              <div className="space-y-1.5">
                {scans.slice(0, 5).map((sc) => (
                  <div key={sc.id} className="flex items-center gap-3 text-xs">
                    <span className="tabular-nums text-zinc-400 w-20 shrink-0">{fmtDate(sc.date)}</span>
                    <span className="flex-1 truncate text-zinc-200">{memberName(sc.memberId)}</span>
                    <StatusBadge kind={sc.score >= 75 ? 'ok' : sc.score >= 65 ? 'nc' : 'muted'}>score {sc.score}</StatusBadge>
                    <span className="tabular-nums font-bold text-purple-400 w-20 text-right">
                      <Money value={sc.revenue} />
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* P&L по статьям */}
      <Card title="P&L по статьям расходов" sub="Доли категорий в общих расходах">
        <div className="space-y-3">
          {s.byCategory.map((c) => {
            const share = maxCat ? Math.round((c.total / maxCat) * 100) : 0;
            return (
              <div key={c.cat}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-zinc-200">{c.cat}</span>
                  <span className="font-bold tabular-nums">
                    <Money value={c.total} />
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-800 mt-1.5 overflow-hidden">
                  <div className="h-full rounded-full bg-yellow-400/80" style={{ width: `${share}%` }} />
                </div>
              </div>
            );
          })}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-zinc-800">
            <span className="text-sm font-extrabold">Итого расходы</span>
            <span className="text-sm font-extrabold text-red-400 tabular-nums">
              <Money value={s.expensesTotal} />
            </span>
          </div>
        </div>
      </Card>

      {/* Журнал расходов */}
      <Card title="Журнал расходов" sub="Создание расхода и последние операции">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[170px_1fr_150px_150px_auto] lg:items-end" onSubmit={onCreateExpense}>
          <Field label="Статья">
            <select
              className={inputCls}
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Название">
            <input
              className={inputCls}
              placeholder="Например: закупка химии"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            />
          </Field>
          <Field label="Сумма, ₸">
            <input
              type="number"
              min="1"
              className={inputCls}
              placeholder="0"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </Field>
          <Field label="Метод">
            <select
              className={inputCls}
              value={form.method}
              onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </Field>
          <button type="submit" className="btn btn-primary">
            <Plus size={16} /> Добавить
          </button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] text-zinc-500 border-b border-zinc-800">
                <th className="py-2 pr-3 font-semibold">Дата</th>
                <th className="py-2 pr-3 font-semibold">Статья</th>
                <th className="py-2 pr-3 font-semibold">Название</th>
                <th className="py-2 pr-3 font-semibold text-right">Сумма</th>
              </tr>
            </thead>
            <tbody>
              {expenses.slice(0, 10).map((e) => (
                <tr key={e.id} className="border-b border-zinc-800/60">
                  <td className="py-2 pr-3 tabular-nums text-zinc-400 whitespace-nowrap">{fmtDate(e.date)}</td>
                  <td className="py-2 pr-3">
                    <StatusBadge kind="muted">{e.category}</StatusBadge>
                  </td>
                  <td className="py-2 pr-3 text-zinc-200">{e.title}</td>
                  <td className="py-2 pr-3 text-right font-bold tabular-nums">
                    <Money value={e.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {expenses.length === 0 && <Empty text="Расходов пока нет" />}
        </div>
      </Card>

      {/* Платёжный календарь */}
      <Card title="Платёжный календарь" sub="Ближайшие обязательства">
        {payments.length === 0 ? (
          <Empty text="Платежей не запланировано" />
        ) : (
          <div className="space-y-2">
            {payments.map((p) => {
              const soon = p.days <= 7;
              return (
                <div
                  key={p.key}
                  className={`flex items-center gap-3 rounded-xl border bg-zinc-950/40 px-3 py-2.5 ${
                    soon ? 'border-red-400/50' : 'border-zinc-800'
                  }`}
                >
                  <Landmark size={15} className={soon ? 'text-red-400 shrink-0' : 'text-zinc-500 shrink-0'} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold truncate">{p.label}</div>
                    <div className="text-[11px] text-zinc-400">{p.hint}</div>
                  </div>
                  <div className={`text-xs tabular-nums shrink-0 ${soon ? 'text-red-400 font-bold' : 'text-zinc-400'}`}>
                    {p.dateLabel}
                  </div>
                  <div className="text-sm font-bold tabular-nums w-28 text-right shrink-0">
                    <Money value={p.amount} />
                  </div>
                  <StatusBadge kind={p.days < 0 ? 'debt' : soon ? 'debt' : 'muted'}>
                    {p.days < 0 ? 'просрочено' : p.days === 0 ? 'сегодня' : `через ${p.days} дн.`}
                  </StatusBadge>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Аудит */}
      <Card title="Аудит чувствительных операций" sub="Последние 15 записей">
        {audit.length === 0 ? (
          <Empty text="Записей аудита нет" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-zinc-500 border-b border-zinc-800">
                  <th className="py-2 pr-3 font-semibold">Дата</th>
                  <th className="py-2 pr-3 font-semibold">Операция</th>
                  <th className="py-2 pr-3 font-semibold">Кто</th>
                  <th className="py-2 pr-3 font-semibold">Кому</th>
                  <th className="py-2 pr-3 font-semibold">Детали</th>
                </tr>
              </thead>
              <tbody>
                {audit.slice(0, 15).map((a) => (
                  <tr key={a.id} className="border-b border-zinc-800/60">
                    <td className="py-2 pr-3 tabular-nums text-zinc-400 whitespace-nowrap">{fmtDate(a.date)}</td>
                    <td className="py-2 pr-3">
                      <span className="badge bg-yellow-400/10 text-yellow-400 border-yellow-400/30">{a.op}</span>
                    </td>
                    <td className="py-2 pr-3 text-zinc-200 whitespace-nowrap">{a.actor}</td>
                    <td className="py-2 pr-3 text-zinc-300 whitespace-nowrap">{a.target}</td>
                    <td className="py-2 pr-3 text-zinc-400">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
