// ==================== API-слой NomadFiT CRM v4.0 ====================
// Все разделы работают через эти функции. Сейчас бэкенд — локальная мок-БД
// (Supabase-ключи не подставлены); при подключении ключей меняется только этот файл:
// таблицы и RLS описаны в supabase/migrations/0001_nomadfit_v4.sql.
// Мост с личными активами владельца (CoachPro, Sonka SK-X60) — только через
// защищённые контракты: body_scans_sync (краткая карточка замера + NC),
// coachpro_status_sync (бинарный статус абонемента).
import { getDb, updateDb, uid, todayISO } from './mockdb';
import { awardCoins, spendCoins, canClaim, COIN_RULES } from './coins';

// ---------- Клиенты ----------
export const listMembers = () => getDb().members;
export const getMember = (id) => getDb().members.find((m) => m.id === id) || null;

export function patchMember(id, patch, actor = 'Ресепшен') {
  updateDb((db) => {
    db.members = db.members.map((m) => (m.id === id ? { ...m, ...patch } : m));
    if (patch.freezeDays !== undefined) {
      db.auditLog.unshift({ id: uid('a'), op: 'member.freeze', actor, target: id, date: todayISO(), details: `Заморозка: ${patch.freezeDays} дн.` });
    }
    return db;
  });
}

// ---------- Чек-ин / визиты ----------
export function checkIn(memberId, actor = 'Ресепшен') {
  const db = getDb();
  const m = db.members.find((x) => x.id === memberId);
  if (!m) return { ok: false, reason: 'Клиент не найден' };
  if (m.status === 'debt') return { ok: false, reason: 'Абонемент не оплачен' };
  if (m.status === 'freeze') return { ok: false, reason: 'Карта заморожена' };
  const today = todayISO();
  if (db.visits.some((v) => v.memberId === memberId && v.date === today)) {
    return { ok: false, reason: 'Сегодня уже отмечен' };
  }
  updateDb((d) => {
    d.visits.unshift({ id: uid('v'), memberId, date: today });
    return d;
  });
  // стрик: 12 визитов за 30 дней → +1500 NC (кулдаун 30 дней)
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const visits30 = getDb().visits.filter((v) => v.memberId === memberId && v.date >= since).length + 1;
  let bonus = null;
  if (visits30 >= 12 && canClaim(memberId, 'streak').ok) {
    bonus = awardCoins(memberId, 'streak', { actor, note: `${visits30} визитов за 30 дней` });
  }
  return { ok: true, visits30, bonus };
}

// ---------- Бар / предзаказы ----------
export const listBarOrders = () => getDb().barOrders;
export function createBarOrder(memberId, items, payMethod = 'nc') {
  const code = `A-${Math.floor(10 + Math.random() * 89)}`;
  updateDb((db) => {
    db.barOrders.unshift({ id: uid('b'), memberId, code, items, status: 'queued', createdAt: Date.now(), payMethod });
    return db;
  });
  return { ok: true, code };
}
export function setBarOrderStatus(id, status) {
  updateDb((db) => {
    db.barOrders = db.barOrders.map((o) => (o.id === id ? { ...o, status } : o));
    return db;
  });
}

// ---------- Склад: контуры А (товарный) и Б (хозяйственный) ----------
export const listInventory = (contour) => getDb().inventory.filter((i) => !contour || i.contour === contour);
export function restockItem(id, qty, actor = 'Ресепшен') {
  updateDb((db) => {
    db.inventory = db.inventory.map((i) => (i.id === id ? { ...i, qty: i.qty + Number(qty || 0) } : i));
    return db;
  });
  return { ok: true };
}
// Списание по техкарте: продукт → ингредиенты (списание только контура А)
export function sellRecipe(recipeId, count = 1, actor = 'Ресепшен') {
  const db = getDb();
  const r = db.recipes.find((x) => x.id === recipeId);
  if (!r) return { ok: false, reason: 'Техкарта не найдена' };
  const missing = r.items.filter((it) => {
    const inv = db.inventory.find((i) => i.id === it.invId);
    return !inv || inv.qty < it.qty * count;
  });
  if (missing.length) return { ok: false, reason: 'Недостаточно остатков на складе' };
  updateDb((d) => {
    r.items.forEach((it) => {
      d.inventory = d.inventory.map((i) => (i.id === it.invId ? { ...i, qty: Math.round((i.qty - it.qty * count) * 100) / 100 } : i));
    });
    return d;
  });
  return { ok: true, revenue: r.price * count };
}
export function reviseInventory(id, actualQty, actor = 'Ресепшен') {
  updateDb((db) => {
    db.inventory = db.inventory.map((i) => (i.id === id ? { ...i, qty: Number(actualQty) } : i));
    db.auditLog.unshift({ id: uid('a'), op: 'inventory.revision', actor, target: id, date: todayISO(), details: `Ревизия: ${actualQty}` });
    return db;
  });
}

// ---------- Поломки / хоззадачи ----------
export const listTickets = () => getDb().tickets;
export function createTicket(t) {
  updateDb((db) => {
    db.tickets.unshift({ id: uid('t'), status: 'open', createdAt: todayISO(), purchases: [], cost: 0, ...t });
    return db;
  });
}
export function patchTicket(id, patch) {
  updateDb((db) => {
    db.tickets = db.tickets.map((t) => (t.id === id ? { ...t, ...patch } : t));
    return db;
  });
}

