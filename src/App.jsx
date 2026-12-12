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
  LayoutDashboard,
  Package,
  Wrench,
  TrendingUp,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Megaphone,
  ShoppingBag,
  Dumbbell,
  Plus,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import ClientSignupModal from './components/ClientSignupModal';
import MemberCardModal from './components/MemberCardModal';
import ImportMembersModal from './components/ImportMembersModal';
import CashReportModal from './components/CashReportModal';
import TariffsModal from './components/TariffsModal';
import ReceiptModal from './components/ReceiptModal';
import SubscriptionsModal from './components/SubscriptionsModal';
import QuickSaleModal from './components/QuickSaleModal';
import PromosAndTrainersModal from './components/PromosAndTrainersModal';
import { ROLES } from './lib/rbac';
import * as Auth from './lib/auth';
import { getMember, listMembers } from './lib/api';
import ClientPWA from './sections/ClientPWA';
import TrainerPortal from './sections/TrainerPortal';
import ReceptionDesk from './sections/ReceptionDesk';
import Warehouse from './sections/Warehouse';
import MaintenanceLog from './sections/MaintenanceLog';
import DirectorPanel from './sections/DirectorPanel';
import StaffPanel from './sections/StaffPanel';
import StoriesAdmin from './sections/StoriesAdmin';
import AuthGate from './components/AuthGate';

