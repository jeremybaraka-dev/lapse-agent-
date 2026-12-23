# Launching Lapse

Everything in the site is ready. What's left is connecting the two services, Supabase (accounts, saved books, demo requests) and Resend (emails), and telling the host the site's address. Allow about 30 minutes.

---

## 1. Supabase: accounts and saved books

1. **Run the database script.** In Supabase, open **SQL Editor → New query**, paste all of `supabase/schema.sql`, and press **Run**. It creates:
   - `desks`: one private row per agent. Row-level security means only that agent can read or change it.
   - `demo_requests`: the site's "Book a demo" form writes here (through the function in step 3), and nobody can read it from a browser.
2. **Keys for the site.** Go to **Project Settings → API Keys** and copy the **Project URL** and the **publishable** key. Never use the *secret* key in the site.
3. **Set up sign-in.** In **Authentication**:
   - **Sign In / Providers → Email**:
     - turn on **Confirm email**;
     - set **Minimum password length** to **8**;
     - set **Password requirements** to letters and digits;
     - turn on **Leaked password protection** (paid plans).
   - **URL Configuration**:
     - set **Site URL** to `https://YOUR-DOMAIN`;
     - under **Redirect URLs**, add `https://YOUR-DOMAIN/dashboard.html`.

     The emails' confirm and reset links come back to that address, and the desk signs the agent in or asks for the new password.
   - **Rate Limits**: keep the defaults.
   - **Attack Protection** (optional, recommended): turn on CAPTCHA with **Cloudflare Turnstile**. Put Turnstile's *secret* key here, and the *site* key in `VITE_TURNSTILE_SITE_KEY` (step 4).

## 2. Resend: the emails

1. In Resend, add and verify your domain. Resend shows you the DNS records to add.
2. Create an **API key** with sending access.
3. **Sign-in emails through Resend.** In Supabase, go to **Project Settings → Authentication → SMTP Settings**, turn on custom SMTP, and fill in:
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend`
   - Password: your Resend API key
   - Sender: `no-reply@YOUR-DOMAIN`, name `Lapse`
4. (Optional) In **Authentication → Email Templates**, make the subject lines and wording match Lapse.

## 3. The "Book a demo" function

With the Supabase CLI (`npm i -g supabase`, then `supabase login` and `supabase link`), run this from the `lapse` folder:

```
supabase functions deploy book-demo --no-verify-jwt
supabase secrets set RESEND_API_KEY=re_xxx DEMO_INBOX=you@YOUR-DOMAIN DEMO_FROM="Lapse <hello@YOUR-DOMAIN>" ALLOWED_ORIGINS=https://YOUR-DOMAIN
```

How it behaves:
- Each request is saved, then emailed to `DEMO_INBOX` with **Reply** set to the visitor.
- It never emails the address someone typed, so the form can't be used to send spam.
- It limits each address to 3 requests a day and the whole site to 40 an hour, and it ignores calls from other websites.
- You can see every request in **Table Editor → demo_requests**.

## 4. The host (Netlify, Vercel or Cloudflare Pages)

- **Build command:** `npm run build`
- **Output folder:** `dist`
- **Environment variables:**

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | the Project URL from step 1 |
| `VITE_SUPABASE_ANON_KEY` | the publishable key from step 1 |
| `SITE_URL` | `https://YOUR-DOMAIN` (no slash at the end) |
| `CONTACT_EMAIL` | the address for privacy and terms questions |
| `VITE_TURNSTILE_SITE_KEY` | optional, from step 1 |

The security headers are already set in `public/_headers` (Netlify, Cloudflare) and `vercel.json` (Vercel). The same rules are also written into every page when the site builds. The build prints a reminder if `SITE_URL` or `CONTACT_EMAIL` is missing.

## 5. Before you announce it

- [ ] Create an account on the live site, confirm the email, sign out, sign back in.
- [ ] Use "Forgot password" and set a new one from the email.
- [ ] Send yourself a demo request and check it arrives.
- [ ] Share the link in WhatsApp to check the preview card (`og.png`).
- [ ] Check the prices on the home page are final.
- [ ] Have a lawyer read `privacy.html` and `terms.html`, and register with the **Office of the Data Protection Commissioner** (odpc.go.ke): Lapse processes agents' client data.

## Where things live

| What | File |
|---|---|
| The site | `index.html`, `src/site/` |
| The desk | `dashboard.html`, `src/app/` |
| Privacy, terms, not found | `privacy.html`, `terms.html`, `404.html` |
| The photographs on the first page | `public/img/photo/` (cut by `promo/site-photos.py`, sources in `promo/site-photos.json`, styled in `src/site/photos.css`) |
| The film on the first page | `public/media/lapse-film*` (its sources stay on the maker’s computer, in `promo/`; shown by the sticky scroll and `.film` in `index.html`) |
| Database and policies | `supabase/schema.sql` |
| Demo-request emails | `supabase/functions/book-demo/` |
