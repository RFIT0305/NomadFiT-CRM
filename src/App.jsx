import React from 'react';
import { Users, CreditCard, CalendarCheck, ShieldCheck } from 'lucide-react';

export default function App() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 sm:p-8">
      <header className="max-w-5xl mx-auto flex items-center justify-between border-b border-zinc-800 pb-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg">
            NF
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">NomadFiT CRM</h1>
            <p className="text-xs text-zinc-400">Система управления фитнес-клубом</p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-yellow-400/10 text-yellow-400 text-xs font-medium border border-yellow-400/20">
          v0.1 Каркас
        </span>
      </header>

      <main className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <Users className="w-6 h-6 text-yellow-400 mb-3" />
          <div className="text-2xl font-bold">0</div>
          <div className="text-sm text-zinc-400">Активных клиентов</div>
        </div>
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <CalendarCheck className="w-6 h-6 text-emerald-400 mb-3" />
          <div className="text-2xl font-bold">0</div>
          <div className="text-sm text-zinc-400">Посещений сегодня</div>
        </div>
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <CreditCard className="w-6 h-6 text-sky-400 mb-3" />
          <div className="text-2xl font-bold">0 ₸</div>
          <div className="text-sm text-zinc-400">Выручка за день</div>
        </div>
        <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <ShieldCheck className="w-6 h-6 text-amber-400 mb-3" />
          <div className="text-2xl font-bold">БД: Ожидает</div>
          <div className="text-sm text-zinc-400">Подключение Supabase</div>
        </div>
      </main>
    </div>
  );
}
