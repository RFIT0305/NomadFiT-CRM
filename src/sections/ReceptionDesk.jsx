// ==================== Ресепшен NomadFiT ====================
// Вкладки: Чек-ин · Шкафчики · Продажи · Призы NC · Z-отчёт
import { useEffect, useRef, useState } from 'react';
import {
  Search,
  QrCode,
  Lock,
  Unlock,
  ShoppingCart,
  Gift,
  FileText,
  Check,
  CreditCard,
  Wrench,
  UserPlus,
} from 'lucide-react';
import { Card, Stat, StatusBadge, ListRow, Empty, Field, inputCls, Money } from '../components/ui';
import {
  listMembers,
  getMember,
  patchMember,
  checkIn,
  listBarOrders,
  setBarOrderStatus,
  sellRecipe,
  listLockers,
  issueLocker,
  freeLocker,
  spendCoins,
  createTicket,
  createZReport,
  listZReports,
} from '../lib/api';
import { getDb, subscribe, updateDb, uid, todayISO } from '../lib/mockdb';
import { COIN_SHOP } from '../lib/coins';

const TABS = [
  { id: 'checkin', label: 'Чек-ин', Icon: Search },
  { id: 'lockers', label: 'Шкафчики', Icon: Lock },
  { id: 'sales', label: 'Продажи', Icon: ShoppingCart },
  { id: 'prizes', label: 'Призы NC', Icon: Gift },
  { id: 'zreport', label: 'Z-отчёт', Icon: FileText },
];

const MEMBER_STATUS = {
  active: { kind: 'ok', label: 'Активен' },
  debt: { kind: 'debt', label: 'Долг' },
  freeze: { kind: 'freeze', label: 'Заморозка' },
};

const BAR_STATUS = {
  queued: { kind: 'freeze', label: 'В очереди', next: 'cooking', nextLabel: 'В готовку' },
  cooking: { kind: 'nc', label: 'Готовится', next: 'done', nextLabel: 'Готово' },
  done: { kind: 'ok', label: 'Готово', next: null, nextLabel: null },
  cancelled: { kind: 'muted', label: 'Отменён', next: null, nextLabel: null },
};

const PLACES = ['Зал силовой', 'Кардио', 'Душевые', 'Ресепшен', 'Раздевалки'];

const memberName = (id) => getMember(id)?.name || '—';
const memberCard = (id) => getMember(id)?.cardNo || '—';

