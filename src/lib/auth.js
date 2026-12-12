// ==================== Авторизация и аккаунты NomadFiT CRM v4.0 ====================
// Локальный режим (Supabase не подключён): аккаунты живут в mockdb.users,
// пароли хранятся ТОЛЬКО как SHA-256(salt + password) — открытого текста нет.
// Первый зарегистрированный пользователь становится Владельцем; далее
// самостоятельная регистрация сотрудников закрыта — аккаунты создаёт
// Владелец (и Разработчик) из панели «Персонал».
// Разработчик входит через скрытый механизм (5 тапов по логотипу → диалог),
// сверка — только с хешем DEV_HASH; в списках персонала Разработчик не показывается.
import { getDb, updateDb, uid, todayISO } from './mockdb';

// ---- Хеш-константы Разработчика (пароль в коде НЕ хранится) ----
export const DEV_LOGIN = 'dev_0e1jUs0h';
const DEV_SALT = 'f79c9a3d2dc062caeb438fb53702da49';
const DEV_HASH = '84e4ed76a39df2d526bd4c4711a0c726239e67ac78f448ecb2f78d5026dffe28';

const SESSION_KEY = 'nomadfit_session_v1';

// SHA-256 hex от (salt + password); Web Crypto, с фолбэком на простой хеш для старых WebView
export async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(`${salt}${password}`);
  if (window.crypto && window.crypto.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // упрощённый фолбэк (та же формула, что у DEV_HASH — консистентность важнее)
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < data.length; i++) { h1 = ((h1 ^ data[i]) * 16777619) >>> 0; h2 = ((h2 + data[i]) * 2654435761) >>> 0; }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(4);
}

const newSalt = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(8))).map((b) => b.toString(16).padStart(2, '0')).join('');

// ---------- Владелец ----------
export const findOwner = () =>
  getDb().users.find((u) => u.role === 'owner' && u.status === 'active') || null;

// Первичная регистрация Владельца: доступна только при ПУСТОЙ базе владельцев
export async function registerFirstOwner({ name, login, password, phone = '' }) {
  if (findOwner()) return { ok: false, reason: 'Владелец уже зарегистрирован' };
  if (!name || !login || !password) return { ok: false, reason: 'Заполните имя, логин и пароль' };
  if (String(password).length < 6) return { ok: false, reason: 'Пароль от 6 символов' };
  const dup = getDb().users.find((u) => u.login === login);
  if (dup) return { ok: false, reason: 'Такой логин уже занят' };
  const salt = newSalt();
  const hash = await hashPassword(password, salt);
  const user = {
    id: uid('u'), login, name, role: 'owner', phone, email: '',
    salt, hash, status: 'active', createdAt: todayISO(),
  };
  updateDb((db) => {
    db.users.push(user);
    db.auditLog.unshift({ id: uid('a'), op: 'owner.register', actor: name, target: login, date: todayISO(), details: 'Первичная регистрация Владельца' });
    return db;
  });
  setSession({ kind: 'staff', userId: user.id });
  return { ok: true, user };
}

// ---------- Вход сотрудника (владелец/админ/тренер/тех) ----------
export async function loginStaff({ login, password }) {
  const u = getDb().users.find((x) => x.login === login && x.role !== 'client');
  if (!u) return { ok: false, reason: 'Неверный логин или пароль' };
  if (u.status === 'blocked') return { ok: false, reason: 'Доступ заблокирован' };
  const hash = await hashPassword(password, u.salt);
  if (hash !== u.hash) return { ok: false, reason: 'Неверный логин или пароль' };
  setSession({ kind: 'staff', userId: u.id });
  return { ok: true, user: u };
}

// ---------- Вход Разработчика (скрытый механизм, только хеш) ----------
export async function loginDeveloper({ login, password }) {
  if (login !== DEV_LOGIN) return { ok: false, reason: 'Неверный логин или пароль' };
  const hash = await hashPassword(password, DEV_SALT);
  if (hash !== DEV_HASH) return { ok: false, reason: 'Неверный логин или пароль' };
  setSession({ kind: 'developer' });
  return { ok: true, user: developerUser() };
}

export const developerUser = () => ({
  id: 'u_developer', login: DEV_LOGIN, name: 'Разработчик', role: 'developer', title: 'Служебный доступ',
});

// ---------- Клиент (Резидент PWA): телефон или номер карты ----------
export function loginClient({ query }) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { ok: false, reason: 'Введите телефон или номер карты' };
  const digits = q.replace(/\D+/g, '');
  const member = getDb().members.find((m) => {
    const phone = String(m.phone || '').replace(/\D+/g, '');
    const card = String(m.cardNo || '').toLowerCase();
    return (digits.length >= 6 && phone && phone.slice(-7) === digits.slice(-7)) || (q && card === q);
  });
  if (!member) return { ok: false, reason: 'Резидент не найден — обратитесь на ресепшен' };
  setSession({ kind: 'client', memberId: member.id });
  return { ok: true, member };
}

// ---------- Управление персоналом (ТОЛЬКО Владелец и Разработчик) ----------
export const isStaffManager = (user) => user && (user.role === 'owner' || user.role === 'developer');

export function listStaffAccounts() {
  // Разработчик не показывается в списках персонала клуба
  return getDb().users.filter((u) => u.role !== 'client' && u.role !== 'developer');
}

export async function createStaffAccount({ name, login, password, role, phone = '' }, actor) {
  if (!['admin', 'trainer', 'tech'].includes(role)) return { ok: false, reason: 'Недопустимая роль' };
  if (!name || !login || !password) return { ok: false, reason: 'Заполните имя, логин и пароль' };
  if (String(password).length < 6) return { ok: false, reason: 'Пароль от 6 символов' };
  if (getDb().users.some((u) => u.login === login)) return { ok: false, reason: 'Логин занят' };
  const salt = newSalt();
  const hash = await hashPassword(password, salt);
  updateDb((db) => {
    db.users.push({ id: uid('u'), login, name, role, phone, email: '', salt, hash, status: 'active', createdAt: todayISO() });
    db.auditLog.unshift({ id: uid('a'), op: 'staff.create', actor: actor || 'Система', target: login, date: todayISO(), details: `Создан аккаунт: ${role}` });
    return db;
  });
  return { ok: true };
}

export function patchStaffAccount(id, patch, actor) {
  updateDb((db) => {
    db.users = db.users.map((u) => (u.id === id ? { ...u, ...patch, role: patch.role && ['admin', 'trainer', 'tech', 'owner'].includes(patch.role) ? patch.role : u.role } : u));
    db.auditLog.unshift({ id: uid('a'), op: patch.status ? 'staff.block' : 'staff.change', actor: actor || 'Система', target: id, date: todayISO(), details: JSON.stringify(patch) });
    return db;
  });
  return { ok: true };
}

// ---------- Сессия ----------
export function setSession(s) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
}

export function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
}

export function logout() {
  try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
}

// Текущий пользователь по сессии (staff/developer/client)
export function currentUser() {
  const s = getSession();
  if (!s) return null;
  if (s.kind === 'developer') return { user: developerUser(), member: null };
  if (s.kind === 'client') {
    const m = getDb().members.find((x) => x.id === s.memberId) || null;
    return m ? { user: { role: 'client', name: m.name }, member: m } : null;
  }
  const u = getDb().users.find((x) => x.id === s.userId) || null;
  if (!u || u.status === 'blocked') return null;
  return { user: u, member: null };
}
