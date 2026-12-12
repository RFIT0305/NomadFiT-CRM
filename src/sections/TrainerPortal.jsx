// ==================== Портал тренера NomadFiT ====================
// Вкладки: Мой доход · Инициативы · Сигналы
import { useEffect, useState } from 'react';
import { Wallet, Lightbulb, Siren, ExternalLink, Plus, Check, ArrowRight, Wrench } from 'lucide-react';
import { Card, Stat, StatusBadge, ListRow, Empty, Field, inputCls, Money } from '../components/ui';
import {
  listContracts,
  writeOffBlock,
  listIdeas,
  createIdea,
  patchIdea,
  listTickets,
  createTicket,
} from '../lib/api';
import { subscribe } from '../lib/mockdb';

const TABS = [
  { id: 'income', label: 'Мой доход', Icon: Wallet },
  { id: 'ideas', label: 'Инициативы', Icon: Lightbulb },
  { id: 'signals', label: 'Сигналы', Icon: Siren },
];

const IDEA_STATUS = {
  new: { kind: 'violet', label: 'Новая' },
  review: { kind: 'nc', label: 'В работе' },
  done: { kind: 'ok', label: 'Готово' },
};

const IDEA_FILTERS = [
  { id: 'all', label: 'Все' },
  { id: 'new', label: 'Новые' },
  { id: 'review', label: 'В работе' },
  { id: 'done', label: 'Готово' },
];

const PLACES = ['Зал силовой', 'Кардио', 'Душевые', 'Ресепшен', 'Раздевалки'];

const PRIORITIES = [
  { id: 'low', label: 'Низкий', kind: 'muted' },
  { id: 'mid', label: 'Средний', kind: 'nc' },
  { id: 'high', label: 'Высокий', kind: 'debt' },
];

const priorityOf = (id) => PRIORITIES.find((p) => p.id === id) || PRIORITIES[1];

