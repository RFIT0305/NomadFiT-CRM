// ==================== Панель «Персонал» (Владелец / Разработчик) ====================
// Единственное место создания аккаунтов сотрудников: самостоятельная регистрация
// после появления Владельца закрыта (см. lib/auth.js). Разработчик здесь же видит
// служебную диагностику, но не появляется в списках персонала клуба.
import React, { useState } from 'react';
import { UserPlus, ShieldOff, ShieldCheck, RotateCcw, Activity } from 'lucide-react';
import { listStaffAccounts, createStaffAccount, patchStaffAccount, isStaffManager } from '../lib/auth';
import { getDb, subscribe, resetDb, updateDb, uid, todayISO } from '../lib/mockdb';
import { ROLES } from '../lib/rbac';
import { Card, ListRow, StatusBadge, Empty, Field, inputCls } from '../components/ui';

const ROLE_OPTIONS = [
  ['admin', 'Администратор ресепшена'],
  ['trainer', 'Тренер клуба'],
  ['tech', 'Техперсонал / Клининг'],
];

export default function StaffPanel({ user }) {
  const [, setTick] = useState(0);
  React.useEffect(() => subscribe(() => setTick((t) => t + 1)), []);
  const [form, setForm] = useState({ name: '', login: '', password: '', role: 'admin', phone: '' });
  const [msg, setMsg] = useState(null); // {ok, text}

  if (!isStaffManager(user)) {
    return <Card title="Персонал"><Empty text="Раздел доступен только Владельцу и Разработчику" /></Card>;
  }

  const staff = listStaffAccounts();
  const isDev = user.role === 'developer';

  const create = async (e) => {
    e.preventDefault();
    const res = await createStaffAccount(form, user.name);
    if (res.ok === false) { setMsg({ ok: false, text: res.reason }); return; }
    setMsg({ ok: true, text: `Аккаунт ${form.login} создан` });
    setForm({ name: '', login: '', password: '', role: 'admin', phone: '' });
  };

  const changeRole = (id, role) => patchStaffAccount(id, { role }, user.name);
  const toggleBlock = (u) => patchStaffAccount(u.id, { status: u.status === 'blocked' ? 'active' : 'blocked' }, user.name);

  const db = getDb();
  const counts = [
    ['Клиенты', db.members.length], ['Сотрудники', listStaffAccounts().length], ['Сторис', db.stories.length],
    ['Заказы бара', db.barOrders.length], ['Склад', db.inventory.length], ['Поломки', db.tickets.length],
    ['Расходы', db.expenses.length], ['Замеры Sonka', db.scans.length], ['Z-отчёты', db.zreports.length],
    ['Монеты (записей)', db.coinLedger.length],
  ];

  return (
    <div className="space-y-4">
      <Card title="Управление персоналом" sub="Аккаунты сотрудников создаёт только Владелец (и Разработчик). Самостоятельная регистрация закрыта.">
        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Field label="Имя"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
          <Field label="Логин"><input className={inputCls} value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} required /></Field>
          <Field label="Пароль (от 6 символов)"><input className={inputCls} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></Field>
          <Field label="Роль">
            <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2 flex items-center gap-2">
            <button type="submit" className="btn btn-primary"><UserPlus className="w-4 h-4" /> Создать аккаунт</button>
            {msg && <span className={`text-xs ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</span>}
          </div>
        </form>
      </Card>

      <Card title={`Сотрудники (${staff.length})`}>
        {staff.length === 0 ? (
          <Empty text="Сотрудников пока нет — создайте первый аккаунт выше" />
        ) : (
          <div className="space-y-2">
            {staff.map((u) => (
              <ListRow
                key={u.id}
                left={<div className="w-9 h-9 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-extrabold">{String(u.name || '?').slice(0, 2).toUpperCase()}</div>}
                title={u.name}
                sub={`${u.login} · в системе с ${u.createdAt}`}
                right={(
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <select
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200"
                      value={u.role}
                      onChange={(e) => changeRole(u.id, e.target.value)}
                    >
                      {[['owner', 'Владелец'], ...ROLE_OPTIONS].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    {u.status === 'blocked'
                      ? <StatusBadge kind="debt">Заблокирован</StatusBadge>
                      : <StatusBadge kind="ok">Активен</StatusBadge>}
                    <button
                      type="button"
                      onClick={() => toggleBlock(u)}
                      className={`btn btn-sm ${u.status === 'blocked' ? 'btn-secondary' : 'btn-danger'}`}
                      title={u.status === 'blocked' ? 'Разблокировать' : 'Заблокировать'}
                    >
                      {u.status === 'blocked' ? <ShieldCheck className="w-4 h-4" /> : <ShieldOff className="w-4 h-4" />}
                    </button>
                  </div>
                )}
              />
            ))}
          </div>
        )}
      </Card>

      {isDev && (
        <Card title="Служебная диагностика" sub="Видно только Разработчику" accent>
          <div className="flex items-center gap-2 text-xs text-purple-300 mb-3">
            <Activity className="w-4 h-4" /> Локальный режим (Supabase не подключён) · данные в localStorage
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {counts.map(([label, n]) => (
              <div key={label} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                <div className="text-lg font-extrabold tabular-nums">{n}</div>
                <div className="text-[10px] text-zinc-400">{label}</div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Полностью очистить локальные данные CRM? Действие необратимо.')) {
                resetDb();
                updateDb((d) => {
                  d.auditLog.unshift({ id: uid('a'), op: 'system.reset', actor: 'Разработчик', target: 'local_db', date: todayISO(), details: 'Очистка локальных данных' });
                  return d;
                });
                setMsg({ ok: true, text: 'Локальные данные очищены' });
              }
            }}
            className="btn btn-danger mt-3"
          >
            <RotateCcw className="w-4 h-4" /> Очистить локальные данные
          </button>
        </Card>
      )}
    </div>
  );
}