// ---------- Тренеры: договоры и инициативы ----------
export const listContracts = () => getDb().contracts;
export const listIdeas = () => getDb().ideas;
export function patchIdea(id, patch) {
  updateDb((db) => {
    db.ideas = db.ideas.map((i) => (i.id === id ? { ...i, ...patch } : i));
    return db;
  });
}
export function createIdea(idea) {
  updateDb((db) => {
    db.ideas.unshift({ id: uid('i'), status: 'new', votes: 0, createdAt: todayISO(), ...idea });
    return db;
  });
}
// Списание блока тренировок в 1 клик
export function writeOffBlock(contractId, count = 1, actor = 'Тренер') {
  updateDb((db) => {
    db.contracts = db.contracts.map((c) => (c.id === contractId
      ? { ...c, blocksUsed: Math.min(c.blocksTotal, c.blocksUsed + Number(count)) }
      : c));
    return db;
  });
  return { ok: true };
}

// ---------- Финансы: расходы, Z-отчёты, аналитика ----------
export const EXPENSE_CATEGORIES = ['Аренда', 'Зарплата', 'Хозяйство', 'Инвентарь', 'Маркетинг', 'Коммунальные'];
export const listExpenses = () => getDb().expenses;
export function createExpense(e, actor = 'Владелец') {
  updateDb((db) => {
    db.expenses.unshift({ id: uid('e'), date: todayISO(), ...e });
    db.auditLog.unshift({ id: uid('a'), op: 'expense.create', actor, target: e.title, date: todayISO(), details: `${e.amount} ₸ · ${e.category}` });
    return db;
  });
}
export const listZReports = () => getDb().zreports;
export function createZReport(z, actor = 'Ресепшен') {
  updateDb((db) => {
    db.zreports.unshift({ id: uid('z'), date: todayISO(), ...z });
    db.auditLog.unshift({ id: uid('a'), op: 'cash.zreport', actor, target: z.date || todayISO(), date: todayISO(), details: `Z-отчёт: ${z.total} ₸` });
    return db;
  });
}

// Панель руководителя: выручка, P&L, ARPU/LTV, отдельная строка Sonka
export function directorStats() {
  const db = getDb();
  const scansRevenue = db.scans.reduce((s, x) => s + (Number(x.revenue) || 0), 0);
  const expensesTotal = db.expenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const byCategory = EXPENSE_CATEGORIES.map((cat) => ({
    cat, total: db.expenses.filter((e) => e.category === cat).reduce((s, x) => s + Number(x.amount || 0), 0),
  }));
  const zRevenue = db.zreports.reduce((s, z) => s + Number(z.total || 0), 0);
  // модель: абонементы + бар + замеры; в моке абонементы ≈ членские взносы
  const membershipsRevenue = db.members.length * 45000;
  const revenue = membershipsRevenue + zRevenue * 0.35 + scansRevenue;
  const profit = revenue - expensesTotal;
  const active = db.members.filter((m) => m.status === 'active').length || 1;
  const arpu = Math.round(membershipsRevenue / active);
  const ltv = arpu * 8; // средний срок жизни клиента ~8 месяцев
  return {
    revenue: Math.round(revenue),
    scansRevenue,
    membershipsRevenue: Math.round(membershipsRevenue),
    barRevenue: Math.round(zRevenue * 0.35),
    expensesTotal,
    byCategory,
    profit: Math.round(profit),
    margin: revenue ? Math.round((profit / revenue) * 100) : 0,
    arpu, ltv,
    activeMembers: active,
  };
}

// ---------- Замеры Sonka SK-X60 (мост с личным активом владельца) ----------
export const listScans = () => getDb().scans;
export function importScan(scan) {
  // «Краткая карточка замера» из сканера: вес/жир/мышцы/вода/score + начисление NC
  const res = awardCoins(scan.memberId, 'sonka', { actor: 'Sonka SK-X60', note: 'Замер Sonka SK-X60' });
  updateDb((db) => {
    db.scans.unshift({ id: uid('s'), date: todayISO(), synced: true, revenue: 3000, ...scan });
    return db;
  });
  return { ok: true, coins: res };
}

// ---------- Книга идей, партнёры, челленджи ----------
export const listIdeasBook = () => getDb().ideasBook;
export function addIdeaBook(memberId, text) {
  updateDb((db) => {
    db.ideasBook.unshift({ id: uid('ib'), memberId, text, status: 'new', date: todayISO() });
    return db;
  });
}
export const listPartners = () => getDb().partners;
export const listChallenges = () => getDb().challenges;

// ---------- Локеры, аудит ----------
export const listLockers = () => getDb().lockers;
export function issueLocker(lockerId, memberId) {
  updateDb((db) => {
    db.lockers = db.lockers.map((l) => (l.id === lockerId ? { ...l, status: 'issued', memberId } : l));
    return db;
  });
}
export function freeLocker(lockerId) {
  updateDb((db) => {
    db.lockers = db.lockers.map((l) => (l.id === lockerId ? { ...l, status: 'free', memberId: null } : l));
    return db;
  });
}
export const listAudit = () => getDb().auditLog;

export { spendCoins, awardCoins, canClaim, COIN_RULES };
