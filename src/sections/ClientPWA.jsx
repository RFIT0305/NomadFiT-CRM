// ==================== Резидент PWA — мобильный кабинет клиента NomadFiT ====================
// Карта / NC / Замеры / Бар / Ещё. Данные — mockdb через api.js и coins.js.
import React, { useEffect, useState } from 'react';
import {
  Activity, AlertCircle, Award, Calendar, Camera, Check, CheckCircle2, ChevronRight,
  Clock, Coffee, Coins, CreditCard, Gift, Handshake, Lightbulb,
  Minus, MoreHorizontal, Plus, QrCode, ScanLine, Snowflake, Store, Target, Trash2, Trophy,
  Users, Wallet,
} from 'lucide-react';
import { getDb, subscribe, updateDb } from '../lib/mockdb';
import {
  addIdeaBook, createBarOrder, listBarOrders, listChallenges, listContracts,
  listIdeasBook, listPartners, listScans, patchMember, setBarOrderStatus,
} from '../lib/api';
import { COIN_RULES, COIN_SHOP, coinsSummary, rankOf, spendCoins } from '../lib/coins';
import { Card, Empty, Field, ListRow, Money, StatusBadge, inputCls } from '../components/ui';
import StoryViewer, { StoriesStrip } from '../components/StoryViewer.jsx';
import { listActiveStories, markStoryView, markStoryClick } from '../lib/stories.js';

/* ---------- реактивность: перерисовка при изменениях mockdb + тик для таймера ожидания ---------- */
function useDbTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const un = subscribe(() => setTick((t) => t + 1));
    const iv = setInterval(() => setTick((t) => t + 1), 30000);
    return () => {
      un();
      clearInterval(iv);
    };
  }, []);
}

/* ---------- псевдо-QR: детерминированный паттерн 21×21 по cardNo ---------- */
function fnv(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function qrCell(cardNo, x, y) {
  // поисковые маркеры 7×7 в трёх углах (как у настоящего QR)
  const zones = [[0, 0], [14, 0], [0, 14]];
  for (const [zx, zy] of zones) {
    const dx = x - zx;
    const dy = y - zy;
    if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) {
      const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      return ring === 3 || ring <= 1;
    }
  }
  // тихая зона под код по центру
  if (x >= 6 && x <= 14 && y >= 9 && y <= 11) return false;
  return fnv(`${cardNo}|${x}|${y}`) % 100 < 45;
}

function QrPass({ cardNo }) {
  const cells = [];
  for (let y = 0; y < 21; y += 1) {
    for (let x = 0; x < 21; x += 1) {
      cells.push(
        <div
          key={`${x}-${y}`}
          className={`aspect-square ${qrCell(cardNo, x, y) ? 'bg-zinc-950' : 'bg-white'}`}
        />,
      );
    }
  }
  return (
    <div className="relative rounded-xl bg-white p-3">
      <div className="grid" style={{ gridTemplateColumns: 'repeat(21, minmax(0, 1fr))' }}>
        {cells}
      </div>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-[11px] font-extrabold tracking-[0.18em] text-zinc-950">
          {cardNo}
        </span>
      </div>
    </div>
  );
}

/* ---------- загруженность зала: моковая кривая по часам (пик 62% с 16 до 21) ---------- */
function gymLoadNow() {
  const h = new Date().getHours();
  if (h >= 7 && h < 10) return 48;
  if (h >= 10 && h < 16) return 32;
  if (h >= 16 && h < 21) return 62;
  if (h >= 21 && h < 23) return 28;
  return 12;
}

const STATUS_META = {
  active: { kind: 'ok', label: 'Активен' },
  debt: { kind: 'debt', label: 'Долг' },
  freeze: { kind: 'freeze', label: 'Заморозка' },
};

const ORDER_META = {
  queued: { kind: 'freeze', label: 'В очереди' },
  cooking: { kind: 'nc', label: 'Готовится' },
  done: { kind: 'ok', label: 'Готов' },
  cancelled: { kind: 'muted', label: 'Отменён' },
};

