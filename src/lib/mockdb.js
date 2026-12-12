// ==================== Локальная (мок) база NomadFiT CRM v4.0 ====================
// Пока Supabase-ключи не подставлены, все разделы работают на этих данных.
// Схема 1-в-1 повторяет SQL-миграцию supabase/migrations/0001_nomadfit_v4.sql —
// переход на облако = замена бэкенда api.js, не экранов.

const DB_KEY = 'nomadfit_v4_db';

const iso = (daysAgo = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
};

export function seedDb() {
  return {
    members: [
      { id: 'm1', name: 'Тимур Алиев', phone: '+7 701 222-33-44', cardNo: 'NF-1001', birthday: '1994-06-18', status: 'active', membershipDays: 21, freezeDays: 0, deposit: 12000, ncBalance: 7500, ncEarned: 12500, referralCode: 'TIMUR-BRAT', referredBy: null, goal: 'Сила + масса', coachProLinked: true },
      { id: 'm2', name: 'Айгуль Сарсенова', phone: '+7 702 111-22-33', cardNo: 'NF-1002', birthday: '1997-03-02', status: 'active', membershipDays: 9, freezeDays: 0, deposit: 0, ncBalance: 3200, ncEarned: 4700, referralCode: 'AIGUL-88', referredBy: null, goal: 'Похудение', coachProLinked: false },
      { id: 'm3', name: 'Данияр Ким', phone: '+7 705 987-65-43', cardNo: 'NF-1003', birthday: '1990-11-25', status: 'debt', membershipDays: -3, freezeDays: 0, deposit: 5000, ncBalance: 480, ncEarned: 9800, referralCode: 'DAN-POWER', referredBy: 'm1', goal: 'Поддержание', coachProLinked: true },
      { id: 'm4', name: 'Мадина Ержанова', phone: '+7 707 555-44-11', cardNo: 'NF-1004', birthday: '2001-01-14', status: 'freeze', membershipDays: 44, freezeDays: 12, deposit: 0, ncBalance: 15200, ncEarned: 15200, referralCode: 'MADINA-FIT', referredBy: null, goal: 'Тонус', coachProLinked: true },
      { id: 'm5', name: 'Арман Сеитов', phone: '+7 747 300-20-10', cardNo: 'NF-1005', birthday: '1988-08-08', status: 'active', membershipDays: 150, freezeDays: 0, deposit: 25000, ncBalance: 26400, ncEarned: 31400, referralCode: 'ARMAN-LEGEND', referredBy: null, goal: 'Марафон 42км', coachProLinked: true },
      { id: 'm6', name: 'Сабина Ахмет', phone: '+7 708 700-80-90', cardNo: 'NF-1006', birthday: '1999-09-09', status: 'active', membershipDays: 3, freezeDays: 0, deposit: 0, ncBalance: 500, ncEarned: 500, referralCode: 'SABINA-NEW', referredBy: 'm4', goal: 'Старт', coachProLinked: false },
    ],
    coinLedger: [
      { id: 'l1', memberId: 'm1', rule: 'stories', amount: 500, date: iso(1), note: 'Stories с @nomad_fitness_kst' },
      { id: 'l2', memberId: 'm1', rule: 'sonka', amount: 1000, date: iso(2), note: 'Замер Sonka SK-X60' },
      { id: 'l3', memberId: 'm1', rule: 'streak', amount: 1500, date: iso(5), note: '12 визитов за 30 дней' },
      { id: 'l4', memberId: 'm4', rule: 'birthday', amount: 2000, date: iso(13), note: 'День рождения' },
      { id: 'l5', memberId: 'm5', rule: 'early_renew', amount: 1200, date: iso(8), note: 'Продление за 5+ дней' },
      { id: 'l6', memberId: 'm5', rule: 'referral', amount: 3000, date: iso(20), note: 'Братство NOMAD (обоим)' },
      { id: 'l7', memberId: 'm3', rule: 'sonka', amount: 1000, date: iso(3), note: 'Замер Sonka SK-X60' },
      { id: 'l8', memberId: 'm6', rule: 'referral', amount: 3000, date: iso(6), note: 'Братство NOMAD (обоим)' },
    ],
    barOrders: [
      { id: 'b1', memberId: 'm2', code: 'A-12', items: [{ name: 'Протеиновый коктейль', qty: 1, price: 1800 }, { name: 'Батлбар', qty: 2, price: 900 }], status: 'queued', createdAt: Date.now() - 2 * 60000, payMethod: 'nc' },
      { id: 'b2', memberId: 'm5', code: 'A-13', items: [{ name: 'Кофе американо', qty: 1, price: 700 }], status: 'cooking', createdAt: Date.now() - 5 * 60000, payMethod: 'card' },
    ],
    inventory: [
      // Контур А — товарный
      { id: 'ia1', contour: 'A', name: 'Протеин WHEY 900г', category: 'Спортпит', qty: 12, unit: 'шт', minQty: 5, price: 24000 },
      { id: 'ia2', contour: 'A', name: 'Креатин 300г', category: 'Спортпит', qty: 4, unit: 'шт', minQty: 6, price: 9000 },
      { id: 'ia3', contour: 'A', name: 'Батлбар', category: 'Бар', qty: 38, unit: 'шт', minQty: 20, price: 900 },
      { id: 'ia4', contour: 'A', name: 'Вода 0.5л', category: 'Напитки', qty: 64, unit: 'шт', minQty: 48, price: 250 },
      { id: 'ia5', contour: 'A', name: 'Кофе американо (порция)', category: 'Бар', qty: 120, unit: 'порц', minQty: 60, price: 700 },
      { id: 'ia6', contour: 'A', name: 'Перчатки тренировочные', category: 'Экипировка', qty: 7, unit: 'пар', minQty: 4, price: 4500 },
      { id: 'ia7', contour: 'A', name: 'Шейкер NOMAD', category: 'Экипировка', qty: 15, unit: 'шт', minQty: 5, price: 2200 },
      // Контур Б — хозяйственный
      { id: 'ib1', contour: 'B', name: 'Полотенца (комплект)', category: 'Текстиль', qty: 26, unit: 'шт', minQty: 30, price: 1200 },
      { id: 'ib2', contour: 'B', name: 'Мыло жидкое 5л', category: 'Химия', qty: 3, unit: 'канистр', minQty: 2, price: 3800 },
      { id: 'ib3', contour: 'B', name: 'Бахилы (100 шт)', category: 'Расходники', qty: 9, unit: 'уп', minQty: 6, price: 900 },
      { id: 'ib4', contour: 'B', name: 'Пакеты для мусора 120л', category: 'Расходники', qty: 14, unit: 'рул', minQty: 10, price: 700 },
      { id: 'ib5', contour: 'B', name: 'Фильтры для воды', category: 'Инвентарь', qty: 2, unit: 'шт', minQty: 3, price: 3200 },
      { id: 'ib6', contour: 'B', name: 'Магнезия (тальк)', category: 'Расходники', qty: 11, unit: 'шт', minQty: 5, price: 600 },
      { id: 'ib7', contour: 'B', name: 'Средство для тренажёров', category: 'Химия', qty: 5, unit: 'фл', minQty: 3, price: 2100 },
    ],
    recipes: [
      { id: 'r1', name: 'Протеиновый коктейль', yield: 1, price: 1800, items: [ { invId: 'ia1', qty: 0.03 }, { invId: 'ia4', qty: 1 } ] },
      { id: 'r2', name: 'Кофе американо', yield: 1, price: 700, items: [ { invId: 'ia5', qty: 1 } ] },
    ],
    tickets: [
      { id: 't1', title: 'Не крутится вентилятор в зале силовой', place: 'Зал силовой', priority: 'high', status: 'open', createdAt: iso(1), createdBy: 'Ержан Касым', purchases: [{ name: 'Вентилятор напольный', qty: 1, approxPrice: 28000, bought: false }], cost: 0 },
      { id: 't2', title: 'Протекает кран в душевой №2', place: 'Душевые', priority: 'high', status: 'in_progress', createdAt: iso(3), createdBy: 'Дана Сериковна', purchases: [{ name: 'Смеситель', qty: 1, approxPrice: 15000, bought: true }, { name: 'ФУМ-лента', qty: 2, approxPrice: 300, bought: true }], cost: 15300 },
      { id: 't3', title: 'Заменить лампы в коридоре', place: 'Ресепшен', priority: 'low', status: 'done', createdAt: iso(9), createdBy: 'Марат Оспанов', purchases: [{ name: 'Лампа LED 18W', qty: 4, approxPrice: 1200, bought: true }], cost: 4800 },
      { id: 't4', title: 'Генеральная уборка после марафона', place: 'Весь клуб', priority: 'mid', status: 'open', createdAt: iso(0), createdBy: 'Дана Сериковна', purchases: [{ name: 'Швабра с отжимом', qty: 1, approxPrice: 9000, bought: false }], cost: 0 },
    ],
    contracts: [
      { id: 'c1', trainerName: 'Ержан Касым', type: 'rent', rate: 80000, blocksTotal: 120, blocksUsed: 87, incomeForecast: 960000, paidUntil: iso(-14) },
      { id: 'c2', trainerName: 'Алия Нурсеитова', type: 'percent', rate: 30, blocksTotal: 80, blocksUsed: 41, incomeForecast: 420000, paidUntil: iso(-7) },
    ],
    ideas: [
      { id: 'i1', trainerName: 'Ержан Касым', title: 'Утренние HIIT-сессии в 7:00', text: 'Группа 6 человек уже спрашивает. Нужен слот и таймер.', status: 'review', votes: 12, createdAt: iso(4) },
      { id: 'i2', trainerName: 'Алия Нурсеитова', title: 'Партнёрство с «Атлетикой»', text: 'Скидка 15% на экипировку для наших резидентов.', status: 'new', votes: 7, createdAt: iso(2) },
      { id: 'i3', trainerName: 'Ержан Касым', title: 'Заменить зеркала в зале йоги', text: 'Трещина в углу, риск травмы.', status: 'done', votes: 21, createdAt: iso(30) },
    ],
    expenses: [
      { id: 'e1', category: 'Аренда', title: 'Аренда помещения', amount: 850000, date: iso(12), method: 'Перевод' },
      { id: 'e2', category: 'Зарплата', title: 'Зарплата персонала', amount: 1240000, date: iso(10), method: 'Перевод' },
      { id: 'e3', category: 'Хозяйство', title: 'Химия и расходники (контур Б)', amount: 68000, date: iso(6), method: 'Наличные' },
      { id: 'e4', category: 'Инвентарь', title: 'Ремонт кроссовера', amount: 95000, date: iso(9), method: 'Карта' },
      { id: 'e5', category: 'Маркетинг', title: 'Таргет @nomad_fitness_kst', amount: 120000, date: iso(7), method: 'Карта' },
      { id: 'e6', category: 'Коммунальные', title: 'Электричество и вода', amount: 143000, date: iso(5), method: 'Перевод' },
      { id: 'e7', category: 'Хозяйство', title: 'Закупка по чек-листу (поломки)', amount: 15300, date: iso(3), method: 'Наличные', linkedTicket: 't2' },
    ],
    scans: [
      { id: 's1', memberId: 'm1', date: iso(2), weight: 82.4, fat: 14.2, muscle: 38.1, water: 58.3, score: 78, revenue: 3000, synced: true },
      { id: 's2', memberId: 'm3', date: iso(3), weight: 91.0, fat: 21.4, muscle: 36.2, water: 55.1, score: 66, revenue: 3000, synced: true },
      { id: 's3', memberId: 'm5', date: iso(6), weight: 76.8, fat: 10.9, muscle: 40.4, water: 60.2, score: 88, revenue: 3000, synced: true },
      { id: 's4', memberId: 'm2', date: iso(11), weight: 63.2, fat: 24.8, muscle: 28.9, water: 52.7, score: 61, revenue: 3000, synced: true },
    ],
    visits: [
      { id: 'v1', memberId: 'm1', date: iso(1) }, { id: 'v2', memberId: 'm1', date: iso(3) },
      { id: 'v3', memberId: 'm1', date: iso(4) }, { id: 'v4', memberId: 'm1', date: iso(6) },
      { id: 'v5', memberId: 'm2', date: iso(0) }, { id: 'v6', memberId: 'm5', date: iso(1) },
      { id: 'v7', memberId: 'm5', date: iso(2) }, { id: 'v8', memberId: 'm5', date: iso(3) },
    ],
    lockers: Array.from({ length: 24 }, (_, i) => {
      const issued = [3, 7, 11, 12, 18].includes(i + 1);
      return { id: i + 1, size: i % 2 === 0 ? 'M' : 'L', status: issued ? 'issued' : 'free', memberId: issued ? ['m1', 'm2', 'm5', 'm3', 'm4'][[3, 7, 11, 12, 18].indexOf(i + 1)] : null };
    }),
    zreports: [
      { id: 'z1', date: iso(1), cash: 142000, card: 386000, ncSpent: 4500, total: 528000, adminName: 'Дана Сериковна' },
    ],
    auditLog: [
      { id: 'a1', op: 'coins.award', actor: 'Дана Сериковна', target: 'm4', date: iso(13), details: '+2000 NC · день рождения' },
      { id: 'a2', op: 'expense.create', actor: 'Азамат Нурланов', target: 'e7', date: iso(3), details: '15 300 ₸ · закупка по чек-листу' },
      { id: 'a3', op: 'prize.issue', actor: 'Дана Сериковна', target: 'm5', date: iso(8), details: 'Абонемент 30 дней за 10 000 NC' },
    ],
    ideasBook: [
      { id: 'ib_1', memberId: 'm2', text: 'Добавить утренние смузи в бар', status: 'new', date: iso(1) },
      { id: 'ib_2', memberId: 'm5', text: 'Забег клубом по субботам в ЦПКиО', status: 'review', date: iso(5) },
    ],
    challenges: [
      { id: 'ch1', title: 'Братство NOMAD', desc: 'Приведи друга — оба получите +3 000 NC', reward: 3000, target: 1, progress: 1, ends: iso(-20) },
      { id: 'ch2', title: '30 дней стрика', desc: '12 визитов за 30 дней = +1 500 NC', reward: 1500, target: 12, progress: 8, ends: iso(-12) },
      { id: 'ch3', title: 'Марафон замеров', desc: '3 замера Sonka за 60 дней = +2 000 NC', reward: 2000, target: 3, progress: 2, ends: iso(-30) },
    ],
    partners: [
      { id: 'p1', name: '«Атлетика» — экипировка', desc: '−15% по QR-карте резидента', discount: '15%' },
      { id: 'p2', name: 'Кофейня «Старт»', desc: 'Кофе −20% до 12:00', discount: '20%' },
      { id: 'p3', name: 'Клиника «Здоровье+»', desc: 'Чекап −30% для NOMAD LEGEND', discount: '30%' },
    ],
  };
}

let db = null;
const listeners = new Set();

function load() {
  if (db) return db;
  try {
    const raw = localStorage.getItem(DB_KEY);
    db = raw ? JSON.parse(raw) : seedDb();
  } catch (e) {
    db = seedDb();
  }
  return db;
}

function persist() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {}
  listeners.forEach((fn) => { try { fn(); } catch (e) {} });
}

export const getDb = () => load();

export function updateDb(mutator) {
  const next = mutator(load()) || load();
  db = next;
  persist();
  return db;
}

export function resetDb() {
  db = seedDb();
  persist();
  return db;
}

export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const uid = (p) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
export const todayISO = () => new Date().toISOString().slice(0, 10);
export { iso as isoAgo };
