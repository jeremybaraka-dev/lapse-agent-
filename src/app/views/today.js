// TODAY: the helper's morning brief. What needs the agent, in order.

import { store } from '../store.js';
import { buildTasks, cycle, lifeState, TASK_TYPES } from '../tasks.js';
import { taskCard, runTask, dueLabel } from '../taskui.js';
import { CLASSES, kes, daysUntil, firstName, todayISO, addDays, fmtDate, weekday, initials, greeting } from '../domain.js';
import { esc, icon, countUp, enter, roll, $, $$ } from '../ui.js';
import { pctFor } from '../actions.js';
import { openBatch, draftable } from '../batch.js';
import { openImport } from '../importui.js';
import { renderTodayPhone } from './todayPhone.js';

const PHONE = matchMedia('(max-width: 760px)');

let tab = 'first';
const opened = new Set(); // task groups the agent has expanded

// tasks grouped by the part of the job they belong to; the most urgent group leads
const AREAS = [
  { id: 'claims', label: 'Claims', icon: 'claim', types: ['claim'] },
  { id: 'money', label: 'Money', icon: 'wallet', types: ['payment', 'instalment', 'premium', 'revival', 'premiumSoon', 'commission'] },
  { id: 'cover', label: 'Renewals & cover', icon: 'renewals', types: ['lapsed', 'certificate', 'renewal', 'valuation', 'payroll', 'docs'] },
  { id: 'people', label: 'Clients & leads', icon: 'user', types: ['birthday', 'lead', 'maturity'] },
  { id: 'you', label: 'Your licence', icon: 'shield', types: ['licence'] },
];
const SHOW = 4;


