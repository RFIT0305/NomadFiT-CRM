import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  CalendarCheck,
  CreditCard,
  Search,
  UserPlus,
  CheckCircle2,
  X,
  Phone,
  AlertCircle,
  Lock,
  LogOut,
  Snowflake,
  Play,
  RefreshCw,
  Trash2,
  Edit3,
  Clock,
  Wallet,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';

const PAY_LABELS = {
  kaspi: 'Kaspi',
  cash: 'Наличные',
  card: 'Карта',
  transfer: 'Перевод',
};

export default function App() {
  // Авторизация
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Данные CRM
  const [members, setMembers] = useState([]);
  const [todayVisits, setTodayVisits] = useState(0);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [monthPayments, setMonthPayments] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Модалка нового клиента
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [planName, setPlanName] = useState('Безлимит 1 мес');
  const [daysCount, setDaysCount] = useState(30);
  const [visitsLimit, setVisitsLimit] = useState('');
  const [price, setPrice] = useState('15000');
  const [payMethod, setPayMethod] = useState('kaspi');
  const [saving, setSaving] = useState(false);

  // Карточка клиента
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [memberVisits, setMemberVisits] = useState([]);
  const [memberPayments, setMemberPayments] = useState([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Форма продления внутри карточки
  const [isRenewOpen, setIsRenewOpen] = useState(false);
  const [renewPlan, setRenewPlan] = useState('Безлимит 1 мес');
  const [renewDays, setRenewDays] = useState(30);
  const [renewVisits, setRenewVisits] = useState('');
  const [renewPrice, setRenewPrice] = useState('15000');
  const [renewMethod, setRenewMethod] = useState('kaspi');

  // Редактирование ФИО/телефона
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginSubmitting(true);
    setError('');
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (authErr) throw authErr;
    } catch (err) {
      setError(err.message || 'Неверный логин или пароль');
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setMembers([]);
    setSelectedMemberId(null);
  };

  const loadData = async () => {
    if (!session || !supabase) return;

    setLoading(true);
    setError('');

    try {
      const { data: membersData, error: membersErr } = await supabase
        .from('members')
        .select('*')
        .order('created_at', { ascending: false });
      if (membersErr) throw membersErr;

      const { data: msData, error: msErr } = await supabase
        .from('memberships')
        .select('*');
      if (msErr) throw msErr;

      const mergedMembers = (membersData || []).map((m) => ({
        ...m,
        memberships: (msData || []).filter((ms) => ms.member_id === m.id),
      }));

      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      const { count: visitsCount, error: visitsErr } = await supabase
        .from('visits')
        .select('*', { count: 'exact', head: true })
        .gte('visited_at', startOfDay.toISOString());
      if (visitsErr) throw visitsErr;

      const { data: monthPayData, error: payErr } = await supabase
        .from('payments')
        .select('amount, method, paid_at')
        .gte('paid_at', startOfMonth.toISOString());
      if (payErr) throw payErr;

      const todayIso = startOfDay.toISOString();
      const dayRev = (monthPayData || [])
        .filter((p) => p.paid_at >= todayIso)
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);

      setMembers(mergedMembers);
      setTodayVisits(visitsCount || 0);
      setTodayRevenue(dayRev);
      setMonthPayments(monthPayData || []);
    } catch (err) {
      setError(err.message || 'Ошибка загрузки данных');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session) {
      loadData();
    }
  }, [session]);

  const getActiveMembership = (member) => {
    const list = member?.memberships || [];
    if (!list.length) return null;
    return [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
  };

  const getDaysLeft = (endDateStr) => {
    if (!endDateStr) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(`${endDateStr}T00:00:00`);
    return Math.ceil((end - today) / (1000 * 60 * 60 * 24));
  };

  const getMembershipMeta = (ms) => {
    if (!ms) {
      return {
        key: 'expired',
        label: 'Нет абонемента',
        cls: 'bg-zinc-800 text-zinc-400 border-zinc-700',
        daysLeft: -1,
      };
    }
    if (ms.status === 'frozen') {
      return {
        key: 'frozen',
        label: 'Заморожен',
        cls: 'bg-sky-500/10 text-sky-400 border-sky-500/25',
        daysLeft: getDaysLeft(ms.end_date),
      };
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const daysLeft = getDaysLeft(ms.end_date);
    if (
      ms.status === 'expired' ||
      ms.end_date < todayStr ||
      (ms.remaining_visits !== null && ms.remaining_visits <= 0)
    ) {
      return {
        key: 'expired',
        label: 'Просрочен',
        cls: 'bg-rose-500/10 text-rose-400 border-rose-500/25',
        daysLeft,
      };
    }
    if (daysLeft <= 3) {
      return {
        key: 'expiring',
        label: daysLeft === 0 ? 'Истекает сегодня' : `Осталось ${daysLeft} дн.`,
        cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        daysLeft,
      };
    }
    return {
      key: 'active',
      label: 'Активен',
      cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
      daysLeft,
    };
  };

  const openMemberCard = async (member) => {
    setSelectedMemberId(member.id);
    setIsRenewOpen(false);
    setIsEditOpen(false);
    setEditName(member.full_name);
    setEditPhone(member.phone);
    setDetailsLoading(true);

    try {
      const [{ data: vData }, { data: pData }] = await Promise.all([
        supabase
          .from('visits')
          .select('*')
          .eq('member_id', member.id)
          .order('visited_at', { ascending: false })
          .limit(20),
        supabase
          .from('payments')
          .select('*')
          .eq('member_id', member.id)
          .order('paid_at', { ascending: false })
          .limit(20),
      ]);
      setMemberVisits(vData || []);
      setMemberPayments(pData || []);
    } finally {
      setDetailsLoading(false);
    }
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
      if (mErr) throw mErr;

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
      if (msErr) throw msErr;

      if (numericPrice > 0) {
        const { error: pErr } = await supabase.from('payments').insert([
          {
            member_id: newMember.id,
            membership_id: newMs.id,
            amount: numericPrice,
            method: payMethod,
          },
        ]);
        if (pErr) throw pErr;
      }

      setFullName('');
      setPhone('');
      setVisitsLimit('');
      setIsAddOpen(false);
      showToast(`Клиент ${newMember.full_name} добавлен`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Не удалось сохранить клиента');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckIn = async (member, e) => {
    if (e) e.stopPropagation();
    const ms = getActiveMembership(member);
    if (ms && ms.status === 'frozen') {
      setError('Абонемент заморожен. Сначала разморозьте его в карточке клиента.');
      return;
    }

    setError('');
    try {
      const { error: vErr } = await supabase.from('visits').insert([
        {
          member_id: member.id,
          membership_id: ms ? ms.id : null,
        },
      ]);
      if (vErr) throw vErr;

      if (ms && ms.remaining_visits !== null && ms.remaining_visits > 0) {
        const nextRemaining = ms.remaining_visits - 1;
        await supabase
          .from('memberships')
          .update({
            remaining_visits: nextRemaining,
            status: nextRemaining === 0 ? 'expired' : ms.status,
          })
          .eq('id', ms.id);
      }

      showToast(`Визит отмечен: ${member.full_name}`);
      await loadData();
      if (selectedMemberId === member.id) {
        await openMemberCard(member);
      }
    } catch (err) {
      setError(err.message || 'Ошибка при отметке визита');
    }
  };

  const handleToggleFreeze = async (member) => {
    const ms = getActiveMembership(member);
    if (!ms) return;

    setActionBusy(true);
    setError('');
    try {
      const todayStr = new Date().toISOString().slice(0, 10);

      if (ms.status === 'frozen') {
        // Снимаем заморозку и продлеваем end_date на дни заморозки
        const frozenStart = ms.frozen_at ? new Date(`${ms.frozen_at}T00:00:00`) : new Date();
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const frozenDays = Math.max(0, Math.round((now - frozenStart) / (1000 * 60 * 60 * 24)));

        const currentEnd = new Date(`${ms.end_date}T00:00:00`);
        currentEnd.setDate(currentEnd.getDate() + frozenDays);
        const nextEndStr = currentEnd.toISOString().slice(0, 10);

        const { error: uErr } = await supabase
          .from('memberships')
          .update({
            status: 'active',
            frozen_at: null,
            end_date: nextEndStr,
          })
          .eq('id', ms.id);
        if (uErr) throw uErr;

        showToast(`Разморожен (+${frozenDays} дн. к сроку)`);
      } else {
        const { error: uErr } = await supabase
          .from('memberships')
          .update({
            status: 'frozen',
            frozen_at: todayStr,
          })
          .eq('id', ms.id);
        if (uErr) throw uErr;

        showToast('Абонемент заморожен');
      }

      await loadData();
    } catch (err) {
      setError(err.message || 'Ошибка при изменении статуса заморозки');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRenewMembership = async (e) => {
    e.preventDefault();
    const member = members.find((m) => m.id === selectedMemberId);
    if (!member) return;

    setActionBusy(true);
    setError('');
    try {
      const currentMs = getActiveMembership(member);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Если текущий абонемент ещё действует, прибавляем дни к его end_date, иначе от сегодня
      let baseDate = today;
      if (currentMs && currentMs.end_date) {
        const existingEnd = new Date(`${currentMs.end_date}T00:00:00`);
        if (existingEnd > today) baseDate = existingEnd;
      }

      const newEnd = new Date(baseDate);
      newEnd.setDate(newEnd.getDate() + Number(renewDays || 30));

      const totalV = renewVisits ? Number(renewVisits) : null;
      const numericPrice = Number(renewPrice || 0);

      const { data: createdMs, error: msErr } = await supabase
        .from('memberships')
        .insert([
          {
            member_id: member.id,
            plan_name: renewPlan.trim() || 'Продление',
            total_visits: totalV,
            remaining_visits: totalV,
            start_date: today.toISOString().slice(0, 10),
            end_date: newEnd.toISOString().slice(0, 10),
            status: 'active',
            price: numericPrice,
          },
        ])
        .select()
        .single();
      if (msErr) throw msErr;

      if (numericPrice > 0) {
        const { error: pErr } = await supabase.from('payments').insert([
          {
            member_id: member.id,
            membership_id: createdMs.id,
            amount: numericPrice,
            method: renewMethod,
          },
        ]);
        if (pErr) throw pErr;
      }

      setIsRenewOpen(false);
      setRenewVisits('');
      showToast('Абонемент продлён');
      await loadData();
      await openMemberCard(member);
    } catch (err) {
      setError(err.message || 'Ошибка при продлении');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editName.trim() || !editPhone.trim() || !selectedMemberId) return;

    setActionBusy(true);
    try {
      const { error: uErr } = await supabase
        .from('members')
        .update({ full_name: editName.trim(), phone: editPhone.trim() })
        .eq('id', selectedMemberId);
      if (uErr) throw uErr;

      setIsEditOpen(false);
      showToast('Данные клиента обновлены');
      await loadData();
    } catch (err) {
      setError(err.message || 'Не удалось обновить профиль');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteMember = async (member) => {
    if (!window.confirm(`Удалить клиента «${member.full_name}» и всю его историю?`)) return;

    setActionBusy(true);
    try {
      const { error: dErr } = await supabase.from('members').delete().eq('id', member.id);
      if (dErr) throw dErr;

      setSelectedMemberId(null);
      showToast('Клиент удалён');
      await loadData();
    } catch (err) {
      setError(err.message || 'Не удалось удалить клиента');
    } finally {
      setActionBusy(false);
    }
  };

  // Сводка по статусам и финансам
  const stats = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let frozen = 0;
    let expired = 0;

    members.forEach((m) => {
      const meta = getMembershipMeta(getActiveMembership(m));
      if (meta.key === 'active') active += 1;
      else if (meta.key === 'expiring') {
        active += 1;
        expiring += 1;
      } else if (meta.key === 'frozen') frozen += 1;
      else expired += 1;
    });

    const monthTotal = monthPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const byMethod = monthPayments.reduce((acc, p) => {
      const key = p.method || 'other';
      acc[key] = (acc[key] || 0) + Number(p.amount || 0);
      return acc;
    }, {});

    return { active, expiring, frozen, expired, monthTotal, byMethod };
  }, [members, monthPayments]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (statusFilter === 'all') return true;
      const meta = getMembershipMeta(getActiveMembership(m));
      if (statusFilter === 'active') return meta.key === 'active' || meta.key === 'expiring';
      return meta.key === statusFilter;
    });
  }, [members, search, statusFilter]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  // Экран загрузки сессии
  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
        Проверка доступа NomadFiT CRM...
      </div>
    );
  }

  // Экран входа
  if (!session) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg">
              NF
            </div>
            <div>
              <h1 className="text-lg font-bold">NomadFiT CRM</h1>
              <p className="text-xs text-zinc-400">Вход для персонала клуба</p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Email администратора</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@nomadfitness.kz"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Пароль</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-yellow-400"
              />
            </div>
            <button
              type="submit"
              disabled={loginSubmitting}
              className="w-full flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-zinc-950 font-bold py-3 rounded-xl text-sm transition"
            >
              <Lock className="w-4 h-4" />
              <span>{loginSubmitting ? 'Входим...' : 'Войти в CRM'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 sm:p-8 pb-24">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-yellow-400 text-zinc-950 font-semibold px-4 py-3 rounded-xl shadow-lg">
          <CheckCircle2 className="w-5 h-5" />
          <span>{toast}</span>
        </div>
      )}

      {/* Шапка */}
      <header className="max-w-5xl mx-auto flex items-center justify-between border-b border-zinc-800 pb-4 mb-6 gap-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg shrink-0">
            NF
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight">NomadFiT CRM</h1>
            <p className="text-xs text-zinc-400 hidden sm:block">{session.user.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-semibold px-3.5 sm:px-4 py-2.5 rounded-xl text-sm transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>Новый клиент</span>
          </button>
          <button
            onClick={handleLogout}
            title="Выйти"
            className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Метрики и касса */}
      <section className="max-w-5xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <Users className="w-5 h-5 text-yellow-400 mb-2" />
          <div className="text-2xl font-bold">{stats.active}</div>
          <div className="text-xs text-zinc-400">Активных из {members.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <CalendarCheck className="w-5 h-5 text-emerald-400 mb-2" />
          <div className="text-2xl font-bold">{todayVisits}</div>
          <div className="text-xs text-zinc-400">Посещений сегодня</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <CreditCard className="w-5 h-5 text-sky-400 mb-2" />
          <div className="text-2xl font-bold">{todayRevenue.toLocaleString('ru-RU')} ₸</div>
          <div className="text-xs text-zinc-400">Касса за сегодня</div>
        </div>
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <Wallet className="w-5 h-5 text-amber-400 mb-2" />
          <div className="text-2xl font-bold">{stats.monthTotal.toLocaleString('ru-RU')} ₸</div>
          <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
            {Object.entries(stats.byMethod)
              .map(([k, v]) => `${PAY_LABELS[k] || k}: ${v.toLocaleString('ru-RU')}₸`)
              .join(' · ') || 'Выручка за месяц'}
          </div>
        </div>
      </section>

      {error && (
        <div className="max-w-5xl mx-auto mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError('')} className="text-rose-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Поиск и фильтры */}
      <main className="max-w-5xl mx-auto">
        <div className="relative mb-3">
          <Search className="w-5 h-5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по имени или номеру телефона..."
            className="w-full bg-zinc-900 border border-zinc-800 focus:border-yellow-400 rounded-xl pl-11 pr-4 py-3 text-sm outline-none transition"
          />
        </div>

        {/* Вкладки фильтров */}
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-3 no-scrollbar">
          {[
            { id: 'all', label: `Все (${members.length})` },
            { id: 'active', label: `Активные (${stats.active})` },
            { id: 'expiring', label: `Истекают ≤3 дн. (${stats.expiring})` },
            { id: 'frozen', label: `Заморожены (${stats.frozen})` },
            { id: 'expired', label: `Просрочены (${stats.expired})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border transition ${
                statusFilter === tab.id
                  ? 'bg-yellow-400 text-zinc-950 border-yellow-400 font-semibold'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Список клиентов */}
        {loading ? (
          <div className="text-center py-12 text-zinc-500 text-sm">Загрузка базы клиентов...</div>
        ) : filteredMembers.length === 0 ? (
          <div className="text-center py-12 rounded-2xl bg-zinc-900/50 border border-zinc-800/80 text-zinc-400 text-sm">
            По выбранному фильтру клиентов нет.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMembers.map((member) => {
              const ms = getActiveMembership(member);
              const meta = getMembershipMeta(ms);
              return (
                <div
                  key={member.id}
                  onClick={() => openMemberCard(member)}
                  className="p-4 rounded-2xl bg-zinc-900 hover:bg-zinc-900/80 border border-zinc-800 hover:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer transition"
                >
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-semibold text-base">{member.full_name}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${meta.cls}`}>
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-zinc-400 mt-1.5 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" />
                        {member.phone}
                      </span>
                      {ms && (
                        <>
                          <span>
                            Тариф: <strong className="text-zinc-200">{ms.plan_name}</strong>
                          </span>
                          <span>
                            До: <strong className="text-zinc-200">{ms.end_date}</strong>
                          </span>
                          {ms.remaining_visits !== null && (
                            <span>
                              Визитов: <strong className="text-yellow-400">{ms.remaining_visits}</strong>
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={(e) => handleCheckIn(member, e)}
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

      {/* Модалка: Новый клиент */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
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
                  <label className="block text-xs text-zinc-400 mb-1">Визиты (пусто = безлимит)</label>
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

      {/* Модалка: Карточка клиента */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
            {(() => {
              const ms = getActiveMembership(selectedMember);
              const meta = getMembershipMeta(ms);

              return (
                <>
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-zinc-800">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-lg font-bold">{selectedMember.full_name}</h2>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{selectedMember.phone}</p>
                    </div>
                    <button
                      onClick={() => setSelectedMemberId(null)}
                      className="text-zinc-400 hover:text-white"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Текущий абонемент */}
                  {ms && (
                    <div className="my-4 p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Тариф:</span>
                        <span className="font-semibold text-zinc-100">{ms.plan_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Период действия:</span>
                        <span className="text-zinc-200">
                          {ms.start_date} — {ms.end_date}
                        </span>
                      </div>
                      {ms.remaining_visits !== null && (
                        <div className="flex justify-between">
                          <span className="text-zinc-400">Остаток визитов:</span>
                          <span className="font-semibold text-yellow-400">
                            {ms.remaining_visits} из {ms.total_visits}
                          </span>
                        </div>
                      )}
                      {ms.status === 'frozen' && ms.frozen_at && (
                        <div className="flex justify-between text-sky-400">
                          <span>Заморожен с:</span>
                          <span>{ms.frozen_at}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Кнопки действий */}
                  <div className="grid grid-cols-2 gap-2.5 my-4">
                    <button
                      onClick={() => {
                        setIsRenewOpen(!isRenewOpen);
                        setIsEditOpen(false);
                      }}
                      className="flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-semibold py-2.5 px-3 rounded-xl text-xs transition"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Продлить абонемент</span>
                    </button>

                    {ms && meta.key !== 'expired' && (
                      <button
                        disabled={actionBusy}
                        onClick={() => handleToggleFreeze(selectedMember)}
                        className="flex items-center justify-center gap-2 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 font-semibold py-2.5 px-3 rounded-xl text-xs transition"
                      >
                        {ms.status === 'frozen' ? (
                          <>
                            <Play className="w-4 h-4" />
                            <span>Разморозить</span>
                          </>
                        ) : (
                          <>
                            <Snowflake className="w-4 h-4" />
                            <span>Заморозить</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setIsEditOpen(!isEditOpen);
                        setIsRenewOpen(false);
                      }}
                      className="flex items-center justify-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 py-2.5 px-3 rounded-xl text-xs transition"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Изменить данные</span>
                    </button>

                    <button
                      disabled={actionBusy}
                      onClick={() => handleDeleteMember(selectedMember)}
                      className="flex items-center justify-center gap-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 py-2.5 px-3 rounded-xl text-xs transition"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Удалить клиента</span>
                    </button>
                  </div>

                  {/* Форма продления */}
                  {isRenewOpen && (
                    <form
                      onSubmit={handleRenewMembership}
                      className="my-4 p-4 rounded-xl bg-zinc-950 border border-yellow-400/40 space-y-3"
                    >
                      <div className="text-xs font-bold text-yellow-400">Продление абонемента</div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">Тариф</label>
                          <input
                            type="text"
                            value={renewPlan}
                            onChange={(e) => setRenewPlan(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">Дней</label>
                          <input
                            type="number"
                            value={renewDays}
                            onChange={(e) => setRenewDays(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">Визиты (пусто = безлим)</label>
                          <input
                            type="number"
                            value={renewVisits}
                            onChange={(e) => setRenewVisits(e.target.value)}
                            placeholder="Безлимит"
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">Сумма (₸)</label>
                          <input
                            type="number"
                            value={renewPrice}
                            onChange={(e) => setRenewPrice(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Способ оплаты</label>
                        <select
                          value={renewMethod}
                          onChange={(e) => setRenewMethod(e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                        >
                          <option value="kaspi">Kaspi QR / Перевод</option>
                          <option value="cash">Наличные</option>
                          <option value="card">Банковская карта</option>
                          <option value="transfer">Перевод</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="w-full bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
                      >
                        {actionBusy ? 'Сохраняем...' : 'Подтвердить продление'}
                      </button>
                    </form>
                  )}

                  {/* Форма редактирования */}
                  {isEditOpen && (
                    <form
                      onSubmit={handleSaveEdit}
                      className="my-4 p-4 rounded-xl bg-zinc-950 border border-zinc-700 space-y-3"
                    >
                      <div className="text-xs font-bold text-zinc-200">Редактировать профиль</div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">ФИО</label>
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Телефон</label>
                        <input
                          type="tel"
                          required
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="w-full bg-zinc-100 text-zinc-950 font-bold py-2 rounded-lg text-xs"
                      >
                        Сохранить изменения
                      </button>
                    </form>
                  )}

                  {/* История визитов и оплат */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-zinc-800">
                    <div>
                      <h3 className="text-xs font-semibold text-zinc-300 mb-2 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Последние визиты ({memberVisits.length})</span>
                      </h3>
                      {detailsLoading ? (
                        <p className="text-xs text-zinc-500">Загрузка...</p>
                      ) : memberVisits.length === 0 ? (
                        <p className="text-xs text-zinc-500">Визитов пока нет</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {memberVisits.map((v) => (
                            <div
                              key={v.id}
                              className="text-[11px] text-zinc-300 bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-zinc-800/80"
                            >
                              {new Date(v.visited_at).toLocaleString('ru-RU', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold text-zinc-300 mb-2 flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-sky-400" />
                        <span>Оплаты ({memberPayments.length})</span>
                      </h3>
                      {detailsLoading ? (
                        <p className="text-xs text-zinc-500">Загрузка...</p>
                      ) : memberPayments.length === 0 ? (
                        <p className="text-xs text-zinc-500">Оплат пока нет</p>
                      ) : (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {memberPayments.map((p) => (
                            <div
                              key={p.id}
                              className="text-[11px] text-zinc-300 bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-zinc-800/80 flex justify-between"
                            >
                              <span>{Number(p.amount).toLocaleString('ru-RU')} ₸</span>
                              <span className="text-zinc-400">
                                {PAY_LABELS[p.method] || p.method} ·{' '}
                                {new Date(p.paid_at).toLocaleDateString('ru-RU', {
                                  day: '2-digit',
                                  month: '2-digit',
                                })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
