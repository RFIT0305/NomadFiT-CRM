// ==================== Экран входа NomadFiT CRM v4.0 ====================
// Чистый старт: пока Владелец не зарегистрирован — только первичная регистрация
// Владельца (первый пользователь = owner). Далее — вход сотрудников и клиентов.
// Скрытый вход Разработчика: 5 тапов по логотипу (сверка только с хешем).
import React, { useState } from 'react';
import { ShieldCheck, User, KeyRound, Users } from 'lucide-react';
import { registerFirstOwner, loginStaff, loginClient, loginDeveloper, findOwner, DEV_LOGIN } from '../lib/auth';
import { inputCls } from './ui';

export default function AuthGate({ onAuthed, notify }) {
  const hasOwner = Boolean(findOwner());
  const [mode, setMode] = useState(hasOwner ? 'login' : 'first_owner'); // first_owner | login | client
  const [form, setForm] = useState({ name: '', login: '', password: '', phone: '', query: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [devOpen, setDevOpen] = useState(false);
  const [devForm, setDevForm] = useState({ login: '', password: '' });
  const [taps, setTaps] = useState(0);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const fail = (res) => {
    if (res && res.ok === false) { setErr(res.reason || 'Ошибка'); return true; }
    return false;
  };

  const submitFirstOwner = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const res = await registerFirstOwner(form);
    setBusy(false);
    if (!fail(res)) onAuthed();
  };

  const submitStaff = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const res = await loginStaff({ login: form.login, password: form.password });
    setBusy(false);
    if (!fail(res)) onAuthed();
  };

  const submitClient = (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const res = loginClient({ query: form.query });
    setBusy(false);
    if (!fail(res)) onAuthed();
  };

  const submitDev = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const res = await loginDeveloper(devForm);
    setBusy(false);
    if (!fail(res)) onAuthed();
  };

  const onLogoTap = () => {
    const n = taps + 1;
    setTaps(n);
    if (n >= 5) { setTaps(0); setDevOpen(true); setErr(''); }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-4">
        <button type="button" onClick={onLogoTap} className="w-full text-center space-y-1 select-none">
          <div className="text-2xl font-extrabold tracking-tight">
            NOMAD <span className="text-yellow-400">Fitness</span> CRM
          </div>
          <div className="text-[11px] text-zinc-500">Костанай · @nomad_fitness_kst · v4.0</div>
        </button>

        {!hasOwner && mode === 'first_owner' && (
          <form onSubmit={submitFirstOwner} className="rounded-2xl border border-yellow-400/40 bg-zinc-900 p-5 space-y-3">
            <h2 className="section-title flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-yellow-400" /> Первичная регистрация Владельца</h2>
            <p className="text-xs text-zinc-400">
              База пуста — первый зарегистрированный пользователь становится Владельцем клуба.
              После этого самостоятельная регистрация сотрудников закроется.
            </p>
            <input className={inputCls} placeholder="Имя и фамилия" value={form.name} onChange={set('name')} required />
            <input className={inputCls} placeholder="Логин для входа" value={form.login} onChange={set('login')} required />
            <input className={inputCls} placeholder="Телефон (необязательно)" value={form.phone} onChange={set('phone')} />
            <input className={inputCls} type="password" placeholder="Пароль (от 6 символов)" value={form.password} onChange={set('password')} required />
            {err && <div className="text-xs text-red-400">{err}</div>}
            <button type="submit" disabled={busy} className="btn btn-primary w-full">
              {busy ? 'Создаём…' : 'Зарегистрироваться и войти'}
            </button>
          </form>
        )}

        {hasOwner && mode === 'login' && (
          <form onSubmit={submitStaff} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 space-y-3">
            <h2 className="section-title flex items-center gap-2"><KeyRound className="w-5 h-5 text-yellow-400" /> Вход для сотрудников</h2>
            <input className={inputCls} placeholder="Логин" value={form.login} onChange={set('login')} required />
            <input className={inputCls} type="password" placeholder="Пароль" value={form.password} onChange={set('password')} required />
            {err && <div className="text-xs text-red-400">{err}</div>}
            <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? 'Входим…' : 'Войти'}</button>
            <button type="button" onClick={() => { setMode('client'); setErr(''); }} className="btn btn-secondary w-full">
              <User className="w-4 h-4" /> Я клиент (Резидент)
            </button>
          </form>
        )}

        {hasOwner && mode === 'client' && (
          <form onSubmit={submitClient} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 space-y-3">
            <h2 className="section-title flex items-center gap-2"><Users className="w-5 h-5 text-yellow-400" /> Кабинет резидента</h2>
            <p className="text-xs text-zinc-400">Вход по телефону или номеру карты (NF-XXXX). Доступ только к вашему кабинету.</p>
            <input className={inputCls} placeholder="Телефон или номер карты" value={form.query} onChange={set('query')} required />
            {err && <div className="text-xs text-red-400">{err}</div>}
            <button type="submit" disabled={busy} className="btn btn-primary w-full">Войти в кабинет</button>
            <button type="button" onClick={() => { setMode('login'); setErr(''); }} className="btn btn-secondary w-full">Вход для сотрудников</button>
          </form>
        )}

        {/* Скрытый вход Разработчика: 5 тапов по логотипу сверху */}
        {devOpen && (
          <form onSubmit={submitDev} className="rounded-2xl border border-purple-500/40 bg-zinc-900 p-5 space-y-3">
            <h2 className="section-title text-purple-300">Служебный вход</h2>
            <input className={inputCls} placeholder="Логин" value={devForm.login} onChange={(e) => setDevForm((f) => ({ ...f, login: e.target.value }))} required />
            <input className={inputCls} type="password" placeholder="Пароль" value={devForm.password} onChange={(e) => setDevForm((f) => ({ ...f, password: e.target.value }))} required />
            {err && <div className="text-xs text-red-400">{err}</div>}
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="btn btn-primary flex-1">Войти</button>
              <button type="button" onClick={() => setDevOpen(false)} className="btn btn-secondary">Закрыть</button>
            </div>
          </form>
        )}

        {!devOpen && hasOwner && (
          <p className="text-[10px] text-zinc-600 text-center">Служебный доступ — по скрытому механизму (5 тапов по логотипу)</p>
        )}
      </div>
    </div>
  );
}
