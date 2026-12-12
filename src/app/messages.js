// Every message the helper drafts, in English and Kiswahili.
// The agent always sees and can edit the text before it goes anywhere.

import { firstName, fmtDate, rel, kes, describe, daysUntil, addDays, CLASSES, monthsSince } from './domain.js';
import { CLAIM_KINDS } from './claims.js';

export function context(s, { client, policy, extra = {} }) {
  const a = s.settings.agent;
  const ins = policy ? s.insurers.find((i) => i.id === policy.insurerId) : null;
  const end = policy?.cls === 'life' ? policy?.d?.nextDue : policy?.end;
  const days = end ? daysUntil(end) : null;
  const person = client?.kind === 'company' ? client.contact || client.name : client?.name;
  // a claim the message is about: the one named, or the newest open claim on this policy
  const claim = (s.claims || []).find((k) => k.id === extra.claimId) || (policy ? (s.claims || []).filter((k) => k.policyId === policy.id && !['settled', 'declined'].includes(k.stage)).pop() : null);
  const plan = policy?.plan;
  return {
    first: firstName(person || 'there'),
    company: client?.kind === 'company' ? client.name : '',
    agentFirst: firstName(a.name),
    agent: a.name,
    agency: a.agency,
    agentPhone: a.phone,
    insurer: ins?.name || 'your insurer',
    desc: policy ? describe(policy) : 'cover',
    descSw: policy ? describe(policy, 'sw') : 'bima',
    reg: policy?.d?.reg || '',
    plan: policy?.d?.plan || 'policy',
    date: end ? fmtDate(end) : '',
    dateSw: end ? fmtDate(end, { lang: 'sw' }) : '',
    days,
    rel: days !== null ? rel(days) : '',
    relSw: days !== null ? rel(days, 'sw') : '',
    amount: policy ? kes(policy.cls === 'life' ? policy.d.instalment : policy.premium) : '',
    graceEnd: policy?.cls === 'life' ? fmtDate(addDays(policy.d.nextDue, s.settings.graceDays)) : '',
    graceEndSw: policy?.cls === 'life' ? fmtDate(addDays(policy.d.nextDue, s.settings.graceDays), { lang: 'sw' }) : '',
    when: policy?.d?.valuedOn ? `${monthsSince(policy.d.valuedOn)} months ago` : 'over a year ago',
    whenSw: policy?.d?.valuedOn ? `miezi ${monthsSince(policy.d.valuedOn)} iliyopita` : 'zaidi ya mwaka mmoja uliopita',
    certNo: policy?.d?.certNo || '',
    payInfo: s.settings.payInfo,
    payInfoSw: s.settings.payInfoSw || s.settings.payInfo,
    policyNo: policy?.policyNo || '',
    className: policy ? CLASSES[policy.cls].label.toLowerCase() : '',
    missing: (extra.missing || []).join(' and '),
    quote: extra.quote || null,
    claimNo: claim?.claimNo || '',
    claimKind: claim ? (CLAIM_KINDS[claim.kind]?.label || 'claim').toLowerCase() : 'claim',
    offer: claim?.paid ? kes(claim.paid) : '',
    lossDate: claim ? fmtDate(claim.lossDate) : '',
    lossDateSw: claim ? fmtDate(claim.lossDate, { lang: 'sw' }) : '',
    instalment: plan ? kes(plan.amount) : '',
    lender: plan ? (plan.by === 'Insurer' ? ins?.name || 'the insurer' : plan.by) : '',
    planDue: plan ? fmtDate(plan.nextDue) : '',
    planDueSw: plan ? fmtDate(plan.nextDue, { lang: 'sw' }) : '',
    maturity: policy?.d?.maturity ? fmtDate(policy.d.maturity, { year: true }) : '',
    maturitySw: policy?.d?.maturity ? fmtDate(policy.d.maturity, { year: true, lang: 'sw' }) : '',
    sumAssured: policy?.sumInsured ? kes(policy.sumInsured) : '',
  };
}