function BuiltInClientCabinet({
  session,
  onSwitchToStaff,
  onReceipt,
  showToast,
  promos = [],
  trainers = [],
}) {
  const [authMode, setAuthMode] = useState('register'); // register | login
  const [contactType, setContactType] = useState('email'); // email | phone
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState('');
  const [authErr, setAuthErr] = useState('');

  const [activeTab, setActiveTab] = useState('profile'); // profile | shop | feed
  const [memberProfile, setMemberProfile] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [payments, setPayments] = useState([]);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({});
  const [payMethod, setPayMethod] = useState('kaspi');
  const [ordering, setOrdering] = useState(false);

  const loadClientData = useCallback(async (currentSession, fallbackMeta = {}) => {
    if (!currentSession?.user || !supabase) return;
    try {
      const user = currentSession.user;
      const userEmail = String(user.email || fallbackMeta.email || '');
      const userPhone = String(
        user.phone || user.user_metadata?.phone || fallbackMeta.phone || ''
      );
      const userName = String(
        user.user_metadata?.full_name ||
          fallbackMeta.fullName ||
          (userEmail ? userEmail.split('@')[0] : 'Клиент клуба')
      );

      let mRow = null;
      try {
        const { data: byAuth } = await supabase
          .from('members')
          .select('*')
          .eq('auth_user_id', user.id)
          .maybeSingle();
        mRow = byAuth || null;
      } catch {}

      if (!mRow) {
        try {
          const { data: created } = await supabase
            .from('members')
            .insert([
              {
                full_name: userName,
                phone: userPhone,
                email: userEmail,
                auth_user_id: user.id,
              },
            ])
            .select()
            .maybeSingle();
          mRow = created || null;
        } catch {}
      }

      setMemberProfile(mRow);

      const safeList = async (fn) => {
        try {
          const res = await fn();
          return Array.isArray(res?.data) ? res.data : [];
        } catch {
          return [];
        }
      };

      const [msList, payList, prodList] = await Promise.all([
        mRow
          ? safeList(() =>
              supabase
                .from('memberships')
                .select('*')
                .eq('member_id', mRow.id)
                .order('created_at', { ascending: false })
            )
          : Promise.resolve([]),
        mRow
          ? safeList(() =>
              supabase
                .from('payments')
                .select('*')
                .eq('member_id', mRow.id)
                .order('paid_at', { ascending: false })
                .limit(20)
            )
          : Promise.resolve([]),
        safeList(() => supabase.from('shop_products').select('*').order('created_at')),
      ]);

      setMemberships(msList);
      setPayments(payList);
      setProducts(prodList);
    } catch {}
  }, []);

  useEffect(() => {
    if (session?.user?.id) {
      loadClientData(session);
    }
  }, [session, loadClientData]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!supabase?.auth) {
      setAuthErr('Не настроен клиент Supabase');
      return;
    }
    setAuthBusy(true);
    setAuthErr('');
    setAuthMsg('');
    try {
      if (contactType === 'phone') {
        if (authMode === 'register') {
          const { data, error } = await supabase.auth.signUp({
            phone: phone.trim(),
            password,
            options: {
              data: {
                full_name: fullName.trim() || 'Новый клиент',
                phone: phone.trim(),
              },
            },
          });
          if (error) throw error;
          if (data?.session) {
            await loadClientData(data.session, {
              fullName: fullName.trim(),
              phone: phone.trim(),
            });
          } else {
            setAuthMsg(
              'Заявка отправлена. Если включено SMS-подтверждение, проверьте телефон.'
            );
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            phone: phone.trim(),
            password,
          });
          if (error) throw error;
        }
      } else {
        if (authMode === 'register') {
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: {
                full_name: fullName.trim() || email.trim().split('@')[0],
                phone: phone.trim(),
              },
            },
          });
          if (error) throw error;
          if (data?.session) {
            await loadClientData(data.session, {
              fullName: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
            });
          } else {
            setAuthMsg(
              'Аккаунт создан! Если включено подтверждение почты, проверьте входящие.'
            );
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (error) throw error;
        }
      }
    } catch (err) {
      setAuthErr(err?.message || 'Ошибка входа или регистрации');
    } finally {
      setAuthBusy(false);
    }
  };

  const updateCart = (productId, delta) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[productId] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[productId];
      else copy[productId] = next;
      return copy;
    });
  };

  const cartItems = (products || [])
    .filter((p) => cart[p.id] > 0)
    .map((p) => ({
      ...p,
      qty: cart[p.id],
      lineTotal: Number(p.price || 0) * cart[p.id],
    }));

  const cartTotal = cartItems.reduce((sum, i) => sum + i.lineTotal, 0);

  const handleCheckoutShop = async () => {
    if (!cartItems.length || cartTotal <= 0 || !supabase) return;
    setOrdering(true);
    try {
      const summary = cartItems.map((i) => `${i.title} x${i.qty}`).join(', ');
      const { data: createdPay, error } = await supabase
        .from('payments')
        .insert([
          {
            member_id: memberProfile?.id || null,
            amount: cartTotal,
            method: payMethod,
            entry_type: 'payment',
            sale_category: 'upsell',
            notes: `Магазин клиента: ${summary}`,
          },
        ])
        .select()
        .maybeSingle();
      if (error) throw error;

      setCart({});
      showToast?.(`Заказ оформлен на ${cartTotal.toLocaleString('ru-RU')} ₸`);
      await loadClientData(session);
      if (createdPay && typeof onReceipt === 'function') {
        onReceipt({
          ...createdPay,
          memberName: memberProfile?.full_name || 'Клиент',
          phone: memberProfile?.phone,
          planName: summary,
        });
      }
    } catch (err) {
      showToast?.(err?.message || 'Ошибка оформления заказа');
    } finally {
      setOrdering(false);
    }
  };

  if (!session) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold">Кабинет клиента NomadFiT</h1>
              <p className="text-xs text-zinc-400">
                Регистрация и вход по логину и паролю
              </p>
            </div>
            <button
              type="button"
              onClick={onSwitchToStaff}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-yellow-400 shrink-0"
            >
              Персонал
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthErr('');
                setAuthMsg('');
              }}
              className={`py-2.5 rounded-xl text-xs font-bold border ${
                authMode === 'register'
                  ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              Регистрация
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthErr('');
                setAuthMsg('');
              }}
              className={`py-2.5 rounded-xl text-xs font-bold border ${
                authMode === 'login'
                  ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              Вход
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setContactType('email')}
              className={`py-2 rounded-xl text-xs font-medium border ${
                contactType === 'email'
                  ? 'bg-zinc-800 text-white border-zinc-600'
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800'
              }`}
            >
              По почте
            </button>
            <button
              type="button"
              onClick={() => setContactType('phone')}
              className={`py-2 rounded-xl text-xs font-medium border ${
                contactType === 'phone'
                  ? 'bg-zinc-800 text-white border-zinc-600'
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800'
              }`}
            >
              По телефону
            </button>
          </div>

          {authErr && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {authErr}
            </div>
          )}
          {authMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
              {authMsg}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Имя и фамилия</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Имя Фамилия"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {contactType === 'email' ? (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Телефон</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+77770000000"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {contactType === 'email' && authMode === 'register' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Телефон</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+7 777 000 00 00"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Пароль</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="w-full bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-3 rounded-xl text-sm"
            >
              {authBusy
                ? 'Подождите...'
                : authMode === 'register'
                ? 'Зарегистрироваться'
                : 'Войти'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const currentMs = memberships[0] || null;
  const partnerStories = (promos || []).filter((p) => p.kind === 'partner');

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 sm:p-6 pb-24">
      <header className="max-w-4xl mx-auto border-b border-zinc-800 pb-4 mb-5 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-lg sm:text-xl font-bold">
            {memberProfile?.full_name || 'Кабинет клиента'}
          </h1>
          <p className="text-xs text-zinc-400">
            {memberProfile?.phone || session?.user?.email || 'Nomad Fitness'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSwitchToStaff}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-yellow-400"
          >
            Персонал
          </button>
          <button
            type="button"
            onClick={() => supabase?.auth?.signOut?.()}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300"
          >
            Выйти
          </button>
        </div>
      </header>

      <nav className="max-w-4xl mx-auto grid grid-cols-3 gap-2 mb-5">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`py-2.5 px-3 rounded-xl text-xs font-bold border ${
            activeTab === 'profile'
              ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          Абонемент
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className={`py-2.5 px-3 rounded-xl text-xs font-bold border ${
            activeTab === 'shop'
              ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          Магазин {cartTotal > 0 ? `(${cartTotal.toLocaleString('ru-RU')}₸)` : ''}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className={`py-2.5 px-3 rounded-xl text-xs font-bold border ${
            activeTab === 'feed'
              ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          Акции и тренеры
        </button>
      </nav>

      <main className="max-w-4xl mx-auto space-y-4">
        {activeTab === 'profile' && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <div className="text-xs text-zinc-400">Текущий абонемент</div>
              {currentMs ? (
                <>
                  <div className="text-xl font-bold text-yellow-400">{currentMs.plan_name}</div>
                  <div className="text-sm text-zinc-200">
                    До: <strong>{currentMs.end_date}</strong> · Статус:{' '}
                    <strong>{currentMs.status}</strong>
                  </div>
                  {currentMs.remaining_visits !== null &&
                    currentMs.remaining_visits !== undefined && (
                      <div className="text-sm text-emerald-300">
                        Остаток визитов: <strong>{currentMs.remaining_visits}</strong>
                      </div>
                    )}
                </>
              ) : (
                <div className="text-sm text-zinc-400">Абонемент пока не оформлен</div>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <div className="text-sm font-bold">Мои оплаты и покупки</div>
              {payments.length === 0 ? (
                <div className="text-xs text-zinc-500">Оплат пока нет</div>
              ) : (
                payments.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs"
                  >
                    <span>{p.notes || 'Оплата услуг'}</span>
                    <strong className="text-yellow-400">
                      {Number(p.amount || 0).toLocaleString('ru-RU')} ₸
                    </strong>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'shop' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {products.map((prod) => {
                const qty = cart[prod.id] || 0;
                return (
                  <div
                    key={prod.id}
                    className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm">{prod.title}</div>
                      {prod.description && (
                        <div className="text-xs text-zinc-400 mt-0.5">{prod.description}</div>
                      )}
                      <div className="text-sm font-bold text-yellow-400 mt-1.5">
                        {Number(prod.price || 0).toLocaleString('ru-RU')} ₸
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {qty > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateCart(prod.id, -1)}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-xs"
                          >
                            -
                          </button>
                          <span className="text-xs font-bold w-4 text-center">{qty}</span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => updateCart(prod.id, 1)}
                        className="px-3 py-2 rounded-xl bg-yellow-400 text-zinc-950 font-bold text-xs"
                      >
                        В корзину
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {cartItems.length > 0 && (
              <div className="p-4 rounded-2xl bg-zinc-900 border border-yellow-400/40 flex flex-wrap items-center justify-between gap-3">
                <div className="font-bold text-sm">
                  Итого: {cartTotal.toLocaleString('ru-RU')} ₸
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="kaspi">Kaspi QR</option>
                    <option value="card">Карта</option>
                    <option value="cash">Наличные</option>
                  </select>
                  <button
                    type="button"
                    disabled={ordering}
                    onClick={handleCheckoutShop}
                    className="px-4 py-2 rounded-xl bg-emerald-400 text-zinc-950 font-bold text-xs"
                  >
                    {ordering ? 'Оформляем...' : 'Оплатить'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'feed' && (
          <div className="space-y-4">
            {partnerStories.length > 0 && (
              <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
                <div className="text-xs font-bold text-amber-300">Сторис партнёров</div>
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {partnerStories.map((st) => (
                    <div
                      key={st.id}
                      className="shrink-0 w-52 p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5"
                    >
                      <div className="font-bold text-xs">{st.partner_name || st.title}</div>
                      <div className="text-xs text-zinc-300">
                        {st.story_caption || st.description || st.title}
                      </div>
                      {st.instagram_url && (
                        <a
                          href={st.instagram_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-[11px] text-pink-400 hover:underline"
                        >
                          Instagram
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <div className="text-xs font-bold text-yellow-300">Акции клуба</div>
              {promos.length === 0 ? (
                <div className="text-xs text-zinc-500">Акций пока нет</div>
              ) : (
                promos.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">{p.title}</span>
                      {p.badge && (
                        <span className="px-2 py-0.5 rounded-lg bg-yellow-400/15 text-yellow-300 text-xs font-bold">
                          {p.badge}
                        </span>
                      )}
                    </div>
                    {p.description && <p className="text-xs text-zinc-300">{p.description}</p>}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <div className="text-xs font-bold text-sky-300">Тренеры, слоты и цены</div>
              {trainers.length === 0 ? (
                <div className="text-xs text-zinc-500">Тренеры пока не добавлены</div>
              ) : (
                trainers.map((tr) => (
                  <div
                    key={tr.id}
                    className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-sm">{tr.full_name}</div>
                      <div className="text-xs text-zinc-400">{tr.specialization}</div>
                      {tr.available_slots && (
                        <div className="text-xs text-emerald-300 mt-0.5">
                          Окна: {tr.available_slots}
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-right">
                      <div className="font-bold text-yellow-400">
                        Разовая: {Number(tr.price_single || 0).toLocaleString('ru-RU')} ₸
                      </div>
                      <div className="text-zinc-400">
                        8 занятий: {Number(tr.price_pack8 || 0).toLocaleString('ru-RU')} ₸
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

/* ===================== NOMAD UI: вспомогательные части ===================== */

// roles: кому показывать вкладку (v4.0 RBAC); без roles — всем сотрудникам
const TABS = [
  { id: 'overview', label: 'Обзор', short: 'Обзор', Icon: LayoutDashboard },
  { id: 'clients', label: 'Клиенты', short: 'Клиенты', Icon: Users, roles: ['owner', 'admin'] },
  { id: 'reception', label: 'Ресепшен', short: 'Ресепшен', Icon: ScanLine, roles: ['owner', 'admin'] },
  { id: 'promos', label: 'Реклама и партнёры', short: 'Реклама', Icon: Megaphone },
  { id: 'shop', label: 'Магазин и бар', short: 'Магазин', Icon: ShoppingBag },
  { id: 'team', label: 'Тренеры и тарифы', short: 'Тренеры', Icon: Dumbbell, roles: ['owner', 'admin'] },
  { id: 'trainer', label: 'Портал тренера', short: 'Тренер', Icon: Dumbbell, roles: ['owner', 'trainer'] },
  { id: 'warehouse', label: 'Склад А/Б', short: 'Склад', Icon: Package, roles: ['owner', 'admin', 'tech'] },
  { id: 'maintenance', label: 'Поломки и хоззадачи', short: 'Поломки', Icon: Wrench, roles: ['owner', 'admin', 'trainer', 'tech'] },
  { id: 'director', label: 'Панель руководителя', short: 'Финансы', Icon: TrendingUp, roles: ['owner'] },
  { id: 'stories', label: 'Сторис и акции', short: 'Сторис', Icon: Sparkles, roles: ['owner', 'admin'] },
  { id: 'staff', label: 'Персонал', short: 'Персонал', Icon: ShieldCheck, roles: ['owner'] },
];

const tabsForRole = (role) => TABS.filter((t) => !t.roles || !role || role === 'developer' || t.roles.includes(role));

const initialsOf = (s = '') =>
  String(s)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase() || 'NF';

const fmtShortDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) : null;

function Kpi({ value, label, hint, accent, onClick }) {
  const interactive = typeof onClick === 'function';
  const Tag = interactive ? 'button' : 'div';
  const props = interactive ? { type: 'button', onClick } : {};
  return (
    <Tag {...props} className={`card p-4 text-left w-full ${interactive ? 'card-hover' : ''}`}>
      <div
        className={`text-2xl sm:text-3xl font-black tracking-tight ${
          accent ? 'text-yellow-400' : 'text-zinc-100'
        }`}
      >
        {value}
      </div>
      <div className="text-xs text-zinc-400 mt-1">{label}</div>
      {hint && <div className="text-xs font-bold text-yellow-400 mt-2">{hint}</div>}
    </Tag>
  );
}

function SectionHead({ title, sub, action }) {
  return (
    <div className="section-bar flex items-end justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h2 className="section-title">{title}</h2>
        {sub && <p className="text-xs text-zinc-400 mt-0.5">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

function StoryBubble({ label, children, onClick, dashed }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] active:scale-95 transition"
    >
      <span
        className={`w-14 h-14 rounded-full flex items-center justify-center bg-zinc-900 text-yellow-400 font-black text-xs border-2 ${
          dashed ? 'border-dashed border-yellow-400/70' : 'border-yellow-400'
        }`}
      >
        {children}
      </span>
      <span className="text-[11px] text-zinc-400 truncate w-full text-center">{label}</span>
    </button>
  );
}

function EmptyState({ text, children }) {
  return (
    <div className="card p-8 text-center text-sm text-zinc-400 space-y-4">
      <div>{text}</div>
      {children}
    </div>
  );
}


const getDbMembers = () => listMembers();

export default function App() {
  const [viewMode, setViewMode] = useState('staff'); // staff | client
  const [authTick, setAuthTick] = useState(0); // триггер перерендова после входа/выхода
  const localCtx = !isSupabaseConfigured ? Auth.currentUser() : null;
  const activeUser = !isSupabaseConfigured
    ? (localCtx ? localCtx.user : null)
    : { role: 'admin', name: (session && session.user && session.user.email) || 'Сотрудник' };
  const activeRole = activeUser ? activeUser.role : null;
  const [tab, setTab] = useState('overview'); // overview | clients | promos | shop | team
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

  // Локальный режим: своя авторизация — чистый старт, первый пользователь = Владелец
  if (!isSupabaseConfigured && !localCtx) {
    return <AuthGate onAuthed={() => { setAuthTick((t) => t + 1); setTab('overview'); }} notify={showToast} />;
  }
  if (!isSupabaseConfigured && localCtx.user.role === 'client') {
    return (
      <div className="min-h-screen bg-zinc-950 pb-10">
        <div className="flex justify-end max-w-5xl mx-auto px-4 pt-3">
          <button
            type="button"
            onClick={() => { Auth.logout(); setAuthTick((t) => t + 1); }}
            className="btn btn-secondary btn-sm"
          >
            Выйти из кабинета
          </button>
        </div>
        <ClientPWA
          member={localCtx.member}
          onOpenCoachPro={() => showToast('Мост с CoachPro: личная карточка открывается защищённым API')}
        />
      </div>
    );
  }

  if (viewMode === 'client') {
    // Легальный предпросмотр PWA — только для Владельца/Разработчика (локальный режим)
    if (!isSupabaseConfigured) {
      const previewMember = localCtx && (getDbMembers()[0] || localCtx.member);
      return (
        <div className="min-h-screen bg-zinc-950 pb-10">
          <div className="flex justify-end max-w-5xl mx-auto px-4 pt-3 gap-2">
            {Auth.isStaffManager(activeUser) && (
              <button type="button" onClick={() => setViewMode('staff')} className="btn btn-secondary btn-sm">
                <ShieldCheck className="w-4 h-4" /> Выйти из предпросмотра
              </button>
            )}
          </div>
          <ClientPWA
            member={previewMember}
            onOpenCoachPro={() => showToast('Мост с CoachPro: личная карточка открывается защищённым API')}
          />
        </div>
      );
    }
    return (
      <>
        <BuiltInClientCabinet
          session={session}
          onSwitchToStaff={() => setViewMode('staff')}
          onReceipt={setActiveReceipt}
          showToast={showToast}
          promos={promos}
          trainers={trainers}
        />
        <ReceiptModal
          receipt={activeReceipt}
          onClose={() => setActiveReceipt(null)}
        />
      </>
    );
  }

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
        <div className="w-full max-w-sm card p-6 shadow-xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg shrink-0">
              NF
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight">NOMAD Fitness CRM</h1>
              <p className="text-xs text-zinc-400">STRONG COMMUNITY · вход для персонала</p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Email сотрудника</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@nomadfitness.kz"
                className="input"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Пароль</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="input"
              />
            </div>
            <button type="submit" disabled={loginSubmitting} className="btn btn-primary w-full">
              <Lock className="w-4 h-4" />
              <span>{loginSubmitting ? 'Входим...' : 'Войти в CRM'}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => setViewMode('client')}
            className="btn btn-ghost btn-sm w-full"
          >
            Я клиент — открыть кабинет клиента
          </button>
        </div>
      </div>
    );
  }

  const goClients = (filter) => {
    setStatusFilter(filter);
    setTab('clients');
  };
  const openPromos = () => {
    setPtModalTab('promos');
    setPtModalOpen(true);
  };
  const openTrainers = () => {
    setPtModalTab('trainers');
    setPtModalOpen(true);
  };

  const attention = [
    { id: 'expiring', label: 'Истекают ≤3 дн.', n: stats.expiring, cls: 'text-amber-300' },
    { id: 'expired', label: 'Просрочены', n: stats.expired, cls: 'text-rose-400' },
    { id: 'inactive', label: 'Давно не были', n: stats.inactive, cls: 'text-zinc-100' },
    { id: 'frozen', label: 'Заморожены', n: stats.frozen, cls: 'text-sky-400' },
  ];

  const tabCount = (id) => {
    if (id === 'clients') return ` (${members.length})`;
    if (id === 'promos') return ` (${promos.length})`;
    return '';
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-28 md:pb-10">
      {toast && (
        <div className="fixed bottom-24 md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-50 flex items-center gap-2 bg-yellow-400 text-zinc-950 font-bold px-4 py-3 rounded-xl shadow-lg">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* ===== Шапка ===== */}
      <header className="sticky top-0 z-30 bg-zinc-950/95 backdrop-blur border-b border-zinc-800">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-lg shrink-0">
              NF
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight leading-tight truncate">
                NOMAD Fitness CRM
              </h1>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                STRONG COMMUNITY · {session.user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="badge badge-outline hidden sm:inline-flex uppercase tracking-wide whitespace-nowrap">
              {activeUser && ROLES[activeUser.role] ? ROLES[activeUser.role].short : isAdmin ? 'Администратор' : 'Сотрудник'}
            </span>
            {!isSupabaseConfigured && Auth.isStaffManager(activeUser) && (
              <button
                type="button"
                onClick={() => {
                  if (!getDbMembers().length) { showToast('Нет клиентов для предпросмотра — зарегистрируйте на ресепшене'); return; }
                  setViewMode('client');
                }}
                className="btn btn-secondary btn-sm"
                title="Предпросмотр кабинета резидента"
              >
                <span className="hidden sm:inline">Предпросмотр PWA</span>
                <span className="sm:hidden">PWA</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!isSupabaseConfigured) {
                  Auth.logout();
                  setViewMode('staff');
                  setAuthTick((t) => t + 1);
                } else {
                  handleLogout();
                }
              }}
              aria-label="Выйти"
              className="btn btn-secondary btn-icon"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Вкладки для планшета и компьютера */}
        <nav className="hidden md:flex max-w-5xl mx-auto px-4 pb-3 gap-2 overflow-x-auto no-scrollbar">
          {tabsForRole(activeRole).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`tab ${tab === t.id ? 'tab-active' : ''}`}
            >
              {t.label}
              {tabCount(t.id)}
            </button>
          ))}
        </nav>
      </header>

      <div className="max-w-5xl mx-auto px-4 pt-4 space-y-5">
        {/* ===== Быстрые действия (на любой вкладке) ===== */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
          <button type="button" onClick={() => setIsSignupOpen(true)} className="btn btn-primary">
            <Plus className="w-4 h-4" />
            <span>Регистрация клиента</span>
          </button>
          <button type="button" onClick={() => setIsQuickSaleOpen(true)} className="btn btn-secondary">
            Продажа / Долг
          </button>
          <button type="button" onClick={() => setViewMode('client')} className="btn btn-secondary">
            Кабинет клиента
          </button>
          <button type="button" onClick={() => setIsImportOpen(true)} className="btn btn-secondary">
            Импорт базы
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => setError('')} className="btn btn-danger btn-sm">
              Закрыть
            </button>
          </div>
        )}

        {/* ===================== ОБЗОР ===================== */}
        {tab === 'staff' && <StaffPanel user={activeUser} />}
        {tab === 'stories' && <StoriesAdmin user={activeUser} />}
        {tab === 'trainer' && <TrainerPortal user={activeUser} />}
        {tab === 'reception' && <ReceptionDesk user={activeUser} />}
        {tab === 'warehouse' && <Warehouse user={activeUser} />}
        {tab === 'maintenance' && <MaintenanceLog user={activeUser} />}
        {tab === 'director' && <DirectorPanel user={activeUser} />}

        {tab === 'overview' && (
          <div className="space-y-5">
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Kpi
                value={stats.active}
                label={`Активных абонементов из ${members.length}`}
                onClick={() => goClients('active')}
              />
              <Kpi
                value={todayVisits}
                label="Посещений зала сегодня"
                onClick={() => setIsReportOpen(true)}
              />
              <Kpi
                value={`${todayRevenue.toLocaleString('ru-RU')} ₸`}
                label="Касса за сегодня"
                accent
                onClick={() => setIsReportOpen(true)}
              />
              <Kpi
                value={isAdmin ? `${monthTotal.toLocaleString('ru-RU')} ₸` : 'Скрыто'}
                label="Выручка за месяц"
                hint={isAdmin ? 'Открыть финансовый отчёт →' : 'Отчёт по смене →'}
                onClick={() => setIsReportOpen(true)}
              />
            </section>

            <section>
              <SectionHead title="Требуют внимания" sub="Нажмите, чтобы открыть список клиентов" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {attention.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => goClients(a.id)}
                    className="card card-hover p-3.5 text-left"
                  >
                    <div className={`text-2xl font-black ${a.cls}`}>{a.n}</div>
                    <div className="text-xs text-zinc-400 mt-0.5">{a.label}</div>
                  </button>
                ))}
              </div>
            </section>

            {stats.followUp.length > 0 && (
              <section>
                <SectionHead
                  title={`Напомнить о продлении (${stats.followUp.length})`}
                  sub="Истекающие и недавно просроченные абонементы"
                />
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 md:mx-0 md:px-0">
                  {stats.followUp.map(({ member, ms, meta }) => {
                    const wa = String(member.phone || '').replace(/\D/g, '');
                    return (
                      <div
                        key={member.id}
                        className="card shrink-0 w-[240px] p-3.5 space-y-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(member.id)}
                          className="text-left w-full"
                        >
                          <div className="font-bold text-sm truncate">{member.full_name}</div>
                          <div className="text-xs text-amber-300 mt-0.5">
                            {meta.label} · до {ms?.end_date}
                          </div>
                        </button>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedMemberId(member.id)}
                            className="btn btn-primary btn-sm flex-1"
                          >
                            Продлить
                          </button>
                          {wa && (
                            <a
                              href={`https://wa.me/${wa}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Написать в WhatsApp"
                              className="btn btn-secondary btn-sm btn-icon text-emerald-400"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section>
              <button
                type="button"
                onClick={() => setIsSubsOpen(true)}
                className="card card-hover w-full p-4 flex items-center justify-between gap-3 text-left"
              >
                <div>
                  <div className="text-sm font-bold">Подписки ({subscriptions.length})</div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    Автоплатежи и рассрочки клиентов
                  </div>
                </div>
                {stats.pastDueSubs > 0 ? (
                  <span className="badge bg-rose-500/10 text-rose-400 border-rose-500/30">
                    Ошибок оплаты: {stats.pastDueSubs}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-yellow-400">Открыть →</span>
                )}
              </button>
            </section>
          </div>
        )}

        {/* ===================== КЛИЕНТЫ ===================== */}
        {tab === 'clients' && (
          <section className="space-y-3">
            <SectionHead
              title={`База клиентов клуба (${members.length})`}
              action={
                <button
                  type="button"
                  onClick={() => setIsSignupOpen(true)}
                  className="btn btn-primary btn-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Новый клиент</span>
                </button>
              }
            />

            <div className="relative">
              <Search className="w-5 h-5 text-zinc-500 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по ФИО, телефону или заметке"
                className="input pl-12"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
              {[
                { id: 'all', label: `Все (${members.length})` },
                { id: 'active', label: `Активные (${stats.active})` },
                { id: 'expiring', label: `Истекают ≤3 дн. (${stats.expiring})` },
                { id: 'inactive', label: `Давно не были (${stats.inactive})` },
                { id: 'frozen', label: `Заморозка (${stats.frozen})` },
                { id: 'expired', label: `Просрочены (${stats.expired})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`chip ${statusFilter === f.id ? 'chip-active' : ''}`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="text-center py-12 text-zinc-500 text-sm">Загрузка базы клиентов...</div>
            ) : filteredMembers.length === 0 ? (
              <EmptyState text="По выбранному фильтру клиентов нет." />
            ) : (
              <div className="space-y-2.5">
                {filteredMembers.map((member) => {
                  const ms = getActiveMembership(member);
                  const meta = getMembershipMeta(ms);
                  const memberSub = subscriptions.find(
                    (s) => s.member_id === member.id && (s.status === 'active' || s.status === 'past_due')
                  );
                  const lastVisit = fmtShortDate(lastVisitByMember[member.id]);

                  let actionBtn;
                  if (meta.key === 'frozen') {
                    actionBtn = (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMemberId(member.id);
                        }}
                        className="btn btn-secondary w-full sm:w-auto"
                      >
                        Разморозить
                      </button>
                    );
                  } else if (meta.key === 'expired') {
                    actionBtn = (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMemberId(member.id);
                        }}
                        className="btn btn-outline w-full sm:w-auto"
                      >
                        Принять оплату
                      </button>
                    );
                  } else {
                    actionBtn = (
                      <button
                        type="button"
                        onClick={(e) => handleCheckIn(member, e)}
                        className="btn btn-primary w-full sm:w-auto"
                      >
                        Отметить вход
                      </button>
                    );
                  }

                  return (
                    <div
                      key={member.id}
                      onClick={() => setSelectedMemberId(member.id)}
                      className="card card-hover p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-zinc-950 border border-zinc-800 text-yellow-400 font-black text-sm flex items-center justify-center shrink-0">
                          {initialsOf(member.full_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-base leading-tight">{member.full_name}</span>
                            <span className={`badge ${meta.cls}`}>{meta.label}</span>
                            {memberSub && (
                              <span
                                className={`badge ${
                                  memberSub.status === 'past_due'
                                    ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                    : 'badge-outline'
                                }`}
                              >
                                Подписка {memberSub.completed_cycles}/{memberSub.total_cycles}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-x-4 gap-y-1 text-xs text-zinc-400 mt-1.5 flex-wrap">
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
                            {lastVisit && <span>Был: {lastVisit}</span>}
                            {member.notes && (
                              <span className="flex items-center gap-1 text-yellow-300/80">
                                <StickyNote className="w-3 h-3 shrink-0" />
                                {member.notes}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {actionBtn}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ===================== РЕКЛАМА И ПАРТНЁРЫ ===================== */}
        {tab === 'promos' && (
          <section className="space-y-4">
            <SectionHead
              title="Акции клуба и партнёры"
              sub="Отображается в личном кабинете всех держателей карт NOMAD"
              action={
                <button type="button" onClick={openPromos} className="btn btn-primary btn-sm">
                  <Plus className="w-4 h-4" />
                  <span>Добавить сторис / пост</span>
                </button>
              }
            />

            <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
              <StoryBubble label="Создать" dashed onClick={openPromos}>
                <Plus className="w-5 h-5" />
              </StoryBubble>
              {promos.map((p) => (
                <StoryBubble
                  key={p.id}
                  label={p.partner_name || p.title}
                  onClick={openPromos}
                >
                  {initialsOf(p.partner_name || p.title)}
                </StoryBubble>
              ))}
            </div>

            {promos.length === 0 ? (
              <EmptyState text="Пока нет акций и сторис. Добавьте первую публикацию.">
                <button type="button" onClick={openPromos} className="btn btn-primary">
                  <Plus className="w-4 h-4" />
                  <span>Добавить сторис / пост</span>
                </button>
              </EmptyState>
            ) : (
              <div className="space-y-3">
                {promos.map((p) => (
                  <article key={p.id} className="card p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-zinc-400 truncate">
                        <span className="font-bold text-zinc-100">
                          {p.kind === 'partner' && p.partner_name
                            ? `Партнёр: ${p.partner_name}`
                            : 'NOMAD Fitness'}
                        </span>
                        {p.created_at && <> · {fmtShortDate(p.created_at)}</>}
                      </div>
                      {p.badge && <span className="badge badge-accent shrink-0">{p.badge}</span>}
                    </div>
                    <div className="rounded-xl bg-zinc-950 border-l-4 border-yellow-400 p-3.5">
                      <div className="font-bold text-yellow-400 text-sm">{p.title}</div>
                      {p.description && (
                        <p className="text-sm text-zinc-300 mt-1 whitespace-pre-line">{p.description}</p>
                      )}
                    </div>
                    {p.instagram_url && (
                      <a
                        href={p.instagram_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-yellow-400 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Открыть в Instagram →</span>
                      </a>
                    )}
                  </article>
                ))}
                <button type="button" onClick={openPromos} className="btn btn-secondary w-full">
                  Редактировать акции и сторис
                </button>
              </div>
            )}
          </section>
        )}

        {/* ===================== МАГАЗИН И БАР ===================== */}
        {tab === 'shop' && (
          <section className="space-y-4">
            <SectionHead
              title="Магазин и фитнес-бар NOMAD"
              sub="Витрина с КБЖУ, остатками и ценами"
            />
            <EmptyState text="Витрина товаров с КБЖУ и остатками появится на этапе 4. Пока продажу и запись в долг можно оформить здесь:">
              <button
                type="button"
                onClick={() => setIsQuickSaleOpen(true)}
                className="btn btn-primary"
              >
                Продажа / Долг
              </button>
            </EmptyState>
          </section>
        )}

        {/* ===================== ТРЕНЕРЫ И ТАРИФЫ ===================== */}
        {tab === 'team' && (
          <div className="space-y-6">
            <section className="space-y-3">
              <SectionHead
                title={`Тренеры (${trainers.length})`}
                sub="Цены, свободные окна и запись клиентов"
                action={
                  <button type="button" onClick={openTrainers} className="btn btn-primary btn-sm">
                    <Plus className="w-4 h-4" />
                    <span>Тренеры и запись</span>
                  </button>
                }
              />
              {trainers.length === 0 ? (
                <EmptyState text="Тренеры пока не добавлены.">
                  <button type="button" onClick={openTrainers} className="btn btn-primary">
                    Добавить тренера
                  </button>
                </EmptyState>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {trainers.map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={openTrainers}
                      className="card card-hover p-4 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-zinc-950 border border-zinc-800 text-yellow-400 font-black text-sm flex items-center justify-center shrink-0">
                          {initialsOf(tr.full_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{tr.full_name}</div>
                          {tr.available_slots && (
                            <div className="text-xs text-emerald-400 truncate">{tr.available_slots}</div>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-black text-yellow-400">
                          {Number(tr.price_single || 0).toLocaleString('ru-RU')} ₸
                        </div>
                        <div className="text-[11px] text-zinc-500">разовая</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <SectionHead title="Тарифы и подписки" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsTariffsOpen(true)}
                  className="card card-hover p-4 text-left"
                >
                  <div className="text-sm font-bold">Тарифы ({tariffs.length})</div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    {isAdmin ? 'Цены и условия абонементов' : 'Просмотр цен и условий'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSubsOpen(true)}
                  className="card card-hover p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-bold">Подписки ({subscriptions.length})</div>
                    {stats.pastDueSubs > 0 && (
                      <span className="badge bg-rose-500/10 text-rose-400 border-rose-500/30">
                        {stats.pastDueSubs} ош.
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">Автоплатежи и рассрочки</div>
                </button>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* ===== Нижняя навигация (телефон) ===== */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-zinc-950/95 backdrop-blur border-t border-zinc-800 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5">
          {tabsForRole(activeRole).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-semibold transition ${
                  active ? 'text-yellow-400' : 'text-zinc-500'
                }`}
              >
                {active && <span className="absolute top-0 inset-x-5 h-0.5 rounded-full bg-yellow-400" />}
                <t.Icon className="w-5 h-5" />
                <span>{t.short}</span>
              </button>
            );
          })}
        </div>
      </nav>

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
        onOpenMember={(id) => {
          setIsSignupOpen(false);
          setSelectedMemberId(id);
        }}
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
        onOpenMember={(id) => {
          setIsQuickSaleOpen(false);
          setSelectedMemberId(id);
        }}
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
