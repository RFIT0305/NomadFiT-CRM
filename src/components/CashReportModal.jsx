import React, { useEffect, useState } from 'react';
import { X, Download, Wallet, CalendarCheck, Receipt, Database } from 'lucide-react';
import { supabase } from '../lib/supabase';

const PAY_LABELS = {
  kaspi: 'Kaspi QR / Перевод',
  cash: 'Наличные',
  card: 'Банковская карта',
  transfer: 'Перевод',
};

const CATEGORY_LABELS = {
  membership: 'Абонементы',
  subscription: 'Подписки',
  upsell: 'Допродажи',
  debt_payment: 'Доплаты долгов',
};

export default function CashReportModal({ isOpen, onClose, members, onReceipt }) {
  const [period, setPeriod] = useState('month');
  const [payments, setPayments] = useState([]);
  const [visitsCount, setVisitsCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const loadReport = async () => {
      setLoading(true);
      try {
        const now = new Date();
        let fromIso = null;

        if (period === 'today') {
          fromIso = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
        } else if (period === 'week') {
          const weekAgo = new Date(now);
          weekAgo.setDate(now.getDate() - 7);
          fromIso = weekAgo.toISOString();
        } else if (period === 'month') {
          fromIso = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        }

        let payQuery = supabase.from('payments').select('*').order('paid_at', { ascending: false });
        let visQuery = supabase.from('visits').select('*', { count: 'exact', head: true });

        if (fromIso) {
          payQuery = payQuery.gte('paid_at', fromIso);
          visQuery = visQuery.gte('visited_at', fromIso);
        }

        const [{ data: pData }, { count: vCount }] = await Promise.all([payQuery, visQuery]);
        setPayments(pData || []);
        setVisitsCount(vCount || 0);
      } finally {
        setLoading(false);
      }
    };

    loadReport();
  }, [isOpen, period]);

  if (!isOpen) return null;

  const memberMap = Object.fromEntries((members || []).map((m) => [m.id, m]));
  const netAmount = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const refundsAmount = payments
    .filter((p) => p.entry_type === 'refund' || Number(p.amount) < 0)
    .reduce((sum, p) => sum + Math.abs(Number(p.amount || 0)), 0);
  const totalDebt = payments.reduce((sum, p) => sum + Number(p.debt_amount || 0), 0);

  const byMethod = payments.reduce((acc, p) => {
    const key = p.method || 'other';
    acc[key] = (acc[key] || 0) + Number(p.amount || 0);
    return acc;
  }, {});

  const byCategory = payments.reduce((acc, p) => {
    if (p.entry_type === 'refund' || Number(p.amount) < 0) return acc;
    const key = p.sale_category || 'membership';
    acc[key] = (acc[key] || 0) + Number(p.amount || 0);
    return acc;
  }, {});

  const handleExportCsv = () => {
    const header = 'Дата;Клиент;Тип;Категория;Сумма;Долг;Способ оплаты;Примечание\n';
    const rows = payments
      .map((p) => {
        const dt = new Date(p.paid_at).toLocaleString('ru-RU');
        const name = memberMap[p.member_id]?.full_name || 'Клиент';
        const typeLabel = p.entry_type === 'refund' || Number(p.amount) < 0 ? 'Возврат' : 'Оплата';
        const catLabel = CATEGORY_LABELS[p.sale_category] || p.sale_category || 'Абонемент';
        const method = PAY_LABELS[p.method] || p.method;
        return `${dt};${name};${typeLabel};${catLabel};${p.amount};${p.debt_amount || 0};${method};${p.notes || ''}`;
      })
      .join('\n');

    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nomadfit-cash-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFullBackupJson = async () => {
    const [{ data: allMembers }, { data: allMs }, { data: allPay }, { data: allSubs }] =
      await Promise.all([
        supabase.from('members').select('*'),
        supabase.from('memberships').select('*'),
        supabase.from('payments').select('*'),
        supabase.from('subscriptions').select('*'),
      ]);

    const payload = {
      exported_at: new Date().toISOString(),
      members: allMembers || [],
      memberships: allMs || [],
      payments: allPay || [],
      subscriptions: allSubs || [],
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nomadfit-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-yellow-400" />
            <h2 className="text-lg font-bold">Отчёт по кассе и визитам</h2>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 mb-4">
          {[
            { id: 'today', label: 'Сегодня' },
            { id: 'week', label: '7 дней' },
            { id: 'month', label: 'Месяц' },
            { id: 'all', label: 'Всё время' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setPeriod(item.id)}
              className={`py-2 rounded-xl text-xs font-medium border transition ${
                period === item.id
                  ? 'bg-yellow-400 text-zinc-950 border-yellow-400 font-bold'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
            <div className="text-xs text-zinc-400 mb-1">Чистая выручка</div>
            <div className="text-xl font-bold text-yellow-400">
              {netAmount.toLocaleString('ru-RU')} ₸
            </div>
            {refundsAmount > 0 && (
              <div className="text-[11px] text-rose-400 mt-0.5">
                Возвраты: -{refundsAmount.toLocaleString('ru-RU')} ₸
              </div>
            )}
            {totalDebt > 0 && (
              <div className="text-[11px] text-amber-300 mt-0.5">
                Долги: {totalDebt.toLocaleString('ru-RU')} ₸
              </div>
            )}
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
            <div className="text-xs text-zinc-400 mb-1 flex items-center gap-1">
              <CalendarCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Посещений</span>
            </div>
            <div className="text-xl font-bold text-emerald-400">{visitsCount}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
            <div className="text-xs font-semibold text-zinc-300">По способам оплаты:</div>
            {Object.keys(byMethod).length === 0 ? (
              <div className="text-xs text-zinc-500">Нет данных</div>
            ) : (
              Object.entries(byMethod).map(([method, sum]) => (
                <div key={method} className="flex justify-between text-xs">
                  <span className="text-zinc-400">{PAY_LABELS[method] || method}</span>
                  <span className="font-semibold text-zinc-100">
                    {Number(sum).toLocaleString('ru-RU')} ₸
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
            <div className="text-xs font-semibold text-zinc-300">По источникам:</div>
            {Object.keys(byCategory).length === 0 ? (
              <div className="text-xs text-zinc-500">Нет данных</div>
            ) : (
              Object.entries(byCategory).map(([cat, sum]) => (
                <div key={cat} className="flex justify-between text-xs">
                  <span className="text-zinc-400">{CATEGORY_LABELS[cat] || cat}</span>
                  <span className="font-semibold text-zinc-100">
                    {Number(sum).toLocaleString('ru-RU')} ₸
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
            <span className="text-xs font-semibold text-zinc-300">
              Операции ({payments.length})
            </span>
            <div className="flex items-center gap-3">
              <button
                onClick={handleFullBackupJson}
                className="flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Бэкап JSON</span>
              </button>
              {payments.length > 0 && (
                <button
                  onClick={handleExportCsv}
                  className="flex items-center gap-1 text-xs text-yellow-400 hover:text-yellow-300"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="text-xs text-zinc-500 py-4 text-center">Загрузка отчёта...</div>
          ) : payments.length === 0 ? (
            <div className="text-xs text-zinc-500 py-4 text-center">Транзакций нет</div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {payments.map((p) => {
                const m = memberMap[p.member_id];
                const isRef = p.entry_type === 'refund' || Number(p.amount) < 0;
                return (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800/80 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-zinc-200">
                        {m?.full_name || 'Гость / Допродажа'}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {p.notes ? `${p.notes} · ` : ''}
                        {new Date(p.paid_at).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {PAY_LABELS[p.method] || p.method}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${isRef ? 'text-rose-400' : 'text-zinc-100'}`}>
                        {Number(p.amount) > 0 ? '+' : ''}
                        {Number(p.amount).toLocaleString('ru-RU')} ₸
                      </span>
                      <button
                        onClick={() =>
                          onReceipt?.({
                            ...p,
                            memberName: m?.full_name || 'Гость / Допродажа',
                            phone: m?.phone,
                            planName: p.notes,
                          })
                        }
                        title="Чек"
                        className="text-zinc-400 hover:text-yellow-400"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
