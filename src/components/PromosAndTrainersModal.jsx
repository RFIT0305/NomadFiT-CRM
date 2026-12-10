import React, { useState } from 'react';
import {
  X,
  Sparkles,
  Dumbbell,
  Plus,
  Trash2,
  Copy,
  Clock,
  CreditCard,
  CheckCircle2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

function normalizeInstagramUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (val.startsWith('http://') || val.startsWith('https://')) return val;
  const cleanHandle = val.replace(/^@/, '');
  return `https://instagram.com/${cleanHandle}`;
}

export default function PromosAndTrainersModal({
  isOpen,
  onClose,
  initialTab = 'promos',
  promos = [],
  trainers = [],
  members = [],
  onRefresh,
  onToast,
  onError,
  onReceipt,
}) {
  const [tab, setTab] = useState(initialTab);
  const [busy, setBusy] = useState(false);

  // Просмотр сториса партнёра
  const [activeStoryIndex, setActiveStoryIndex] = useState(null);

  // Форма акции / партнёра
  const [showPromoForm, setShowPromoForm] = useState(false);
  const [promoKind, setPromoKind] = useState('promo');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoPartner, setPromoPartner] = useState('');
  const [promoBadge, setPromoBadge] = useState('-20%');
  const [promoUntil, setPromoUntil] = useState('');
  const [promoInstagram, setPromoInstagram] = useState('');
  const [promoStoryCaption, setPromoStoryCaption] = useState('');
  const [promoDesc, setPromoDesc] = useState('');

  // Форма тренера
  const [showTrainerForm, setShowTrainerForm] = useState(false);
  const [trainerName, setTrainerName] = useState('');
  const [trainerSpec, setTrainerSpec] = useState('Персональный тренер');
  const [trainerSinglePrice, setTrainerSinglePrice] = useState('5000');
  const [trainerPack8Price, setTrainerPack8Price] = useState('35000');
  const [trainerSlots, setTrainerSlots] = useState('Вт / Чт / Сб · 17:00–20:00');

  // Быстрая запись к тренеру с оплатой
  const [bookingTrainer, setBookingTrainer] = useState(null);
  const [bookingMemberId, setBookingMemberId] = useState('');
  const [bookingType, setBookingType] = useState('single');
  const [bookingSlot, setBookingSlot] = useState('');
  const [bookingMethod, setBookingMethod] = useState('kaspi');

  if (!isOpen) return null;

  const partnerStories = promos.filter((p) => p.kind === 'partner');
  const currentStory =
    activeStoryIndex !== null && partnerStories[activeStoryIndex]
      ? partnerStories[activeStoryIndex]
      : null;

  const handleAddPromo = async (e) => {
    e.preventDefault();
    if (!promoTitle.trim()) return;
    setBusy(true);
    onError?.('');
    try {
      const { error } = await supabase.from('promo_offers').insert([
        {
          kind: promoKind,
          title: promoTitle.trim(),
          partner_name: promoPartner.trim(),
          badge: promoBadge.trim() || 'Акция',
          valid_until: promoUntil || null,
          instagram_url: normalizeInstagramUrl(promoInstagram),
          story_caption: promoStoryCaption.trim(),
          description: promoDesc.trim(),
          is_active: true,
        },
      ]);
      if (error) throw error;

      setPromoTitle('');
      setPromoPartner('');
      setPromoInstagram('');
      setPromoStoryCaption('');
      setPromoDesc('');
      setPromoUntil('');
      setShowPromoForm(false);
      onToast?.('Запись добавлена в ленту');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось сохранить запись');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePromo = async (id) => {
    setBusy(true);
    onError?.('');
    try {
      const { error } = await supabase.from('promo_offers').delete().eq('id', id);
      if (error) throw error;
      setActiveStoryIndex(null);
      onToast?.('Удалено из ленты');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось удалить');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPromo = async (item) => {
    const igLink = normalizeInstagramUrl(item.instagram_url);
    const text = [
      item.kind === 'partner' ? `Партнёр: ${item.partner_name || item.title}` : item.title,
      item.badge ? `Выгода: ${item.badge}` : '',
      item.story_caption || '',
      item.description || '',
      item.valid_until ? `До: ${item.valid_until}` : '',
      igLink ? `Instagram: ${igLink}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard?.writeText(text);
      onToast?.('Текст скопирован');
    } catch {
      onToast?.('Не удалось скопировать');
    }
  };

  const handleAddTrainer = async (e) => {
    e.preventDefault();
    if (!trainerName.trim()) return;
    setBusy(true);
    onError?.('');
    try {
      const { error } = await supabase.from('trainers').insert([
        {
          full_name: trainerName.trim(),
          specialization: trainerSpec.trim() || 'Персональный тренер',
          price_single: Number(trainerSinglePrice || 0),
          price_pack8: Number(trainerPack8Price || 0),
          available_slots: trainerSlots.trim(),
          is_active: true,
        },
      ]);
      if (error) throw error;

      setTrainerName('');
      setShowTrainerForm(false);
      onToast?.('Тренер добавлен');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось добавить тренера');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTrainer = async (id) => {
    setBusy(true);
    onError?.('');
    try {
      const { error } = await supabase.from('trainers').delete().eq('id', id);
      if (error) throw error;
      onToast?.('Карточка тренера удалена');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось удалить');
    } finally {
      setBusy(false);
    }
  };

  const openTrainerBooking = (tr) => {
    setBookingTrainer(tr);
    setBookingMemberId(members[0]?.id || '');
    setBookingType('single');
    setBookingSlot(tr.available_slots || '');
    setBookingMethod('kaspi');
  };

  const handleConfirmTrainerBooking = async (e) => {
    e.preventDefault();
    if (!bookingTrainer) return;
    setBusy(true);
    onError?.('');
    try {
      const price =
        bookingType === 'pack8'
          ? Number(bookingTrainer.price_pack8 || 0)
          : Number(bookingTrainer.price_single || 0);
      const label =
        bookingType === 'pack8'
          ? `Блок 8 тренировок · ${bookingTrainer.full_name}`
          : `Персональная тренировка · ${bookingTrainer.full_name}`;

      const member = members.find((m) => m.id === bookingMemberId);

      const { data: createdPay, error } = await supabase
        .from('payments')
        .insert([
          {
            member_id: bookingMemberId || null,
            amount: price,
            method: bookingMethod,
            entry_type: 'payment',
            sale_category: 'upsell',
            notes: bookingSlot ? `${label} (${bookingSlot})` : label,
          },
        ])
        .select()
        .single();
      if (error) throw error;

      setBookingTrainer(null);
      onToast?.(`Оплата проведена: ${price.toLocaleString('ru-RU')} ₸`);
      await onRefresh?.();

      if (onReceipt) {
        onReceipt({
          ...createdPay,
          memberName: member?.full_name || 'Клиент',
          phone: member?.phone,
          planName: label,
        });
      }
    } catch (err) {
      onError?.(err.message || 'Не удалось провести запись');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-lg font-bold">Лента клуба и тренеры</h2>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 shrink-0"
          >
            Закрыть
          </button>
        </div>

        {/* Чёткие вкладки без мелких иконок-кнопок */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => setTab('promos')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
              tab === 'promos'
                ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
                : 'bg-zinc-950 text-zinc-300 border-zinc-800'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Лента акций и сторис ({promos.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('trainers')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
              tab === 'trainers'
                ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
                : 'bg-zinc-950 text-zinc-300 border-zinc-800'
            }`}
          >
            <Dumbbell className="w-4 h-4 shrink-0" />
            <span>Тренеры и слоты ({trainers.length})</span>
          </button>
        </div>

        {/* ВКЛАДКА 1: СТОРИС ПАРТНЁРОВ + ЛЕНТА АКЦИЙ */}
        {tab === 'promos' && (
          <div className="space-y-4">
            {/* Сторис партнёров в стиле горизонтальной ленты */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-300">
                  Сторис партнёров ({partnerStories.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPromoKind('partner');
                    setShowPromoForm((v) => !v);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-yellow-400 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showPromoForm ? 'Скрыть форму' : 'Добавить акцию / сторис'}</span>
                </button>
              </div>

              {partnerStories.length > 0 ? (
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {partnerStories.map((st, idx) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setActiveStoryIndex(idx)}
                      className="shrink-0 w-24 text-left group"
                    >
                      <div className="w-16 h-16 mx-auto rounded-full p-0.5 bg-gradient-to-tr from-yellow-400 via-amber-500 to-pink-500">
                        <div className="w-full h-full rounded-full bg-zinc-950 flex items-center justify-center text-xs font-black text-yellow-300 px-1 text-center">
                          {(st.partner_name || st.title || 'P').slice(0, 4).toUpperCase()}
                        </div>
                      </div>
                      <div className="text-[11px] font-medium text-zinc-200 text-center truncate mt-1.5 group-hover:text-yellow-300">
                        {st.partner_name || st.title}
                      </div>
                      {st.badge && (
                        <div className="text-[10px] text-amber-300 text-center truncate">
                          {st.badge}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-zinc-500 bg-zinc-950 border border-zinc-800/80 rounded-xl p-3">
                  Добавьте запись с типом «Сторис партнёра» — она появится в ленте сторис со ссылкой на Instagram.
                </div>
              )}
            </div>

            {/* Просмотрщик выбранного сториса партнёра */}
            {currentStory && (
              <div className="p-4 rounded-2xl bg-gradient-to-b from-zinc-900 to-zinc-950 border border-yellow-400/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-amber-300 font-semibold uppercase">
                      Сторис партнёра · {activeStoryIndex + 1} из {partnerStories.length}
                    </div>
                    <div className="text-base font-bold text-white">
                      {currentStory.partner_name || currentStory.title}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveStoryIndex(
                          (activeStoryIndex - 1 + partnerStories.length) % partnerStories.length
                        )
                      }
                      className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveStoryIndex((activeStoryIndex + 1) % partnerStories.length)
                      }
                      className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveStoryIndex(null)}
                      className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {currentStory.badge && (
                  <div className="inline-block px-2.5 py-1 rounded-lg bg-yellow-400/15 text-yellow-300 border border-yellow-400/30 text-xs font-bold">
                    {currentStory.badge}
                  </div>
                )}

                <p className="text-sm text-zinc-100 leading-relaxed">
                  {currentStory.story_caption || currentStory.description || currentStory.title}
                </p>

                {currentStory.description && currentStory.story_caption && (
                  <p className="text-xs text-zinc-400">{currentStory.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {normalizeInstagramUrl(currentStory.instagram_url) && (
                    <a
                      href={normalizeInstagramUrl(currentStory.instagram_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-pink-500 text-white font-bold text-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Открыть Instagram партнёра</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopyPromo(currentStory)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Копировать текст</span>
                  </button>
                </div>
              </div>
            )}

            {/* Форма создания акции / сториса партнёра */}
            {showPromoForm && (
              <form
                onSubmit={handleAddPromo}
                className="p-4 rounded-xl bg-zinc-950 border border-yellow-400/40 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Формат записи</label>
                    <select
                      value={promoKind}
                      onChange={(e) => setPromoKind(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    >
                      <option value="promo">Акция в ленте клуба</option>
                      <option value="partner">Сторис партнёра</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Бейдж / Выгода</label>
                    <input
                      type="text"
                      value={promoBadge}
                      onChange={(e) => setPromoBadge(e.target.value)}
                      placeholder="-20% или Подарок"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Заголовок</label>
                  <input
                    type="text"
                    required
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    placeholder="Например: Скидка 15% на спортивное питание"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Имя партнёра</label>
                    <input
                      type="text"
                      value={promoPartner}
                      onChange={(e) => setPromoPartner(e.target.value)}
                      placeholder="SportLine / Кофейня / Массаж"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Ссылка на Instagram или @ник</label>
                    <input
                      type="text"
                      value={promoInstagram}
                      onChange={(e) => setPromoInstagram(e.target.value)}
                      placeholder="https://instagram.com/partner или @partner"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Текст для сториса</label>
                    <input
                      type="text"
                      value={promoStoryCaption}
                      onChange={(e) => setPromoStoryCaption(e.target.value)}
                      placeholder="Короткий текст, который покажется в сторисе"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Действует до</label>
                    <input
                      type="date"
                      value={promoUntil}
                      onChange={(e) => setPromoUntil(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Подробные условия</label>
                  <textarea
                    rows={2}
                    value={promoDesc}
                    onChange={(e) => setPromoDesc(e.target.value)}
                    placeholder="Условия акции или партнёрского предложения..."
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
                >
                  Опубликовать в ленту
                </button>
              </form>
            )}

            {/* Вертикальная лента акций и предложений */}
            <div className="space-y-3">
              {promos.length === 0 ? (
                <div className="text-center py-8 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                  Лента пока пуста. Нажмите «Добавить акцию / сторис».
                </div>
              ) : (
                promos.map((item) => {
                  const igUrl = normalizeInstagramUrl(item.instagram_url);
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-zinc-950 border border-zinc-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              item.kind === 'partner'
                                ? 'bg-pink-500/15 text-pink-300 border-pink-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {item.kind === 'partner' ? 'Сторис партнёра' : 'Акция'}
                          </span>
                          <span className="font-bold text-sm text-zinc-100">{item.title}</span>
                          {item.badge && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-yellow-400/15 text-yellow-300 border border-yellow-400/30">
                              {item.badge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyPromo(item)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[11px] text-zinc-300 inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Текст</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeletePromo(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[11px] text-zinc-500 hover:text-rose-400"
                          >
                            Удалить
                          </button>
                        </div>
                      </div>

                      {(item.partner_name || item.valid_until) && (
                        <div className="text-[11px] text-zinc-400 flex flex-wrap gap-3">
                          {item.partner_name && <span>Партнёр: {item.partner_name}</span>}
                          {item.valid_until && <span>До: {item.valid_until}</span>}
                        </div>
                      )}

                      {item.story_caption && (
                        <div className="text-xs text-amber-200/90 bg-zinc-900/70 border border-zinc-800/80 rounded-xl px-3 py-2">
                          Сторис: {item.story_caption}
                        </div>
                      )}

                      {item.description && (
                        <p className="text-xs text-zinc-300 leading-relaxed">{item.description}</p>
                      )}

                      {igUrl && (
                        <div className="pt-1">
                          <a
                            href={igUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-400 hover:text-pink-300"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Instagram: {igUrl.replace(/^https?:\/\//, '')}</span>
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ВКЛАДКА 2: ТРЕНЕРЫ И СЛОТЫ */}
        {tab === 'trainers' && (
          <div className="space-y-3">
            <div className="flex justify-between items-center gap-2">
              <span className="text-xs text-zinc-400">
                Доступные окна, прайс тренировок и быстрая запись
              </span>
              <button
                type="button"
                onClick={() => setShowTrainerForm((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-yellow-400 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showTrainerForm ? 'Скрыть форму' : 'Добавить тренера'}</span>
              </button>
            </div>

            {showTrainerForm && (
              <form
                onSubmit={handleAddTrainer}
                className="p-4 rounded-xl bg-zinc-950 border border-yellow-400/40 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Имя тренера</label>
                    <input
                      type="text"
                      required
                      value={trainerName}
                      onChange={(e) => setTrainerName(e.target.value)}
                      placeholder="Имя тренера"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Направление</label>
                    <input
                      type="text"
                      value={trainerSpec}
                      onChange={(e) => setTrainerSpec(e.target.value)}
                      placeholder="Силовые / Снижение веса"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Разовая (₸)</label>
                    <input
                      type="number"
                      required
                      value={trainerSinglePrice}
                      onChange={(e) => setTrainerSinglePrice(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Блок 8 занятий (₸)</label>
                    <input
                      type="number"
                      required
                      value={trainerPack8Price}
                      onChange={(e) => setTrainerPack8Price(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Свободное время / окна</label>
                  <input
                    type="text"
                    value={trainerSlots}
                    onChange={(e) => setTrainerSlots(e.target.value)}
                    placeholder="Пн / Ср / Пт · 10:00–13:00 и 17:00–20:00"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
                >
                  Сохранить тренера
                </button>
              </form>
            )}

            {bookingTrainer && (
              <form
                onSubmit={handleConfirmTrainerBooking}
                className="p-4 rounded-xl bg-zinc-950 border border-emerald-500/40 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-300">
                    Запись к тренеру: {bookingTrainer.full_name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBookingTrainer(null)}
                    className="text-xs text-zinc-400 hover:text-white"
                  >
                    Отмена
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Клиент</label>
                  <select
                    value={bookingMemberId}
                    onChange={(e) => setBookingMemberId(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="">Гость / Разовая оплата</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.phone})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Формат</label>
                    <select
                      value={bookingType}
                      onChange={(e) => setBookingType(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    >
                      <option value="single">
                        Разовая ({Number(bookingTrainer.price_single || 0).toLocaleString('ru-RU')} ₸)
                      </option>
                      <option value="pack8">
                        8 занятий ({Number(bookingTrainer.price_pack8 || 0).toLocaleString('ru-RU')} ₸)
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Оплата</label>
                    <select
                      value={bookingMethod}
                      onChange={(e) => setBookingMethod(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    >
                      <option value="kaspi">Kaspi QR / Перевод</option>
                      <option value="cash">Наличные</option>
                      <option value="card">Карта</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Время / слот</label>
                  <input
                    type="text"
                    value={bookingSlot}
                    onChange={(e) => setBookingSlot(e.target.value)}
                    placeholder="Например: Сегодня 18:00"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-1.5 bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Записать и провести в кассу</span>
                </button>
              </form>
            )}

            {trainers.length === 0 ? (
              <div className="text-center py-8 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                Тренеров пока нет. Нажмите «Добавить тренера», чтобы указать окна и цены.
              </div>
            ) : (
              trainers.map((tr) => (
                <div
                  key={tr.id}
                  className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-zinc-100">{tr.full_name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-zinc-900 text-zinc-300 border border-zinc-800">
                        {tr.specialization}
                      </span>
                    </div>
                    <div className="text-xs text-yellow-400 font-semibold flex items-center gap-3 flex-wrap">
                      <span className="flex items-center gap-1">
                        <CreditCard className="w-3.5 h-3.5" />
                        Разовая: {Number(tr.price_single || 0).toLocaleString('ru-RU')} ₸
                      </span>
                      <span>
                        8 занятий: {Number(tr.price_pack8 || 0).toLocaleString('ru-RU')} ₸
                      </span>
                    </div>
                    {tr.available_slots && (
                      <div className="text-[11px] text-emerald-300/90 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>Окна: {tr.available_slots}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => openTrainerBooking(tr)}
                      className="px-3.5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold text-xs"
                    >
                      Записать
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteTrainer(tr.id)}
                      className="px-2.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-500 hover:text-rose-400"
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
