import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Tag } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function TariffsModal({ isOpen, onClose, isAdmin, onChanged, onError }) {
  const [tariffs, setTariffs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [planName, setPlanName] = useState('');
  const [daysCount, setDaysCount] = useState('30');
  const [visitsLimit, setVisitsLimit] = useState('');
  const [price, setPrice] = useState('15000');
  const [freezeDaysLimit, setFreezeDaysLimit] = useState('7');

  const loadTariffs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('tariffs')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      setTariffs(data || []);
    } catch (err) {
      onError?.(err.message || 'Ошибка загрузки тарифов');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) loadTariffs();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!title.trim()) return;

    setSaving(true);
    onError?.('');
    try {
      const { error } = await supabase.from('tariffs').insert([
        {
          title: title.trim(),
          plan_name: (planName || title).trim(),
          days_count: Number(daysCount || 30),
          visits_limit: visitsLimit ? Number(visitsLimit) : null,
          price: Number(price || 0),
          freeze_days_limit: Number(freezeDaysLimit || 0),
          sort_order: tariffs.length + 1,
        },
      ]);
      if (error) throw error;

      setTitle('');
      setPlanName('');
      setVisitsLimit('');
      await loadTariffs();
      await onChanged?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось сохранить тариф');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!isAdmin) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('tariffs').delete().eq('id', id);
      if (error) throw error;
      await loadTariffs();
      await onChanged?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось удалить тариф');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Tag className="w-5 h-5 text-yellow-400" />
            <h2 className="text-lg font-bold">Справочник тарифов</h2>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isAdmin && (
          <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
            Режим просмотра: добавлять и удалять тарифы может только пользователь с ролью <strong>admin</strong>.
          </div>
        )}

        <div className="space-y-2 mb-5">
          {loading ? (
            <div className="text-xs text-zinc-500 py-4 text-center">Загрузка тарифов...</div>
          ) : tariffs.length === 0 ? (
            <div className="text-xs text-zinc-500 py-4 text-center">Тарифы не заданы</div>
          ) : (
            tariffs.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-zinc-100">{t.title}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {t.days_count} дн. · {t.visits_limit ? `${t.visits_limit} виз.` : 'безлимит'} · заморозка до {t.freeze_days_limit || 0} дн.
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-yellow-400">
                    {Number(t.price || 0).toLocaleString('ru-RU')} ₸
                  </span>
                  {isAdmin && (
                    <button
                      disabled={saving}
                      onClick={() => handleDelete(t.id)}
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {isAdmin && (
          <form onSubmit={handleCreate} className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
            <div className="text-xs font-bold text-yellow-400">Новый тариф</div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Кнопка в форме *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Например: Утренний 1 мес"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Название в абонементе</label>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Утренний безлимит"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Срок (дней)</label>
                <input
                  type="number"
                  value={daysCount}
                  onChange={(e) => setDaysCount(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Визиты (пусто = безлим)</label>
                <input
                  type="number"
                  value={visitsLimit}
                  onChange={(e) => setVisitsLimit(e.target.value)}
                  placeholder="Безлимит"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Цена (₸)</label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Лимит заморозки (дн.)</label>
                <input
                  type="number"
                  value={freezeDaysLimit}
                  onChange={(e) => setFreezeDaysLimit(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs outline-none focus:border-yellow-400"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full flex items-center justify-center gap-1.5 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-2.5 rounded-lg text-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Сохраняем...' : 'Добавить тариф'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
