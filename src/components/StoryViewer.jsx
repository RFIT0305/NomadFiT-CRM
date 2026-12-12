// ==================== Просмотрщик сторис NomadFiT ====================
// Полноэкранный просмотр (как в Instagram): полоски прогресса, тап влево/вправо,
// удержание — пауза, CTA, счётчики просмотров и кликов.
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { markStoryView, markStoryClick } from '../lib/stories';

// Набор градиентов баннеров (классы Tailwind) с подписями
export const STORY_BANNERS = [
  { key: 'sunrise', label: 'Рассвет', cls: 'bg-gradient-to-br from-yellow-400 to-orange-500' },
  { key: 'ocean', label: 'Океан', cls: 'bg-gradient-to-br from-sky-400 to-blue-600' },
  { key: 'violet', label: 'Фиолет', cls: 'bg-gradient-to-br from-purple-400 to-fuchsia-600' },
  { key: 'emerald', label: 'Изумруд', cls: 'bg-gradient-to-br from-emerald-400 to-teal-600' },
  { key: 'rose', label: 'Роза', cls: 'bg-gradient-to-br from-rose-400 to-pink-600' },
  { key: 'graphite', label: 'Графит', cls: 'bg-gradient-to-br from-zinc-700 to-zinc-900' },
];

const bannerCls = (key) => {
  const found = STORY_BANNERS.find((b) => b.key === key);
  return found ? found.cls : STORY_BANNERS[0].cls;
};