export default function TrainerPortal({ user }) {
  const [tab, setTab] = useState('income');
  const [, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  // ---------- 1. Мой доход ----------
  const contracts = listContracts();
  const monthForecast = contracts.reduce((s, c) => s + (Number(c.incomeForecast) || 0), 0);

  const writeOff = (contractId, count) => {
    writeOffBlock(contractId, count, user?.name || 'Тренер');
    setTick((t) => t + 1);
  };

  // ---------- 2. Инициативы ----------
  const [ideaFilter, setIdeaFilter] = useState('all');
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaText, setIdeaText] = useState('');

  const ideas = listIdeas();
  const filteredIdeas = ideaFilter === 'all' ? ideas : ideas.filter((i) => i.status === ideaFilter);

  const submitIdea = (e) => {
    e.preventDefault();
    const title = ideaTitle.trim();
    const text = ideaText.trim();
    if (!title || !text) return;
    createIdea({ trainerName: user?.name || 'Тренер', title, text });
    setIdeaTitle('');
    setIdeaText('');
    setTick((t) => t + 1);
  };

  const moveIdea = (id, status) => {
    patchIdea(id, { status });
    setTick((t) => t + 1);
  };

  // ---------- 3. Сигналы ----------
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketPlace, setTicketPlace] = useState(PLACES[0]);
  const [ticketPriority, setTicketPriority] = useState('mid');
  const [ticketMsg, setTicketMsg] = useState(null);
  const [coachMsg, setCoachMsg] = useState(false);

  const submitTicket = (e) => {
    e.preventDefault();
    const title = ticketTitle.trim();
    if (!title) return;
    createTicket({
      title,
      place: ticketPlace,
      priority: ticketPriority,
      createdBy: user?.name || 'Тренер',
    });
    setTicketTitle('');
    setTicketMsg('Сигнал отправлен — заявка в работе у ресепшена');
    setTick((t) => t + 1);
  };

  const myTickets = listTickets().filter((t) => t.createdBy === (user?.name || ''));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">Портал тренера</h2>
          <p className="text-xs text-zinc-400">
            {user?.name || 'Тренер'}
            {user?.title ? ` · ${user.title}` : ''}
          </p>
        </div>
        <nav className="flex gap-2 overflow-x-auto no-scrollbar">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`tab ${tab === id ? 'tab-active' : ''} inline-flex items-center gap-2`}
              onClick={() => setTab(id)}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* ==================== 1. Мой доход ==================== */}
      {tab === 'income' && (
        <div className="space-y-4">
          <Stat
            value={<Money value={monthForecast} />}
            label="Прогноз за месяц"
            hint="сумма по договорам"
            tone="accent"
          />
          {contracts.length === 0 && <Empty text="Договоров пока нет" />}
          {contracts.map((c) => {
            const total = Number(c.blocksTotal) || 0;
            const used = Number(c.blocksUsed) || 0;
            const pct = total ? Math.min(100, Math.round((used / total) * 100)) : 0;
            const isRent = c.type === 'rent';
            return (
              <Card
                key={c.id}
                title={isRent ? 'Аренда зала' : 'Процент с тренировок'}
                sub={c.trainerName}
                action={
                  <StatusBadge kind={isRent ? 'nc' : 'violet'}>
                    {isRent ? <Money value={c.rate} /> : `${c.rate}%`}
                  </StatusBadge>
                }
              >
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                      <span>Списано блоков</span>
                      <span className="tabular-nums text-zinc-200">
                        {used} / {total} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-red-400' : 'bg-yellow-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2">
                      <div className="text-[11px] text-zinc-400">Прогноз дохода</div>
                      <div className="text-sm font-extrabold text-emerald-400">
                        <Money value={c.incomeForecast} />
                      </div>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 px-3 py-2">
                      <div className="text-[11px] text-zinc-400">Оплачено до</div>
                      <div className="text-sm font-extrabold tabular-nums text-sky-400">{c.paidUntil}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={used >= total}
                      onClick={() => writeOff(c.id, 1)}
                    >
                      <Check size={14} />
                      Списать блок
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={used >= total}
                      onClick={() => writeOff(c.id, 5)}
                    >
                      <ArrowRight size={14} />
                      Списать 5 блоков
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ==================== 2. Инициативы ==================== */}
      {tab === 'ideas' && (
        <div className="space-y-4">
          <Card title="Предложить инициативу" sub={`Автор: ${user?.name || 'Тренер'}`}>
            <form className="space-y-3" onSubmit={submitIdea}>
              <Field label="Заголовок">
                <input
                  className={inputCls}
                  value={ideaTitle}
                  onChange={(e) => setIdeaTitle(e.target.value)}
                  placeholder="Например: утренние HIIT-сессии"
                  maxLength={80}
                />
              </Field>
              <Field label="Суть идеи">
                <textarea
                  className={`${inputCls} min-h-[84px] resize-y`}
                  value={ideaText}
                  onChange={(e) => setIdeaText(e.target.value)}
                  placeholder="Что предлагается и зачем это клубу"
                  maxLength={400}
                />
              </Field>
              <button type="submit" className="btn btn-primary w-full" disabled={!ideaTitle.trim() || !ideaText.trim()}>
                <Plus size={16} />
                Предложить
              </button>
            </form>
          </Card>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {IDEA_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`chip ${ideaFilter === f.id ? 'chip-active' : ''}`}
                onClick={() => setIdeaFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredIdeas.length === 0 && <Empty text="Инициатив в этой категории нет" />}
          <div className="space-y-3">
            {filteredIdeas.map((idea) => {
              const st = IDEA_STATUS[idea.status] || IDEA_STATUS.new;
              const mine = idea.trainerName === (user?.name || '');
              return (
                <Card
                  key={idea.id}
                  title={idea.title}
                  sub={`${idea.trainerName} · ${idea.createdAt}`}
                  action={<StatusBadge kind={st.kind}>{st.label}</StatusBadge>}
                >
                  <p className="text-sm text-zinc-300 leading-relaxed">{idea.text}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="badge bg-zinc-800/60 text-zinc-300 border-zinc-700">Голоса: {idea.votes}</span>
                    {mine && idea.status === 'new' && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => moveIdea(idea.id, 'review')}>
                        В работу
                      </button>
                    )}
                    {mine && idea.status !== 'done' && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => moveIdea(idea.id, 'done')}>
                        Готово
                      </button>
                    )}
                    {mine && idea.status === 'done' && (
                      <span className="text-[11px] text-emerald-400">Ваша инициатива закрыта</span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== 3. Сигналы ==================== */}
      {tab === 'signals' && (
        <div className="space-y-4">
          <Card title="Сообщить о поломке" sub="Заявка уходит на ресепшен">
            <form className="space-y-3" onSubmit={submitTicket}>
              <Field label="Описание">
                <textarea
                  className={`${inputCls} min-h-[72px] resize-y`}
                  value={ticketTitle}
                  onChange={(e) => setTicketTitle(e.target.value)}
                  placeholder="Что сломалось или требует внимания"
                  maxLength={200}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Место">
                  <select className={inputCls} value={ticketPlace} onChange={(e) => setTicketPlace(e.target.value)}>
                    {PLACES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Приоритет">
                  <select className={inputCls} value={ticketPriority} onChange={(e) => setTicketPriority(e.target.value)}>
                    {PRIORITIES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <button type="submit" className="btn btn-primary w-full" disabled={!ticketTitle.trim()}>
                <Wrench size={16} />
                Отправить сигнал
              </button>
              {ticketMsg && <p className="text-xs text-emerald-400">{ticketMsg}</p>}
            </form>
          </Card>

          <Card
            title="Перейти в CoachPro"
            sub="Внешний трекер тренировок (мост-заглушка)"
            action={<ExternalLink size={18} className="text-yellow-400" />}
          >
            <p className="text-sm text-zinc-400 mb-3">
              Открывает рабочее пространство тренера: программы, сеты, прогресс клиентов.
            </p>
            <button
              type="button"
              className="btn btn-outline w-full"
              onClick={() => setCoachMsg(true)}
            >
              <ExternalLink size={16} />
              Перейти в CoachPro
            </button>
            {coachMsg && (
              <p className="text-xs text-sky-400 mt-2">
                CoachPro: открытие внешнего приложения — действие-заглушка без перехода.
              </p>
            )}
          </Card>

          <section className="space-y-2">
            <h3 className="section-title">Мои последние сигналы</h3>
            {myTickets.length === 0 && <Empty text="Вы ещё не отправляли сигналов" />}
            {myTickets.slice(0, 8).map((t) => {
              const pr = priorityOf(t.priority);
              return (
                <ListRow
                  key={t.id}
                  title={t.title}
                  sub={`${t.place} · ${t.createdAt}`}
                  right={
                    <span className="flex items-center gap-1.5">
                      <StatusBadge kind={pr.kind}>{pr.label}</StatusBadge>
                      <StatusBadge kind={t.status === 'done' ? 'ok' : t.status === 'in_progress' ? 'nc' : 'muted'}>
                        {t.status === 'done' ? 'Готово' : t.status === 'in_progress' ? 'В работе' : 'Открыт'}
                      </StatusBadge>
                    </span>
                  }
                />
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
}
