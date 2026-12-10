import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  CalendarCheck,
  CreditCard,
  Search,
  CheckCircle2,
  Phone,
  AlertCircle,
  Lock,
  LogOut,
  Wallet,
  StickyNote,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import ClientSignupModal from './components/ClientSignupModal';
import ClientPortalView from './components/ClientPortalView';
import MemberCardModal from './components/MemberCardModal';
import ImportMembersModal from './components/ImportMembersModal';
import CashReportModal from './components/CashReportModal';
import TariffsModal from './components/TariffsModal';
import ReceiptModal from './components/ReceiptModal';
import SubscriptionsModal from './components/SubscriptionsModal';
import QuickSaleModal from './components/QuickSaleModal';
import PromosAndTrainersModal from './components/PromosAndTrainersModal';

export default function App() {
  const [viewMode, setViewMode] = useState('staff'); // staff | client
  const [session, setSession] = useState(null);
  const [role, setRole] = useState('staff');
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  const [members, setMembers] = useState([]);
  const [tariffs, setTariffs] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [promos, setPromos] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [lastVisitByMember, setLastVisitByMember] = useState({});
  const [todayVisits, setTodayVisits] = useState(0);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [monthTotal, setMonthTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [isSignupOpen, setIsSignupOpen] = useState(false);
  const [isQuickSaleOpen, setIsQuickSaleOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isTariffsOpen, setIsTariffsOpen] = useState(false);
  const [isSubsOpen, setIsSubsOpen] = useState(false);
  const [ptModalOpen, setPtModalOpen] = useState(false);
  const [ptModalTab, setPtModalTab] = useState('promos');
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);

  const isAdmin = role === 'admin';

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data?.session || null);
        setAuthLoading(false);
      })
      .catch(() => {
        setAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession || null);
    });

    return () => {
      listener?.subscription?.unsubscribe?.();
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    setLoginSubmitting(true);
    setError('');
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (authErr) throw authErr;
    } catch (err) {
      setError(err?.message || 'Неверный логин или пароль');
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setMembers([]);
    setSubscriptions([]);
    setPromos([]);
    setTrainers([]);
    setRole('staff');
    setSelectedMemberId(null);
  };

  const loadData = useCallback(async () => {
    if (!session || !supabase || viewMode !== 'staff') return;

    setLoading(true);
    setError('');

    try {
      const { data: roleRow } = await supabase
        .from('staff_roles')
        .select('role')
        .eq('user_id', session.user.id)
        .maybeSingle();
      setRole(roleRow?.role === 'admin' ? 'admin' : 'staff');

      const [
        { data: tariffsData },
        { data: subsData },
        { data: allVisitsData },
        { data: promosData },
        { data: trainersData },
      ] = await Promise.all([
        supabase.from('tariffs').select('*').order('sort_order', { ascending: true }),
        supabase.from('subscriptions').select('*').order('created_at', { ascending: false }),
        supabase.from('visits').select('member_id, visited_at').order('visited_at', { ascending: false }).limit(1000),
        supabase.from('promo_offers').select('*').order('created_at', { ascending: false }),
        supabase.from('trainers').select('*').order('created_at', { ascending: false }),
      ]);

      setTariffs(tariffsData || []);
      setSubscriptions(subsData || []);
      setPromos(promosData || []);
      setTrainers(trainersData || []);

      const visitMap = {};
      (allVisitsData || []).forEach((v) => {
        if (v.member_id && !visitMap[v.member_id]) {
          visitMap[v.member_id] = v.visited_at;
        }
      });
      setLastVisitByMember(visitMap);

      const { data: membersData, error: membersErr } = await supabase
        .from('members')
        .select('*')
        .order('created_at', { ascending: false });
      if (membersErr) throw membersErr;

      const { data: msData, error: msErr } = await supabase.from('memberships').select('*');
      if (msErr) throw msErr;

      const todayStr = new Date().toISOString().slice(0, 10);
      const expiredIds = (msData || [])
        .filter((ms) => ms.status === 'active' && ms.end_date && ms.end_date < todayStr)
        .map((ms) => ms.id);

      if (expiredIds.length > 0) {
        await supabase.from('memberships').update({ status: 'expired' }).in('id', expiredIds);
      }

      const normalizedMs = (msData || []).map((ms) =>
        expiredIds.includes(ms.id) ? { ...ms, status: 'expired' } : ms
      );

      const mergedMembers = (membersData || []).map((m) => ({
        ...m,
        memberships: normalizedMs.filter((ms) => ms.member_id === m.id),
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
        .select('amount, paid_at')
        .gte('paid_at', startOfMonth.toISOString());
      if (payErr) throw payErr;

      const todayIso = startOfDay.toISOString();
      const dayRev = (monthPayData || [])
        .filter((p) => p.paid_at >= todayIso)
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const mRev = (monthPayData || []).reduce((sum, p) => sum + Number(p.amount || 0), 0);

      setMembers(mergedMembers);
      setTodayVisits(visitsCount || 0);
      setTodayRevenue(dayRev);
      setMonthTotal(mRev);
    } catch (err) {
      setError(err?.message || 'Ошибка загрузки данных');
    } finally {
      setLoading(false);
    }
  }, [session, viewMode]);

  useEffect(() => {
    if (session && viewMode === 'staff') {
      loadData();
    }
  }, [session, viewMode, loadData]);

  if (viewMode === 'client') {
    return (
      <>
        <ClientPortalView
          session={session}
          onSwitchToStaff={() => setViewMode('staff')}
          onReceipt={setActiveReceipt}
        />
        <ReceiptModal
          receipt={activeReceipt}
          onClose={() => setActiveReceipt(null)}
        />
      </>
    );
  }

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

  const isInactiveLong = (member) => {
    const ms = getActiveMembership(member);
    const meta = getMembershipMeta(ms);
    if (meta.key !== 'active' && meta.key !== 'expiring') return false;
    const lastV = lastVisitByMember[member.id];
    if (!lastV) return true;
    const daysSinceVisit = (Date.now() - new Date(lastV).getTime()) / (1000 * 60 * 60 * 24);
    return daysSinceVisit >= 10;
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
    } catch (err) {
      setError(err?.message || 'Ошибка при отметке визита');
    }
  };

  const stats = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let frozen = 0;
    let expired = 0;
    let inactive = 0;
    const followUp = [];

    members.forEach((m) => {
      const ms = getActiveMembership(m);
      const meta = getMembershipMeta(ms);
      if (isInactiveLong(m)) inactive += 1;
      if (meta.key === 'active') active += 1;
      else if (meta.key === 'expiring') {
        active += 1;
        expiring += 1;
        followUp.push({ member: m, ms, meta });
      } else if (meta.key === 'frozen') frozen += 1;
      else {
        expired += 1;
        if (ms && meta.daysLeft >= -7) {
          followUp.push({ member: m, ms, meta });
        }
      }
    });

    const pastDueSubs = subscriptions.filter((s) => s.status === 'past_due').length;
    return { active, expiring, frozen, expired, inactive, followUp, pastDueSubs };
  }, [members, subscriptions, lastVisitByMember]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        (m.notes && m.notes.toLowerCase().includes(q));
      if (!matchesSearch) return false;

      if (statusFilter === 'all') return true;
      if (statusFilter === 'inactive') return isInactiveLong(m);
      const meta = getMembershipMeta(getActiveMembership(m));
      if (statusFilter === 'active') return meta.key === 'active' || meta.key === 'expiring';
      return meta.key === statusFilter;
    });
  }, [members, search, statusFilter, lastVisitByMember]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
        Проверка доступа NomadFiT CRM...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg shrink-0">
                NF
              </div>
              <div>
                <h1 className="text-lg font-bold">NomadFiT CRM</h1>
                <p className="text-xs text-zinc-400">Вход для персонала клуба</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewMode('client')}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-yellow-300 shrink-0"
            >
              Кабинет клиента
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Email сотрудника</label>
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
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 sm:p-6 pb-24">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-yellow-400 text-zinc-950 font-semibold px-4 py-3 rounded-xl shadow-lg">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <header className="max-w-5xl mx-auto border-b border-zinc-800 pb-4 mb-6 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg shrink-0">
              NF
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">NomadFiT CRM</h1>
              <p className="text-xs text-zinc-400 truncate">
                {session.user.email} · {isAdmin ? 'Администратор' : 'Сотрудник'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setViewMode('client')}
              className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-yellow-300 font-semibold text-xs transition shrink-0"
            >
              Кабинет клиента
            </button>
            <button
              type="button"
              onClick={() => setIsSignupOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold text-xs sm:text-sm transition shrink-0"
            >
              Регистрация клиента
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs transition shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Выйти</span>
            </button>
          </div>
        </div>

        <nav className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setPtModalTab('promos');
              setPtModalOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-amber-300 transition shrink-0"
          >
            Акции и сторис ({promos.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setPtModalTab('trainers');
              setPtModalOpen(true);
            }}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-sky-300 transition shrink-0"
          >
            Тренеры ({trainers.length})
          </button>

          <button
            type="button"
            onClick={() => setIsQuickSaleOpen(true)}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-emerald-300 transition shrink-0"
          >
            Продажа / Долг
          </button>

          <button
            type="button"
            onClick={() => setIsSubsOpen(true)}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-violet-300 transition shrink-0"
          >
            Подписки ({subscriptions.length})
            {stats.pastDueSubs > 0 ? ` · ${stats.pastDueSubs} ош.` : ''}
          </button>

          <button
            type="button"
            onClick={() => setIsTariffsOpen(true)}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 transition shrink-0"
          >
            Тарифы
          </button>

          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 transition shrink-0"
          >
            Импорт
          </button>
        </nav>
      </header>

      <section className="max-w-5xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800">
          <Users className="w-5 h-5 text-yellow-400 mb-2" />
          <div className="text-2xl font-bold">{stats.active}</div>
          <div className="text-xs text-zinc-400">Активных из {members.length}</div>
        </div>

        <div
          onClick={() => setIsReportOpen(true)}
          className="p-4 rounded-2xl bg-zinc-900 hover:border-zinc-700 border border-zinc-800 cursor-pointer transition"
        >
          <CalendarCheck className="w-5 h-5 text-emerald-400 mb-2" />
          <div className="text-2xl font-bold">{todayVisits}</div>
          <div className="text-xs text-zinc-400">Посещений сегодня</div>
        </div>

        <div
          onClick={() => setIsReportOpen(true)}
          className="p-4 rounded-2xl bg-zinc-900 hover:border-zinc-700 border border-zinc-800 cursor-pointer transition"
        >
          <CreditCard className="w-5 h-5 text-sky-400 mb-2" />
          <div className="text-2xl font-bold">{todayRevenue.toLocaleString('ru-RU')} ₸</div>
          <div className="text-xs text-zinc-400">Касса за сегодня</div>
        </div>

        <div
          onClick={() => setIsReportOpen(true)}
          className="p-4 rounded-2xl bg-zinc-900 hover:border-yellow-400/50 border border-zinc-800 cursor-pointer transition"
        >
          <Wallet className="w-5 h-5 text-amber-400 mb-2" />
          <div className="text-2xl font-bold">
            {isAdmin ? `${monthTotal.toLocaleString('ru-RU')} ₸` : 'Скрыто'}
          </div>
          <div className="text-xs text-yellow-400/90">
            {isAdmin ? 'За месяц · Отчёт →' : 'Отчёт по смене →'}
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">
        <div
          onClick={() => {
            setPtModalTab('promos');
            setPtModalOpen(true);
          }}
          className="p-4 rounded-2xl bg-zinc-900/90 hover:border-amber-400/40 border border-zinc-800 cursor-pointer transition space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-300">
              Лента акций и сторис партнёров ({promos.length})
            </span>
            <span className="text-[11px] text-zinc-400 shrink-0">Открыть ленту →</span>
          </div>

          {promos.length === 0 ? (
            <div className="text-xs text-zinc-500">Нажмите, чтобы добавить акцию или сторис партнёра</div>
          ) : (
            <div className="space-y-2">
              {promos.slice(0, 2).map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-100 truncate">
                      {p.kind === 'partner' && p.partner_name ? `${p.partner_name}: ` : ''}
                      {p.title}
                    </div>
                    {p.instagram_url && (
                      <a
                        href={p.instagram_url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[11px] text-pink-400 hover:underline mt-0.5"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Instagram</span>
                      </a>
                    )}
                  </div>
                  {p.badge && (
                    <span className="px-2 py-0.5 rounded-lg bg-yellow-400/15 text-yellow-300 text-[11px] font-bold shrink-0">
                      {p.badge}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          onClick={() => {
            setPtModalTab('trainers');
            setPtModalOpen(true);
          }}
          className="p-4 rounded-2xl bg-zinc-900/90 hover:border-sky-400/40 border border-zinc-800 cursor-pointer transition space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-sky-300">
              Тренеры, цены и окна ({trainers.length})
            </span>
            <span className="text-[11px] text-zinc-400 shrink-0">Записать →</span>
          </div>

          {trainers.length === 0 ? (
            <div className="text-xs text-zinc-500">Нажмите, чтобы добавить тренеров и доступное время</div>
          ) : (
            <div className="space-y-2">
              {trainers.slice(0, 2).map((tr) => (
                <div
                  key={tr.id}
                  className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-100 truncate">{tr.full_name}</div>
                    {tr.available_slots && (
                      <div className="text-[11px] text-emerald-300/90 truncate">{tr.available_slots}</div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-yellow-400">
                      {Number(tr.price_single || 0).toLocaleString('ru-RU')} ₸
                    </div>
                    <div className="text-[10px] text-zinc-500">разовая</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="max-w-5xl mx-auto mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            className="px-2 py-1 rounded bg-rose-500/20 text-xs text-rose-200 shrink-0"
          >
            Закрыть
          </button>
        </div>
      )}

      {stats.followUp.length > 0 && (
        <section className="max-w-5xl mx-auto mb-5 p-4 rounded-2xl bg-amber-500/5 border border-amber-500/25">
          <div className="text-xs font-bold text-amber-300 mb-2.5">
            Напомнить о продлении ({stats.followUp.length})
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {stats.followUp.map(({ member, ms, meta }) => {
              const wa = String(member.phone || '').replace(/\D/g, '');
              return (
                <div
                  key={member.id}
                  onClick={() => setSelectedMemberId(member.id)}
                  className="shrink-0 p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-amber-400/50 cursor-pointer min-w-[210px]"
                >
                  <div className="text-xs font-semibold text-zinc-100 truncate">{member.full_name}</div>
                  <div className="text-[11px] text-amber-300 mt-0.5">
                    {meta.label} · до {ms?.end_date}
                  </div>
                  {wa && (
                    <a
                      href={`https://wa.me/${wa}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] text-emerald-400 mt-1.5 hover:underline"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>Написать в WhatsApp</span>
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <main className="max-w-5xl mx-auto">
        <div className="relative mb-3">
          <Search className="w-5 h-5 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по имени, телефону или заметке..."
            className="w-full bg-zinc-900 border border-zinc-800 focus:border-yellow-400 rounded-xl pl-11 pr-4 py-3 text-sm outline-none transition"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-3">
          {[
            { id: 'all', label: `Все (${members.length})` },
            { id: 'active', label: `Активные (${stats.active})` },
            { id: 'expiring', label: `Истекают ≤3 дн. (${stats.expiring})` },
            { id: 'inactive', label: `Давно не были ≥10 дн. (${stats.inactive})` },
            { id: 'frozen', label: `Заморожены (${stats.frozen})` },
            { id: 'expired', label: `Просрочены (${stats.expired})` },
          ].map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setStatusFilter(tabItem.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap border transition shrink-0 ${
                statusFilter === tabItem.id
                  ? 'bg-yellow-400 text-zinc-950 border-yellow-400 font-semibold'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>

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
              const memberSub = subscriptions.find(
                (s) => s.member_id === member.id && (s.status === 'active' || s.status === 'past_due')
              );
              return (
                <div
                  key={member.id}
                  onClick={() => setSelectedMemberId(member.id)}
                  className="p-4 rounded-2xl bg-zinc-900 hover:bg-zinc-900/80 border border-zinc-800 hover:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-semibold text-base">{member.full_name}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${meta.cls}`}>
                        {meta.label}
                      </span>
                      {memberSub && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                            memberSub.status === 'past_due'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                          }`}
                        >
                          Подписка {memberSub.completed_cycles}/{memberSub.total_cycles}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-xs text-zinc-400 mt-1.5 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 shrink-0" />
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
                      {member.notes && (
                        <span className="flex items-center gap-1 text-yellow-300/80">
                          <StickyNote className="w-3 h-3 shrink-0" />
                          {member.notes}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleCheckIn(member, e)}
                    className="self-start sm:self-center px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-sm font-medium transition shrink-0"
                  >
                    Отметить визит
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <ClientSignupModal
        isOpen={isSignupOpen}
        onClose={() => setIsSignupOpen(false)}
        tariffs={tariffs}
        existingMembers={members}
        onSuccess={async (msg) => {
          showToast(msg);
          await loadData();
        }}
        onError={setError}
        onReceipt={setActiveReceipt}
      />

      <QuickSaleModal
        isOpen={isQuickSaleOpen}
        onClose={() => setIsQuickSaleOpen(false)}
        members={members}
        onSuccess={async (msg) => {
          showToast(msg);
          await loadData();
        }}
        onError={setError}
        onReceipt={setActiveReceipt}
      />

      <PromosAndTrainersModal
        isOpen={ptModalOpen}
        onClose={() => setPtModalOpen(false)}
        initialTab={ptModalTab}
        promos={promos}
        trainers={trainers}
        members={members}
        onRefresh={loadData}
        onToast={showToast}
        onError={setError}
        onReceipt={setActiveReceipt}
      />

      <MemberCardModal
        member={selectedMember}
        membership={selectedMember ? getActiveMembership(selectedMember) : null}
        statusMeta={
          selectedMember ? getMembershipMeta(getActiveMembership(selectedMember)) : null
        }
        tariffs={tariffs}
        subscriptions={subscriptions}
        isAdmin={isAdmin}
        onClose={() => setSelectedMemberId(null)}
        onRefresh={loadData}
        onToast={showToast}
        onError={setError}
        onReceipt={setActiveReceipt}
      />

      <SubscriptionsModal
        isOpen={isSubsOpen}
        onClose={() => setIsSubsOpen(false)}
        subscriptions={subscriptions}
        members={members}
        onRefresh={loadData}
        onToast={showToast}
        onError={setError}
      />

      <ImportMembersModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        existingMembers={members}
        onSuccess={async (msg) => {
          showToast(msg);
          await loadData();
        }}
        onError={setError}
      />

      <CashReportModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        members={members}
        onReceipt={setActiveReceipt}
      />

      <TariffsModal
        isOpen={isTariffsOpen}
        onClose={() => setIsTariffsOpen(false)}
        isAdmin={isAdmin}
        onChanged={loadData}
        onError={setError}
      />

      <ReceiptModal
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
