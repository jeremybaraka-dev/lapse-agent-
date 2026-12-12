// Many messages, drafted at once: every reminder that is due, or one offer to a whole group of clients.
// The agent reads each one, tweaks it if they like, and sends it from their own phone. Nothing goes out by itself.

import { store } from './store.js';
import { buildTasks } from './tasks.js';
import { context, compose, KIND_LABEL } from './messages.js';
import { logMessage } from './actions.js';
import { waNumber } from './domain.js';
import { modal, esc, icon, toast, $, $$ } from './ui.js';

// the reminders a helper can write for you right now (first and this week)
export const draftable = (s = store.s) => buildTasks(s).filter((t) => t.priority <= 1 && t.primary?.act === 'message' && store.client(t.clientId));

const channelOf = (c) => (c.phone ? 'whatsapp' : c.email ? 'email' : 'sms');
const linkOf = (it) => {
  const c = it.client;
  if (it.channel === 'whatsapp') return waNumber(c.phone) ? `https://wa.me/${waNumber(c.phone)}?text=${encodeURIComponent(it.text)}` : '';
  if (it.channel === 'email') return c.email ? `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(it.subject)}&body=${encodeURIComponent(it.text)}` : '';
  return c.phone ? `sms:${c.phone.replace(/\s/g, '')}?body=${encodeURIComponent(it.text)}` : '';
};

/* openBatch(): today's reminders. openBatch({ offer, clients }): one offer to a group. */
export function openBatch({ offer = null, clients = null, title = null } = {}) {
  const s = store.s;
  const lang = s.settings.lang || 'en';
  const items = (offer ? clients.map((client) => ({ client, policy: null, kind: offer, key: null, why: '' })) : draftable(s).map((t) => ({ client: store.client(t.clientId), policy: t.policyId ? store.policy(t.policyId) : null, kind: t.primary.kind, key: t.key, why: t.title, extra: t.primary.extra })))
    .map((it) => {
      const channel = channelOf(it.client);
      const d = compose(it.kind, context(s, { client: it.client, policy: it.policy, extra: it.extra || {} }), lang, channel);
      return { ...it, channel, text: d.body, subject: d.subject, sent: false };
    });
  if (!items.length) return toast('Nothing to draft right now. Your book is up to date.');

  const m = modal({
    title: title || `${items.length} ${items.length === 1 ? 'reminder' : 'reminders'}, <em>drafted</em>`,
    wide: true,
    className: 'dlg--batch',
    body: `
      <div class="batch">
        <div class="batch__bar"><p><b data-done>0</b> of ${items.length} sent</p><span class="batch__track"><i data-fill></i></span></div>
        <div class="batch__list">${items
          .map((it, i) => {
            const link = it.client.sample ? '' : linkOf(it);
            const label = { whatsapp: 'Open WhatsApp', email: 'Open email', sms: 'Open SMS' }[it.channel];
            return `<article class="bt" data-i="${i}">
              <header class="bt__head">
                <span class="avatar avatar--sm">${esc(it.client.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase())}</span>
                <span class="bt__who"><b>${esc(it.client.name)}</b><small>${esc(it.why || KIND_LABEL[it.kind] || 'Message')}</small></span>
                <span class="chip chip--muted">${esc(KIND_LABEL[it.kind] || 'Message')}</span>
              </header>
              <textarea class="bt__text" rows="4" aria-label="Message to ${esc(it.client.name)}">${esc(it.text)}</textarea>
              <footer class="bt__foot">
                ${link ? `<a class="btn btn--ghost btn--sm" href="${esc(link)}" target="_blank" rel="noopener" data-open>${icon('arrowUp', 14)} ${label}</a>` : `<span class="bt__off" title="${it.client.sample ? 'Example clients have placeholder numbers' : 'No phone or email on file'}">${icon('alert', 14)} ${it.client.sample ? 'Example client: no real number' : 'No phone or email on file'}</span>`}
                <button type="button" class="btn btn--ink btn--sm" data-sent>${icon('check', 14)} Mark sent</button>
              </footer>
            </article>`;
          })
          .join('')}</div>
        <p class="batch__note">${icon('shield', 14)} Lapse never sends anything by itself. Each message opens on your own phone or email, and you press send.</p>
      </div>`,
  });

  const done = () => items.filter((x) => x.sent).length;
  const paint = () => {
    $('[data-done]', m.el).textContent = done();
    $('[data-fill]', m.el).style.width = `${(done() / items.length) * 100}%`;
  };
  $('.batch__list', m.el).addEventListener('click', (e) => {
    const card = e.target.closest('.bt');
    if (!card) return;
    const it = items[Number(card.dataset.i)];
    if (e.target.closest('[data-open]')) it.text = $('.bt__text', card).value;
    if (!e.target.closest('[data-sent]') || it.sent) return;
    it.text = $('.bt__text', card).value;
    logMessage({ client: it.client, policy: it.policy, kind: it.kind, channel: it.channel, text: it.text, lang, taskKey: it.key });
    it.sent = true;
    card.classList.add('is-sent');
    $('[data-sent]', card).innerHTML = `${icon('check', 14)} Sent`;
    paint();
    if (done() === items.length) toast(`All ${items.length} logged as sent`, { tone: 'leaf' });
  });
}