const IDEA_META = {
  new: { kind: 'nc', label: 'Новая' },
  review: { kind: 'violet', label: 'На рассмотрении' },
  done: { kind: 'ok', label: 'Реализовано' },
};

const SLOTS = ['Утро', 'День', 'Вечер'];

const fmtDate = (d) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' });
  } catch (e) {
    return d;
  }
};

const minsSince = (ts) => Math.max(0, Math.floor((Date.now() - Number(ts || Date.now())) / 60000));

/* ==================== Компонент ==================== */
export default function ClientPWA({ member, onOpenCoachPro }) {
  useDbTick();
  const [tab, setTab] = useState('card');
  const [info, setInfo] = useState(null); // { ok, text }
  const [qrMode, setQrMode] = useState(false);
  const [cart, setCart] = useState({}); // recipeId -> qty
  const [scanDate, setScanDate] = useState('');
  const [scanBooked, setScanBooked] = useState(null);
  const [idea, setIdea] = useState('');
  const [slots, setSlots] = useState({}); // contractId -> слот
  const [booked, setBooked] = useState({}); // contractId -> слот (подтверждение)
  const [storyView, setStoryView] = useState(null); // { stories, startIndex } для StoryViewer

  const db = getDb();
  const m = db.members.find((x) => x.id === member?.id) || member;

  if (!m || !m.id) {
    return (
      <div className="mx-auto w-full max-w-[480px] p-4">
        <Empty text="Клиент не выбран" />
      </div>
    );
  }

  const showInfo = (ok, text) => setInfo({ ok, text });

  /* ---------- истории (Stories) ---------- */
  const activeStories = listActiveStories() || [];

  // StoriesStrip вызывает onOpen с индексом истории; просмотры/клики
  // (markStoryView / markStoryClick) фиксируются внутри StoryViewer
  const openStoryViewer = (startIndex) => {
    if (!activeStories.length) return;
    setStoryView({ stories: activeStories, startIndex: Number(startIndex) || 0 });
  };

  /* ---------- вкладка «Карта» ---------- */
  const rank = rankOf(m);
  const st = STATUS_META[m.status] || { kind: 'muted', label: m.status || '—' };
  const load = gymLoadNow();
  const loadBusy = load >= 50;

  const requestFreeze = () => {
    patchMember(
      m.id,
      {
        freezeDays: (Number(m.freezeDays) || 0) + 7,
        ...(m.status === 'active' ? { status: 'freeze' } : {}),
      },
      'Резидент PWA',
    );
    showInfo(true, 'Запрос на заморозку 7 дн. отправлен на ресепшен');
  };

  /* ---------- вкладка «NC» ---------- */
  const summary = coinsSummary(m.id);

  const buyShopItem = (item) => {
    const res = spendCoins(m.id, item, 'Резидент PWA');
    if (!res || res.ok === false) showInfo(false, res?.reason || 'Не удалось обменять NC');
    else showInfo(true, `Обмен подтверждён: ${item.title}`);
  };

  /* ---------- вкладка «Замеры» ---------- */
  const scans = listScans().filter((s) => s.memberId === m.id);

  const bookScan = () => {
    if (!scanDate) {
      showInfo(false, 'Выберите дату замера');
      return;
    }
    setScanBooked(scanDate);
    showInfo(true, `Запись на замер ${scanDate} подтверждена · +1 000 NC после замера`);
  };

  /* ---------- вкладка «Бар» ---------- */
  const recipes = getDb().recipes || [];
  const myOrders = listBarOrders().filter((o) => o.memberId === m.id);
  const cartItems = Object.entries(cart)
    .map(([id, qty]) => {
      const r = recipes.find((x) => x.id === id);
      return r && qty > 0 ? { name: r.name, qty, price: r.price } : null;
    })
    .filter(Boolean);
  const cartTotal = cartItems.reduce((s, it) => s + it.price * it.qty, 0);

  const bumpCart = (id, delta) =>
    setCart((c) => {
      const next = Math.max(0, (Number(c[id]) || 0) + delta);
      const copy = { ...c };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });

  const submitOrder = () => {
    if (!cartItems.length) {
      showInfo(false, 'Корзина пуста — добавьте позиции из меню');
      return;
    }
    const res = createBarOrder(m.id, cartItems, 'nc');
    if (!res || res.ok === false) showInfo(false, res?.reason || 'Не удалось создать предзаказ');
    else {
      setCart({});
      showInfo(true, `Предзаказ ${res.code} принят, ожидайте выдачи`);
    }
  };

  const cancelOrder = (o) => {
    if (!window.confirm(`Отменить предзаказ ${o.code}?`)) return;
    setBarOrderStatus(o.id, 'cancelled');
    showInfo(true, `Предзаказ ${o.code} отменён`);
  };

  /* ---------- вкладка «Ещё» ---------- */
  const contracts = listContracts();
  const ideasBook = listIdeasBook();
  const partners = listPartners();
  const challenges = listChallenges();

  const submitIdea = () => {
    const text = idea.trim();
    if (!text) {
      showInfo(false, 'Напишите идею клубу');
      return;
    }
    addIdeaBook(m.id, text);
    setIdea('');
    showInfo(true, 'Идея добавлена в книгу — спасибо!');
  };

  const deleteIdea = (ib) => {
    if (!window.confirm('Удалить свою идею?')) return;
    updateDb((d) => {
      d.ideasBook = d.ideasBook.filter((x) => x.id !== ib.id);
      return d;
    });
    showInfo(true, 'Идея удалена');
  };

  const bookTrainer = (c) => {
    const slot = slots[c.id] || 'Утро';
    setBooked((b) => ({ ...b, [c.id]: slot }));
    showInfo(true, `Запись к тренеру ${c.trainerName} подтверждена (${slot})`);
  };

  /* ---------- вкладки ---------- */
  const TABS = [
    { id: 'card', label: 'Карта', icon: CreditCard },
    { id: 'nc', label: 'NC', icon: Coins },
    { id: 'scans', label: 'Замеры', icon: ScanLine },
    { id: 'bar', label: 'Бар', icon: Coffee },
    { id: 'more', label: 'Ещё', icon: MoreHorizontal },
  ];

  return (
    <div className="mx-auto w-full max-w-[480px] bg-zinc-950 text-zinc-100 pb-10">
      {/* шапка */}
      <header className="px-4 pt-4 pb-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-yellow-400">
              NOMAD · Резидент
            </div>
            <h1 className="text-lg font-extrabold truncate">{m.name}</h1>
          </div>
          <StatusBadge kind={st.kind}>
            <span className="whitespace-nowrap">{st.label}</span>
          </StatusBadge>
        </div>
      </header>

      {/* лента сторис: показываем только при наличии активных */}
      {activeStories.length > 0 && (
        <div className="px-4 pb-1">
          <StoriesStrip stories={activeStories} viewerId={m.id} onOpen={openStoryViewer} />
        </div>
      )}

      {/* вкладки */}
      <nav className="sticky top-0 z-20 bg-zinc-950/95 backdrop-blur px-4 py-2">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                className={`tab inline-flex items-center gap-1.5 ${tab === t.id ? 'tab-active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                <Icon size={15} />
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="px-4 space-y-4">
        {/* общий инлайн-статус */}
        {info && (
          <div
            className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${
              info.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border-red-500/30 bg-red-500/10 text-red-400'
            }`}
          >
            {info.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />}
            <span>{info.text}</span>
          </div>
        )}

        {/* ==================== 1. Карта ==================== */}
        {tab === 'card' && (
          <>
            <Card accent>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-zinc-400">Цифровая карта резидента</div>
                  <div className="text-xl font-extrabold truncate">{m.name}</div>
                  <div className="text-sm text-zinc-400 mt-0.5 truncate">Карта {m.cardNo}</div>
                </div>
                <div className={`text-right shrink-0 min-w-0 max-w-[48%] ${rank.color}`}>
                  <Award size={18} className="ml-auto opacity-80" />
                  <div className="text-sm font-extrabold mt-0.5 whitespace-nowrap truncate" title={rank.label}>
                    {rank.label}
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate" title={rank.perks}>
                    {rank.perks}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
                  <div className="text-[11px] text-zinc-400">Абонемент</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-lg font-extrabold tabular-nums">
                      {Number(m.membershipDays) || 0} дн.
                    </span>
                    <StatusBadge kind={st.kind}>{st.label}</StatusBadge>
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
                  <div className="text-[11px] text-zinc-400">Депозит</div>
                  <div className="text-lg font-extrabold mt-1 text-yellow-400">
                    <Money value={m.deposit} />
                  </div>
                </div>
              </div>
            </Card>

            {/* QR-пропуск */}
            <Card
              title="QR-пропуск"
              sub={`Код ${m.cardNo} · показать на входе`}
              action={
                <button
                  type="button"
                  className={`btn btn-sm ${qrMode ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setQrMode((v) => !v)}
                >
                  <QrCode size={15} />
                  {qrMode ? 'Скрыть' : 'Показать на входе'}
                </button>
              }
            >
              <div className={qrMode ? 'ring-2 ring-yellow-400 rounded-2xl p-1' : ''}>
                <QrPass cardNo={m.cardNo} />
              </div>
              {qrMode && (
                <p className="mt-3 text-center text-xs font-semibold text-yellow-400">
                  Покажите экран на входе — сканер считает код {m.cardNo}
                </p>
              )}
            </Card>

            {/* Заморозка */}
            <Card title="Заморозка">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm">
                  <Snowflake size={16} className="text-sky-400 shrink-0" />
                  <span>
                    Заморозка: <b className="tabular-nums">{Number(m.freezeDays) || 0} дн.</b>
                  </span>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={requestFreeze}>
                  Запросить заморозку
                </button>
              </div>
              <p className="mt-2 text-[11px] text-zinc-400">
                Запрос уходит на ресепшен: +7 дней к текущей заморозке
              </p>
            </Card>

            {/* CoachPro */}
            <button
              type="button"
              onClick={() => onOpenCoachPro && onOpenCoachPro()}
              className="w-full flex items-center gap-3 rounded-2xl border border-yellow-400/40 bg-zinc-900 p-4 text-left hover:border-yellow-400/70 transition"
            >
              <div className="h-10 w-10 rounded-xl bg-yellow-400/10 text-yellow-400 flex items-center justify-center shrink-0">
                <Activity size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold">Перейти в CoachPro</div>
                <div className="text-[11px] text-zinc-400">
                  {m.coachProLinked ? 'Аккаунт связан · программа и тренировки' : 'Свяжите аккаунт тренера'}
                </div>
              </div>
              <ChevronRight size={18} className="text-yellow-400 shrink-0" />
            </button>

            {/* Загруженность зала */}
            <Card title="Загруженность зала сейчас" sub="Моковая оценка по часам пик">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-zinc-400">Сейчас</span>
                <span className={loadBusy ? 'text-yellow-400 font-bold' : 'text-emerald-400 font-bold'}>
                  {loadBusy ? 'Загружено' : 'Свободно'} · {load}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${loadBusy ? 'bg-yellow-400' : 'bg-emerald-400'}`}
                  style={{ width: `${load}%` }}
                />
              </div>
              <div className="flex justify-between mt-1.5 text-[10px] text-zinc-400">
                <span>Тихо</span>
                <span>Пик 62% · 16:00–21:00</span>
              </div>
            </Card>
          </>
        )}

        {/* ==================== 2. NC ==================== */}
        {tab === 'nc' && summary && (
          <>
            <Card accent>
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-yellow-400/10 text-yellow-400 flex items-center justify-center">
                  <Coins size={22} />
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400">Баланс NOMAD Coins</div>
                  <div className="text-3xl font-extrabold text-yellow-400 tabular-nums">
                    {summary.balance.toLocaleString('ru-RU')} NC
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-zinc-400">
                  <span className="min-w-0">
                    Ранг{' '}
                    <b className={`font-extrabold whitespace-nowrap ${summary.rank.color}`}>
                      {summary.rank.label}
                    </b>
                  </span>
                  {summary.nextRank ? (
                    <span className="min-w-0 truncate">
                      до <b className="text-zinc-200 whitespace-nowrap">{summary.nextRank.label}</b>:{' '}
                      <b className="text-yellow-400 tabular-nums whitespace-nowrap">
                        {(summary.nextRank.min - summary.earned).toLocaleString('ru-RU')} NC
                      </b>
                    </span>
                  ) : (
                    <span className="text-purple-400 font-semibold whitespace-nowrap">Максимальный ранг</span>
                  )}
                </div>
                <div className="h-2 rounded-full bg-zinc-800 overflow-hidden mt-2">
                  <div
                    className="h-full rounded-full bg-yellow-400"
                    style={{ width: `${summary.progress}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1.5 text-[10px] text-zinc-400">
                  <span>Заработано за всё время: {summary.earned.toLocaleString('ru-RU')} NC</span>
                  <span>{summary.progress}%</span>
                </div>
              </div>
            </Card>

            <Card title="Магазин обмена" sub="Списание NC за бонусы клуба">
              <div className="grid grid-cols-1 gap-2">
                {COIN_SHOP.map((item) => {
                  const canBuy = summary.balance >= item.price;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5"
                    >
                      <div className="h-9 w-9 rounded-xl bg-zinc-800 flex items-center justify-center text-lg shrink-0">
                        {item.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold truncate">{item.title}</div>
                        <div className="text-[11px] text-yellow-400 font-semibold tabular-nums">
                          {item.price.toLocaleString('ru-RU')} NC
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`btn btn-sm ${canBuy ? 'btn-primary' : 'btn-secondary'}`}
                        disabled={!canBuy}
                        onClick={() => buyShopItem(item)}
                      >
                        {canBuy ? 'Обменять' : 'Мало NC'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card title="Лента начислений">
              {summary.ledger.length === 0 ? (
                <Empty text="Начислений пока нет" />
              ) : (
                <div className="space-y-2">
                  {summary.ledger.map((l) => {
                    const rule = COIN_RULES[l.rule];
                    const isSpend = l.rule === 'spend' || Number(l.amount) < 0;
                    return (
                      <div
                        key={l.id}
                        className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2"
                      >
                        <div className="h-8 w-8 rounded-lg bg-zinc-800 flex items-center justify-center text-sm shrink-0">
                          {rule ? rule.icon : isSpend ? '🎁' : '✨'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">
                            {rule ? rule.label : l.note || 'Операция'}
                          </div>
                          <div className="text-[10px] text-zinc-400">{fmtDate(l.date)}</div>
                        </div>
                        <div
                          className={`text-sm font-extrabold tabular-nums shrink-0 ${
                            isSpend ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {Number(l.amount) > 0 ? '+' : ''}
                          {Number(l.amount).toLocaleString('ru-RU')} NC
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card title="Правила начислений">
              <div className="space-y-2">
                {Object.entries(COIN_RULES).map(([key, r]) => (
                  <div
                    key={key}
                    className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5"
                  >
                    <div className="h-9 w-9 rounded-xl bg-zinc-800 flex items-center justify-center text-lg shrink-0">
                      {r.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold truncate">{r.label}</div>
                      <div className="text-[11px] text-zinc-400">
                        {r.cooldownDays ? `Не чаще раза в ${r.cooldownDays} дн.` : 'Без кулдауна'}
                      </div>
                    </div>
                    <StatusBadge kind="nc">+{r.amount.toLocaleString('ru-RU')} NC</StatusBadge>
                  </div>
                ))}
              </div>
            </Card>
          </>
        )}

        {/* ==================== 3. Замеры ==================== */}
        {tab === 'scans' && (
          <>
            <Card title="Замеры Sonka SK-X60" sub="История состава тела">
              <div className="flex items-center gap-2 rounded-xl border border-yellow-400/30 bg-yellow-400/5 px-3 py-2 text-xs text-yellow-400">
                <Gift size={15} className="shrink-0" />
                Замер даёт +1 000 NC
              </div>

              {scans.length === 0 ? (
                <Empty text="Замеров ещё не было">
                  <Camera size={18} className="text-zinc-600" />
                </Empty>
              ) : (
                <div className="space-y-2 mt-3">
                  {scans.map((s) => (
                    <div key={s.id} className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-extrabold">
                          <Calendar size={14} className="text-zinc-400" />
                          {fmtDate(s.date)}
                        </div>
                        <StatusBadge kind={s.score >= 80 ? 'ok' : s.score >= 65 ? 'nc' : 'muted'}>
                          Score {s.score}
                        </StatusBadge>
                      </div>
                      <div className="grid grid-cols-4 gap-2 mt-2.5">
                        {[
                          { label: 'Вес', val: `${s.weight} кг`, tone: 'text-zinc-100' },
                          { label: 'Жир', val: `${s.fat}%`, tone: 'text-red-400' },
                          { label: 'Мышцы', val: `${s.muscle} кг`, tone: 'text-emerald-400' },
                          { label: 'Вода', val: `${s.water}%`, tone: 'text-sky-400' },
                        ].map((cell) => (
                          <div key={cell.label} className="text-center">
                            <div className={`text-sm font-extrabold tabular-nums ${cell.tone}`}>{cell.val}</div>
                            <div className="text-[10px] text-zinc-400">{cell.label}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Записаться на замер" sub="Сканер Sonka SK-X60 в зоне ресепшен">
              <Field label="Дата замера">
                <input
                  type="date"
                  className={inputCls}
                  value={scanDate}
                  onChange={(e) => setScanDate(e.target.value)}
                />
              </Field>
              <button type="button" className="btn btn-primary w-full mt-3" onClick={bookScan}>
                <Check size={16} />
                Записаться
              </button>
              {scanBooked && (
                <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-400">
                  Запись подтверждена: <b>{scanBooked}</b> · после замера начислим +1 000 NC
                </div>
              )}
            </Card>
          </>
        )}

        {/* ==================== 4. Бар ==================== */}
        {tab === 'bar' && (
          <>
            <Card title="Меню бара" sub="Предзаказ с оплатой NC">
              {recipes.length === 0 ? (
                <Empty text="Меню бара пока пустое">
                  <span className="text-[11px] text-zinc-400">
                    Техкарты настраиваются в разделе «Склад»
                  </span>
                </Empty>
              ) : (
                <>
                  <div className="space-y-2">
                    {recipes.map((r) => {
                      const qty = Number(cart[r.id]) || 0;
                      return (
                        <div
                          key={r.id}
                          className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5"
                        >
                          <div className="h-9 w-9 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0">
                            <Coffee size={16} className="text-yellow-400" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold truncate">{r.name}</div>
                            <div className="text-[11px] text-yellow-400 font-semibold tabular-nums">
                              <Money value={r.price} />
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm btn-icon"
                              style={{ minWidth: 36, minHeight: 36 }}
                              onClick={() => bumpCart(r.id, -1)}
                              disabled={qty === 0}
                            >
                              <Minus size={14} />
                            </button>
                            <span className="w-6 text-center text-sm font-extrabold tabular-nums">{qty}</span>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm btn-icon"
                              style={{ minWidth: 36, minHeight: 36 }}
                              onClick={() => bumpCart(r.id, 1)}
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-4 text-sm">
                    <span className="text-zinc-400">
                      В корзине: {cartItems.reduce((s, it) => s + it.qty, 0)} шт.
                    </span>
                    <span className="font-extrabold text-yellow-400 tabular-nums">
                      <Money value={cartTotal} />
                    </span>
                  </div>
                  <button type="button" className="btn btn-primary w-full mt-2" onClick={submitOrder}>
                    <Check size={16} />
                    Предзаказ
                  </button>
                </>
              )}
            </Card>

            <Card title="Мои заказы">
              {myOrders.length === 0 ? (
                <Empty text="Заказов пока нет" />
              ) : (
                <div className="space-y-2">
                  {myOrders.map((o) => {
                    const meta = ORDER_META[o.status] || { kind: 'muted', label: o.status };
                    const wait = minsSince(o.createdAt);
                    const canCancel = o.status === 'queued' || o.status === 'cooking';
                    return (
                      <div key={o.id} className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-extrabold tracking-wider">{o.code}</span>
                            <StatusBadge kind={meta.kind}>
                              <span className="whitespace-nowrap">{meta.label}</span>
                            </StatusBadge>
                          </div>
                          <div className="flex items-center gap-1 text-[11px] text-zinc-400 whitespace-nowrap">
                            <Clock size={12} />
                            {o.status === 'done'
                              ? 'Выдан'
                              : o.status === 'cancelled'
                                ? 'Отменён'
                                : `Ожидание: ${wait} мин`}
                          </div>
                        </div>
                        <div className="mt-2 space-y-0.5">
                          {(o.items || []).map((it, idx) => (
                            <div key={idx} className="flex justify-between gap-2 text-xs text-zinc-400">
                              <span className="truncate">
                                {it.name} × {it.qty}
                              </span>
                              <span className="tabular-nums shrink-0">
                                <Money value={it.price * it.qty} />
                              </span>
                            </div>
                          ))}
                        </div>
                        {canCancel && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm w-full mt-2.5"
                            onClick={() => cancelOrder(o)}
                          >
                            Отменить предзаказ
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </>
        )}

        {/* ==================== 5. Ещё ==================== */}
        {tab === 'more' && (
          <>
            {/* Тренеры */}
            <Card title="Запись к тренеру" sub="Выберите удобный слот">
              {contracts.length === 0 ? (
                <Empty text="Тренеры скоро появятся">
                  <span className="text-[11px] text-zinc-400">Запись откроется после подключения договоров</span>
                </Empty>
              ) : (
                <div className="space-y-3">
                  {contracts.map((c) => {
                    const free = Math.max(0, (Number(c.blocksTotal) || 0) - (Number(c.blocksUsed) || 0));
                    const slot = slots[c.id] || 'Утро';
                    return (
                      <div key={c.id} className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-3">
                        <div className="flex items-start gap-3">
                          <div className="h-10 w-10 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0">
                            <Users size={16} className="text-yellow-400" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-extrabold truncate">{c.trainerName}</div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {c.type === 'rent' ? 'Аренда зала' : 'Процент от занятий'} · свободно блоков: {free}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 mt-2.5">
                          {SLOTS.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className={`chip ${slot === s ? 'chip-active' : ''}`}
                              onClick={() => setSlots((p) => ({ ...p, [c.id]: s }))}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                        {booked[c.id] ? (
                          <div className="mt-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
                            <CheckCircle2 size={13} className="inline mr-1 -mt-0.5" />
                            Вы записаны: <b className="truncate">{c.trainerName}</b> · {booked[c.id]}
                          </div>
                        ) : (
                          <button type="button" className="btn btn-primary w-full mt-2.5" onClick={() => bookTrainer(c)}>
                            Записаться
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Книга идей */}
            <Card title="Книга идей" sub="Предложите идею клубу">
              <Field label="Ваша идея">
                <textarea
                  className={`${inputCls} min-h-[80px] resize-y`}
                  placeholder="Например: утренние смузи в баре…"
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                />
              </Field>
              <button type="button" className="btn btn-primary w-full mt-3" onClick={submitIdea}>
                <Lightbulb size={16} />
                Отправить идею
              </button>

              <div className="space-y-2 mt-4">
                {ideasBook.length === 0 ? (
                  <Empty text="Идей пока нет — станьте первым" />
                ) : (
                  ideasBook.map((ib) => {
                    const meta = IDEA_META[ib.status] || { kind: 'muted', label: ib.status };
                    const mine = ib.memberId === m.id;
                    return (
                      <div key={ib.id} className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <ListRow
                            left={<Lightbulb size={16} className="text-purple-400 shrink-0" />}
                            title={ib.text}
                            sub={`${fmtDate(ib.date)}${mine ? ' · ваша идея' : ''}`}
                            right={
                              <StatusBadge kind={meta.kind}>
                                <span className="whitespace-nowrap">{meta.label}</span>
                              </StatusBadge>
                            }
                          />
                        </div>
                        {mine && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm btn-icon shrink-0"
                            style={{ minWidth: 36, minHeight: 36 }}
                            onClick={() => deleteIdea(ib)}
                            title="Удалить идею"
                            aria-label="Удалить идею"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Партнёры */}
            <Card title="Партнёры клуба" sub="Скидки по QR-карте резидента">
              {partners.length === 0 ? (
                <Empty text="Партнёры скоро появятся">
                  <span className="text-[11px] text-zinc-400">Скидки появятся после подписания договоров</span>
                </Empty>
              ) : (
                <div className="space-y-2">
                  {partners.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5"
                    >
                      <div className="h-9 w-9 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0">
                        <Store size={16} className="text-sky-400" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold truncate">{p.name}</div>
                        <div className="text-[11px] text-zinc-400 truncate">{p.desc}</div>
                      </div>
                      <StatusBadge kind="nc">
                        <span className="whitespace-nowrap">−{p.discount}</span>
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Челленджи */}
            <Card title="Челленджи и триггеры" sub="Выполняйте — получайте NC">
              {challenges.length === 0 ? (
                <Empty text="Челленджей пока нет">
                  <span className="text-[11px] text-zinc-400">Новые испытания появятся в ближайшее время</span>
                </Empty>
              ) : (
                <div className="space-y-3">
                  {challenges.map((ch) => {
                    const pct = Math.min(100, Math.round((Number(ch.progress) / Math.max(1, Number(ch.target))) * 100));
                    const done = Number(ch.progress) >= Number(ch.target);
                    return (
                      <div key={ch.id} className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-extrabold">
                              {done ? (
                                <Trophy size={14} className="text-yellow-400 shrink-0" />
                              ) : (
                                <Target size={14} className="text-sky-400 shrink-0" />
                              )}
                              <span className="truncate">{ch.title}</span>
                            </div>
                            <div className="text-[11px] text-zinc-400 mt-0.5 break-words">{ch.desc}</div>
                          </div>
                          <StatusBadge kind="nc">
                            <span className="whitespace-nowrap">
                              +{Number(ch.reward).toLocaleString('ru-RU')} NC
                            </span>
                          </StatusBadge>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 mt-2">
                          <span className="whitespace-nowrap">
                            Прогресс: <b className="text-zinc-300 tabular-nums">{ch.progress}/{ch.target}</b>
                          </span>
                          <span className="whitespace-nowrap">до {fmtDate(ch.ends)}</span>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-800 overflow-hidden mt-1.5">
                          <div
                            className={`h-full rounded-full ${done ? 'bg-emerald-400' : 'bg-yellow-400'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Кошелёк / доп.статус */}
            <Card title="Мои бонусы">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Wallet size={13} /> Депозит
                  </div>
                  <div className="text-lg font-extrabold text-yellow-400 mt-1">
                    <Money value={m.deposit} />
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Coins size={13} /> NC-баланс
                  </div>
                  <div className="text-lg font-extrabold text-yellow-400 mt-1 tabular-nums">
                    {(Number(m.ncBalance) || 0).toLocaleString('ru-RU')}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-3 text-[11px] text-zinc-400 flex-wrap">
                <Handshake size={13} className="shrink-0" />
                <span className="min-w-0 truncate">
                  Код друга: <b className="text-zinc-300">{m.referralCode}</b> · +3 000 NC вам и другу
                </span>
              </div>
            </Card>
          </>
        )}
      </div>

      {/* просмотр историй: markStoryView / markStoryClick выполняются внутри StoryViewer */}
      {storyView && (
        <StoryViewer
          stories={storyView.stories}
          startIndex={storyView.startIndex}
          viewerId={m.id}
          onClose={() => setStoryView(null)}
          onCta={(st) => {
            const label = st?.cta?.label || st?.cta?.action || st?.title || 'переход';
            showInfo(true, `Действие: ${label}`);
          }}
        />
      )}
    </div>
  );
}
