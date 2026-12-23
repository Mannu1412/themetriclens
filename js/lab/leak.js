/* Find the leak: tap the part of a real app screen that costs the user or the company.
   Rounds are screens from the teardowns (shots/leak/). r = the right areas, in percent of the picture: x, y, width, height.
   Two sets of five, so a second go is all new. Nothing is saved or sent, apart from a count of plays. */
(() => {
  const box = document.querySelector('[data-leak]'); if (!box) return;
  const $ = s => box.querySelector(s);
  const track = (n, p) => { try { if (window.tmlEvent) window.tmlEvent(n, p); } catch (e) {} };
  const R = [
    { i: 'onion', a: 'Blinkit', u: '/blinkit/', q: 'I searched for onion. Tap what shouldn\'t come first.', d: 'Blinkit search results for onion. A wheat pasta ad is the first tile, before two onion tiles.', r: [[3, 35, 31, 57]],
      t: 'A pasta ad, in the first slot', w: 'I typed "onion" and the first tile is whole wheat penne, because a brand paid for it. The onions I\'ve bought before come second.' },
    { i: 'bill', a: 'Zomato', u: '/zomato-fees/', q: 'A ₹125 burger became ₹187.79. Tap the charge that did the most damage.', d: 'Zomato bill: item ₹125, packaging ₹37, delivery ₹0, platform fee ₹14.99, GST ₹10.80, to pay ₹187.79.', r: [[3, 17.5, 94, 7.5]],
      t: 'Packaging: ₹37 on one burger', w: 'Everyone argues about the platform fee. Packaging is more than twice as big here, and the same McDonald\'s charged ₹15 for it on Swiggy.' },
    { i: 'cash', a: 'CRED', u: '/cred/', q: 'I came to pay a bill. Tap what CRED would rather I did.', d: 'CRED bill sheet for ₹1,312, with two buttons of the same size: Get extra cash, and Pay instantly.', r: [[9, 76, 41, 12]],
      t: '"Get extra cash", next to Pay', w: 'A new loan is as big as the payment, in the same row. It\'s offered to everyone, also to someone paying the full ₹1,312 who doesn\'t need cash.' },
    { i: 'nudge', a: 'Zerodha Kite', u: '/kite/', q: 'This warning gives an instruction you can\'t follow. Tap where it breaks.', d: 'Kite warning about a stock with zero earnings. The text says click Proceed to continue buying. The only button is Close.', r: [[11, 91.5, 79, 8], [16, 22, 62, 8]],
      t: 'It says "Click Proceed". There\'s only Close', w: 'The warning itself is good. But the one screen built for trust points at a button that isn\'t there.' },
    { i: 'rent', a: 'ChatGPT', u: '/chatgpt/', q: 'I asked for a flat on rent at ₹25,000 a month. Tap what went wrong.', d: 'End of a ChatGPT answer, with an Agoda ad showing three stays at ₹4,886.90, ₹2,115 and ₹3,150.', r: [[4, 21, 93, 46]],
      t: 'Hotel nights, for someone renting a flat', w: '₹2,115 is for one night. Thirty of them cost ₹63,450. The ad matched "2BHK" and missed "rent".' },
    { i: 'cartbar', a: 'Instamart', u: '/instamart/', q: 'One thing here was never meant for customers. Tap it.', d: 'Instamart noodles listing. A blue bar at the bottom says: Get extra ₹70 off by adding Bucket_0-199 worth ₹635 more.', r: [[7, 84.5, 87, 11]],
      t: '"Bucket_0-199"', w: 'That\'s an internal name for a group of products. Nobody filled in the real one, and it sits in the bar shown on every screen.' },
    { i: 'member', a: 'Instamart', u: '/instamart/', q: 'I pay for Swiggy One, which promises free delivery. Tap the line that breaks the promise.', d: 'Instamart bill for ₹89 of items: handling ₹13.59, small cart fee ₹23.60, One delivery partner fee ₹35.70, to pay ₹162.', r: [[6, 45, 88, 12]],
      t: '₹35.70 for delivery, with the One logo on it', w: 'Free delivery starts at ₹199. The small, frequent orders that build the habit pay full price.' },
    { i: 'paid', a: 'PhonePe', u: '/phonepe/', q: 'The payment went through. Tap what got the best spot on the screen.', d: 'PhonePe payment success screen for ₹500, with a large Prime Video ad below the receipt buttons.', r: [[6, 47, 88, 46]],
      t: 'A full-width Prime Video ad', w: 'It\'s the one screen every payment ends on, and it\'s sold to Amazon. PhonePe\'s own money is in loans.' },
    { i: 'swap', a: 'Zepto', u: '/zepto/', q: 'Zepto loses money because baskets are small. Tap what makes this one smaller.', d: 'Zepto cart with a Club offer, bread at ₹75, and a Swap and save box suggesting ₹88 paneer in place of ₹100 paneer.', r: [[5, 39.5, 91, 34]],
      t: '"Swap & save"', w: 'The cart talks me out of ₹100 paneer and into ₹88 paneer. Nice for me, and the wrong way for a company that needs a bigger basket.' },
    { i: 'silence', a: 'LinkedIn', u: '/linkedin/', q: 'Five months after applying, one line should have an answer by now. Tap it.', d: 'LinkedIn job page: no response insights available yet, no longer accepting applications, application submitted 5 months ago.', r: [[4, 8, 92, 7.5], [4, 44.5, 65, 8]],
      t: '"No response insights available yet"', w: 'LinkedIn has a place for "does this hirer reply?" and it\'s empty. The status below hasn\'t moved since the day it was sent.' }
  ];
  let set = 0, at = 0, tries = 0, got = [], cur = null;
  const src = {}; try { Object.assign(src, JSON.parse(box.dataset.src)); } catch (e) {}
  const pic = i => src[i] || '/shots/leak/' + i + '.webp';
  const dots = () => `<ol class="lk-dots" aria-label="Screen ${at + 1} of 5">${[0, 1, 2, 3, 4].map(k => `<li class="${k < got.length ? (got[k] ? 'y' : 'n') : k === at ? 'now' : ''}"></li>`).join('')}</ol>`;
  function round(focus) {
    const x = R[set * 5 + at]; cur = { x: 50, y: 50 }; tries = 0;
    box.innerHTML = `<div class="lk"><div class="lk-ph" tabindex="0" role="application" aria-label="App screen. Move the marker with the arrow keys and press Enter to pick a spot." aria-describedby="lk-d"><img src="${pic(x.i)}" alt="" width="460" height="765"></div>
      <div class="lk-t">${dots()}<div class="lk-q"><p class="lk-app">${x.a}</p><h2 tabindex="-1">${x.q}</h2></div><div class="lk-m" aria-live="polite"><p>You get two tries.</p></div><p class="vh" id="lk-d">${x.d}</p><div class="lk-a"><button type="button" class="btn btn-ghost" data-show>Show me</button></div></div></div>`;
    if (focus) $('h2').focus({ preventScroll: true });
    if (at < 4) new Image().src = pic(R[set * 5 + at + 1].i);
  }
  const mark = (c, st) => { const e = document.createElement('i'); e.className = c; e.style.cssText = st; $('.lk-ph').append(e); return e; };
  function pick(px, py) {
    const x = R[set * 5 + at], ph = $('.lk-ph'); if (ph.classList.contains('end')) return;
    const hit = x.r.some(([a, b, w, h]) => px >= a - 2 && px <= a + w + 2 && py >= b - 1.2 && py <= b + h + 1.2);
    $('.lk-c')?.remove(); tries++;
    if (!hit) { mark('lk-x', `left:${px}%;top:${py}%`); if (tries < 2) { $('.lk-m').innerHTML = '<p class="lk-v">Not that one. One more try.</p>'; return; } }
    done(hit);
  }
  function done(ok) {
    const x = R[set * 5 + at], ph = $('.lk-ph'); if (ph.classList.contains('end')) return;
    ph.classList.add('end'); $('.lk-c')?.remove(); const r = x.r[0]; mark('lk-r', `left:${r[0]}%;top:${r[1]}%;width:${r[2]}%;height:${r[3]}%`);
    got.push(ok ? 1 : 0); $('.lk-dots').outerHTML = dots();
    $('.lk-m').innerHTML = `<p class="lk-v">${ok ? 'You found it. ' : 'It was here. '}${x.t}</p><p>${x.w}</p>`;
    $('.lk-a').innerHTML = `<button type="button" class="btn btn-ink" data-next>${at < 4 ? 'Next screen' : 'See your score'}</button><a class="btn btn-ghost" href="${x.u}" target="_blank" rel="noopener">Read the teardown</a>`;
    $('[data-next]').focus({ preventScroll: true });
    if (matchMedia('(max-width:700px)').matches) { const b = $('.lk-a').getBoundingClientRect(); if (b.bottom > innerHeight) scrollBy({ top: b.bottom - innerHeight + 18, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  }
  function end() {
    const n = got.reduce((a, b) => a + b, 0), url = 'https://themetriclens.com/find-the-leak/', t = `I found ${n} of 5 leaks in real app screens ${got.map(g => g ? '🟩' : '🟥').join('')}\nCan you beat me?`;
    track('leak_game_done', { score: n, set: set + 1 });
    box.innerHTML = `<div class="lk-end"><p class="lk-app">Your score</p><p class="lk-s">${n}/5</p><h2 tabindex="-1">${['A tough set. The teardowns show how to look.', 'You got one. The teardowns show how to look.', 'You\'ve got the start of an eye for this.', 'Good eye. You look at screens like a PM.', 'Sharp. You missed only one.', 'All five. You look at screens like a PM.'][n]}</h2>
      <p>Every screen here comes from a teardown, with the number behind it and the fix I'd ship.</p>
      <div class="shr-b"><a href="https://wa.me/?text=${encodeURIComponent(t + ' ' + url)}" target="_blank" rel="noopener" data-sh="whatsapp">Challenge a friend on WhatsApp</a><button type="button" data-copy="${(t + ' ' + url).replace(/"/g, '&quot;')}" data-m="copy_score"><span>Copy my score</span></button></div>
      <div class="lk-a">${set === 0 ? '<button type="button" class="btn btn-ink" data-more>Play five new screens</button>' : '<button type="button" class="btn btn-ink" data-again>Start again</button>'}<a class="btn btn-ghost" href="/teardowns/">Read the teardowns</a></div></div>`;
    $('h2').focus({ preventScroll: true }); top();
  }
  const top = () => { const y = box.getBoundingClientRect().top + scrollY - 90; if (scrollY > y || matchMedia('(max-width:700px)').matches) scrollTo(0, Math.max(0, y)); };
  box.addEventListener('click', e => {
    const ph = e.target.closest('.lk-ph');
    if (ph) { const b = ph.getBoundingClientRect(); return pick((e.clientX - b.left) / b.width * 100, (e.clientY - b.top) / b.height * 100); }
    if (e.target.closest('[data-show]')) return done(false);
    if (e.target.closest('[data-next]')) { if (at < 4) { at++; round(true); top(); } else end(); return; }
    if (e.target.closest('[data-more],[data-again]')) { set = set ? 0 : 1; at = 0; got = []; round(true); top(); track('leak_game_start', { set: set + 1 }); }
  });
  box.addEventListener('keydown', e => {
    if (!e.target.classList.contains('lk-ph') || e.target.classList.contains('end')) return;
    const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key];
    if (d) { e.preventDefault(); cur.x = Math.max(2, Math.min(98, cur.x + d[0])); cur.y = Math.max(2, Math.min(98, cur.y + d[1])); const c = $('.lk-c') || mark('lk-c', ''); c.style.left = cur.x + '%'; c.style.top = cur.y + '%'; }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if ($('.lk-c')) pick(cur.x, cur.y); }
  });
  round(false);
})();
