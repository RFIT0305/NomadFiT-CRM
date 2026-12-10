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
} from 'lucide-react';
import { supabase } from '../lib/supabase';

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

  // Форма акции / партнёра
  const [showPromoForm, setShowPromoForm] = useState(false);
  const [promoKind, setPromoKind] = useState('promo');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoPartner, setPromoPartner] = useState('');
  const [promoBadge, setPromoBadge] = useState('-20%');
  const [promoUntil, setPromoUntil] = useState('');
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
  const [bookingType, setBookingType] = useState('single'); // single | pack8
  const [bookingSlot, setBookingSlot] = useState('');
  const [bookingMethod, setBookingMethod] = useState('kaspi');

  if (!isOpen) return null;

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
          description: promoDesc.trim(),
          is_active: true,
        },
      ]);
      if (error) throw error;

      setPromoTitle('');
      setPromoPartner('');
      setPromoDesc('');
      setPromoUntil('');
      setShowPromoForm(false);
      onToast?.('Предложение добавлено в ленту');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось сохранить акцию');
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
      onToast?.('Предложение удалено');
      await onRefresh?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось удалить');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPromo = async (item) => {
    const text = [
      item.kind === 'partner' ? `🤝 Партнёр: ${item.partner_name || item.title}` : `🔥 ${item.title}`,
      item.badge ? `Выгода: ${item.badge}` : '',
      item.description || '',
      item.valid_until ? `Действует до: ${item.valid_until}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard?.writeText(text);
      onToast?.('Текст скопирован для отправки клиенту');
    } catch {
      onToast?.('Не удалось скопировать текст');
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
      onToast?.('Тренер добавлен в расписание');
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
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">Акции, партнёры и тренеры</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Переключатель вкладок */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            onClick={() => setTab('promos')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold border transition ${
              tab === 'promos'
                ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
                : 'bg-zinc-950 text-zinc-300 border-zinc-800'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Акции и партнёры ({promos.length})</span>
          </button>

          <button
            onClick={() => setTab('trainers')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold border transition ${
              tab === 'trainers'
                ? 'bg-yellow-400 text-zinc-950 border-yellow-400'
                : 'bg-zinc-950 text-zinc-300 border-zinc-800'
            }`}
          >
            <Dumbbell className="w-4 h-4" />
            <span>Тренеры и слоты ({trainers.length})</span>
          </button>
        </div>

        {/* ВКЛАДКА 1: АКЦИИ И ПАРТНЁРЫ */}
        {tab === 'promos' && (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-400">
                Спецпредложения клуба и скидки от партнёров
              </span>
              <button
                onClick={() => setShowPromoForm((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-yellow-400"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showPromoForm ? 'Скрыть форму' : 'Добавить'}</span>
              </button>
            </div>

            {showPromoForm && (
              <form
                onSubmit={handleAddPromo}
                className="p-4 rounded-xl bg-zinc-950 border border-yellow-400/40 space-y-3"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Тип</label>
                    <select
                      value={promoKind}
                      onChange={(e) => setPromoKind(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    >
                      <option value="promo">Акция клуба</option>
                      <option value="partner">Предложение партнёра</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Бейдж / Выгода</label>
                    <input
                      type="text"
                      value={promoBadge}
                      onChange={(e) => setPromoBadge(e.target.value)}
                      placeholder="-15% или +7 дней"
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
                    placeholder="Например: Приведи друга — скидка 20%"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Партнёр (если есть)</label>
                    <input
                      type="text"
                      value={promoPartner}
                      onChange={(e) => setPromoPartner(e.target.value)}
                      placeholder="Спортпит / Кофейня / Клиника"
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
                  <label className="block text-[11px] text-zinc-400 mb-1">Условия</label>
                  <textarea
                    rows={2}
                    value={promoDesc}
                    onChange={(e) => setPromoDesc(e.target.value)}
                    placeholder="Коротко опишите условия для клиента..."
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
                >
                  Сохранить в ленту
                </button>
              </form>
            )}

            {promos.length === 0 ? (
              <div className="text-center py-8 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                Акций и партнёрских предложений пока нет. Нажмите «Добавить», чтобы создать первое.
              </div>
            ) : (
              promos.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          item.kind === 'partner'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {item.kind === 'partner' ? 'Партнёр' : 'Акция'}
                      </span>
                      <span className="font-semibold text-sm text-zinc-100">{item.title}</span>
                      {item.badge && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-yellow-400/15 text-yellow-300 border border-yellow-400/30">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleCopyPromo(item)}
                        title="Скопировать текст"
                        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => handleDeletePromo(item.id)}
                        title="Удалить"
                        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {(item.partner_name || item.valid_until) && (
                    <div className="text-[11px] text-zinc-400 flex flex-wrap gap-3">
                      {item.partner_name && <span>Партнёр: {item.partner_name}</span>}
                      {item.valid_until && <span>До: {item.valid_until}</span>}
                    </div>
                  )}

                  {item.description && (
                    <p className="text-xs text-zinc-300 leading-relaxed">{item.description}</p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ВКЛАДКА 2: ТРЕНЕРЫ И СЛОТЫ */}
        {tab === 'trainers' && (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-400">
                Доступное время, стоимость тренировок и быстрая запись
              </span>
              <button
                onClick={() => setShowTrainerForm((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-yellow-400"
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
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Имя тренера</label>
                    <input
                      type="text"
                      required
                      value={trainerName}
                      onChange={(e) => setTrainerName(e.target.value)}
                      placeholder="Алексей / Роман"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Направление</label>
                    <input
                      type="text"
                      value={trainerSpec}
                      onChange={(e) => setTrainerSpec(e.target.value)}
                      placeholder="Силовые / Похудение / ЛФК"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Разовая тренировка (₸)</label>
                    <input
                      type="number"
                      required
                      value={trainerSinglePrice}
                      onChange={(e) => setTrainerSinglePrice(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Блок 8 тренировок (₸)</label>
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
                  <label className="block text-[11px] text-zinc-400 mb-1">Доступные окна / время</label>
                  <input
                    type="text"
                    value={trainerSlots}
                    onChange={(e) => setTrainerSlots(e.target.value)}
                    placeholder="Пн / Ср / Пт · 09:00–12:00 и 17:00–20:00"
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
                    className="text-zinc-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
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
                        8 тренировок ({Number(bookingTrainer.price_pack8 || 0).toLocaleString('ru-RU')} ₸)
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
                    placeholder="Например: Завтра 18:30"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-1.5 bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Записать и провести оплату</span>
                </button>
              </form>
            )}

            {trainers.length === 0 ? (
              <div className="text-center py-8 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                Тренеров пока нет. Нажмите «Добавить тренера», чтобы указать свободные окна и прайс.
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
                        <span>Свободно: {tr.available_slots}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-center">
                    <button
                      onClick={() => openTrainerBooking(tr)}
                      className="px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold text-xs"
                    >
                      Записать
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => handleDeleteTrainer(tr.id)}
                      title="Удалить"
                      className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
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
