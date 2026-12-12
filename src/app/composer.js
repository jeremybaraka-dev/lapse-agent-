// The message composer: the helper drafts, the agent edits and sends from
// their own WhatsApp / SMS / email. Nothing is sent from here by itself.

import { store } from './store.js';
import { context, compose, KIND_LABEL } from './messages.js';
import { waNumber, firstName } from './domain.js';
import { modal, esc, icon, toast, $, $$, roll } from './ui.js';
import { logMessage } from './actions.js';

const CH = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' };

export function openComposer({ clientId, policyId, kind = 'general', taskKey, extra = {}, onSent }) {
  const s = store.s;
  const client = store.client(clientId);
  if (!client) return;
  const policy = policyId ? store.policy(policyId) : null;
  let lang = s.settings.lang || 'en';
  let channel = client.phone ? 'whatsapp' : 'email';
  let edited = false;

  const ctx = () => context(store.s, { client, policy, extra });
  const draftFor = () => compose(kind, ctx(), lang, channel);
  const to = client.kind === 'company' ? `${client.contact || client.name} · ${client.name}` : client.name;

  const m = modal({
    title: `${KIND_LABEL[kind] || 'Message'} <em>to ${esc(firstName(client.kind === 'company' ? client.contact || client.name : client.name))}</em>`,
    wide: true,
    className: 'dlg--compose',
    body: `
      <div class="cmp">
        <div class="cmp__bar">
          <div class="seg" role="tablist" aria-label="Channel">
            ${Object.entries(CH).map(([k, v]) => `<button type="button" class="seg__b ${k === channel ? 'is-on' : ''}" data-ch="${k}">${icon(k === 'whatsapp' ? 'chat' : k === 'sms' ? 'sms' : 'mail', 15)}${v}</button>`).join('')}
          </div>
          <div class="seg seg--lang" role="tablist" aria-label="Language">
            <button type="button" class="seg__b ${lang === 'en' ? 'is-on' : ''}" data-lang="en">English</button>
            <button type="button" class="seg__b ${lang === 'sw' ? 'is-on' : ''}" data-lang="sw">Kiswahili</button>
          </div>
        </div>
        <p class="cmp__to">${icon('user', 15)} ${esc(to)} <span>${esc(channel === 'email' ? client.email || 'no email on file' : client.phone || 'no phone on file')}</span></p>
        <p class="cmp__subj" hidden></p>
        <div class="cmp__paper">
          <textarea class="cmp__text" rows="8" aria-label="Message"></textarea>
          <span class="cmp__count"></span>
        </div>
        <p class="cmp__note"></p>
        <div class="dlg__foot cmp__foot">
          <button type="button" class="btn btn--ghost" data-copy>${icon('doc', 16)} Copy</button>
          <a class="btn btn--ghost" data-open target="_blank" rel="noopener">${icon('arrowUp', 16)} <span data-open-label></span></a>
          <button type="button" class="btn btn--ink" data-log>${roll('Log as sent')} ${icon('check', 16)}</button>
        </div>
      </div>`,
  });
  const el = m.el;
  const ta = $('.cmp__text', el);

  const refresh = (keepText = false) => {
    const d = draftFor();
    if (!keepText || !edited) {
      ta.value = d.body;
      edited = false;
    }
    $$('[data-ch]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.ch === channel));
    $$('[data-lang]', el).forEach((b) => b.classList.toggle('is-on', b.dataset.lang === lang));
    const subj = $('.cmp__subj', el);
    subj.hidden = channel !== 'email';
    subj.innerHTML = `<b>Subject</b> ${esc(d.subject)}`;
    $('.cmp__to span', el).textContent = channel === 'email' ? client.email || 'no email on file' : client.phone || 'no phone on file';
    updateLink(d.subject);
    count();
  };
  const count = () => {
    const n = ta.value.length;
    $('.cmp__count', el).textContent = channel === 'sms' ? `${n} chars · ${Math.max(1, Math.ceil(n / 160))} SMS` : `${n} chars`;
  };
  const updateLink = (subject) => {
    const a = $('[data-open]', el);
    const text = ta.value;
    let href = '';
    if (channel === 'whatsapp') {
      const n = waNumber(client.phone);
      if (n) href = `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
    } else if (channel === 'sms') {
      if (client.phone) href = `sms:${client.phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(text)}`;
    } else if (client.email) {
      href = `mailto:${client.email}?subject=${encodeURIComponent(subject || draftFor().subject)}&body=${encodeURIComponent(text)}`;
    }
    const note = $('.cmp__note', el);
    $('[data-open-label]', el).textContent = `Open in ${CH[channel]}`;
    if (client.sample && channel !== 'email') {
      a.removeAttribute('href');
      a.setAttribute('aria-disabled', 'true');
      note.innerHTML = `${icon('alert', 14)} This is an example client with a placeholder number, so “Open in ${CH[channel]}” is switched off. Add a real number to send.`;
    } else if (!href) {
      a.removeAttribute('href');
      a.setAttribute('aria-disabled', 'true');
      note.innerHTML = `${icon('alert', 14)} No ${channel === 'email' ? 'email address' : 'phone number'} on file for this client.`;
    } else {
      a.href = href;
      a.removeAttribute('aria-disabled');
      note.innerHTML = `${icon('shield', 14)} Opens your own ${CH[channel]} with the text ready. Lapse never sends anything on its own.`;
    }
  };

  el.addEventListener('click', (e) => {
    const ch = e.target.closest('[data-ch]');
    const lg = e.target.closest('[data-lang]');
    if (ch) {
      channel = ch.dataset.ch;
      refresh(true);
    }
    if (lg) {
      lang = lg.dataset.lang;
      edited = false;
      refresh();
    }
    if (e.target.closest('[data-copy]')) {
      navigator.clipboard?.writeText(ta.value).then(() => toast('Copied. Paste it anywhere.'), () => toast('Copy failed'));
    }
    if (e.target.closest('[data-open][aria-disabled]')) e.preventDefault();
    if (e.target.closest('[data-log]')) {
      const msg = logMessage({ client, policy, kind, channel, text: ta.value, lang, taskKey });
      m.close();
      toast(msg, { tone: 'leaf' });
      onSent?.();
    }
  });
  ta.addEventListener('input', () => {
    edited = true;
    count();
    updateLink();
  });
  refresh();
  setTimeout(() => ta.focus(), 60);
}
