// ==================== RBAC: роли и права NomadFiT CRM v4.0 ====================
// Клубный контур: Admin Web + Client PWA. Личные активы владельца (CoachPro, весы
// Sonka SK-X60) подключаются только через защищённый API-мост (см. supabase/migrations).

export const ROLES = {
  owner: {
    id: 'owner',
    label: 'Руководитель / Владелец',
    short: 'Владелец',
    desc: 'Финансы, аудит, стратегия, полный доступ',
  },
  admin: {
    id: 'admin',
    label: 'Администратор ресепшена',
    short: 'Ресепшен',
    desc: 'Клиенты, касса, пропуска, бар, выдача призов',
  },
  trainer: {
    id: 'trainer',
    label: 'Тренер клуба',
    short: 'Тренер',
    desc: 'Блоки тренировок, инициативы, сигналы о поломках',
  },
  tech: {
    id: 'tech',
    label: 'Техперсонал / Клининг',
    short: 'Тех',
    desc: 'Хоззадачи, поломки, закупки, склад контура Б',
  },
  client: {
    id: 'client',
    label: 'Клиент (Резидент PWA)',
    short: 'Клиент',
    desc: 'Карта, QR-пропуск, NOMAD Coins, запись, замеры',
  },
};

// Ключ раздела → набор ролей, которым он доступен
export const SECTIONS = {
  dashboard: { label: 'Обзор', roles: ['owner', 'admin', 'trainer', 'tech'] },
  clients: { label: 'Клиенты', roles: ['owner', 'admin'] },
  reception: { label: 'Ресепшен', roles: ['owner', 'admin'] },
  shop: { label: 'Магазин и бар', roles: ['owner', 'admin'] },
  team: { label: 'Тренеры и тарифы', roles: ['owner', 'admin'] },
  trainer: { label: 'Портал тренера', roles: ['owner', 'trainer'] },
  warehouse: { label: 'Склад А/Б', roles: ['owner', 'admin', 'tech'] },
  maintenance: { label: 'Поломки и хоззадачи', roles: ['owner', 'admin', 'trainer', 'tech'] },
  director: { label: 'Панель руководителя', roles: ['owner'] },
  audit: { label: 'Аудит операций', roles: ['owner'] },
  client_pwa: { label: 'Кабинет резидента', roles: ['client'] },
};

export const can = (role, section) =>
  Boolean(SECTIONS[section] && SECTIONS[section].roles.includes(role));

export const sectionsForRole = (role) =>
  Object.entries(SECTIONS).filter(([, s]) => s.roles.includes(role)).map(([k, s]) => ({ id: k, ...s }));

// Чувствительные операции — пишутся в audit_log
export const SENSITIVE_OPS = [
  'coins.award', 'coins.revoke', 'prize.issue', 'cash.zreport', 'expense.create',
  'inventory.revision', 'contract.change', 'scan.import', 'member.freeze',
];

// Мок-пользователи для локального режима (Supabase не подключён)
export const MOCK_USERS = [
  { id: 'u_owner', role: 'owner', name: 'Азамат Нурланов', title: 'Владелец клуба' },
  { id: 'u_admin', role: 'admin', name: 'Дана Сериковна', title: 'Старший администратор' },
  { id: 'u_trainer', role: 'trainer', name: 'Ержан Касым', title: 'Тренер по силовой' },
  { id: 'u_tech', role: 'tech', name: 'Марат Оспанов', title: 'Техперсонал' },
  { id: 'u_client', role: 'client', name: 'Тимур Алиев', title: 'Резидент · WARRIOR' },
];
