// MESSAGES: everything the agent has logged as sent, newest first.

import { store } from '../store.js';
import { KIND_LABEL } from '../messages.js';
import { esc, icon, enter, $$ } from '../ui.js';

const CH = { whatsapp: ['chat', 'WhatsApp'], sms: ['sms', 'SMS'], email: ['mail', 'Email'] };

export function renderMessages(root, _p, { quiet = false } = {}) {
  const s = store.s;
  const list = [...s.outbox].reverse();
  const byCh = { whatsapp: 0, sms: 0, email: 0 };
  list.forEach((m) => byCh[m.channel]++);
  const sw = list.filter((m) => m.lang === 'sw').length;

  root.innerHTML = `
  <header class="vhead" data-in="0">
    <div>
      <h1 class="display">Messages <em>sent</em></h1>
      <p class="vhead__sub">${list.length ? `${list.length} logged · ${byCh.whatsapp} WhatsApp, ${byCh.sms} SMS, ${byCh.email} email${sw ? ` · ${sw} in Kiswahili` : ''}` : 'Every reminder you send from Lapse is logged here and on the client’s file.'}</p>
    </div>
  </header>
  <div class="outbox">
    ${
      list
        .map((m, i) => {
          const c = store.client(m.clientId);
          const [ic, label] = CH[m.channel] || CH.whatsapp;
          return `<article class="msg msg--${esc(m.channel)}" data-in="${Math.min(i + 1, 12)}">
          <header><span class="msg__ch">${icon(ic, 15)} ${label}</span><span class="chip chip--muted">${esc(KIND_LABEL[m.kind] || 'Message')}</span>${m.lang === 'sw' ? '<span class="chip chip--jac">Kiswahili</span>' : ''}<time>${new Date(m.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></header>
          <p class="msg__to">${c ? `<a href="#book/${c.id}">${esc(c.name)}</a>` : 'Removed client'}</p>
          <p class="msg__text">${esc(m.text)}</p>
        </article>`;
        })
        .join('') ||
      `<div class="empty" data-in="1"><p class="hand">Nothing sent yet.</p><p class="muted">Open a task on Today and press its first button. Lapse drafts the message; you send it from your own phone.</p><a class="btn btn--ink" href="#today">${icon('today', 16)} Go to Today</a></div>`
    }
  </div>`;
  if (!quiet) enter(root);
  else $$('[data-in]', root).forEach((el) => el.classList.add('is-in', 'is-static'));
}
