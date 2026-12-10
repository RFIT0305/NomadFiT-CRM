import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function ClientPortalView({
  session,
  onSwitchToStaff,
  onReceipt,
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

  const loadClientData = async (currentSession, fallbackMeta = {}) => {
    if (!currentSession || !currentSession.user || !supabase) return;
    try {
      const user = currentSession.user;
      const userEmail = String(user.email || fallbackMeta.email || '');
      const userPhone = String(
        user.phone ||
          (user.user_metadata && user.user_metadata.phone) ||
          fallbackMeta.phone ||
          ''
      );
      const userName = String(
        (user.user_metadata && user.user_metadata.full_name) ||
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
          return res && Array.isArray(res.data) ? res.data : [];
        } catch {
          return [];
        }
      };

      const [msList, payList, prodList, prList, trList] = await Promise.all([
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
        safeList(() =>
          supabase.from('promo_offers').select('*').order('created_at', { ascending: false })
        ),
        safeList(() =>
          supabase.from('trainers').select('*').order('created_at', { ascending: false })
        ),
      ]);

      setMemberships(msList);
      setPayments(payList);
      setProducts(prodList);
      setPromos(prList);
      setTrainers(trList);
    } catch {}
  };

  useEffect(() => {
    if (session && session.user && session.user.id) {
      loadClientData(session);
    }
  }, [session && session.user && session.user.id]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    if (!supabase || !supabase.auth) {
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
          if (data && data.session) {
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
          if (data && data.session) {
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
      setAuthErr((err && err.message) || 'Ошибка входа или регистрации');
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
            member_id: (memberProfile && memberProfile.id) || null,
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
      showToast(`Заказ оформлен на ${cartTotal.toLocaleString('ru-RU')} ₸`);
      await loadClientData(session);
      if (createdPay && typeof onReceipt === 'function') {
        onReceipt({
          ...createdPay,
          memberName: (memberProfile && memberProfile.full_name) || 'Клиент',
          phone: memberProfile && memberProfile.phone,
          planName: summary,
        });
      }
    } catch (err) {
      showToast((err && err.message) || 'Ошибка оформления заказа');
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
              onClick={() => onSwitchToStaff && onSwitchToStaff()}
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
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-yellow-400 text-zinc-950 font-semibold px-4 py-3 rounded-xl shadow-lg text-xs">
          {toast}
        </div>
      )}

      <header className="max-w-4xl mx-auto border-b border-zinc-800 pb-4 mb-5 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-lg sm:text-xl font-bold">
            {(memberProfile && memberProfile.full_name) || 'Кабинет клиента'}
          </h1>
          <p className="text-xs text-zinc-400">
            {(memberProfile && memberProfile.phone) ||
              (session && session.user && session.user.email) ||
              'Nomad Fitness'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSwitchToStaff && onSwitchToStaff()}
            className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-yellow-400"
          >
            Персонал
          </button>
          <button
            type="button"
            onClick={() =>
              supabase && supabase.auth && supabase.auth.signOut && supabase.auth.signOut()
            }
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