export function renderToday(root, _param, { quiet = false } = {}) {
  if (PHONE.matches) return renderTodayPhone(root);
  const s = store.s;
  const all = buildTasks(s, { includeDone: true });
  const open = all.filter((t) => !t.done);
  const doneToday = all.filter((t) => t.doneToday);
  const groups = {
    first: open.filter((t) => t.priority === 0),
    week: open.filter((t) => t.priority === 1),
    later: open.filter((t) => t.priority === 2),
    done: doneToday,
  };
  if (!groups[tab].length && tab !== 'done') tab = groups.first.length ? 'first' : groups.week.length ? 'week' : 'later';

  // numbers for the brief
  const general = s.policies.filter((p) => p.cls !== 'life' && p.status !== 'cancelled');
  const due = general.filter((p) => cycle(p, s.settings).phase === 'due' && p.stage !== 'paid');
  const dueSum = due.reduce((a, p) => a + p.premium, 0);
  const atStake = due.reduce((a, p) => a + Math.round((p.basic * pctFor(p)) / 100), 0);
  const owed = s.ledger.filter((l) => !l.receivedAt);
  const owedSum = owed.reduce((a, l) => a + l.amount, 0);
  const owedIns = new Set(owed.map((l) => l.insurerId)).size;
  const lapsedGen = general.filter((p) => cycle(p, s.settings).phase === 'lapsed' && daysUntil(p.end) >= -60);
  const lapsedLife = s.policies.filter((p) => p.cls === 'life' && lifeState(p, s.settings.graceDays).state === 'lapsed');
  const uncovered = lapsedGen.length + lapsedLife.length;

  const { en, sw } = greeting();
  const name = firstName(s.settings.agent.name);
  const lead = groups.first[0] || groups.week[0] || groups.later[0];
  const ring = groups.first.length + groups.week.length + doneToday.length;
  const pct = ring ? doneToday.length / ring : 1;

  // next seven days
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(todayISO(), i);
    const items = s.policies.filter((p) => (p.cls === 'life' ? p.d.nextDue === d : p.end === d && p.status !== 'cancelled'));
    return { d, items };
  });

  // reminders the helper can write for you right now
  const drafts = draftable(s).length;

  // the rest of the job at a glance: each chip opens its page
  const holding = (s.payments || []).filter((y) => y.collected && !y.remittedAt && y.policyId).reduce((a, y) => a + y.amount, 0);
  const glance = [
    { n: (s.claims || []).filter((k) => !['settled', 'declined'].includes(k.stage)).length, l: 'claims open', href: '#claims', c: '#ee4423' },
    { n: (s.payments || []).filter((y) => !y.policyId).length, l: 'payments to match', href: '#payments', c: '#1f7a4d' },
    { n: holding ? kes(holding, { compact: true }) : 0, l: 'to pass on', href: '#payments', c: '#c98317' },
    { n: (s.leads || []).filter((l) => !['won', 'lost'].includes(l.stage) && l.next && daysUntil(l.next) <= 0).length, l: 'leads to call', href: '#leads', c: '#4f6fa8' },
    { n: uncovered, l: uncovered === 1 ? 'client uncovered' : 'clients uncovered', href: '#renewals', c: '#d23a1c' },
  ].filter((g) => g.n);

  // where the book can grow: covers clients don't have yet
  const kinds = (c) => new Set(store.policiesOf(c.id).map((p) => p.cls));
  const people = s.clients.filter((c) => c.kind !== 'company');
  const grow = [
    { offer: 'offerMedical', what: 'drive with you but have no medical cover', list: people.filter((c) => kinds(c).has('motor') && !kinds(c).has('medical')) },
    { offer: 'offerLife', what: 'have family medical but no life or education plan', list: people.filter((c) => !kinds(c).has('life') && store.policiesOf(c.id).some((p) => p.cls === 'medical' && (p.d?.members?.length || 0) > 1)) },
    { offer: 'offerWiba', what: 'have staff but no WIBA cover', list: s.clients.filter((c) => c.kind === 'company' && !kinds(c).has('wiba')) },
  ].filter((g) => g.list.length);

  // book mix by class (annual premium)
  const mix = {};
  s.policies.forEach((p) => (mix[p.cls] = (mix[p.cls] || 0) + (p.premium || 0)));
  const mixTotal = Object.values(mix).reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  const stops = Object.entries(mix)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => {
      const from = (acc / mixTotal) * 360;
      acc += v;
      return { k, v, from, to: (acc / mixTotal) * 360 };
    });
  // the book as a shelf: one spine per policy, grouped by class, taller for bigger premiums
  const order = Object.keys(CLASSES);
  const shelf = [...s.policies].sort((a, b) => order.indexOf(a.cls) - order.indexOf(b.cls) || (b.premium || 0) - (a.premium || 0));
  const pTop = Math.max(1, ...shelf.map((p) => p.premium || 0));
  const spines = shelf
    .map((p, i) => `<i style="--c:${CLASSES[p.cls].color};--h:${Math.round(44 + 56 * Math.sqrt((p.premium || 0) / pTop))}%;--i:${i}" title="${esc(store.client(p.clientId)?.name || '')} · ${CLASSES[p.cls].label}"></i>`)
    .join('');

  // the first file of the day, pulled half out like the file room on the site
  const leadClient = lead ? store.client(lead.clientId) : null;
  const leadHref = leadClient ? `#book/${leadClient.id}${lead.policyId ? `/${lead.policyId}` : ''}` : '';
  const leadCls = lead?.cls ? CLASSES[lead.cls] : null;
  const words = (text, from = 0) => text.split(' ').map((w, i) => `<span class="w"><span style="--i:${from + i}">${esc(w)}</span></span>`).join(' ');

  // premium by insurer
  const byIns = {};
  s.policies.forEach((p) => (byIns[p.insurerId] = (byIns[p.insurerId] || 0) + (p.premium || 0)));
  const insTop = Object.entries(byIns).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const insMax = insTop[0]?.[1] || 1;

  root.innerHTML = `
  <section class="hey" data-in="0" style="--lc:${leadCls?.color || '#ee4423'}">
    <header class="hey__row">
      <p>${esc(sw)}</p>
      <p>${groups.first.length} first · ${groups.week.length} this week</p>
      <p class="hey__prog" style="--p:${pct}"><span><b>${doneToday.length}</b> of ${ring} done today</span><i aria-hidden="true"></i></p>
      <p class="hey__r">${esc(s.settings.agent.agency || '')}</p>
    </header>
    <div class="hey__grid">
      <div class="hey__main">
        <h1 class="hey__h">${words(`${en},`)} <em>${words(`${name}.`, en.split(' ').length)}</em></h1>
        <p class="hey__lead">${
          open.length
            ? `${groups.first.length ? `<b>${groups.first.length} ${groups.first.length === 1 ? 'thing needs' : 'things need'} you first</b>` : 'Nothing urgent'}${groups.week.length ? `, ${groups.week.length} more this week` : ''}.`
            : 'Your book is quiet. Every client is covered and every renewal is moving.'
        }</p>
        <div class="hey__acts">
          ${leadClient ? `<a class="btn btn--ink" href="${leadHref}">${roll('Open the first file')} ${icon('arrow', 16)}</a>` : ''}
          ${drafts > 1 ? `<button type="button" class="btn btn--ghost" data-batch>${icon('chat', 16)} Draft all ${drafts} reminders</button>` : ''}
          ${s.clients.length ? '' : `<button type="button" class="btn btn--ink" data-import>${icon('upload', 16)} Bring your book in</button>`}
        </div>
      </div>
      ${
        leadClient
          ? `<a class="hey__start" href="${leadHref}" style="--c:${leadCls?.color || '#ee4423'}" aria-label="Start here: ${esc(lead.title)}. Open ${esc(leadClient.name)}'s file">
        <p class="hey__sk">Start here</p>
        <div class="hey__file">
          <div class="lead" aria-hidden="true">
            <div class="lead__cover">
              <p class="lead__top"><span>Client file</span><span>${leadCls ? esc(leadCls.label) : 'Client'}</span></p>
              <p class="lead__ini">${esc(initials(leadClient.name))}</p>
              <p class="lead__nm">${esc(leadClient.name)}</p>
              <p class="lead__ft"><span>${lead.insurer ? esc(lead.insurer) : ''}</span><span>${esc((leadClient.location || '').split(',')[0])}</span></p>
            </div>
          </div>
          <div class="hey__what" aria-hidden="true">
            <p class="hey__tag">${esc(TASK_TYPES[lead.type]?.label || 'Task')}${lead.insurer ? ` · ${esc(lead.insurer)}` : ''}</p>
            <p class="hey__title">${esc(lead.title)}</p>
            <p class="hey__sub">${esc(lead.sub)}</p>
            <p class="hey__due">${esc(dueLabel(lead.due))}</p>
          </div>
        </div>
        <span class="hey__open" aria-hidden="true">Open the file ${icon('arrow', 15)}</span>
      </a>`
          : ''
      }
    </div>
    <ul class="hey__strip">
      <li><button type="button" class="hey__cell hey__cell--first" data-totasks><b>${groups.first.length}</b><span>To do first</span></button></li>
      ${glance
        .filter((g) => g.href !== '#renewals')
        .map((g) => `<li><a class="hey__cell" href="${g.href}" style="--g:${g.c}"><b>${g.n}</b><span>${g.l.charAt(0).toUpperCase() + g.l.slice(1)}</span>${icon('arrow', 14)}</a></li>`)
        .join('')}
    </ul>
  </section>

  <section class="kpis">
    <article class="kpi" data-in="1">
      <p class="kpi__k">${icon('renewals', 16)} Renewing · next ${s.settings.window} days</p>
      <p class="kpi__v" data-count="${dueSum}" data-fmt="compact">KES 0</p>
      <p class="kpi__s">${due.length} policies in the pipeline</p>
    </article>
    <article class="kpi" data-in="2">
      <p class="kpi__k">${icon('coin', 16)} Commission at stake</p>
      <p class="kpi__v" data-count="${atStake}" data-fmt="kes">KES 0</p>
      <p class="kpi__s">yours once those renewals close</p>
    </article>
    <article class="kpi" data-in="3">
      <p class="kpi__k">${icon('clock', 16)} Owed to you</p>
      <p class="kpi__v" data-count="${owedSum}" data-fmt="kes">KES 0</p>
      <p class="kpi__s">unpaid by ${owedIns} ${owedIns === 1 ? 'insurer' : 'insurers'}</p>
    </article>
    <article class="kpi ${uncovered ? 'kpi--alert' : ''}" data-in="4">
      <p class="kpi__k">${icon('alert', 16)} Uncovered right now</p>
      <p class="kpi__v" data-count="${uncovered}" data-fmt="n">0</p>
      <p class="kpi__s">${uncovered ? `${uncovered === 1 ? 'client has' : 'clients have'} lapsed cover` : 'everyone is covered'}</p>
    </article>
  </section>

  <section class="today">
    <div class="today__main">
      <div class="tabs" role="tablist" data-in="5">
        ${[
          ['first', 'Do first'],
          ['week', 'This week'],
          ['later', 'When you can'],
          ['done', 'Done today'],
        ]
          .map(([k, l]) => `<button type="button" role="tab" class="tab ${tab === k ? 'is-on' : ''}" data-tab="${k}" aria-selected="${tab === k}">${l}<b>${groups[k].length}</b></button>`)
          .join('')}
      </div>
      <div class="tasks">
        ${
          !groups[tab].length
            ? `<div class="empty" data-in="6"><p class="hand">${tab === 'done' ? 'Nothing ticked off yet. The first one feels great.' : 'All clear here ✿'}</p></div>`
            : tab === 'done'
              ? groups.done
                  .map((t, i) => `<article class="task task--done" data-in="${i + 6}"><span class="task__check is-on"><svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="12"/><path d="M8.5 14.5l3.8 3.8 7.4-8"/></svg></span><div class="task__body"><h3 class="task__title">${esc(t.title)}</h3><p class="task__sub">${esc(t.sub)}</p></div></article>`)
                  .join('')
              : (() => {
                  let n = 6;
                  return AREAS.map((a) => ({ ...a, items: groups[tab].filter((x) => a.types.includes(x.type)) }))
                    .concat([{ id: 'other', label: 'Other', icon: 'doc', items: groups[tab].filter((x) => !AREAS.some((a) => a.types.includes(x.type))) }])
                    .filter((g) => g.items.length)
                    .sort((a, b) => a.items[0].priority - b.items[0].priority || a.items[0].due - b.items[0].due)
                    .map((g) => {
                      const key = `${tab}:${g.id}`;
                      const all = opened.has(key);
                      const shown = all ? g.items : g.items.slice(0, SHOW);
                      return `<section class="tgroup">
                        <h2 class="tgroup__head" data-in="${n++}">${icon(g.icon, 16)}${g.label}<b>${g.items.length}</b></h2>
                        ${shown.map((t) => taskCard(t, n++)).join('')}
                        ${g.items.length > SHOW ? `<button type="button" class="tgroup__more" data-more="${key}">${all ? 'Show fewer' : `Show ${g.items.length - SHOW} more`}</button>` : ''}
                      </section>`;
                    })
                    .join('');
                })()
        }
      </div>
    </div>

    <aside class="today__side">
      <section class="card week" data-in="6">
        <header class="card__head"><h2>Next seven days</h2></header>
        <ol class="week__days">
          ${days
            .map(
              ({ d, items }, i) => `<li class="${i === 0 ? 'is-today' : ''} ${items.length ? 'has' : ''}" title="${items.map((p) => esc(store.client(p.clientId)?.name || '')).join(', ')}">
              <span class="week__dow">${i === 0 ? 'Today' : weekday(d)}</span><span class="week__num">${Number(d.slice(8))}</span>
              <span class="week__dots">${items.slice(0, 4).map((p) => `<i style="background:${CLASSES[p.cls].color}"></i>`).join('')}</span></li>`
            )
            .join('')}
        </ol>
        <ul class="week__list">
          ${
            days
              .flatMap(({ d, items }) => items.map((p) => ({ d, p })))
              .slice(0, 5)
              .map(({ d, p }) => {
                const c = store.client(p.clientId);
                return `<li><a href="#book/${c.id}"><span class="dot" style="background:${CLASSES[p.cls].color}"></span><b>${esc(c.name)}</b><span>${p.cls === 'life' ? 'premium due' : `${CLASSES[p.cls].label.toLowerCase()} expires`} ${fmtDate(d)}</span></a></li>`;
              })
              .join('') || '<li class="muted">Nothing expires this week.</li>'
          }
        </ul>
      </section>

      <section class="card mix" data-in="7">
        <header class="card__head"><h2>Your book</h2><span class="muted">${s.policies.length} policies · ${s.clients.length} clients</span></header>
        <a class="shelfmini" href="#book" aria-label="Open your book: ${s.policies.length} policies"><span class="shelfmini__row">${spines}</span></a>
        <p class="mix__total"><b>${kes(mixTotal, { compact: true })}</b>a year in premium</p>
        <ul class="legend">${stops.map((x) => `<li><i style="background:${CLASSES[x.k].color}"></i>${CLASSES[x.k].label}<span>${Math.round((x.v / mixTotal) * 100)}%</span></li>`).join('')}</ul>
      </section>

      ${
        grow.length
          ? `<section class="card grow" data-in="8">
        <header class="card__head"><h2>Room to grow</h2><span class="muted">covers they don't have yet</span></header>
        <ul class="grow__list">${grow
          .map((g) => `<li><b>${g.list.length}</b><span>${g.list.length === 1 ? 'client' : 'clients'} ${g.what}</span><button type="button" class="btn btn--ghost btn--sm" data-grow="${g.offer}">Offer it</button></li>`)
          .join('')}</ul>
      </section>`
          : ''
      }

      <section class="card insurers" data-in="9">
        <header class="card__head"><h2>By insurer</h2><span class="muted">annual premium</span></header>
        <ul class="bars">${insTop
          .map(([id, v]) => `<li><span class="bars__name">${esc(store.insurer(id).name)}</span><span class="bars__track"><i style="--w:${(v / insMax) * 100}%"></i></span><span class="bars__v">${kes(v, { compact: true, bare: true })}</span></li>`)
          .join('')}</ul>
      </section>
    </aside>
  </section>`;

  countUp(root, quiet);
  if (!quiet) enter(root);
  else root.querySelectorAll('[data-in]').forEach((el) => el.classList.add('is-in', 'is-static'));

  const list = open.concat(doneToday);
  root.onclick = (e) => {
    if (e.target.closest('[data-batch]')) return openBatch();
    if (e.target.closest('[data-totasks]')) return root.querySelector('.today')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (e.target.closest('[data-import]')) return openImport();
    const gb = e.target.closest('[data-grow]');
    if (gb) {
      const g = grow.find((x) => x.offer === gb.dataset.grow);
      return g && openBatch({ offer: g.offer, clients: g.list, title: `${g.list.length} ${g.list.length === 1 ? 'offer' : 'offers'}, <em>drafted</em>` });
    }
    const more = e.target.closest('[data-more]');
    if (more) {
      opened.has(more.dataset.more) ? opened.delete(more.dataset.more) : opened.add(more.dataset.more);
      return renderToday(root, '', { quiet: true });
    }
    const tb = e.target.closest('[data-tab]');
    if (tb) {
      tab = tb.dataset.tab;
      renderToday(root, '', { quiet: true });
      root.querySelectorAll('.tasks [data-in]').forEach((el, i) => {
        el.classList.remove('is-static', 'is-in');
        el.style.setProperty('--i', i);
        void el.offsetWidth;
        el.classList.add('is-in');
      });
      return;
    }
    const b = e.target.closest('[data-task]');
    if (!b) return;
    const card = b.closest('.task');
    const t = list.find((x) => x.key === card.dataset.key);
    if (t) runTask(t, b.dataset.task, card);
  };
}