const initialsOf = (title) => {
  const words = String(title || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
};

const STORY_MS = 5000; // секунда жизни полоски — 5 секунд

export default function StoryViewer({ stories = [], startIndex = 0, viewerId, onClose, onCta }) {
  const count = Array.isArray(stories) ? stories.length : 0;
  const [index, setIndex] = useState(
    Math.min(Math.max(0, Number(startIndex) || 0), Math.max(0, count - 1))
  );
  const [, setPaused] = useState(false);

  const activeBarRef = useRef(null);
  const elapsedRef = useRef(0);
  const pausedRef = useRef(false);
  const holdTimerRef = useRef(null);
  const downRef = useRef(null);
  const viewedRef = useRef(new Set());

  const storiesRef = useRef(stories);
  storiesRef.current = stories;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onCtaRef = useRef(onCta);
  onCtaRef.current = onCta;

  // Просмотр текущей истории — один раз за сессию просмотра
  useEffect(() => {
    const st = storiesRef.current[index];
    if (!st) return;
    if (viewedRef.current.has(st.id)) return;
    viewedRef.current.add(st.id);
    markStoryView(st.id, viewerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, viewerId]);

  // Escape — закрытие
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && onCloseRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Таймер полоски: растёт 0→100% за 5 секунд, пауза замирает
  useEffect(() => {
    elapsedRef.current = 0;
    if (activeBarRef.current) activeBarRef.current.style.width = '0%';
    if (!storiesRef.current.length) return undefined;
    let raf = 0;
    let last = performance.now();
    const step = (t) => {
      const dt = t - last;
      last = t;
      if (!pausedRef.current) {
        elapsedRef.current += dt;
        const p = Math.min(100, (elapsedRef.current / STORY_MS) * 100);
        if (activeBarRef.current) activeBarRef.current.style.width = `${p}%`;
        if (elapsedRef.current >= STORY_MS) {
          const total = storiesRef.current.length;
          if (index >= total - 1) {
            if (onCloseRef.current) onCloseRef.current();
          } else {
            setIndex(index + 1);
          }
          return;
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const goNext = () => {
    if (index >= count - 1) {
      if (onClose) onClose();
      return;
    }
    setIndex(index + 1);
  };

  const goPrev = () => {
    if (index <= 0) return;
    setIndex(index - 1);
  };

  const handlePointerDown = (e) => {
    downRef.current = { x: e.clientX, t: Date.now() };
    holdTimerRef.current = window.setTimeout(() => {
      pausedRef.current = true;
      setPaused(true);
    }, 200);
  };

  const handlePointerUp = (e) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (pausedRef.current) {
      // снятие удержания — продолжить без навигации
      pausedRef.current = false;
      setPaused(false);
      downRef.current = null;
      return;
    }
    const down = downRef.current;
    downRef.current = null;
    if (!down) return;
    if (Date.now() - down.t > 350) return;
    const x = typeof e.clientX === 'number' ? e.clientX : down.x;
    const w = window.innerWidth || 1;
    if (x < w / 3) goPrev();
    else goNext();
  };

  const handlePointerCancel = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pausedRef.current = false;
    setPaused(false);
    downRef.current = null;
  };

  const handleCta = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    const st = storiesRef.current[index];
    if (!st) return;
    markStoryClick(st.id, viewerId);
    if (onCtaRef.current) onCtaRef.current(st);
  };

  const stop = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
  };

  if (!count) return null;
  const story = stories[Math.min(index, count - 1)] || stories[0];
  const views = story && Array.isArray(story.views) ? story.views.length : 0;
  const clicks = story && Array.isArray(story.clicks) ? story.clicks.length : 0;

  return (
    <div className="fixed inset-0 z-[80] bg-zinc-950 flex flex-col select-none">
      {/* Полоски прогресса + крестик */}
      <div className="flex items-center gap-1.5 px-3 pt-3">
        {stories.map((s, i) => (
          <div key={s.id} className="h-1 rounded-full bg-zinc-800 flex-1 overflow-hidden">
            {i < index ? (
              <div className="h-full w-full rounded-full bg-zinc-500" />
            ) : i === index ? (
              <div ref={activeBarRef} className="h-full rounded-full bg-yellow-400" style={{ width: '0%' }} />
            ) : null}
          </div>
        ))}
        <button
          type="button"
          onClick={onClose}
          className="ml-2 shrink-0 w-9 h-9 flex items-center justify-center rounded-full text-zinc-300 hover:text-zinc-100 hover:bg-zinc-900 transition"
          aria-label="Закрыть"
        >
          <X size={22} />
        </button>
      </div>

      {/* Тело: баннер, заголовок, текст, CTA */}
      <div
        className="relative flex-1 overflow-hidden"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className={`absolute inset-0 ${bannerCls(story.banner)}`} />
        <div className="absolute inset-0 bg-zinc-950/55" />
        <div className="relative h-full flex flex-col items-center justify-center text-center px-6 gap-4">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-100 drop-shadow">{story.title}</h2>
          {story.text ? (
            <p className="text-sm sm:text-base text-zinc-200 max-w-md whitespace-pre-wrap">{story.text}</p>
          ) : null}
          {story.cta && story.cta.label ? (
            <button
              type="button"
              className="btn btn-primary"
              onPointerDown={stop}
              onPointerUp={stop}
              onClick={handleCta}
            >
              {story.cta.label}
            </button>
          ) : null}
        </div>
      </div>

      {/* Счётчики слева, подсказка жестами справа */}
      <div className="flex items-center justify-between gap-3 px-4 pb-4 pt-2">
        <div className="flex items-center gap-3 text-xs text-zinc-400 tabular-nums">
          <span>👁 {views}</span>
          <span>👆 {clicks}</span>
        </div>
        <div className="text-[10px] text-zinc-500">Тап влево/вправо · удержание — пауза</div>
      </div>
    </div>
  );
}

// Горизонтальная лента кружков (как в Instagram): жёлтая обводка — не просмотрено
export function StoriesStrip({ stories = [], viewerId, onOpen }) {
  const list = Array.isArray(stories) ? stories : [];
  if (!list.length) return null;
  return (
    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
      {list.map((s, i) => {
        const seen = Array.isArray(s.views) && s.views.indexOf(viewerId) !== -1;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onOpen && onOpen(i)}
            className="flex flex-col items-center gap-1.5 w-16 shrink-0 group"
          >
            <span
              className={`w-14 h-14 rounded-full p-[2px] ${
                seen ? 'bg-zinc-700' : 'bg-gradient-to-br from-yellow-400 to-orange-500'
              }`}
            >
              <span
                className={`w-full h-full rounded-full flex items-center justify-center text-sm font-extrabold text-zinc-950 ${bannerCls(s.banner)}`}
              >
                {initialsOf(s.title)}
              </span>
            </span>
            <span className="text-[10px] text-zinc-400 truncate w-full text-center max-w-[64px] group-hover:text-zinc-200">
              {s.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}
