// ==================== NOMAD Coins (NC): правила, ранги, магазин ====================
import { getDb, updateDb, uid, todayISO } from './mockdb';

// Ранги по сумме заработанных NC за всё время (ncEarned)
export const RANKS = [
  { id: 'NOVICE', label: 'NOVICE', min: 0, color: 'text-zinc-300', perks: 'Базовый кэшбэк 3%' },
  { id: 'WARRIOR', label: 'WARRIOR', min: 10000, color: 'text-sky-400', perks: 'Кэшбэк 5% · приоритет записи' },
  { id: 'NOMAD_LEGEND', label: 'NOMAD LEGEND', min: 25000, color: 'text-yellow-400', perks: 'Кэшбэк 8% · персональные челленджи' },
];

export const rankOf = (member) => {
  const earned = Number(member?.ncEarned) || 0;
  return [...RANKS].reverse().find((r) => earned >= r.min) || RANKS[0];
};

// Правила начисления. cooldownDays — минимальный интервал повторного начисления.
export const COIN_RULES = {
  stories: { label: 'Stories с @nomad_fitness_kst', amount: 500, cooldownDays: 3, icon: '📸' },
  sonka: { label: 'Замер Sonka SK-X60', amount: 1000, cooldownDays: 14, icon: '⚖️' },
  streak: { label: 'Стрик: 12 визитов за 30 дней', amount: 1500, cooldownDays: 30, icon: '🔥' },
  referral: { label: 'Братство NOMAD (обоим)', amount: 3000, cooldownDays: 0, icon: '🤝' },
  early_renew: { label: 'Раннее продление (5+ дней)', amount: 1200, cooldownDays: 0, icon: '⏳' },
  birthday: { label: 'День рождения', amount: 2000, cooldownDays: 365, icon: '🎂' },
};

// Магазин обмена NC
export const COIN_SHOP = [
  { id: 'shop1', title: 'Батлбар + вода', price: 1500, icon: '🥤' },
  { id: 'shop2', title: 'Кофе-напиток на выбор', price: 2000, icon: '☕' },
  { id: 'shop3', title: 'Разовое посещение сауны', price: 3500, icon: '🧖' },
  { id: 'shop4', title: 'Тренировка с тренером (60 мин)', price: 5000, icon: '💪' },
  { id: 'shop5', title: 'Абонемент 30 дней', price: 10000, icon: '🎫' },
  { id: 'shop6', title: 'Мерч-набор NOMAD + месяц клуба', price: 25000, icon: '👑' },
];

const lastAwardOf = (db, memberId, rule) =>
  db.coinLedger
    .filter((l) => l.memberId === memberId && l.rule === rule)
    .map((l) => l.date)
    .sort()
    .pop() || null;

// Можно ли начислить по правилу сейчас (кулдаун)
export function canClaim(memberId, rule) {
  const r = COIN_RULES[rule];
  if (!r) return { ok: false, reason: 'Неизвестное правило' };
  if (!r.cooldownDays) return { ok: true };
  const last = lastAwardOf(getDb(), memberId, rule);
  if (!last) return { ok: true };
  const days = Math.round((Date.now() - new Date(last).getTime()) / 86400000);
  return days >= r.cooldownDays
    ? { ok: true }
    : { ok: false, reason: `Нельзя чаще раза в ${r.cooldownDays} дн. (последний раз: ${last})` };
}

// Универсальное начисление: пишет в ledger, поднимает баланс, пишет аудит
export function awardCoins(memberId, rule, { note, amount, actor = 'Система' } = {}) {
  const r = COIN_RULES[rule];
  const sum = Number(amount) || (r ? r.amount : 0);
  if (!sum) return { ok: false, reason: 'Нулевое начисление' };
  const check = r && r.cooldownDays ? canClaim(memberId, rule) : { ok: true };
  if (!check.ok) return check;
  updateDb((db) => {
    db.coinLedger.unshift({
      id: uid('nc'), memberId, rule: rule || 'manual',
      amount: sum, date: todayISO(), note: note || (r ? r.label : 'Начисление'),
    });
    db.members = db.members.map((m) => (m.id === memberId
      ? { ...m, ncBalance: (Number(m.ncBalance) || 0) + sum, ncEarned: (Number(m.ncEarned) || 0) + sum }
      : m));
    db.auditLog.unshift({
      id: uid('a'), op: 'coins.award', actor, target: memberId,
      date: todayISO(), details: `+${sum} NC · ${note || (r ? r.label : rule)}`,
    });
    return db;
  });
  return { ok: true, amount: sum };
}

// Обмен в магазине: списание с баланса + запись в аудит
export function spendCoins(memberId, shopItem, actor = 'Ресепшен') {
  const db = getDb();
  const m = db.members.find((x) => x.id === memberId);
  if (!m) return { ok: false, reason: 'Клиент не найден' };
  if ((Number(m.ncBalance) || 0) < shopItem.price) return { ok: false, reason: 'Недостаточно NC' };
  updateDb((d) => {
    d.coinLedger.unshift({
      id: uid('nc'), memberId, rule: 'spend', amount: -shopItem.price,
      date: todayISO(), note: `Обмен: ${shopItem.title}`,
    });
    d.members = d.members.map((x) => (x.id === memberId ? { ...x, ncBalance: x.ncBalance - shopItem.price } : x));
    d.auditLog.unshift({
      id: uid('a'), op: 'prize.issue', actor, target: memberId,
      date: todayISO(), details: `${shopItem.title} за ${shopItem.price} NC`,
    });
    return d;
  });
  return { ok: true };
}

// Сводка по клиенту для PWA/карточки
export function coinsSummary(memberId) {
  const db = getDb();
  const m = db.members.find((x) => x.id === memberId);
  if (!m) return null;
  const ledger = db.coinLedger.filter((l) => l.memberId === memberId);
  const rank = rankOf(m);
  const next = RANKS.find((r) => r.min > (Number(m.ncEarned) || 0));
  return {
    balance: Number(m.ncBalance) || 0,
    earned: Number(m.ncEarned) || 0,
    rank,
    nextRank: next || null,
    progress: next ? Math.min(100, Math.round(((Number(m.ncEarned) || 0) / next.min) * 100)) : 100,
    ledger,
  };
}
