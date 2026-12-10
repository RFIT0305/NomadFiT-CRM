import React, { useEffect, useMemo, useState } from 'react';
import {
  ShoppingCart,
  Sparkles,
  Dumbbell,
  User,
  LogOut,
  ExternalLink,
  CheckCircle2,
  Plus,
  Minus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function ClientPortalView({
  session,
  onSwitchToStaff,
  onReceipt,
}) {
  // По умолчанию открываем вкладку регистрации на экране логина/пароля,
  // чтобы новый клиент мог сразу зарегистрироваться сам или переключиться на «Вход»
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
  const [promos, setPromos] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [cart, setCart] = useState({});
  const [payMethod, setPayMethod] = useState('kaspi');
  const [ordering, setOrdering] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const ensureAndLoadClientData = async (currentSession, fallbackMeta = {}) => {
    if (!currentSession || !supabase) return;
    try {
      const userEmail = currentSession.user.email || fallbackMeta.email || '';
      const userPhone =
        currentSession.user.phone ||
        currentSession.user.user_metadata?.phone ||
        fallbackMeta.phone ||
        '';
      const userName =
        currentSession.user.user_metadata?.full_name ||
        fallbackMeta.fullName ||
        (userEmail ? userEmail.split('@')[0] : 'Клиент клуба');

      let mRow = null;
      try {
        const { data: linkedId } = await supabase.rpc('link_member_by_contact', {
          p_email: userEmail,
          p_phone: userPhone,
        });
        if (linkedId) {
          const { data } = await supabase
            .from('members')
            .select('*')
            .eq('id', linkedId)
            .maybeSingle();
          mRow = data || null;
        }
      } catch {
        // Если RPC ещё не создан, пробуем найти или создать напрямую
      }

      if (!mRow) {
        const { data: existingByAuth } = await supabase
          .from('members')
          .select('*')
          .eq('auth_user_id', currentSession.user.id)
          .maybeSingle();
        mRow = existingByAuth || null;
      }

      if (!mRow) {
        const { data: created } = await supabase
          .from('members')
          .insert([
            {
              full_name: userName,
              phone: userPhone,
              email: userEmail,
              auth_user_id: currentSession.user.id,
            },
          ])
          .select()
          .single();
        mRow = created || null;
      }

      setMemberProfile(mRow);

      const [
        { data: msData },
        { data: payData },
        { data: prodData },
        { data: prData },
        { data: trData },
      ] = await Promise.all([
        mRow
          ? supabase
              .from('memberships')
              .select('*')
              .eq('member_id', mRow.id)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
        mRow
          ? supabase
              .from('payments')
              .select('*')
              .eq('member_id', mRow.id)
              .order('paid_at', { ascending: false })
              .limit(20)
          : Promise.resolve({ data: [] }),
        supabase.from('shop_products').select('*').eq('in_stock', true).order('created_at'),
        supabase.from('promo_offers').select('*').eq('is_active', true).order('created_at', { ascending: false }),
        supabase.from('trainers').select('*').eq('is_active', true).order('created_at', { ascending: false }),
      ]);

      setMemberships(msData || []);
      setPayments(payData || []);
      setProducts(prodData || []);
      setPromos(prData || []);
      setTrainers(trData || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (session) {
      ensureAndLoadClientData(session);
    }
  }, [session?.user?.id]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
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
            await ensureAndLoadClientData(data.session, {
              fullName: fullName.trim(),
              phone: phone.trim(),
            });
          } else {
            setAuthMsg('Регистрация отправлена. Если включено подтверждение по SMS, введите код.');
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
            await ensureAndLoadClientData(data.session, {
              fullName: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
            });
          } else {
            setAuthMsg('Аккаунт создан! Подтвердите почту по ссылке из письма и войдите.');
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
      setAuthErr(err.message || 'Ошибка входа или регистрации');
    } finally {
      setAuthBusy(false);
    }
  };

  const updateCart = (productId, delta) => {
    setCart((prev) => {
      const nextCount = Math.max(0, (prev[productId] || 0) + delta);
      const copy = { ...prev };
      if (nextCount === 0) delete copy[productId];
      else copy[productId] = nextCount;
      return copy;
    });
  };

  const cartItems = useMemo(() => {
    return products
      .filter((p) => cart[p.id] > 0)
      .map((p) => ({
        ...p,
        qty: cart[p.id],
        lineTotal: Number(p.price || 0) * cart[p.id],
      }));
  }, [products, cart]);

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.lineTotal, 0),
    [cartItems]
  );

  const handleCheckoutShop = async () => {
    if (!cartItems.length || cartTotal <= 0) return;
    setOrdering(true);
    try {
      const summaryText = cartItems.map((i) => `${i.title} ×${i.qty}`).join(', ');
      const { data: createdPay, error } = await supabase
        .from('payments')
        .insert([
          {
            member_id: memberProfile?.id || null,
            amount: cartTotal,
            method: payMethod,
            entry_type: 'payment',
            sale_category: 'upsell',
            notes: `Магазин клиента: ${summaryText}`,
          },
        ])
        .select()
        .single();
      if (error) throw error;

      setCart({});
      showToast(`Заказ оформлен на ${cartTotal.toLocaleString('ru-RU')} ₸`);
      await ensureAndLoadClientData(session);

      if (onReceipt) {
        onReceipt({
          ...createdPay,
          memberName: memberProfile?.full_name || 'Клиент',
          phone: memberProfile?.phone,
          planName: summaryText,
        });
      }
    } catch (err) {
      showToast(err.message || 'Ошибка оформления заказа');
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
                Самостоятельная регистрация и вход по логину и паролю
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
              По почте (Email)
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
                <label className="block text-xs text-zinc-400 mb-1">Ваше имя и фамилия</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Например: Алексей Смирнов"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            {contactType === 'email' ? (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Логин (Email)</label>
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
                <label className="block text-xs text-zinc-400 mb-1">Номер телефона</label>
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
                <label className="block text-xs text-zinc-400 mb-1">Телефон (для связи и привязки абонемента)</label>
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
                ? 'Зарегистрироваться в клубе'
                : 'Войти в кабинет'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const currentMs = memberships[0] || null;
  const partnerStories = promos.filter((p) => p.kind === 'partner');

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 sm:p-6 pb-24">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-yellow-400 text-zinc-950 font-semibold px-4 py-3 rounded-xl shadow-lg">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <header className="max-w-4xl mx-auto border-b border-zinc-800 pb-4 mb-5 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-lg sm:text-xl font-bold">
            {memberProfile?.full_name || 'Кабинет клиента'}
          </h1>
          <p className="text-xs text-zinc-400">
            {memberProfile?.phone || session.user.email || 'Nomad Fitness'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onSwitchToStaff}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-yellow-400 shrink-0"
          >
            Режим персонала
          </button>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>
        </div>
      </header>

      <nav className="max-w-4xl mx-auto grid grid-cols-3 gap-2 mb-5">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold border ${
            activeTab === 'profile'
              ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          <User className="w-4 h-4 shrink-0" />
          <span>Мой абонемент</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold border ${
            activeTab === 'shop'
              ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          <span>Магазин {cartTotal > 0 ? `(${cartTotal.toLocaleString('ru-RU')}₸)` : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold border ${
            activeTab === 'feed'
              ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>Акции и тренеры</span>
        </button>
      </nav>

      <main className="max-w-4xl mx-auto space-y-4">
        {activeTab === 'profile' && (
          <>
            <div className="p-5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2">
              <div className="text-xs text-zinc-400">Текущий абонемент</div>
              {currentMs ? (
                <>
                  <div className="text-xl font-bold text-yellow-400">{currentMs.plan_name}</div>
                  <div className="text-sm text-zinc-200">
                    Действует до: <strong>{currentMs.end_date}</strong> · Статус:{' '}
                    <strong>{currentMs.status}</strong>
                  </div>
                  {currentMs.remaining_visits !== null && (
                    <div className="text-sm text-emerald-300">
                      Остаток визитов: <strong>{currentMs.remaining_visits}</strong>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-sm text-zinc-400">
                  Активный абонемент пока не оформлен — обратитесь на ресепшен или оформите доп. услуги в магазине.
                </div>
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
                    <div>
                      <div className="font-semibold text-zinc-200">{p.notes || 'Оплата услуг клуба'}</div>
                      <div className="text-zinc-500">
                        {new Date(p.paid_at).toLocaleDateString('ru-RU')}
                      </div>
                    </div>
                    <div className="font-bold text-yellow-400">
                      {Number(p.amount).toLocaleString('ru-RU')} ₸
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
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
                            className="p-2 rounded-lg bg-zinc-800 text-zinc-200"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-bold w-4 text-center">{qty}</span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => updateCart(prod.id, 1)}
                        className="px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold text-xs inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>В корзину</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {cartItems.length > 0 && (
              <div className="p-4 rounded-2xl bg-zinc-900 border border-yellow-400/40 space-y-3">
                <div className="font-bold text-sm">
                  Корзина · Итого: {cartTotal.toLocaleString('ru-RU')} ₸
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="kaspi">Kaspi QR / Перевод</option>
                    <option value="card">Банковская карта</option>
                    <option value="cash">Наличные на ресепшене</option>
                  </select>
                  <button
                    type="button"
                    disabled={ordering}
                    onClick={handleCheckoutShop}
                    className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-xs"
                  >
                    {ordering ? 'Оформляем...' : 'Оплатить заказ'}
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
                      <div className="font-bold text-xs text-white">
                        {st.partner_name || st.title}
                      </div>
                      <div className="text-xs text-zinc-300">
                        {st.story_caption || st.description || st.title}
                      </div>
                      {st.instagram_url && (
                        <a
                          href={st.instagram_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-pink-400 hover:underline pt-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Instagram</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-2.5">
              <div className="text-xs font-bold text-yellow-300">Лента акций клуба</div>
              {promos.length === 0 ? (
                <div className="text-xs text-zinc-500">Активных акций пока нет</div>
              ) : (
                promos.map((p) => (
                  <div key={p.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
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
              <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <Dumbbell className="w-4 h-4" />
                <span>Тренеры, доступное время и цены</span>
              </div>
              {trainers.length === 0 ? (
                <div className="text-xs text-zinc-500">Расписание тренеров пока не заполнено</div>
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
