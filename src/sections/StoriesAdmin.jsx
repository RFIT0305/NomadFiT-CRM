// ==================== Админка сторис NomadFiT ====================
// Создание, закрепление, удаление историй + статистика и предпросмотр «как у клиента».
import React, { useEffect, useState } from 'react';
import { Plus, Pin, PinOff, Trash2, Eye, MousePointerClick, Timer } from 'lucide-react';
import { subscribe } from '../lib/mockdb';
import { Card, Field, inputCls, Empty, StatusBadge } from '../components/ui.jsx';
import {
  listAllStories,
  listActiveStories,
  createStory,
  deleteStory,
  togglePinStory,
  storyStats,
} from '../lib/stories';
import StoryViewer, { StoriesStrip, STORY_BANNERS } from '../components/StoryViewer';

const CTA_ACTIONS = [
  { value: 'order', label: 'Заказать' },
  { value: 'signup', label: 'Записаться' },
  { value: 'freeze', label: 'Заморозить' },
  { value: 'catalog', label: 'Открыть каталог' },
  { value: 'none', label: 'Без кнопки' },
];

const LIFETIMES = [6, 12, 24];

const bannerCls = (key) => {
  const found = STORY_BANNERS.find((b) => b.key === key);
  return found ? found.cls : STORY_BANNERS[0].cls;
};

