// ==================== Сторисы NomadFiT (коллекция db.stories) ====================
// Элемент: {id, title, text, banner, cta:{label, action}, pinned, createdAt,
//           expiresAt (ms timestamp | null — бессрочно), views:[memberId],
//           clicks:[memberId], createdBy}
// Правила: активны непросроченные (expiresAt > now) ИЛИ закреплённые (pinned);
// закреплённые живут бессрочно; просмотры/клики — без дублей по viewerId.
import { getDb, updateDb, uid, todayISO } from './mockdb';
import { currentUser } from './auth';

const CTA_FALLBACK = {
  order: 'Заказать',
  signup: 'Записаться',
  freeze: 'Заморозить',
  catalog: 'Открыть каталог',
};

const byDateDesc = (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0);

// Активные: непросроченные ИЛИ закреплённые; pinned — первыми, далее новые сверху
export function listActiveStories() {
  const t = Date.now();
  return getDb()
    .stories.filter((s) => (s && (s.pinned || Number(s.expiresAt) > t)) || false)
    .slice()
    .sort((a, b) => {
      const pa = a.pinned ? 1 : 0;
      const pb = b.pinned ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return byDateDesc(a, b);
    });
}

// Все истории для админки (включая истёкшие)
export function listAllStories() {
  return (getDb().stories || []).filter(Boolean).slice().sort(byDateDesc);
}

// Создание: title обязателен; createdBy — имя текущего пользователя
export function createStory({
  title,
  text = '',
  banner = 'sunrise',
  ctaLabel = '',
  ctaAction = '',
  pinned = false,
  lifetimeHours = 24,
} = {}) {
  const t = String(title || '').trim();
  if (!t) return { ok: false, reason: 'Укажите заголовок истории' };

  const session = currentUser();
  const createdBy = (session && session.user && session.user.name) || 'Система';
  const isPinned = !!pinned;
  const hours = Number(lifetimeHours) > 0 ? Number(lifetimeHours) : 24;
  const action = String(ctaAction || '').trim();
  const hasCta = !!action && action !== 'none';
  const nowMs = Date.now();

  const story = {
    id: uid('st'),
    title: t,
    text: String(text || '').trim(),
    banner: banner || 'sunrise',
    cta: hasCta
      ? { label: String(ctaLabel || '').trim() || CTA_FALLBACK[action] || 'Подробнее', action }
      : null,
    pinned: isPinned,
    createdAt: nowMs,
    expiresAt: isPinned ? null : nowMs + hours * 3600 * 1000,
    views: [],
    clicks: [],
    createdBy,
  };

  updateDb((db) => {
    db.stories = [...(db.stories || []), story];
    return db;
  });
  return { ok: true, story };
}

export function deleteStory(id) {
  updateDb((db) => {
    db.stories = (db.stories || []).filter((s) => !s || s.id !== id);
    return db;
  });
  return { ok: true };
}

// Закрепить/открепить: pinned — бессрочно; при откреплении — сутки от момента снятия
export function togglePinStory(id) {
  let pinned = false;
  updateDb((db) => {
    db.stories = (db.stories || []).map((s) => {
      if (!s || s.id !== id) return s;
      pinned = !s.pinned;
      return {
        ...s,
        pinned,
        expiresAt: pinned ? null : Date.now() + 24 * 3600 * 1000,
      };
    });
    return db;
  });
  return { ok: true, pinned };
}

// Просмотр — один раз на viewerId
export function markStoryView(id, viewerId) {
  if (viewerId === undefined || viewerId === null || viewerId === '') {
    return { ok: false, reason: 'Нет viewerId' };
  }
  updateDb((db) => {
    db.stories = (db.stories || []).map((s) => {
      if (!s || s.id !== id) return s;
      const views = Array.isArray(s.views) ? s.views : [];
      if (views.indexOf(viewerId) !== -1) return s;
      return { ...s, views: [...views, viewerId] };
    });
    return db;
  });
  return { ok: true };
}

// Клик — один раз на viewerId + запись в auditLog
export function markStoryClick(id, viewerId) {
  if (viewerId === undefined || viewerId === null || viewerId === '') {
    return { ok: false, reason: 'Нет viewerId' };
  }
  let added = false;
  let title = '';
  updateDb((db) => {
    db.stories = (db.stories || []).map((s) => {
      if (!s || s.id !== id) return s;
      const clicks = Array.isArray(s.clicks) ? s.clicks : [];
      title = s.title;
      if (clicks.indexOf(viewerId) !== -1) return s;
      added = true;
      return { ...s, clicks: [...clicks, viewerId] };
    });
    if (added) {
      db.auditLog.unshift({
        id: uid('a'),
        op: 'story.click',
        actor: String(viewerId),
        target: id,
        date: todayISO(),
        details: `Клик по истории: ${title}`,
      });
    }
    return db;
  });
  return { ok: true, added };
}

// Статистика: просмотры, клики, CTR в %
export function storyStats(id) {
  const s = (getDb().stories || []).find((x) => x && x.id === id);
  const views = s && Array.isArray(s.views) ? s.views.length : 0;
  const clicks = s && Array.isArray(s.clicks) ? s.clicks.length : 0;
  const ctr = views > 0 ? Math.round((clicks / views) * 1000) / 10 : 0;
  return { views, clicks, ctr };
}
