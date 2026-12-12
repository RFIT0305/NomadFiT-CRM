// Общие примитивы интерфейса NomadFiT CRM v4.0 (токены: zinc-950/900/800, акцент yellow-400)
import React from 'react';

export const Money = ({ value }) => (
  <span className="tabular-nums">{Number(value || 0).toLocaleString('ru-RU')} ₸</span>
);

export function Card({ title, sub, action, children, className = '', accent = false }) {
  return (
    <section className={`rounded-2xl border ${accent ? 'border-yellow-400/40' : 'border-zinc-800'} bg-zinc-900 p-4 sm:p-5 ${className}`}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 mb-3">
          <div>
            {title && <h3 className="section-title">{title}</h3>}
            {sub && <p className="text-xs text-zinc-400 mt-0.5">{sub}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ value, label, hint, tone = 'accent', onClick }) {
  const tones = {
    accent: 'text-yellow-400',
    ok: 'text-emerald-400',
    bad: 'text-red-400',
    info: 'text-sky-400',
    violet: 'text-purple-400',
    plain: 'text-zinc-100',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`text-left rounded-2xl border border-zinc-800 bg-zinc-900 p-4 w-full ${onClick ? 'hover:border-zinc-700 transition' : 'cursor-default'}`}
    >
      <div className={`text-2xl font-extrabold tabular-nums ${tones[tone] || tones.accent}`}>{value}</div>
      <div className="text-xs text-zinc-400 mt-1">{label}</div>
      {hint && <div className="text-[11px] text-zinc-500 mt-0.5">{hint}</div>}
    </button>
  );
}

export function StatusBadge({ kind, children }) {
  const map = {
    ok: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    debt: 'bg-red-500/10 text-red-400 border-red-500/30',
    freeze: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    nc: 'bg-yellow-400/10 text-yellow-400 border-yellow-400/30',
    violet: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
    muted: 'bg-zinc-800/60 text-zinc-400 border-zinc-700',
  };
  return <span className={`badge ${map[kind] || map.muted}`}>{children}</span>;
}

export function Empty({ text, children }) {
  return (
    <div className="text-center py-8 px-4">
      <div className="text-sm text-zinc-400">{text}</div>
      {children && <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">{children}</div>}
    </div>
  );
}

export function ListRow({ left, title, sub, right, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border border-zinc-800 bg-zinc-950/40 text-left ${onClick ? 'hover:border-zinc-700 transition' : 'cursor-default'}`}
    >
      {left}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold truncate">{title}</div>
        {sub && <div className="text-[11px] text-zinc-400 truncate">{sub}</div>}
      </div>
      {right && <div className="shrink-0 text-right">{right}</div>}
    </button>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-[11px] font-semibold text-zinc-400 block mb-1">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  'w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-yellow-400/60 placeholder:text-zinc-600';
