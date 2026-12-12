// Lapse · "Book a demo" from the site.
// Keeps each request in public.demo_requests and emails it to your inbox through Resend.
// It only ever emails YOU (never the address someone typed), so nobody can use the form to send spam.
//
// Deploy (Supabase CLI):   supabase functions deploy book-demo --no-verify-jwt
// Secrets:                 supabase secrets set RESEND_API_KEY=re_xxx DEMO_INBOX=you@yourdomain.co.ke \
//                            DEMO_FROM="Lapse <hello@yourdomain.co.ke>" ALLOWED_ORIGINS=https://yourdomain.co.ke
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to every function by Supabase itself.)

import { createClient } from 'npm:@supabase/supabase-js@2';

const ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || '')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const PER_EMAIL_PER_DAY = 3;
const ALL_PER_HOUR = 40;

const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': ORIGINS.length ? (ORIGINS.includes(origin) ? origin : ORIGINS[0]) : '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (status: number, body: unknown, origin: string) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' }, origin);
  // only your own site may call this (set ALLOWED_ORIGINS to its address)
  if (ORIGINS.length && !ORIGINS.includes(origin)) return reply(403, { error: 'Not allowed.' }, origin);
  if (Number(req.headers.get('content-length') || 0) > 2000) return reply(413, { error: 'Too large.' }, origin);

  let body: { email?: unknown; page?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'Bad request.' }, origin);
  }
  const email = String(body?.email ?? '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return reply(400, { error: 'That email doesn’t look right.' }, origin);
  const page = String(body?.page ?? '').slice(0, 40);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // a gentle rate limit: the same address a few times a day, and a ceiling across the whole site each hour
  const day = new Date(Date.now() - 864e5).toISOString();
  const hour = new Date(Date.now() - 36e5).toISOString();
  const [{ count: mine }, { count: all }] = await Promise.all([
    db.from('demo_requests').select('id', { count: 'exact', head: true }).eq('email', email).gte('created_at', day),
    db.from('demo_requests').select('id', { count: 'exact', head: true }).gte('created_at', hour),
  ]);
  if ((mine ?? 0) >= PER_EMAIL_PER_DAY || (all ?? 0) >= ALL_PER_HOUR) return reply(429, { error: 'Too many tries.' }, origin);

  // keep a one-way hash of the connection's address (to spot abuse), never the address itself
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ip_hash = ip ? await sha256(`${ip}|${Deno.env.get('SUPABASE_URL')}`) : null;
  const { error } = await db.from('demo_requests').insert({ email, page, ip_hash });
  if (error) {
    console.error('demo_requests insert failed', error.message);
    return reply(500, { error: 'Could not save that.' }, origin);
  }

  const key = Deno.env.get('RESEND_API_KEY');
  const to = Deno.env.get('DEMO_INBOX');
  if (key && to) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: Deno.env.get('DEMO_FROM') || 'Lapse <onboarding@resend.dev>',
        to: [to],
        reply_to: email,
        subject: `Demo request · ${email}`,
        text: `Someone asked for a demo of Lapse.\n\nEmail: ${email}\nFrom: ${page || 'the site'}\n\nReply to this email to answer them.`,
        html: `<p>Someone asked for a demo of Lapse.</p><p><b>${esc(email)}</b><br>From: ${esc(page || 'the site')}</p><p>Reply to this email to answer them.</p>`,
      }),
    });
    if (!res.ok) console.error('resend failed', res.status, await res.text());
  }
  return reply(200, { ok: true }, origin);
});
