/* Teardown extras: the calculators inside each teardown, the share row, and "copy with source" on /india-app-numbers/.
   tools/build_pages.py adds this file only to pages that use it.
   A calculator is a <div data-lab="zepto"> in the teardown and an entry in M below: sliders, presets, and calc(values). */
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const n0 = n => Math.round(Math.abs(n)).toLocaleString('en-IN');
  const rs = n => (Math.round(n) < 0 ? '−' : '') + '₹' + n0(n);
  const rs1 = n => { const a = Math.abs(n); return (n < 0 ? '−' : '') + '₹' + (a < 100 ? a.toFixed(a % 1 < .005 || a % 1 > .995 ? 0 : 2) : n0(a)); };
  const pc = n => (n < 10 || n % 1 === .5 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)) + '%';
  const track = (n, p) => { try { if (window.tmlEvent) window.tmlEvent(n, p); } catch (e) {} };
  const blink = c => ({ d: c >= 199 ? 12 : 35, h: 10, s: c >= 99 ? 0 : 25 });
  const insta = c => ({ d: c >= 199 ? 0 : 35.7, h: 13.59, s: c >= 99 ? 0 : 23.6 });
  const sum = o => o.d + o.h + o.s;

  /* bars: [label, value, 'good' | 'bad' | '', text] · gauge: [from, to, value, target, target label] */
  const M = {
    zepto: {
      q: 'Can you get one Zepto order to ₹0?',
      s: [['b', 'Basket', 300, 950, 1, 387, rs], ['o', 'Orders per store a day', 1000, 4000, 10, 2140, n0], ['a', 'Brand ads per order', 0, 60, .1, 25.9, rs]],
      p: [['Today', { b: 387, o: 2140, a: 25.9 }], ['Busier stores only', { b: 387, o: 4000, a: 25.9 }], ['All three levers', { b: 537, o: 3000, a: 35 }], ['Basket alone', { b: 893, o: 2140, a: 25.9 }]],
      calc: v => {
        const g = (v.b - 25.9) * (42.5 / 361.1), fx = 52.34 * 2140 / v.o, r = g + v.a - 61.24 - fx - 14.21;
        return { big: rs(r), lab: 'per order', ok: r >= -.5, bars: [['Goods and fees', g, 'good'], ['Brand ads', v.a, 'good'], ['Delivery and packing', -61.24, 'bad'], ['Store costs', -fx, 'bad'], ['Marketing and other', -14.21, 'bad']],
          line: Math.abs(r) < .5 ? 'Break-even. Look at how far you had to push.' : r > 0 ? 'You did it. Now look at how far you had to push.' : `Still losing ${rs(-r)} on every order.` };
      },
      n: 'My rough model, from the per-order numbers in the filing. Delivery and packing stay at ₹61 and marketing at ₹14, whatever you change.'
    },
    meesho: {
      q: 'UPI or the question: which gets Meesho closer to ₹0?',
      s: [['s', 'Cash orders handed over', 70, 95, .5, 76, v => pc(v)], ['c', 'Orders paid in cash', 30, 90, 1, 66, v => pc(v)], ['r', 'What a saved parcel is worth', 30, 80, 1, 45, rs]],
      p: [['About today', { s: 76, c: 66 }], ['Half of buyers pay online', { s: 76, c: 50 }], ['Ask the question, my guess', { s: 79, c: 66 }], ['Both', { s: 79, c: 50 }], ['Break-even', { s: 82.5, c: 66 }]],
      calc: v => {
        const ask = .8546 * v.c / 100 * (v.s - 76) / 100, upi = .8546 * (66 - v.c) / 100 * .056, t = -1.59 + (ask + upi) * v.r, back = .1459 - ask - upi;
        return { big: rs1(Math.abs(t) < .08 ? 0 : t), lab: 'per order', ok: t > -.08, bars: [['Marketplace loss today', -1.59, 'bad', rs1(-1.59)], ['From buyers switching to online', upi * v.r, upi < 0 ? 'bad' : 'good', rs1(upi * v.r)], ['From more cash orders handed over', ask * v.r, ask < 0 ? 'bad' : 'good', rs1(ask * v.r)]],
          line: `${n0(back * 1000)} of every 1,000 orders come back undelivered. ${Math.abs(t) < .08 ? 'That\'s break-even.' : t > 0 ? 'That\'s a profit, before any new ads or fees.' : `Still ${rs1(-t)} short on each order.`}` };
      },
      n: 'My rough model. It uses the Jul–Sep 2026 loss, the filing\'s Apr–Sep 2025 delivery rates, and about 66% cash, from a broker\'s figure for early 2026. A buyer who switches is 5.6 points more likely to take the parcel, as in the 2016 study. Everything else stays the same.'
    },
    blinkit: {
      q: 'What would your cart really cost?',
      s: [['c', 'Items in your cart', 20, 600, 1, 73, rs]],
      p: [['My ₹73 cart', { c: 73 }], ['Just past ₹99', { c: 99 }], ['₹190', { c: 190 }], ['Just past ₹199', { c: 199 }]],
      calc: v => {
        const c = v.c, f = sum(blink(c)), i = sum(insta(c)), more = 199 - c, extra = 221 - c - f;
        return { big: rs(f), lab: `of fees on Blinkit, ${pc(f / c * 100)} on top`, ok: c >= 199, bars: [['Blinkit, you pay', c + f, 'bad'], ['Instamart with One, you pay', c + i, '']],
          line: c >= 199 ? 'You\'re past the last line. From here the fees stay at ₹22, so every extra item makes them a smaller part of the bill.' : extra < 0 ? `Buy ₹${more} more and the whole bill drops by ${rs(-extra)}. That's how hard the ₹199 line pulls.` : `₹${more} more of shopping would add only ${rs(extra)} to the bill.` };
      },
      n: 'Uses the fee lines on my own bills, Noida, 20 December 2026. Your city, your account and the time of day can change them.'
    },
    instamart: {
      q: 'How much of the ₹37 gap can its own brands close?',
      s: [['n', 'Orders with a No!ce item', 0, 60, .5, 12.5, v => pc(v)], ['w', 'Orders with a Switch item', 0, 80, 1, 20, v => pc(v)], ['m', 'Extra margin on own brands', 0, 30, 1, 10, v => v + ' points']],
      p: [['Today, my guess', { n: 12.5, w: 20, m: 10 }], ['Twice as popular', { n: 25, w: 40, m: 10 }], ['Twice as popular, twice the margin', { n: 25, w: 40, m: 20 }]],
      calc: v => {
        const a = v.n / 100 * v.m, b = v.w / 100 * v.m, t = 5.7 + a + b;
        return { big: rs1(t), lab: 'of the ₹37 gap closed, per order', ok: t >= 37, gauge: [-7, 30, -7 + t, 30, 'Break-even: ₹30'], bars: [['Owning the stock', 5.7, 'good'], ['No!ce', a, 'good'], ['Switch', b, 'good']],
          line: t >= 37 ? 'That closes it. It takes own brands in most orders, at a margin few grocers get.' : `Still ${rs1(37 - t)} short. The rest has to come from busier stores.` };
      },
      n: 'My assumptions: ₹100 of own-brand items in each of those orders. The ₹5.70 is Swiggy\'s own 0.8-point estimate on a ₹708 order.'
    },
    phonepe: {
      q: 'What are you worth to PhonePe in a year?',
      s: [['p', 'UPI payments you make a month', 1, 200, 1, 30, n0], ['l', 'Loan you take through it', 0, 500000, 10000, 100000, rs]],
      p: [['Only payments', { l: 0 }], ['One ₹1 lakh loan', { l: 100000 }], ['200 payments a month', { p: 200, l: 0 }]],
      calc: v => {
        const a = v.p * 12 * .3, b = v.l * .06;
        return { big: rs(a + b), lab: 'of revenue a year', ok: b > 0, bars: [['Your payments', a, ''], ['Your loan', b, 'good']],
          line: b ? `The loan earns what ${n0(b / .3)} payments would. At your pace that's ${n0(Math.max(1, b / .3 / v.p / 12))} years of paying.` : `${n0(v.p * 12)} payments in a year, for ${rs(a)}. This is why the home screen leads with a loan.` };
      },
      n: 'My estimates from PhonePe\'s Apr–Sep 2026 numbers: about 30 paise a payment, and about 6% of each loan it sources.'
    },
    chatgpt: {
      q: 'How many people have to pay?',
      s: [['g', 'Go subscribers in every 100 users', 0, 40, 1, 5, n0], ['a', 'Ad revenue per free user a month', 0, 100, 1, 23, rs]],
      p: [['About today', { g: 5, a: 23 }], ['Double the ads', { g: 5, a: 46 }], ['Double the subscribers', { g: 10, a: 23 }], ['Break-even', { g: 11, a: 23 }]],
      calc: v => {
        const s = v.g * 399, a = (100 - v.g) * v.a, r = s + a - 6400;
        return { big: rs(r), lab: 'a month, from every 100 users', ok: r >= 0, bars: [['Subscriptions', s, 'good'], ['Ads', a, 'good'], ['Cost to serve', -6400, 'bad']],
          line: r >= 0 ? 'That covers the cost. Now see how much of it came from ads.' : 'Not there yet. One more subscriber moves this more than ₹3 more of ads from everyone else.' };
      },
      n: 'My maths, at about ₹64 a month to serve each user, and with no ads on Go, as in the fix below. About 5 in 100 users paid worldwide in 2025. Real payers ask more, so they cost more.'
    },
    cred: {
      q: 'What does paying only the minimum cost?',
      s: [['c', 'What you carry to next month', 1000, 200000, 1000, 50000, rs], ['m', 'Months you carry it', 1, 12, 1, 1, v => v + (v === 1 ? ' month' : ' months')]],
      p: [['₹50,000 for a month', { c: 50000, m: 1 }], ['₹50,000 for six', { c: 50000, m: 6 }], ['₹10,000 for a year', { c: 10000, m: 12 }]],
      calc: v => {
        const a = v.c * .035 * v.m, b = v.c * .16 / 12 * v.m;
        return { big: rs(a), lab: 'of card interest', ok: false, bars: [['On the card', a, 'bad'], ['As a personal loan', b, 'good']], line: `The loan saves ${rs(a - b)}. This is the one person on the bill sheet who's glad to see it.` };
      },
      n: 'Rough: a card at 3.5% a month against a loan at 16% a year, my assumption. The amount stays the same each month, and fees and GST are left out.'
    },
    kite: {
      q: 'What does buying with borrowed money cost?',
      s: [['b', 'Money you borrow', 10000, 1000000, 10000, 100000, rs], ['d', 'Days you hold it', 1, 365, 1, 30, n0]],
      p: [['₹1 lakh, 30 days', { b: 100000, d: 30 }], ['₹1 lakh, 6 months', { b: 100000, d: 180 }], ['₹5 lakh, 90 days', { b: 500000, d: 90 }]],
      calc: v => {
        const i = v.b * .14 * v.d / 365;
        return { big: rs(i), lab: 'of interest', ok: false, bars: [['Interest you pay', i, 'bad'], ['Brokerage on a delivery buy', 0, 'good']], line: `The part you bought with borrowed money has to rise ${pc(i / v.b * 100)} before it has made you anything.` };
      },
      n: 'At about 14% a year, my rough rate from Zerodha\'s totals. Check the real rate in Kite before you borrow.'
    },
    linkedin: {
      q: 'What are your odds?',
      s: [['a', 'Jobs you apply to', 1, 300, 1, 40, n0], ['n', 'Applicants for each job', 10, 1000, 10, 100, n0]],
      p: [['40 applications', { a: 40, n: 100 }], ['Twice as many', { a: 80, n: 100 }], ['40, to smaller jobs', { a: 40, n: 30 }]],
      calc: v => {
        const p = (1 - Math.pow(1 - 1 / v.n, v.a)) * 100, h = Math.ceil(Math.log(.5) / Math.log(1 - 1 / v.n));
        return { big: pc(p), lab: 'chance of at least one offer', ok: p >= 50, gauge: [0, 100, p, 50, 'An even chance'], line: `At ${n0(v.n)} applicants a job, an even chance takes ${n0(h)} applications. A less crowded job helps as much as sending more.` };
      },
      n: 'It treats every applicant as equally likely, and every job as real and still open. Being a good fit beats these odds. A closed job makes them zero.'
    },
    notion: {
      q: 'What does one AI task cost you?',
      s: [['t', 'AI tasks a month', 5, 500, 5, 200, n0], ['c', 'Credits per task', 5, 50, 5, 10, v => v + (v <= 5 ? ', simple' : v <= 10 ? ', medium' : v <= 25 ? ', complex' : ', top model')]],
      p: [['A task a day', { t: 30, c: 10 }], ['200 medium tasks', { t: 200, c: 10 }], ['200 complex tasks', { t: 200, c: 25 }]],
      calc: v => {
        const max = Math.floor(2000 / v.c), k = Math.min(v.t, max), used = v.t * v.c, over = used > 2000;
        return { big: rs1(1500 / k), lab: 'a task, on Business', ok: !over, bars: [['Extra you pay for AI', 1500, 'bad'], ['ChatGPT Go, whole plan', 399, 'good']],
          line: over ? `Your credits run out after ${n0(max)} tasks. The other ${n0(v.t - max)} don't happen this month.` : used === 2000 ? 'That uses up all 2,000 credits, with none to spare.' : `You'd use ${n0(used)} of 2,000 credits.` };
      },
      n: 'The ₹1,500 is Business minus Plus, for one person. Credits per task are Notion\'s own estimates. It treats Standard and Select credits as one pool.'
    },
    'zomato-fees': {
      q: 'What if you order more?',
      s: [['f', 'Food in your cart', 100, 1000, 5, 125, rs]],
      p: [['One ₹125 burger', { f: 125 }], ['Add a ₹60 side', { f: 185 }], ['Dinner for two, ₹500', { f: 500 }]],
      calc: v => {
        const z = 37 + 17.69 + (v.f + 37) * .05, s = 15 + 17.98 + (v.f + 15) * .05;
        return { big: pc(z / v.f * 100), lab: `on top of the food, on Zomato`, ok: z / v.f < .2, bars: [['Zomato, you pay', v.f + z, 'bad'], ['Swiggy, you pay', v.f + s, '']], line: `${rs(z)} of extras on Zomato and ${rs(s)} on Swiggy. The gap stays near ${rs(z - s)}, so it hurts most on a small order.` };
      },
      n: 'Uses my two bills: free delivery with a membership, ₹37 and ₹15 of packaging, 5% GST. It leaves out the ₹9 of FoodCash I used on Swiggy. Packaging often goes up with more items, and this keeps it the same.'
    },
    wrapped: {
      q: 'More people, or more shares each?',
      s: [['u', 'Engaged users on day one', 150, 400, 5, 225, v => v + 'M'], ['s', 'Shares per user', 2, 4, .1, 2.8, v => v.toFixed(1)]],
      p: [['2025', { u: 200, s: 2.5 }], ['2026', { u: 225, s: 2.8 }], ['A guess step that works', { u: 225, s: 3.2 }]],
      calc: v => {
        const t = v.u * v.s;
        return { big: Math.round(t) + 'M', lab: 'shares on day one', ok: t >= 630, bars: [['2025', 500, ''], ['Yours', t, 'good']], line: Math.abs(v.s - 2.8) < .01 ? 'Now drag one slider at a time. Which one gets you to 700M with a change you could really ship?' : `To get there at 2.8 shares each, Spotify would need ${Math.round(t / 2.8)}M engaged users.` };
      },
      n: 'My maths. 2.8 is rounded, so 2026 lands at 630M here and not the 635M Spotify reported. The 3.2 is a what-if, not a forecast.'
    }
  };

  $$('[data-lab]').forEach(box => {
    const id = box.dataset.lab, m = M[id]; if (!m) return;
    const v = {}; m.s.forEach(s => { v[s[0]] = s[5]; });
    box.className = 'lab';
    box.innerHTML = `<h3>${m.q}</h3>
      <div class="lab-out"><p class="lab-big"><b></b> <span></span></p><div class="lab-g" hidden><i></i><em></em></div><div class="lab-bars"></div></div>
      <div class="lab-in">${m.s.map(s => `<label><span>${s[1]}<b data-v="${s[0]}"></b></span><input type="range" data-k="${s[0]}" min="${s[2]}" max="${s[3]}" step="${s[4]}" value="${s[5]}"></label>`).join('')}</div>
      <div class="lab-pre" role="group" aria-label="Quick examples">${m.p.map((p, i) => `<button type="button" data-p="${i}">${p[0]}</button>`).join('')}</div>
      <p class="lab-line" role="status"></p><p class="lab-n">${m.n}</p>`;
    const line = $('.lab-line', box); let used = false, say;
    const draw = () => {
      const r = m.calc(v);
      $('.lab-big b', box).textContent = r.big; $('.lab-big span', box).textContent = r.lab; box.classList.toggle('ok', !!r.ok);
      m.s.forEach(s => { const i = $(`[data-k="${s[0]}"]`, box), t = s[6](v[s[0]]); i.value = v[s[0]]; i.style.setProperty('--f', (v[s[0]] - s[2]) / (s[3] - s[2]) * 100 + '%'); i.setAttribute('aria-valuetext', t); $(`[data-v="${s[0]}"]`, box).textContent = t; });
      const g = $('.lab-g', box); g.hidden = !r.gauge;
      if (r.gauge) { const [a, b, x, t, l] = r.gauge, at = y => Math.max(0, Math.min(100, (y - a) / (b - a) * 100)); g.firstChild.style.width = at(x) + '%'; const e = g.lastChild; e.hidden = t == null; e.textContent = l; e.className = t != null && at(t) > 60 ? 'r' : ''; if (t != null) e.style.left = at(t) + '%'; }
      const mx = Math.max(1, ...(r.bars || []).map(x => Math.abs(x[1])));
      $('.lab-bars', box).innerHTML = (r.bars || []).map(x => `<div class="${x[2]}"><span>${x[0]}</span><b>${id === 'wrapped' ? Math.round(x[1]) + 'M' : (x[1] > 0 && r.bars.some(y => y[1] < 0) ? '+' : '') + (id === 'instamart' || id === 'meesho' ? rs1 : rs)(x[1])}</b><i style="width:${Math.abs(x[1]) / mx * 100}%"></i></div>`).join('');
      /* the sentence is read out once the slider rests, not at every step */
      line.dataset.t = r.line; clearTimeout(say); if (!line.textContent) line.textContent = r.line; else say = setTimeout(() => { line.textContent = r.line; }, 140);
      $$('[data-p]', box).forEach(b => b.setAttribute('aria-pressed', String(Object.entries(m.p[+b.dataset.p][1]).every(([k, x]) => v[k] === x))));
    };
    const first = () => { if (!used) { used = true; track('try_calculator', { teardown: id }); } };
    box.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { v[k] = +e.target.value; first(); draw(); } });
    box.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { Object.assign(v, m.p[+b.dataset.p][1]); first(); draw(); } });
    draw();
  });

  async function copy(t, el, ok) {
    try { await navigator.clipboard.writeText(t); }
    catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
    const s = $('span', el) || el, o = el.dataset.o || (el.dataset.o = s.textContent); s.textContent = ok; clearTimeout(el._t); el._t = setTimeout(() => { s.textContent = o; }, 2000);
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-copy]');
    if (c) { copy(c.dataset.copy, c, 'Copied'); track('share', { method: c.dataset.m || 'copy', page: location.pathname }); return; }
    const s = e.target.closest('[data-sh]'); if (s) track('share', { method: s.dataset.sh, page: location.pathname });
    const n = e.target.closest('[data-shtop]');
    if (n) {
      const box = $('.shr'), go = () => box && box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      if (navigator.share && matchMedia('(pointer:coarse)').matches) navigator.share({ title: n.dataset.t, url: n.dataset.u }).then(() => track('share', { method: 'phone', page: location.pathname }), x => { if (x.name !== 'AbortError') go(); });
      else go();
    }
  });
})();