const T = {
  renewal: {
    en: (c) => `Hi ${c.first}, it's ${c.agentFirst} from ${c.agency}. Your ${c.insurer} ${c.desc}${c.company ? ` for ${c.company}` : ''} expires on ${c.date}. The renewal premium is ${c.amount}. Reply YES and I'll take care of it, or CALL and I'll ring you.`,
    sw: (c) => `Habari ${c.first}, ni ${c.agentFirst} wa ${c.agency}. Bima yako ya ${c.descSw} na ${c.insurer}${c.company ? ` ya ${c.company}` : ''} inaisha tarehe ${c.dateSw}. Ada ya kuihuisha ni ${c.amount}. Jibu NDIYO nikushughulikie, au PIGA nikupigie.`,
    subject: (c) => `Your ${c.insurer} ${c.className} cover expires on ${c.date}`,
  },
  followup: {
    en: (c) => `Hi ${c.first}, just checking you saw my note about your ${c.insurer} ${c.desc}. It expires ${c.rel} (${c.date}). Shall I go ahead and renew it?`,
    sw: (c) => `Habari ${c.first}, nakukumbusha tu kuhusu bima yako ya ${c.descSw} na ${c.insurer}. Inaisha ${c.relSw} (${c.dateSw}). Niendelee kuihuisha?`,
    subject: (c) => `Reminder: your ${c.className} cover expires ${c.rel}`,
  },
  quoteNudge: {
    en: (c) => `Hi ${c.first}, did you get a chance to look at the renewal quote for your ${c.desc}? It's ${c.amount} with ${c.insurer}. Your cover ends on ${c.date}, so I'd love to lock it in this week.`,
    sw: (c) => `Habari ${c.first}, umepata nafasi ya kuangalia bei ya kuhuisha bima yako ya ${c.descSw}? Ni ${c.amount} na ${c.insurer}. Bima inaisha tarehe ${c.dateSw}, kwa hivyo tungependa kukamilisha wiki hii.`,
    subject: (c) => `Your renewal quote: ${c.amount}`,
  },
  payment: {
    en: (c) => `Thank you, ${c.first}! To complete the renewal, please pay ${c.amount}: ${c.payInfo} (${c.policyNo}). Send me the confirmation message once it's done and I'll process the rest.`,
    sw: (c) => `Asante ${c.first}! Ili kukamilisha, tafadhali lipa ${c.amount}: ${c.payInfoSw} (${c.policyNo}). Nitumie ujumbe wa uthibitisho ukimaliza nami nitamalizia.`,
    subject: (c) => `Payment details for your renewal (${c.policyNo})`,
  },
  lapsed: {
    en: (c) => `Hi ${c.first}, your ${c.insurer} ${c.desc} expired on ${c.date}, so you may not be covered right now. Reply YES and I'll get it reinstated today.`,
    sw: (c) => `Habari ${c.first}, bima yako ya ${c.descSw} na ${c.insurer} iliisha tarehe ${c.dateSw}, kwa hivyo huenda hauna bima sasa hivi. Jibu NDIYO nikurudishie leo.`,
    subject: (c) => `Your ${c.className} cover has expired`,
  },
  valuation: {
    en: (c) => `Hi ${c.first}, before we renew the comprehensive cover for ${c.reg}, ${c.insurer} needs a fresh valuation (the last one was ${c.when}). Which day this week works for you? I'll book the valuer.`,
    sw: (c) => `Habari ${c.first}, kabla ya kuhuisha bima kamili ya gari ${c.reg}, ${c.insurer} wanahitaji tathmini mpya ya gari (ya mwisho ilikuwa ${c.whenSw}). Ni siku gani wiki hii itakufaa? Nitapanga mthamini.`,
    subject: (c) => `Valuation needed for ${c.reg}`,
  },
  lifeOverdue: {
    en: (c) => `Hi ${c.first}, a gentle reminder: your ${c.plan.toLowerCase()} premium of ${c.amount} was due on ${c.date}. Please pay by ${c.graceEnd} to keep the policy active.`,
    sw: (c) => `Habari ${c.first}, nakukumbusha kwa upole: malipo ya ${c.plan.toLowerCase()} ya ${c.amount} yalikuwa yanatakiwa tarehe ${c.dateSw}. Tafadhali lipa kabla ya ${c.graceEndSw} ili sera yako iendelee.`,
    subject: (c) => `Your ${c.plan.toLowerCase()} premium is overdue`,
  },
  lifeRevival: {
    en: (c) => `Hi ${c.first}, your ${c.plan.toLowerCase()} lapsed after the grace period. The good news: it can usually be revived. Can we talk today about the arrears and the revival form?`,
    sw: (c) => `Habari ${c.first}, sera yako ya ${c.plan.toLowerCase()} imesimama baada ya muda wa ziada kuisha. Habari njema ni kwamba mara nyingi inaweza kurejeshwa. Tunaweza kuongea leo kuhusu malimbikizo na fomu ya kuirejesha?`,
    subject: (c) => `Let's revive your ${c.plan.toLowerCase()}`,
  },
  lifeSoon: {
    en: (c) => `Hi ${c.first}, your ${c.plan.toLowerCase()} premium of ${c.amount} is due on ${c.date}. Thank you for keeping your cover going!`,
    sw: (c) => `Habari ${c.first}, malipo ya ${c.plan.toLowerCase()} ya ${c.amount} yanatakiwa tarehe ${c.dateSw}. Asante kwa kuendeleza bima yako!`,
    subject: (c) => `Premium due on ${c.date}`,
  },
  payroll: {
    en: (c) => `Hi ${c.first}, ${c.company || 'your'} WIBA cover with ${c.insurer} renews on ${c.date}. Please send this year's estimated payroll and staff numbers so I can get the renewal premium.`,
    sw: (c) => `Habari ${c.first}, bima ya WIBA ya ${c.company || 'kampuni yako'} na ${c.insurer} inahuishwa tarehe ${c.dateSw}. Tafadhali tuma makadirio ya mishahara ya mwaka huu na idadi ya wafanyakazi ili nipate ada ya kuihuisha.`,
    subject: (c) => `WIBA renewal: payroll declaration needed`,
  },
  docs: {
    en: (c) => `Hi ${c.first}, to renew your ${c.insurer} ${c.desc} I need a copy of your ${c.missing}. You can send a clear photo here.`,
    sw: (c) => `Habari ${c.first}, ili kuhuisha bima yako ya ${c.descSw} na ${c.insurer}, nahitaji nakala ya ${c.missing}. Unaweza kutuma picha iliyo wazi hapa.`,
    subject: (c) => `Documents needed for your renewal`,
  },
  certificate: {
    en: (c) => `Hi ${c.first}, your ${c.insurer} motor cover for ${c.reg} is renewed. Your digital certificate number is ${c.certNo || '(certificate number)'}. You can check it any time by dialling *352#.`,
    sw: (c) => `Habari ${c.first}, bima ya gari ${c.reg} na ${c.insurer} imehuishwa. Nambari ya cheti chako cha kidijitali ni ${c.certNo || '(nambari ya cheti)'}. Unaweza kukihakiki wakati wowote kwa kupiga *352#.`,
    subject: (c) => `Your certificate for ${c.reg}`,
  },
  birthday: {
    en: (c) => `Happy birthday, ${c.first}! 🎉 Wishing you a wonderful year ahead.`,
    sw: (c) => `Heri ya siku ya kuzaliwa, ${c.first}! 🎉 Nakutakia mwaka mwema.`,
    subject: () => 'Happy birthday!',
  },
  quote: {
    en: (c) => `Hi ${c.first}, here's your motor quote${c.quote?.vehicle ? ` for ${c.quote.vehicle}` : ''} from ${c.quote?.insurer}:\n${c.quote?.lines}\nTotal: ${c.quote?.total}\nReply YES to go ahead.`,
    sw: (c) => `Habari ${c.first}, hii ni bei ya bima ya gari${c.quote?.vehicle ? ` ${c.quote.vehicle}` : ''} kutoka ${c.quote?.insurer}:\n${c.quote?.lines}\nJumla: ${c.quote?.total}\nJibu NDIYO tuendelee.`,
    subject: (c) => `Your motor insurance quote: ${c.quote?.total}`,
  },
  offerMedical: {
    en: (c) => `Hi ${c.first}, it's ${c.agentFirst} from ${c.agency}. Your car is covered, but is your family's medical? I can compare a few insurers for you this week, with no obligation.`,
    sw: (c) => `Habari ${c.first}, ni ${c.agentFirst} wa ${c.agency}. Gari lako lina bima, je, familia yako ina bima ya matibabu? Naweza kukulinganishia kampuni kadhaa wiki hii, bila lazima.`,
    subject: () => "Is your family's medical covered?",
  },
  offerLife: {
    en: (c) => `Hi ${c.first}, your family's medical cover is in place. Have you thought about a life or education plan for the children? I can show you two or three good options.`,
    sw: (c) => `Habari ${c.first}, bima ya matibabu ya familia yako iko sawa. Umefikiria mpango wa bima ya maisha au wa elimu kwa watoto? Naweza kukuonyesha chaguo mbili au tatu nzuri.`,
    subject: () => 'A plan for the children',
  },
  offerWiba: {
    en: (c) => `Hi ${c.first}, WIBA cover for ${c.company || 'your staff'} is required by law, and it protects you if anyone is hurt at work. Shall I get you a quote this week?`,
    sw: (c) => `Habari ${c.first}, bima ya WIBA kwa wafanyakazi wa ${c.company || 'kampuni yako'} ni ya lazima kisheria, na inakulinda mtu akiumia kazini. Nikuletee bei wiki hii?`,
    subject: () => 'WIBA cover for your staff',
  },
  claimDocs: {
    en: (c) => `Hi ${c.first}, to move your ${c.claimKind} claim forward with ${c.insurer} I still need: ${c.missing}. A clear photo of each is fine. The sooner they're in, the sooner the insurer pays.`,
    sw: (c) => `Habari ${c.first}, ili dai lako la ${c.claimKind} na ${c.insurer} lisonge, bado nahitaji: ${c.missing}. Picha iliyo wazi ya kila moja inatosha. Zikifika mapema, malipo yanakuja mapema.`,
    subject: (c) => `Documents for your ${c.claimKind} claim`,
  },
  claimOffer: {
    en: (c) => `Hi ${c.first}, good news on your claim${c.claimNo ? ` (${c.claimNo})` : ''}: ${c.insurer} has made an offer${c.offer ? ` of ${c.offer}` : ''}. Can I call you for five minutes to go through it before you sign the discharge voucher?`,
    sw: (c) => `Habari ${c.first}, habari njema kuhusu dai lako${c.claimNo ? ` (${c.claimNo})` : ''}: ${c.insurer} wametoa ofa${c.offer ? ` ya ${c.offer}` : ''}. Naweza kukupigia kwa dakika tano tuipitie kabla hujasaini fomu ya malipo?`,
    subject: (c) => `${c.insurer} has made an offer on your claim`,
  },
  instalmentSoon: {
    en: (c) => `Hi ${c.first}, a reminder that your ${c.instalment} instalment to ${c.lender} for your ${c.desc} is due on ${c.planDue}. Keeping it on time keeps the cover running.`,
    sw: (c) => `Habari ${c.first}, nakukumbusha kuwa awamu yako ya ${c.instalment} kwa ${c.lender} ya bima ya ${c.descSw} inadaiwa tarehe ${c.planDueSw}. Kulipa kwa wakati kunaweka bima hai.`,
    subject: (c) => `Your instalment is due on ${c.planDue}`,
  },
  instalmentLate: {
    en: (c) => `Hi ${c.first}, your ${c.instalment} instalment to ${c.lender} was due on ${c.planDue} and hasn't shown up yet. If it stays unpaid the ${c.className} cover can be cancelled, so please send it today, or tell me if you need a few days and I'll talk to them.`,
    sw: (c) => `Habari ${c.first}, awamu yako ya ${c.instalment} kwa ${c.lender} ilikuwa ya tarehe ${c.planDueSw} na bado haijafika. Isipolipwa, bima inaweza kufutwa, kwa hivyo tafadhali tuma leo, au niambie kama unahitaji siku chache niongee nao.`,
    subject: () => 'Your instalment is overdue',
  },
  maturity: {
    en: (c) => `Hi ${c.first}, your ${c.insurer} ${c.plan.toLowerCase()} matures on ${c.maturity}${c.sumAssured ? ` and pays ${c.sumAssured}` : ''}. To have the money on the day I'll need your ID, KRA PIN, bank details and the original policy document. When can we meet?`,
    sw: (c) => `Habari ${c.first}, mpango wako wa ${c.plan.toLowerCase()} na ${c.insurer} unakomaa tarehe ${c.maturitySw}${c.sumAssured ? ` na utalipa ${c.sumAssured}` : ''}. Ili pesa zifike siku hiyo, nitahitaji kitambulisho, KRA PIN, maelezo ya benki na hati asili ya sera. Tukutane lini?`,
    subject: (c) => `Your ${c.plan.toLowerCase()} matures on ${c.maturity}`,
  },
  beneficiary: {
    en: (c) => `Hi ${c.first}, while updating your file I noticed nobody is named to receive your ${c.insurer} ${c.plan.toLowerCase()}. Naming someone saves your family a long court process. Who would you like it to go to?`,
    sw: (c) => `Habari ${c.first}, nikisasisha faili lako nimeona hakuna aliyeandikwa kupokea mpango wako wa ${c.plan.toLowerCase()} na ${c.insurer}. Kumtaja mtu kunaiokolea familia yako mchakato mrefu wa mahakama. Ungependa apokee nani?`,
    subject: () => 'Who should receive your policy?',
  },
  offerMarine: {
    en: (c) => `Hi ${c.first}, if ${c.company || 'you'} bring in goods from abroad: since this year every import has to be insured with a Kenyan insurer before it clears. I can arrange the cargo cover and the certificate in a day. Anything arriving soon?`,
    sw: (c) => `Habari ${c.first}, kama ${c.company || 'unaleta'} bidhaa kutoka nje: tangu mwaka huu kila mzigo unaoingizwa lazima uwe na bima ya kampuni ya Kenya kabla ya kutolewa bandarini. Naweza kupanga bima na cheti kwa siku moja. Kuna mzigo unaokuja hivi karibuni?`,
    subject: () => 'Cargo cover for your imports',
  },
  general: {
    en: (c) => `Hi ${c.first}, `,
    sw: (c) => `Habari ${c.first}, `,
    subject: () => 'A note from your insurance agent',
  },
};

