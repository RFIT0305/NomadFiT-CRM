import React, { useState } from 'react';
import { X, Copy, Check, Printer } from 'lucide-react';

const PAY_LABELS = {
  kaspi: 'Kaspi QR / Перевод',
  cash: 'Наличные',
  card: 'Банковская карта',
  transfer: 'Перевод',
};

export default function ReceiptModal({ receipt, onClose }) {
  const [copied, setCopied] = useState(false);

  if (!receipt) return null;

  const isRefund = receipt.entry_type === 'refund';
  const amountAbs = Math.abs(Number(receipt.amount || 0));
  const dateFormatted = new Date(receipt.paid_at || Date.now()).toLocaleString('ru-RU');

  const receiptText = [
    `Nomad Fitness — ${isRefund ? 'Возврат средств' : 'Подтверждение оплаты'}`,
    `Клиент: ${receipt.memberName || 'Клиент'}`,
    receipt.phone ? `Телефон: ${receipt.phone}` : null,
    receipt.planName ? `Тариф: ${receipt.planName}` : null,
    receipt.endDate ? `Действует до: ${receipt.endDate}` : null,
    `Сумма: ${isRefund ? '-' : ''}${amountAbs.toLocaleString('ru-RU')} ₸`,
    `Способ: ${PAY_LABELS[receipt.method] || receipt.method}`,
    `Дата: ${dateFormatted}`,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback игнорируем
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-yellow-400 text-zinc-950 font-black flex items-center justify-center text-xs">
              NF
            </div>
            <div>
              <h2 className="text-sm font-bold">
                {isRefund ? 'Чек возврата' : 'Чек оплаты'}
              </h2>
              <p className="text-[11px] text-zinc-400">Nomad Fitness</p>
            </div>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="my-4 p-4 rounded-xl bg-zinc-950 border border-zinc-800 text-xs space-y-2">
          <div className="flex justify-between">
            <span className="text-zinc-400">Клиент:</span>
            <span className="font-semibold text-zinc-100">{receipt.memberName || 'Клиент'}</span>
          </div>
          {receipt.planName && (
            <div className="flex justify-between">
              <span className="text-zinc-400">Тариф:</span>
              <span className="text-zinc-200">{receipt.planName}</span>
            </div>
          )}
          {receipt.endDate && (
            <div className="flex justify-between">
              <span className="text-zinc-400">Срок до:</span>
              <span className="text-zinc-200">{receipt.endDate}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-zinc-400">Способ:</span>
            <span className="text-zinc-200">{PAY_LABELS[receipt.method] || receipt.method}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Дата:</span>
            <span className="text-zinc-300">{dateFormatted}</span>
          </div>
          <div className="pt-2 border-t border-zinc-800 flex justify-between items-center">
            <span className="text-zinc-400">Итого:</span>
            <span
              className={`text-base font-bold ${
                isRefund ? 'text-rose-400' : 'text-yellow-400'
              }`}
            >
              {isRefund ? '-' : ''}
              {amountAbs.toLocaleString('ru-RU')} ₸
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={handleCopy}
            className="flex items-center justify-center gap-1.5 bg-yellow-400 hover:bg-yellow-300 text-zinc-950 font-bold py-2.5 rounded-xl text-xs"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Скопировано' : 'Копировать текст'}</span>
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium py-2.5 rounded-xl text-xs"
          >
            <Printer className="w-4 h-4" />
            <span>Печать</span>
          </button>
        </div>
      </div>
    </div>
  );
}