export default function ReceptionDesk({ user }) {
  const [tab, setTab] = useState('checkin');
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);
  // живой таймер ожидания предзаказов
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // ---------- 1. Чек-ин ----------
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [checkinMsg, setCheckinMsg] = useState(null);
  const [scanState, setScanState] = useState(null); // { member, phase: 'scanning' | 'done', result }
  const scanTimer = useRef(null);
  useEffect(() => () => clearTimeout(scanTimer.current), []);

  const members = listMembers();
  const q = query.trim().toLowerCase();
  const results = q
    ? members.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          String(m.phone || '').toLowerCase().includes(q) ||
          String(m.cardNo || '').toLowerCase().includes(q)
      )
    : [];
  const selected = selectedId ? getMember(selectedId) : null;

  const runCheckIn = (memberId, fromScan = false) => {
    const res = checkIn(memberId, user?.name || 'Ресепшен');
    if (res?.ok === false) {
      const msg = { ok: false, text: res.reason || 'Не удалось отметить визит' };
      setCheckinMsg(msg);
      if (fromScan) setScanState((s) => (s ? { ...s, phase: 'done', result: msg } : s));
      setTick((t) => t + 1);
      return;
    }
    const bonus = res?.bonus?.ok ? `, бонус +${res.bonus.amount} NC` : '';
    const msg = {
      ok: true,
      text: `✅ Отмечен, визитов за 30 дней: ${res?.visits30 ?? 0}${bonus}`,
    };
    setCheckinMsg(msg);
    if (fromScan) setScanState((s) => (s ? { ...s, phase: 'done', result: msg } : s));
    setTick((t) => t + 1);
  };

  const scanQr = () => {
    if (!members.length) return;
    const m = members[Math.floor(Math.random() * members.length)];
    setCheckinMsg(null);
    setScanState({ member: m, phase: 'scanning', result: null });
    clearTimeout(scanTimer.current);
    scanTimer.current = setTimeout(() => runCheckIn(m.id, true), 550);
  };

  // ---------- 1b. Регистрация нового клиента (главный сценарий чистой базы) ----------
  const [reg, setReg] = useState({ name: '', phone: '', cardNo: '', goal: '' });
  const [regMsg, setRegMsg] = useState(null);

  // авто-номер карты NF-XXXX: первый свободный
  const suggestCardNo = () => {
    const used = new Set(members.map((x) => String(x.cardNo || '').toUpperCase()));
    for (let n = 1001; n <= 9999; n += 1) {
      const card = `NF-${n}`;
      if (!used.has(card)) return card;
    }
    return `NF-${Math.floor(1000 + Math.random() * 9000)}`;
  };
  const regCardNo = (reg.cardNo || suggestCardNo()).trim().toUpperCase();

  const submitReg = (e) => {
    e.preventDefault();
    const name = reg.name.trim();
    const phone = reg.phone.trim();
    const card = regCardNo;
    if (!name) {
      setRegMsg({ ok: false, text: 'Укажите имя клиента' });
      return;
    }
    if (!phone) {
      setRegMsg({ ok: false, text: 'Укажите телефон клиента' });
      return;
    }
    if (!/^NF-\d{4}$/.test(card)) {
      setRegMsg({ ok: false, text: 'Номер карты в формате NF-XXXX' });
      return;
    }
    if (members.some((x) => String(x.cardNo || '').toUpperCase() === card)) {
      setRegMsg({ ok: false, text: 'Такой номер карты уже занят' });
      return;
    }
    const id = uid('m');
    updateDb((d) => {
      d.members.push({
        id,
        name,
        phone,
        cardNo: card,
        goal: reg.goal.trim(),
        status: 'active',
        membershipDays: 0,
        deposit: 0,
        freezeDays: 0,
        ncBalance: 0,
        ncEarned: 0,
        referralCode: `NF${card.slice(3)}`,
        coachProLinked: false,
      });
      d.auditLog.unshift({
        id: uid('a'),
        op: 'member.register',
        actor: user?.name || 'Ресепшен',
        target: id,
        date: todayISO(),
        details: `${name} · ${card}`,
      });
      return d;
    });
    setReg({ name: '', phone: '', cardNo: '', goal: '' });
    setRegMsg({ ok: true, text: `Клиент ${name} зарегистрирован · карта ${card}` });
    setSelectedId(id);
    setTick((t) => t + 1);
  };

  // ---------- 2. Шкафчики ----------
  const lockers = listLockers();
  const [pickedLocker, setPickedLocker] = useState(null);
  const [lockerMemberId, setLockerMemberId] = useState('');

  const openLocker = (l) => {
    setPickedLocker(l.id);
    setLockerMemberId(l.memberId || members[0]?.id || '');
  };

  const doIssue = () => {
    if (!pickedLocker || !lockerMemberId) return;
    issueLocker(pickedLocker, lockerMemberId);
    setPickedLocker(null);
    setTick((t) => t + 1);
  };

  const doFree = () => {
    if (!pickedLocker) return;
    freeLocker(pickedLocker);
    setPickedLocker(null);
    setTick((t) => t + 1);
  };

  const picked = lockers.find((l) => l.id === pickedLocker) || null;

  // ---------- 3. Продажи ----------
  const orders = listBarOrders();
  const recipes = getDb().recipes || [];
  const [recipeId, setRecipeId] = useState('');
  // если выбранная техкарта пропала (или база была пустой) — берём первую доступную
  const activeRecipeId = recipes.some((r) => r.id === recipeId) ? recipeId : recipes[0]?.id || '';
  const [qty, setQty] = useState(1);
  const [saleMsg, setSaleMsg] = useState(null);
  const [cardMemberId, setCardMemberId] = useState(members[0]?.id || '');
  const [cardMsg, setCardMsg] = useState(null);

  const waitMin = (createdAt) => Math.max(0, Math.floor((Date.now() - Number(createdAt)) / 60000));

  const advanceOrder = (order) => {
    const st = BAR_STATUS[order.status] || BAR_STATUS.queued;
    if (!st.next) return;
    setBarOrderStatus(order.id, st.next);
    setTick((t) => t + 1);
  };

  const cancelOrder = (order) => {
    if (!window.confirm(`Отменить предзаказ ${order.code}?`)) return;
    setBarOrderStatus(order.id, 'cancelled');
    setTick((t) => t + 1);
  };

  const doSellRecipe = () => {
    if (!activeRecipeId) {
      setSaleMsg({ ok: false, text: 'Техкарты настраиваются в разделе «Склад»' });
      return;
    }
    const res = sellRecipe(activeRecipeId, Number(qty) || 1, user?.name || 'Ресепшен');
    if (res?.ok === false) {
      setSaleMsg({ ok: false, text: res.reason || 'Продажа не удалась' });
    } else {
      setSaleMsg({ ok: true, text: `Продано · выручка ${res?.revenue ?? 0} ₸` });
    }
    setTick((t) => t + 1);
  };

  const doSellCard = () => {
    const m = getMember(cardMemberId);
    if (!m) {
      setCardMsg({ ok: false, text: 'Клиент не найден — зарегистрируйте его на вкладке «Чек-ин»' });
      return;
    }
    patchMember(
      m.id,
      { membershipDays: (Number(m.membershipDays) || 0) + 30, status: 'active' },
      user?.name || 'Ресепшен',
    );
    setCardMsg({ ok: true, text: `Карта продана: ${m.name} · +30 дней` });
    setTick((t) => t + 1);
  };

  // ---------- 4. Призы NC ----------
  const [issueItem, setIssueItem] = useState(null); // { id, title, price }
  const [prizeMemberId, setPrizeMemberId] = useState('');
  const [prizeMsg, setPrizeMsg] = useState(null);
  const prizeHistory = (getDb().auditLog || []).filter((a) => a.op === 'prize.issue').slice(0, 5);

  const openIssue = (item) => {
    setIssueItem(item);
    setPrizeMemberId(members[0]?.id || '');
    setPrizeMsg(null);
  };

  const doIssuePrize = () => {
    if (!issueItem || !prizeMemberId) return;
    const res = spendCoins(prizeMemberId, issueItem, user?.name || 'Ресепшен');
    if (res?.ok === false) {
      setPrizeMsg({ ok: false, text: res.reason || 'Не удалось выдать приз' });
    } else {
      setPrizeMsg({ ok: true, text: `Выдано: ${issueItem.title} · ${memberName(prizeMemberId)}` });
      setIssueItem(null);
    }
    setTick((t) => t + 1);
  };

  // ---------- 5. Z-отчёт ----------
  const [cash, setCash] = useState('');
  const [cardPay, setCardPay] = useState('');
  const [ncSpent, setNcSpent] = useState('');
  const [zMsg, setZMsg] = useState(null);
  const zTotal = (Number(cash) || 0) + (Number(cardPay) || 0);
  const zReports = listZReports();

  const submitZ = (e) => {
    e.preventDefault();
    createZReport(
      {
        cash: Number(cash) || 0,
        card: Number(cardPay) || 0,
        ncSpent: Number(ncSpent) || 0,
        total: zTotal,
        adminName: user?.name || 'Ресепшен',
      },
      user?.name || 'Ресепшен'
    );
    setCash('');
    setCardPay('');
    setNcSpent('');
    setZMsg({ ok: true, text: 'Z-отчёт закрыт' });
    setTick((t) => t + 1);
  };

  const [fixTitle, setFixTitle] = useState('');
  const [fixPlace, setFixPlace] = useState(PLACES[0]);
  const [fixMsg, setFixMsg] = useState(null);

  const submitFix = (e) => {
    e.preventDefault();
    const title = fixTitle.trim();
    if (!title) return;
    createTicket({
      title,
      place: fixPlace,
      priority: 'mid',
      createdBy: user?.name || 'Ресепшен',
    });
    setFixTitle('');
    setFixMsg('Заявка на ремонт создана');
    setTick((t) => t + 1);
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Ресепшен</h2>
          <p className="text-xs text-zinc-400">{user?.name || 'Администратор'} · смена</p>
        </div>
        <nav className="flex gap-2 overflow-x-auto no-scrollbar">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`tab ${tab === id ? 'tab-active' : ''} inline-flex items-center gap-2`}
              onClick={() => setTab(id)}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* ==================== 1. Чек-ин ==================== */}
      {tab === 'checkin' && (
        <>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Поиск клиента" sub="По имени, телефону или номеру карты">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                className={`${inputCls} pl-9`}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedId(null);
                  setCheckinMsg(null);
                }}
                placeholder="Тимур, +7 701, NF-1001…"
              />
            </div>

            {members.length === 0 && !q && (
              <Empty text="Клиентов пока нет">
                <span className="text-[11px] text-zinc-400">Зарегистрируйте первого клиента в форме ниже</span>
              </Empty>
            )}

            {q && results.length === 0 && <Empty text="Ничего не найдено" />}

            {results.length > 0 && (
              <div className="mt-3 space-y-2 max-h-72 overflow-y-auto no-scrollbar">
                {results.map((m) => {
                  const st = MEMBER_STATUS[m.status] || MEMBER_STATUS.active;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-2xl transition ${
                        selectedId === m.id ? 'border border-yellow-400/60' : 'border border-transparent'
                      }`}
                    >
                      <ListRow
                        left={
                          <div className="w-9 h-9 rounded-full bg-zinc-800 border border-zinc-700 grid place-items-center text-xs font-extrabold text-yellow-400">
                            {m.name.slice(0, 1)}
                          </div>
                        }
                        title={m.name}
                        sub={`${m.phone} · ${m.cardNo} · ${m.membershipDays} дн.`}
                        right={<StatusBadge kind={st.kind}>{st.label}</StatusBadge>}
                        onClick={() => {
                          setSelectedId(m.id);
                          setCheckinMsg(null);
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3">
              {selected ? (
                <>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div>
                      <div className="text-sm font-bold">{selected.name}</div>
                      <div className="text-[11px] text-zinc-400">
                        {selected.phone} · {selected.cardNo}
                      </div>
                    </div>
                    <StatusBadge kind={(MEMBER_STATUS[selected.status] || MEMBER_STATUS.active).kind}>
                      {(MEMBER_STATUS[selected.status] || MEMBER_STATUS.active).label}
                    </StatusBadge>
                  </div>
                  <button type="button" className="btn btn-primary w-full" onClick={() => runCheckIn(selected.id)}>
                    <Check size={16} />
                    Отметить
                  </button>
                </>
              ) : (
                <p className="text-xs text-zinc-400">Выберите клиента из списка, чтобы отметить визит</p>
              )}
              {checkinMsg && (
                <p className={`mt-2 text-xs font-semibold ${checkinMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                  {checkinMsg.text}
                </p>
              )}
            </div>
          </Card>

          <Card
            title="QR-сканер"
            sub="Мок-режим: имитация сканирования QR-кода клиента"
            action={<QrCode size={18} className="text-yellow-400" />}
          >
            <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/60 p-6 text-center">
              <QrCode size={44} className="mx-auto text-zinc-600" />
              <p className="text-xs text-zinc-400 mt-3">
                Поле сканирования (заглушка). Нажмите кнопку — система «отсканирует» случайного клиента и сразу отметит
                визит.
              </p>
              <button type="button" className="btn btn-primary w-full mt-4" onClick={scanQr} disabled={!members.length}>
                <QrCode size={16} />
                Сканировать QR
              </button>
            </div>

            {scanState && (
              <div className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-zinc-400">Отсканирован</div>
                    <div className="text-sm font-bold">{scanState.member.name}</div>
                    <div className="text-[11px] text-zinc-400">{scanState.member.cardNo}</div>
                  </div>
                  {scanState.phase === 'scanning' ? (
                    <span className="badge bg-sky-500/10 text-sky-400 border-sky-500/30">Сканирование…</span>
                  ) : (
                    <StatusBadge kind={scanState.result?.ok ? 'ok' : 'debt'}>
                      {scanState.result?.ok ? 'Готово' : 'Отказ'}
                    </StatusBadge>
                  )}
                </div>
                {scanState.phase === 'done' && scanState.result && (
                  <p
                    className={`text-xs font-semibold ${
                      scanState.result.ok ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {scanState.result.text}
                  </p>
                )}
              </div>
            )}
          </Card>
        </div>

          {/* Регистрация нового клиента — основной сценарий чистой базы */}
          <Card
            title="Регистрация нового клиента"
            sub="Имя, телефон, карта NF-XXXX и цель — без демо-данных"
            action={<UserPlus size={18} className="text-yellow-400" />}
          >
            <form className="space-y-3" onSubmit={submitReg}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Имя">
                  <input
                    className={inputCls}
                    value={reg.name}
                    onChange={(e) => setReg((r) => ({ ...r, name: e.target.value }))}
                    placeholder="Как обращаться к клиенту"
                    maxLength={80}
                  />
                </Field>
                <Field label="Телефон">
                  <input
                    className={inputCls}
                    value={reg.phone}
                    onChange={(e) => setReg((r) => ({ ...r, phone: e.target.value }))}
                    placeholder="+7 701 000-00-00"
                    maxLength={24}
                  />
                </Field>
                <Field label="Номер карты (авто)">
                  <input
                    className={inputCls}
                    value={regCardNo}
                    onChange={(e) => setReg((r) => ({ ...r, cardNo: e.target.value }))}
                    placeholder="NF-1001"
                    maxLength={12}
                  />
                </Field>
                <Field label="Цель">
                  <input
                    className={inputCls}
                    value={reg.goal}
                    onChange={(e) => setReg((r) => ({ ...r, goal: e.target.value }))}
                    placeholder="Например: минус 8 кг к лету"
                    maxLength={120}
                  />
                </Field>
              </div>
              <button type="submit" className="btn btn-primary w-full" disabled={!reg.name.trim() || !reg.phone.trim()}>
                <UserPlus size={16} />
                Зарегистрировать клиента
              </button>
              {regMsg && (
                <p className={`text-xs font-semibold ${regMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                  {regMsg.text}
                </p>
              )}
            </form>
          </Card>
        </>
      )}

      {/* ==================== 2. Шкафчики ==================== */}
      {tab === 'lockers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> свободен
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> выдан
            </span>
            <span className="ml-auto">
              свободно: {lockers.filter((l) => l.status === 'free').length} из {lockers.length}
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {lockers.map((l) => {
              const issued = l.status === 'issued';
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => openLocker(l)}
                  className={`aspect-square rounded-2xl border p-2 flex flex-col items-center justify-center transition active:scale-[0.97] ${
                    issued
                      ? 'bg-yellow-400/10 border-yellow-400/40 text-yellow-400'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:border-zinc-700'
                  } ${pickedLocker === l.id ? 'ring-2 ring-yellow-400' : ''}`}
                >
                  <span className="text-sm font-extrabold tabular-nums">{l.id}</span>
                  {issued ? (
                    <span className="text-[10px] font-bold text-yellow-400/90 truncate max-w-full px-1">
                      {memberCard(l.memberId)}
                    </span>
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1" />
                  )}
                </button>
              );
            })}
          </div>

          {picked && (
            <Card
              title={`Шкафчик №${picked.id}`}
              sub={`Размер ${picked.size} · ${picked.status === 'issued' ? 'выдан' : 'свободен'}`}
            >
              {picked.status === 'free' ? (
                <div className="space-y-3">
                  {members.length === 0 ? (
                    <Empty text="Клиентов пока нет">
                      <span className="text-[11px] text-zinc-400">
                        Сначала зарегистрируйте клиента на вкладке «Чек-ин»
                      </span>
                    </Empty>
                  ) : (
                    <Field label="Клиент">
                      <select
                        className={inputCls}
                        value={lockerMemberId}
                        onChange={(e) => setLockerMemberId(e.target.value)}
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} · {m.cardNo}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-primary flex-1" onClick={doIssue} disabled={!lockerMemberId}>
                      <Lock size={16} />
                      Выдать
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => setPickedLocker(null)}>
                      Отмена
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <ListRow
                    title={memberName(picked.memberId)}
                    sub={`${memberCard(picked.memberId)} · ${getMember(picked.memberId)?.phone || ''}`}
                    right={<StatusBadge kind="nc">Занят</StatusBadge>}
                  />
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-danger flex-1" onClick={doFree}>
                      <Unlock size={16} />
                      Освободить
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => setPickedLocker(null)}>
                      Закрыть
                    </button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* ==================== 3. Продажи ==================== */}
      {tab === 'sales' && (
        <div className="space-y-4">
          <section className="space-y-2">
            <h3 className="section-title">Предзаказы бара</h3>
            {orders.length === 0 && <Empty text="Очередь пуста" />}
            {orders.map((o) => {
              const st = BAR_STATUS[o.status] || BAR_STATUS.queued;
              const mins = waitMin(o.createdAt);
              const late = mins > 5 && o.status !== 'cancelled' && o.status !== 'done';
              const sum = (o.items || []).reduce((s, it) => s + Number(it.price) * Number(it.qty), 0);
              const canCancel = o.status === 'queued' || o.status === 'cooking';
              return (
                <Card
                  key={o.id}
                  title={`Код ${o.code}`}
                  sub={`${memberName(o.memberId)} · ${(o.items || [])
                    .map((it) => `${it.name} ×${it.qty}`)
                    .join(', ')}`}
                  action={
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <span className={`badge whitespace-nowrap ${late ? 'bg-red-500/10 text-red-400 border-red-500/30' : 'bg-zinc-800/60 text-zinc-300 border-zinc-700'}`}>
                        {mins} мин
                      </span>
                      <StatusBadge kind={st.kind}>
                        <span className="whitespace-nowrap">{st.label}</span>
                      </StatusBadge>
                    </div>
                  }
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-sm font-extrabold text-yellow-400">
                      <Money value={sum} />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {st.next && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => advanceOrder(o)}>
                          {st.nextLabel}
                        </button>
                      )}
                      {canCancel && (
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => cancelOrder(o)}>
                          Отменить
                        </button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Быстрая продажа" sub="Списание со склада по техкарте">
              {recipes.length === 0 ? (
                <Empty text="Техкарты настраиваются в Складе">
                  <span className="text-[11px] text-zinc-400">
                    Добавьте техкарты — позиции быстрой продажи появятся здесь
                  </span>
                </Empty>
              ) : (
                <div className="space-y-3">
                  <Field label="Позиция">
                    <select
                      className={inputCls}
                      value={activeRecipeId}
                      onChange={(e) => setRecipeId(e.target.value)}
                    >
                      {recipes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} · {r.price} ₸
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Количество">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      className={inputCls}
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                    />
                  </Field>
                  <button
                    type="button"
                    className="btn btn-primary w-full"
                    onClick={doSellRecipe}
                    disabled={!activeRecipeId}
                  >
                    <ShoppingCart size={16} />
                    Продать
                  </button>
                  {saleMsg && (
                    <p className={`text-xs font-semibold ${saleMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                      {saleMsg.text}
                    </p>
                  )}
                </div>
              )}
            </Card>

            <Card title="Продать карту" sub="+30 дней к абонементу">
              {members.length === 0 ? (
                <Empty text="Клиентов пока нет">
                  <span className="text-[11px] text-zinc-400">
                    Сначала зарегистрируйте клиента на вкладке «Чек-ин»
                  </span>
                </Empty>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2">
                    <div className="text-[11px] text-zinc-400">Стоимость</div>
                    <div className="text-lg font-extrabold text-yellow-400">
                      <Money value={45000} />
                    </div>
                  </div>
                  <Field label="Клиент">
                    <select
                      className={inputCls}
                      value={cardMemberId}
                      onChange={(e) => setCardMemberId(e.target.value)}
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} · {m.cardNo}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    type="button"
                    className="btn btn-primary w-full"
                    onClick={doSellCard}
                    disabled={!cardMemberId}
                  >
                    <CreditCard size={16} />
                    Продать карту
                  </button>
                  {cardMsg && (
                    <p className={`text-xs font-semibold ${cardMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                      {cardMsg.text}
                    </p>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ==================== 4. Призы NC ==================== */}
      {tab === 'prizes' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {COIN_SHOP.map((item) => (
              <Card key={item.id} className="flex flex-col">
                <div className="text-2xl">{item.icon}</div>
                <div className="text-sm font-bold mt-1">{item.title}</div>
                <div className="text-xs text-yellow-400 font-extrabold mt-0.5 tabular-nums">{item.price} NC</div>
                <button type="button" className="btn btn-primary btn-sm mt-3 w-full" onClick={() => openIssue(item)}>
                  <Gift size={14} />
                  Выдать
                </button>
              </Card>
            ))}
          </div>

          {issueItem && (
            <Card title="Выдать приз" sub={`${issueItem.title} · ${issueItem.price} NC`}>
              <div className="space-y-3">
                {members.length === 0 ? (
                  <Empty text="Клиентов пока нет">
                    <span className="text-[11px] text-zinc-400">
                      Сначала зарегистрируйте клиента на вкладке «Чек-ин»
                    </span>
                  </Empty>
                ) : (
                  <Field label="Клиент">
                    <select
                      className={inputCls}
                      value={prizeMemberId}
                      onChange={(e) => setPrizeMemberId(e.target.value)}
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} · {m.cardNo} · {m.ncBalance} NC
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <div className="flex gap-2">
                  <button type="button" className="btn btn-primary flex-1" onClick={doIssuePrize} disabled={!prizeMemberId}>
                    <Check size={16} />
                    Подтвердить выдачу
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => setIssueItem(null)}>
                    Отмена
                  </button>
                </div>
                {prizeMsg && !prizeMsg.ok && (
                  <p className="text-xs font-semibold text-red-400">{prizeMsg.text}</p>
                )}
              </div>
            </Card>
          )}
          {prizeMsg?.ok && <p className="text-xs font-semibold text-emerald-400">{prizeMsg.text}</p>}

          <section className="space-y-2">
            <h3 className="section-title">История выдачи</h3>
            {prizeHistory.length === 0 && <Empty text="Призы ещё не выдавались" />}
            {prizeHistory.map((a) => (
              <ListRow
                key={a.id}
                title={a.details}
                sub={`${memberName(a.target)} · ${a.actor} · ${a.date}`}
                right={<StatusBadge kind="violet">Выдано</StatusBadge>}
              />
            ))}
          </section>
        </div>
      )}

      {/* ==================== 5. Z-отчёт ==================== */}
      {tab === 'zreport' && (
        <div className="space-y-4">
          <Card title="Новый Z-отчёт" sub={`Администратор: ${user?.name || 'Ресепшен'}`}>
            <form className="space-y-3" onSubmit={submitZ}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Наличные, ₸">
                  <input
                    type="number"
                    min={0}
                    className={inputCls}
                    value={cash}
                    onChange={(e) => setCash(e.target.value)}
                    placeholder="0"
                  />
                </Field>
                <Field label="Карта, ₸">
                  <input
                    type="number"
                    min={0}
                    className={inputCls}
                    value={cardPay}
                    onChange={(e) => setCardPay(e.target.value)}
                    placeholder="0"
                  />
                </Field>
              </div>
              <Field label="NC списано">
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={ncSpent}
                  onChange={(e) => setNcSpent(e.target.value)}
                  placeholder="0"
                />
              </Field>
              <div className="rounded-xl border border-yellow-400/40 bg-yellow-400/10 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-yellow-400">Итог (наличные + карта)</span>
                <span className="text-lg font-extrabold text-yellow-400 tabular-nums">
                  <Money value={zTotal} />
                </span>
              </div>
              <button type="submit" className="btn btn-primary w-full">
                <FileText size={16} />
                Закрыть смену
              </button>
              {zMsg && <p className="text-xs font-semibold text-emerald-400">{zMsg.text}</p>}
            </form>
          </Card>

          <Card title="Заявка на ремонт" sub="Хоззадача для обслуживающего персонала">
            <form className="space-y-3" onSubmit={submitFix}>
              <Field label="Описание">
                <input
                  className={inputCls}
                  value={fixTitle}
                  onChange={(e) => setFixTitle(e.target.value)}
                  placeholder="Что нужно починить"
                  maxLength={200}
                />
              </Field>
              <Field label="Место">
                <select className={inputCls} value={fixPlace} onChange={(e) => setFixPlace(e.target.value)}>
                  {PLACES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="submit" className="btn btn-secondary w-full" disabled={!fixTitle.trim()}>
                <Wrench size={16} />
                Создать заявку
              </button>
              {fixMsg && <p className="text-xs font-semibold text-emerald-400">{fixMsg}</p>}
            </form>
          </Card>

          <section className="space-y-2">
            <h3 className="section-title">Прошлые Z-отчёты</h3>
            {zReports.length === 0 && <Empty text="Отчётов пока нет" />}
            {zReports.length > 0 && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-zinc-400 border-b border-zinc-800">
                      <th className="text-left font-semibold px-3 py-2">Дата</th>
                      <th className="text-right font-semibold px-3 py-2">Наличные</th>
                      <th className="text-right font-semibold px-3 py-2">Карта</th>
                      <th className="text-right font-semibold px-3 py-2">NC</th>
                      <th className="text-right font-semibold px-3 py-2">Итог</th>
                      <th className="text-left font-semibold px-3 py-2">Админ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {zReports.map((z) => (
                      <tr key={z.id} className="border-b border-zinc-800/60 last:border-0">
                        <td className="px-3 py-2 tabular-nums text-zinc-200">{z.date}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-zinc-300">
                          <Money value={z.cash} />
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-zinc-300">
                          <Money value={z.card} />
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-purple-400">{z.ncSpent} NC</td>
                        <td className="px-3 py-2 text-right tabular-nums text-yellow-400 font-bold">
                          <Money value={z.total} />
                        </td>
                        <td className="px-3 py-2 text-zinc-400">{z.adminName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="flex items-center gap-2">
            <Stat
              value={zReports.length}
              label="Z-отчётов всего"
              tone="info"
              hint="в локальной мок-БД"
            />
            <Stat
              value={<Money value={zReports.reduce((s, z) => s + (Number(z.total) || 0), 0)} />}
              label="Сумма отчётов"
              tone="accent"
            />
          </div>
        </div>
      )}
    </div>
  );
}
