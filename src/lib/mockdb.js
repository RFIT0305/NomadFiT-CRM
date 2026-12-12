// ==================== Локальная (мок) база NomadFiT CRM v4.0 ====================
// ЧИСТЫЙ БОЕВОЙ СТАРТ: сидов с выдуманными клиентами/транзакциями НЕТ.
// При первом запуске база пуста — приложение открывается экраном первичной
// регистрации Владельца (см. lib/auth.js). Схема 1-в-1 повторяет
// supabase/migrations/0001_nomadfit_v4.sql; переход на облако — замена бэкенда.

const DB_KEY = 'nomadfit_v4_clean';

export const todayISO = () => new Date().toISOString().slice(0, 10);
export const uid = (p) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

// Пустая структура клуба: всё заполняется реальной работой CRM.
// Шкафчики — физическая инфраструктура клуба (24 ячейки), а не демо-данные.
export function seedDb() {
  return {
    users: [],          // {id, login, name, role, phone, email, salt, hash, status, createdAt}
    stories: [],        // {id, title, text, banner, cta, pinned, createdAt, expiresAt, views:[], clicks:[], createdBy}
    members: [],        // клиенты-резиденты
    coinLedger: [],     // журнал NOMAD Coins
    visits: [],         // визиты (стрики)
    barOrders: [],      // предзаказы бара
    inventory: [],      // склад: {contour:'A'|'B', name, category, qty, unit, minQty, price}
    recipes: [],        // техкарты списания: {name, yield, price, items:[{invId, qty}]}
    tickets: [],        // поломки/хоззадачи
    contracts: [],      // договоры тренеров
    ideas: [],          // инициативы тренеров
    expenses: [],       // расходы (6 статей)
    scans: [],          // замеры Sonka SK-X60 (мост)
    zreports: [],       // Z-отчёты
    auditLog: [],       // аудит чувствительных операций
    ideasBook: [],      // книга идей клиентов
    challenges: [],     // челленджи
    partners: [],       // партнёры
    lockers: Array.from({ length: 24 }, (_, i) => ({ id: i + 1, size: i % 2 === 0 ? 'M' : 'L', status: 'free', memberId: null })),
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
  // страховка: если ключа коллекции нет (старый формат) — дополняем пустой структурой
  const fresh = seedDb();
  Object.keys(fresh).forEach((k) => { if (db[k] === undefined) db[k] = fresh[k]; });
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

// Полный сброс к чистому боевому состоянию (см. «Очистить локальные данные»)
export function resetDb() {
  db = seedDb();
  persist();
  return db;
}

export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