export const KIND_LABEL = {
  renewal: 'Renewal reminder', followup: 'Follow-up', quoteNudge: 'Quote nudge', payment: 'Payment details', lapsed: 'Lapsed cover',
  valuation: 'Valuation request', lifeOverdue: 'Premium overdue', lifeRevival: 'Revival', lifeSoon: 'Premium due', payroll: 'Payroll request',
  docs: 'Documents request', certificate: 'Certificate', birthday: 'Birthday wishes', quote: 'Quote', general: 'Message',
  offerMedical: 'Medical offer', offerLife: 'Life offer', offerWiba: 'WIBA offer',
  claimDocs: 'Claim documents', claimOffer: 'Claim offer', instalmentSoon: 'Instalment due', instalmentLate: 'Instalment overdue', maturity: 'Maturity', beneficiary: 'Beneficiary', offerMarine: 'Cargo cover offer',
};

export function compose(kind, ctx, lang = 'en', channel = 'whatsapp') {
  const t = T[kind] || T.general;
  let body = t[lang === 'sw' ? 'sw' : 'en'](ctx);
  const noSign = kind === 'general';
  if (!noSign) {
    if (channel === 'email') body += lang === 'sw' ? `\n\nWako,\n${ctx.agent}\n${ctx.agency}\n${ctx.agentPhone}` : `\n\nKind regards,\n${ctx.agent}\n${ctx.agency}\n${ctx.agentPhone}`;
    else if (kind !== 'renewal') body += `\n— ${ctx.agentFirst}, ${ctx.agency}`;
  }
  if (channel === 'sms') body = body.replace(/\s?🎉/g, '').replace(/\s?👋/g, '');
  return { subject: t.subject(ctx), body };
}
