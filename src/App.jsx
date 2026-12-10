import React, { useEffect, useState } from 'react';
import {
  Users,
  CalendarCheck,
  CreditCard,
  Search,
  UserPlus,
  CheckCircle2,
  X,
  Phone,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';

export default function App() {
  const [members, setMembers] = useState([]);
  const [todayVisits, setTodayVisits] = useState(0);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [planName, setPlanName] = useState('Безлимит 1 мес');
  const [daysCount, setDaysCount] = useState(30);
  const [visitsLimit, setVisitsLimit] = useState('');
  const [price, setPrice] = useState('15000');
  const [payMethod, setPayMethod] = useState('kaspi');
  const [saving, setSaving] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const formatError = (step, err) => {
    const rawUrl = import.meta.env.VITE_SUPABASE_URL || 'НЕ ЗАДАН';
    const msg = err?.message || String(err);
    return `[${step}] ${msg} (URL: ${rawUrl})`;
  };

  const loadData = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data: membersData, error: membersErr } = await supabase
        .from('members')
        .select('*')
        .order('created_at', { ascending: false });

      if (membersErr) throw { step: 'members', err: membersErr };

      const { data: msData, error: msErr } = await supabase
        .from('memberships')
        .select('*');

      if (msErr) throw { step: 'memberships', err: msErr };

      const mergedMembers = (membersData || []).map((m) => ({
        ...m,
        memberships: (msData || []).filter((ms) => ms.member_id === m.id),
      }));

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const { count: visitsCount, error: visitsErr } = await supabase
        .from('visits')
        .select('*', { count: 'exact', head: true })
        .gte('visited_at', startOfDay.toISOString());

      if (visitsErr) throw { step: 'visits', err: visitsErr };

      const { data: paymentsData, error: payErr } = await supabase
        .from('payments')
        .select('amount')
        .gte('paid_at', startOfDay.toISOString());

      if (payErr) throw { step: 'payments', err: payErr };

      const rev = (paymentsData || []).reduce((sum, p) => sum + Number(p.amount || 0), 0);

      setMembers(mergedMembers);
      setTodayVisits(visitsCount || 0);
      setTodayRevenue(rev);
    } catch (caught) {
      if (caught?.step) {
        setError(formatError(caught.step, caught.err));
      } else {
        setError(formatError('loadData', caught));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getActiveMembership = (member) => {
    const list = member.memberships || [];
    if (!list.length) return null;
    return [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
  };

  const getMembershipBadge = (ms) => {
    if (!ms) {
      return { label: 'Нет абонемента', cls: 'bg-zinc-800 text-zinc-400 border-zinc-700' };
    }
    if (ms.status === 'frozen') {
      return { label: 'Заморожен', cls: 'bg-sky-500/10 text-sky-400 border-sky-500/20' };
    }
    const today = new Date().toISOString().slice(0, 10);
    if (
      ms.status === 'expired' ||
      ms.end_date < today ||
      (ms.remaining_visits !== null && ms.remaining_visits <= 0)
    ) {
      return { label: 'Просрочен', cls: 'bg-rose-500/10 text-rose-400 border-rose-500/20' };
    }
    return { label: 'Активен', cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' };
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) return;

    setSaving(true);
    setError('');

    try {
      const { data: newMember, error: mErr } = await supabase
        .from('members')
        .insert([{ full_name: fullName.trim(), phone: phone.trim() }])
        .select()
        .single();

      if (mErr) throw { step: 'insert_member', err: mErr };

      const startDate = new Date();
      const endDate = new Date();
      endDate.setDate(startDate.getDate() + Number(daysCount || 30));

      const totalV = visitsLimit ? Number(visitsLimit) : null;
      const numericPrice = Number(price || 0);

      const { data: newMs, error: msErr } = await supabase
        .from('memberships')
        .insert([
          {
            member_id: newMember.id,
            plan_name: planName.trim() || 'Абонемент',
            total_visits: totalV,
            remaining_visits: totalV,
            start_date: startDate.toISOString().slice(0, 10),
            end_date: endDate.toISOString().slice(0, 10),
            status: 'active',
            price: numericPrice,
          },
        ])
        .select()
        .single();

      if (msErr) throw { step: 'insert_membership', err: msErr };

      if (numericPrice > 0) {
        const { error: pErr } = await supabase.from('payments').insert([
          {
            member_id: newMember.id,
            membership_id: newMs.id,
            amount: numericPrice,
            method: payMethod,
          },
        ]);
        if (pErr) throw { step: 'insert_payment', err: pErr };
      }

      setFullName('');
      setPhone('');
      setVisitsLimit('');
      setIsAddOpen(false);
      showToast(`Клиент ${newMember.full_name} добавлен`);
      await loadData();
    } catch (caught) {
      if (caught?.step) {
        setError(formatError(caught.step, caught.err));
      } else {
        setError(formatError('saveMember', caught));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCheckIn = async (member) => {
    const ms = getActiveMembership(member);
    setError('');
    try {
      const { error: vErr } = await supabase.from('visits').insert([
        {
          member_id: member.id,
          membership_id: ms ? ms.id : null,
        },
      ]);
      if (vErr) throw { step: 'insert_visit', err: vErr };

      if (ms && ms.remaining_visits !== null && ms.remaining_visits > 0) {
        const nextRemaining = ms.remaining_visits - 1;
        const { error: uErr } = await supabase
          .from('memberships')
          .update({
            remaining_visits: nextRemaining,
            status: nextRemaining === 0 ? 'expired' : ms.status,
          })
          .eq('id', ms.id);
        if (uErr) throw { step: 'update_membership', err: uErr };
      }

      showToast(`Визит отмечен: ${member.full_name}`);
      await loadData();
    } catch (caught) {
      if (caught?.step) {
        setError(formatError(caught.step, caught.err));
      } else {
        setError(formatError('checkIn', caught));
      }
    }
  };

  const filteredMembers = members.filter((m) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q)
    );
  });

  const activeCount = members.filter((m) => {
    const badge = getMembershipBadge(getActiveMembership(m));
    return badge.label === 'Активен';
  }).length;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 sm:p-8 pb-24">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-yellow-400 text-zinc-950 font-semibold px-4 py-3 rounded-xl shadow-lg">
          <CheckCircle2 className="w-5 h-5" />
          <span>{toast}</span>
        </div>
      )}

      <header className="max-w-5xl mx-auto flex items-center justify-between border-b border-zinc-800 pb-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg">
            NF
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">NomadFiT CRM</h1>
            <p className="text-xs text-zinc-400">Учёт клиентов, абонементов и визитов</p>
          </div>
        </div>

        <button
          onClick={() => setIsAddOpen(true)}
          className="flex items-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-semibold px-4 py-2.5 rounded-xl text-sm transition"
        >
          <UserPlus className="w-4 h-4" />
          <span>Новый клиент</span>
        </button>
      </header>

      <section className="max-w-5xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <Users className="w-5 h-5 text-yellow-400 mb-2" />
          <div className="text-2xl font-bold">{activeCount}</div>
          <div className="text-xs text-zinc-400">Активных абонементов</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <CalendarCheck className="w-5 h-5 text-emerald-400 mb-2" />
          <div className="text-2xl font-bold">{todayVisits}</div>
          <div className="text-xs text-zinc-400">Посещений сегодня</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <CreditCard className="w-5 h-5 text-sky-400 mb-2" />
          <div className="text-2xl font-bold">{todayRevenue.toLocaleString('ru-RU')} ₸</div>
          <div className="text-xs text-zinc-400">Выручка за день</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <ShieldCheck className="w-5 h-5 text-amber-400 mb-2" />
          <div className="text-2xl font-bold">{isSupabaseConfigured ? 'Онлайн' : 'Нет ключей'}</div>
          <div className="text-xs text-zinc-400">База Supabase</div>
        </div>
      </section>

      {error && (
        <div className="max-w-5xl mx-auto mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-start gap-2 break-all">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <main className="max-w-5xl mx-auto">
        <div className="relative mb-4">
          <Search className="w-5 h-5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по имени или номеру телефона..."
            className="w-full bg-zinc-900 border border-zinc-800 focus:border-yellow-400 rounded-xl pl-11 pr-4 py-3 text-sm outline-none transition"
          />
        </div>

        {loading ? (
          <div className="text-center py-12 text-zinc-500 text-sm">Загрузка базы клиентов...</div>
        ) : filteredMembers.length === 0 ? (
          <div className="text-center py-12 rounded-2xl bg-zinc-900/50 border border-zinc-800/80 text-zinc-400 text-sm">
            Клиентов пока нет. Нажми <span className="text-yellow-400 font-medium">«Новый клиент»</span>, чтобы добавить первого.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMembers.map((member) => {
              const ms = getActiveMembership(member);
              const badge = getMembershipBadge(ms);
              return (
                <div
                  key={member.id}
                  className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-semibold text-base">{member.full_name}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-zinc-400 mt-1.5 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" />
                        {member.phone}
                      </span>
                      {ms && (
                        <>
                          <span>Тариф: <strong className="text-zinc-200">{ms.plan_name}</strong></span>
                          <span>До: <strong className="text-zinc-200">{ms.end_date}</strong></span>
                          {ms.remaining_visits !== null && (
                            <span>Осталось визитов: <strong className="text-yellow-400">{ms.remaining_visits}</strong></span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => handleCheckIn(member)}
                    className="self-start sm:self-center flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-sm font-medium transition"
                  >
                    <CalendarCheck className="w-4 h-4" />
                    <span>Отметить визит</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Новый клиент + абонемент</h2>
              <button onClick={() => setIsAddOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddMember} className="space-y-3.5">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">ФИО клиента *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Например: Алексей Смирнов"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Телефон *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+7 777 000 00 00"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Тариф</label>
                  <input
                    type="text"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Срок (дней)</label>
                  <input
                    type="number"
                    value={daysCount}
                    onChange={(e) => setDaysCount(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Кол-во визитов (пусто = безлимит)</label>
                  <input
                    type="number"
                    value={visitsLimit}
                    onChange={(e) => setVisitsLimit(e.target.value)}
                    placeholder="Безлимит"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Оплата (₸)</label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Способ оплаты</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
                >
                  <option value="kaspi">Kaspi QR / Перевод</option>
                  <option value="cash">Наличные</option>
                  <option value="card">Банковская карта</option>
                  <option value="transfer">Перевод</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full mt-2 bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-zinc-950 font-bold py-3 rounded-xl text-sm transition"
              >
                {saving ? 'Сохраняем...' : 'Создать клиента и абонемент'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