// Относительное время: «4 ч назад»
const relPast = (ts) => {
  const diff = Date.now() - Number(ts || 0);
  if (diff < 60000) return 'только что';
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.floor(h / 24)} дн назад`;
};

// Сколько живёт: «ещё 12 ч» / «бессрочно» / «истекла»
const relLeft = (s) => {
  if (s.pinned || s.expiresAt === null || s.expiresAt === undefined) return 'бессрочно';
  const diff = Number(s.expiresAt) - Date.now();
  if (diff <= 0) return 'истекла';
  const m = Math.ceil(diff / 60000);
  if (m < 60) return `ещё ${m} мин`;
  return `ещё ${Math.ceil(m / 60)} ч`;
};

const isExpired = (s) => {
  if (s.pinned) return false;
  if (s.expiresAt === null || s.expiresAt === undefined) return false;
  return Number(s.expiresAt) <= Date.now();
};

const emptyForm = {
  title: '',
  text: '',
  banner: 'sunrise',
  ctaLabel: '',
  ctaAction: 'none',
  pinned: false,
  lifetimeHours: 24,
};

export default function StoriesAdmin({ user }) {
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const [form, setForm] = useState(emptyForm);
  const [msg, setMsg] = useState(null);
  const [previewIndex, setPreviewIndex] = useState(null);

  const all = listAllStories();
  const active = listActiveStories();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const onCreate = (e) => {
    e.preventDefault();
    const res = createStory({
      title: form.title.trim(),
      text: form.text,
      banner: form.banner,
      ctaLabel: form.ctaLabel,
      ctaAction: form.ctaAction,
      pinned: form.pinned,
      lifetimeHours: form.lifetimeHours,
    });
    if (!res || res.ok === false) {
      setMsg({ kind: 'bad', text: (res && res.reason) || 'Не удалось создать историю' });
      return;
    }
    setForm(emptyForm);
    setMsg({ kind: 'ok', text: 'История опубликована' });
  };

  const onTogglePin = (s) => {
    const res = togglePinStory(s.id);
    setMsg({
      kind: 'ok',
      text: res && res.pinned ? 'История закреплена (бессрочно)' : 'История откреплена',
    });
  };

  const onDelete = (s) => {
    if (!window.confirm(`Удалить историю «${s.title}»?`)) return;
    deleteStory(s.id);
    setMsg({ kind: 'ok', text: 'История удалена' });
  };

  return (
    <div className="space-y-5">
      {/* ---------- Новая история ---------- */}
      <Card title="Новая история" sub="Сторис увидят клиенты в ленте приложения">
        <form onSubmit={onCreate} className="space-y-3">
          <Field label="Заголовок *">
            <input
              className={inputCls}
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="Например: Новая линейка протеина"
              maxLength={80}
            />
          </Field>
          <Field label="Текст">
            <textarea
              className={`${inputCls} min-h-[88px] resize-y`}
              value={form.text}
              onChange={(e) => set({ text: e.target.value })}
              placeholder="Короткое описание акции или новости"
              maxLength={400}
            />
          </Field>

          <div>
            <span className="text-[11px] font-semibold text-zinc-400 block mb-1">Баннер</span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {STORY_BANNERS.map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => set({ banner: b.key })}
                  className={`h-12 rounded-xl text-[10px] font-bold border-2 transition ${
                    form.banner === b.key ? 'border-yellow-400' : 'border-transparent opacity-80 hover:opacity-100'
                  } ${b.cls} text-zinc-950/90`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="CTA-подпись">
              <input
                className={inputCls}
                value={form.ctaLabel}
                onChange={(e) => set({ ctaLabel: e.target.value })}
                placeholder="Например: Забрать со скидкой"
                maxLength={40}
              />
            </Field>
            <Field label="CTA-действие">
              <select
                className={inputCls}
                value={form.ctaAction}
                onChange={(e) => set({ ctaAction: e.target.value })}
              >
                {CTA_ACTIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <Field label="Срок жизни (для незакреплённых)">
              <select
                className={`${inputCls} w-40`}
                value={form.lifetimeHours}
                disabled={form.pinned}
                onChange={(e) => set({ lifetimeHours: Number(e.target.value) })}
              >
                {LIFETIMES.map((h) => (
                  <option key={h} value={h}>
                    {h} ч
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm text-zinc-300 pb-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.pinned}
                onChange={(e) => set({ pinned: e.target.checked })}
                className="w-4 h-4 accent-yellow-400"
              />
              Закрепить (без срока)
            </label>
          </div>

          {msg && (
            <div
              className={`text-sm rounded-xl px-3 py-2 border ${
                msg.kind === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-red-500/10 border-red-500/30 text-red-400'
              }`}
            >
              {msg.text}
            </div>
          )}

          <button type="submit" className="btn btn-primary">
            <Plus size={18} /> Опубликовать
          </button>
        </form>
      </Card>

      {/* ---------- Предпросмотр как у клиента ---------- */}
      {active.length > 0 && (
        <Card title="Предпросмотр как у клиента" sub="Лента и полный просмотр — как видит резидент">
          <StoriesStrip stories={active} viewerId={user && user.id} onOpen={(i) => setPreviewIndex(i)} />
          <p className="text-[11px] text-zinc-500 mt-2">Нажмите кружок, чтобы открыть просмотрщик</p>
        </Card>
      )}

      {/* ---------- Все истории ---------- */}
      <Card title={`Все истории (${all.length})`} sub="Включая истёкшие">
        {all.length === 0 ? (
          <Empty text="Историй пока нет — создайте первую" />
        ) : (
          <div className="space-y-3">
            {all.map((s) => {
              const stats = storyStats(s.id);
              const expired = isExpired(s);
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-start gap-3 p-3 rounded-xl border border-zinc-800 bg-zinc-950/40"
                >
                  {/* Плашка баннера */}
                  <div
                    className={`w-12 h-16 rounded-lg shrink-0 flex items-center justify-center text-xs font-extrabold text-zinc-950/80 ${bannerCls(s.banner)}`}
                  >
                    {(s.title || '?').slice(0, 1).toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="text-sm font-bold truncate max-w-full">{s.title}</div>
                      {s.pinned ? (
                        <StatusBadge kind="nc">Закреплена</StatusBadge>
                      ) : expired ? (
                        <StatusBadge kind="muted">Истекла</StatusBadge>
                      ) : (
                        <StatusBadge kind="ok">Активна</StatusBadge>
                      )}
                    </div>
                    {s.text && <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">{s.text}</div>}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 mt-1.5">
                      <span className="inline-flex items-center gap-1">
                        <Timer size={12} /> {relLeft(s)}
                      </span>
                      <span>{relPast(s.createdAt)} · {s.createdBy || '—'}</span>
                      {s.cta && s.cta.label ? <span>CTA: {s.cta.label}</span> : <span>Без кнопки</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400 mt-1 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Eye size={12} className="text-sky-400" /> {stats.views}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MousePointerClick size={12} className="text-purple-400" /> {stats.clicks}
                      </span>
                      <span className="text-yellow-400">CTR {stats.ctr}%</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onTogglePin(s)}>
                      {s.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                      {s.pinned ? 'Открепить' : 'Закрепить'}
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => onDelete(s)}>
                      <Trash2 size={14} /> Удалить
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Полноэкранный предпросмотр */}
      {previewIndex !== null && active.length > 0 && (
        <StoryViewer
          stories={active}
          startIndex={Math.min(previewIndex, active.length - 1)}
          viewerId={user && user.id}
          onClose={() => setPreviewIndex(null)}
          onCta={(st) =>
            setMsg({
              kind: 'ok',
              text: `CTA «${(st.cta && st.cta.label) || '—'}» → ${(st.cta && st.cta.action) || '—'}`,
            })
          }
        />
      )}
    </div>
  );
}
