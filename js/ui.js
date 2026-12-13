// Little Leaps — DOM user interface
'use strict';

const ICONS = {
  deli: '🥡', tank: '🪟', tall: '🏠', deluxe: '🏛️', towel: '🧻', coco: '🥥',
  mister: '💧', led: '💡', heat: '🔥', panel: '🪵', springtails: '🐜', crickets: '🦗', mealworms: '🪱', fruitflies: '🪰',
};
const thumbCache = {};
function thumb(id) {
  if (thumbCache[id]) return thumbCache[id];
  const def = ITEMS[id];
  if (def.kind !== 'decor') return null;
  const c = document.createElement('canvas'); c.width = 120; c.height = 120;
  const g = c.getContext('2d');
  const s = Math.min(100 / def.h, 100 / def.w, 0.9);
  drawDecor(g, id, 60, 60 + (def.h * s) / 2, s, 0, 11);
  return (thumbCache[id] = c.toDataURL());
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(text, kind) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + (kind || '');
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => el.classList.add('out'), kind === 'big' ? 4200 : 3000);
  setTimeout(() => el.remove(), kind === 'big' ? 4800 : 3600);
  while (box.children.length > 4) box.firstChild.remove();
}

const UI = {
  tab: 'shop', shopTab: 'enclosure', _dirty: true, reportOpen: {},
  dirty() { this._dirty = true; },
  setTab(t) { this.tab = t; this._dirty = true; this.renderTabs(); this.renderBody(); },

  init() {
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => this.setTab(b.dataset.tab));
    document.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { S.speed = +b.dataset.speed; this.renderTop(); });
    document.getElementById('btn-mist').onclick = actMist;
    document.getElementById('btn-fruitfly').onclick = () => actFeed('fruitfly');
    document.getElementById('btn-cricket').onclick = () => actFeed('cricket');
    document.getElementById('btn-mealworm').onclick = () => actFeed('mealworm');
    document.getElementById('btn-clean').onclick = actClean;
    document.getElementById('btn-movein').onclick = () => this.confirmMoveIn();
    document.getElementById('btn-menu').onclick = () => this.showMenu();
    document.getElementById('btn-zoom').onclick = () => setZoom(!zoomOn);
    this.renderZoomBtn();
    if (S.phase === 'build') this.tab = 'shop';
    this._dirty = true; this.tick();
  },

  tick() {
    if (!S) return;
    this.renderTop(); this.renderStats();
    if (this._dirty) { this._dirty = false; this.renderTabs(); this.renderBody(); this.renderActions(); this.renderZoomBtn(); }
  },

  renderTop() {
    const s = S.spider;
    document.getElementById('spider-name').textContent = S.name;
    document.getElementById('spider-stage').textContent = S.phase === 'care' ? `${stageDef().name} · Regal Jumper` : 'Arriving soon';
    const h = hour(), hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 15) * 15;
    const ampm = hh < 12 ? 'AM' : 'PM', h12 = ((hh + 11) % 12) + 1;
    document.getElementById('clock').textContent = S.phase === 'care'
      ? `Day ${S.day} · ${h12}:${String(mm).padStart(2, '0')} ${ampm} ${isNight() ? '🌙' : '☀️'}` : 'Setting up';
    document.getElementById('money').textContent = S.money;
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === S.speed));
    document.getElementById('speed').style.visibility = S.phase === 'care' ? 'visible' : 'hidden';
  },

  renderStats() {
    const s = S.spider, e = S.env, care = S.phase === 'care';
    const set = (id, v, txt) => {
      const el = document.getElementById(id); if (!el) return;
      el.querySelector('i').style.width = clamp(v, 0, 100) + '%';
      el.classList.toggle('low', v < 25);
      el.querySelector('b').textContent = txt != null ? txt : Math.round(v);
    };
    set('st-health', care ? s.health : 0, care ? null : '–');
    set('st-sat', care ? s.sat : 0, care ? null : '–');
    set('st-full', care ? s.fullness : 0, care ? null : '–');
    set('st-hyd', care ? s.hydration : 0, care ? null : '–');
    set('st-hum', care ? e.humidity : 0, care ? Math.round(e.humidity) + '%' : '–');
    const hum = document.getElementById('st-hum');
    hum.classList.toggle('low', care && (e.humidity < 35 || e.humidity > 80));
    set('st-clean', care ? 100 - Math.max(e.dirt, e.mold) : 0, care ? null : '–');
    document.getElementById('mood').textContent = care ? moodText() : 'Your spiderling is waiting in a travel cup 🥡';
  },

  renderActions() {
    const care = S.phase === 'care';
    document.getElementById('care-actions').hidden = !care;
    document.getElementById('build-actions').hidden = care;
    if (care) {
      for (const k of ['fruitfly', 'cricket', 'mealworm']) {
        document.getElementById('cnt-' + k).textContent = S.feeders[k] || 0;
        document.getElementById('btn-' + k).classList.toggle('dim', !preyOK(k));
      }
      document.getElementById('btn-mist').classList.toggle('dim', !has('mister'));
    } else {
      const ready = S.enclosure && S.substrate;
      const btn = document.getElementById('btn-movein');
      btn.disabled = !ready;
      btn.textContent = ready ? `Move ${S.name} in! 🕷️` : 'Needs an enclosure + substrate';
    }
  },

  renderZoomBtn() {
    const b = document.getElementById('btn-zoom'); if (!b) return;
    b.hidden = !(S && S.enclosure);
    b.textContent = zoomOn ? '🔍 Full view' : '🔍 Zoom in';
    b.setAttribute('aria-pressed', zoomOn ? 'true' : 'false');
  },

  renderTabs() {
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === this.tab));
  },

  renderBody() {
    const el = document.getElementById('tab-body');
    const fn = { shop: this.shopHTML, items: this.itemsHTML, habitat: this.habitatHTML, guide: this.guideHTML, journal: this.journalHTML, farm: this.farmHTML }[this.tab];
    el.innerHTML = fn.call(this);
    el.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => buy(b.dataset.buy));
    el.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => sell(b.dataset.sell));
    el.querySelectorAll('[data-use-enc]').forEach(b => b.onclick = () => useEnclosure(b.dataset.useEnc));
    el.querySelectorAll('[data-use-sub]').forEach(b => b.onclick = () => useSubstrate(b.dataset.useSub));
    el.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => toggleEquip(b.dataset.toggle));
    el.querySelectorAll('[data-shoptab]').forEach(b => b.onclick = () => { this.shopTab = b.dataset.shoptab; this.renderBody(); });
    el.querySelectorAll('[data-rday]').forEach(d => d.querySelector('summary').addEventListener('click', () => { this.reportOpen[d.dataset.rday] = !d.open; }));
    el.querySelectorAll('[data-drag]').forEach(c => c.addEventListener('pointerdown', ev => startStorageDrag(c.dataset.drag, ev)));
    el.querySelectorAll('[data-place]').forEach(b => b.onclick = ev => { ev.stopPropagation(); if (S.enclosure) { autoPlace(b.dataset.place); afterLayoutChange(); } });
    el.querySelectorAll('[data-place]').forEach(b => b.addEventListener('pointerdown', ev => ev.stopPropagation()));
  },

  shopHTML() {
    const tabs = SHOP_TABS.map(t => `<button class="chip ${t.id === this.shopTab ? 'on' : ''}" data-shoptab="${t.id}">${t.label}</button>`).join('');
    const kinds = SHOP_TABS.find(t => t.id === this.shopTab).kinds;
    const cards = Object.entries(ITEMS).filter(([, d]) => kinds.includes(d.kind)).map(([id, d]) => {
      const lock = !unlocked(id);
      const uniq = ['enclosure', 'substrate', 'equipment', 'upgrade'].includes(d.kind);
      const owned = S.owned[id] || 0;
      const img = thumb(id);
      let btn;
      if (lock) btn = `<span class="lock">🔒 ${esc(unlockText(id))}</span>`;
      else if (uniq && owned) btn = `<span class="owned">✓ Owned</span>`;
      else btn = `<button class="buy" data-buy="${id}" ${S.money < d.price ? 'disabled' : ''}>Buy · ${d.price}¢</button>`;
      return `<div class="card item ${lock ? 'locked' : ''}">
        <div class="thumb">${img ? `<img src="${img}" alt="">` : `<span>${ICONS[id] || '📦'}</span>`}</div>
        <div class="info"><h4>${esc(d.name)} ${!uniq && owned ? `<small>(own ${owned})</small>` : ''}</h4>
          <p>${esc(d.desc)}</p>
          <details><summary>Care tip</summary><p class="tip">${esc(d.tip)}</p></details>
          <div class="row">${btn}</div></div></div>`;
    }).join('');
    const hint = S.phase === 'build' ? `<p class="hint">You have <b>${S.money}¢</b>. Build a home based on best practices, and read the care tips!</p>` : '';
    return `<div class="chips">${tabs}</div>${hint}<div class="cards">${cards}</div>`;
  },

  itemsHTML() {
    const out = [];
    const owned = id => S.owned[id] > 0;
    const sect = (title, html) => html ? out.push(`<h3>${title}</h3>${html}`) : null;
    sect('Enclosures', Object.keys(ITEMS).filter(id => ITEMS[id].kind === 'enclosure' && owned(id)).map(id => `
      <div class="card line"><span>${ICONS[id]} ${esc(ITEMS[id].name)}</span>
      ${S.enclosure === id ? '<span class="owned">In use</span>' : `<button data-use-enc="${id}">Use</button><button class="ghost" data-sell="${id}">Sell ${sellValue(id)}¢</button>`}</div>`).join(''));
    sect('Substrate', Object.keys(ITEMS).filter(id => ITEMS[id].kind === 'substrate' && owned(id)).map(id => `
      <div class="card line"><span>${ICONS[id]} ${esc(ITEMS[id].name)}</span>
      ${S.substrate === id ? '<span class="owned">In use</span>' : `<button data-use-sub="${id}">Use</button><button class="ghost" data-sell="${id}">Sell ${sellValue(id)}¢</button>`}</div>`).join(''));
    const decor = Object.keys(ITEMS).filter(id => ITEMS[id].kind === 'decor' && owned(id));
    if (decor.length) {
      out.push(`<h3>Decor</h3><p class="hint">Drag a card into the enclosure to place it. Drag placed decor around, or drag it out of the enclosure to store it.</p><div class="decor-grid">` +
        decor.map(id => {
          const free = freeCount(id);
          return `<div class="card decor ${free ? '' : 'used'}" ${free ? `data-drag="${id}"` : ''}>
            <img src="${thumb(id)}" alt="" draggable="false"><span>${esc(ITEMS[id].name)}</span>
            <small>${placedCount(id)} placed · ${free} stored</small>
            <div class="row">${free ? `<button data-place="${id}">Place</button>` : ''}<button class="ghost" data-sell="${id}">Sell ${sellValue(id)}¢</button></div></div>`;
        }).join('') + '</div>');
    }
    sect('Gear', Object.keys(ITEMS).filter(id => ['equipment', 'upgrade'].includes(ITEMS[id].kind) && owned(id)).map(id => `
      <div class="card line"><span>${ICONS[id]} ${esc(ITEMS[id].name)}</span>
      ${id === 'mister' ? '<span class="owned">Ready</span>' : `<button data-toggle="${id}">${S.off[id] ? 'Install' : 'Remove'}</button>`}
      <button class="ghost" data-sell="${id}">Sell ${sellValue(id)}¢</button></div>`).join(''));
    out.push(`<h3>Feeder insects</h3><div class="card line"><span>🪰 Fruit flies: <b>${S.feeders.fruitfly || 0}</b></span><span>🦗 Crickets: <b>${S.feeders.cricket}</b></span><span>🪱 Mealworms: <b>${S.feeders.mealworm}</b></span></div>`);
    return out.join('') || '<p class="hint">Nothing here yet. Visit the shop!</p>';
  },

  habitatHTML() {
    const h = computeHabitat();
    const rows = h.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}"><span>${c.ok ? '✅' : (c.pts < 0 ? '⚠️' : '⭕')}</span>
      <div><b>${esc(c.label)}</b><small>${esc(c.tip)}</small></div><em>${c.pts > 0 ? '+' : ''}${c.pts}</em></li>`).join('');
    const need = [];
    if (S.phase === 'build') {
      if (!has('mister')) need.push('a spray bottle for water');
      if (!S.feeders.fruitfly) need.push('some fruit flies (spiderlings need tiny prey)');
    }
    return `<div class="score"><div class="ring" style="--p:${h.score}"><span>${h.score}</span></div>
      <div><h3>Habitat score</h3><p>Satisfaction slowly moves toward this score, adjusted by how well fed, hydrated and calm he is.</p></div></div>
      ${need.length ? `<p class="hint warn">Before moving in, you'll probably want ${need.join(' and ')}.</p>` : ''}
      <ul class="checks">${rows}</ul>`;
  },

  guideHTML() {
    return `<p class="hint">Real-world jumping spider care, the same rules the game uses.</p>` +
      CARE_GUIDE.map(([t, d]) => `<div class="card guide"><h4>${esc(t)}</h4><p>${esc(d)}</p></div>`).join('');
  },

  journalHTML() {
    if (!S.log.length) return '<p class="hint">Your care journal will fill up as you play.</p>';
    let first = true;
    return `<ul class="journal">${S.log.map(l => {
      if (l.kind === 'report' && l.report) {
        const r = l.report, saved = this.reportOpen[l.day], open = saved == null ? first : saved; first = false;
        return `<li class="report"><details data-rday="${l.day}" ${open ? 'open' : ''}><summary>📋 Day ${l.day} care report <span class="pay">+${r.pay}¢</span></summary>
          <p class="paynote">Earned ${r.pay} credits (${esc(r.breakdown)})</p>
          <div class="rstats">${r.stats.map(([k, v]) => `<span>${esc(k)} <b>${esc(v)}</b></span>`).join('')}</div>
          <h5>Today</h5><ul>${r.activity.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
          <h5>Suggestions</h5><ul>${r.tips.map(a => `<li>${esc(a)}</li>`).join('')}</ul></details></li>`;
      }
      return `<li class="${l.kind || ''}"><small>Day ${l.day}</small>${esc(l.text)}</li>`;
    }).join('')}</ul>`;
  },

  farmHTML() {
    return `<p class="hint">Raising feeder insects yourself saves credits and keeps a steady food supply.</p>` +
      FUTURE_FEATURES.map(f => `<div class="card farm locked"><div class="thumb"><span>${f.icon}</span></div>
      <div class="info"><h4>${esc(f.name)} 🔒</h4><p>${esc(f.desc)}</p><span class="lock">${esc(f.req)} · coming in a future update</span></div></div>`).join('');
  },

  confirmMoveIn() {
    const h = computeHabitat();
    const warn = [];
    if (!has('mister')) warn.push('no spray bottle (he drinks mist droplets)');
    if (!S.feeders.fruitfly) warn.push('no fruit flies (spiderlings need tiny prey)');
    if (h.score < 50) warn.push(`a low habitat score (${h.score})`);
    if (warn.length) {
      this.modal(`<h2>Move in now?</h2><p>Heads up: you have ${warn.join(', ')}.</p><p>You can keep shopping, or move him in and improve things as you earn credits.</p>
        <div class="row"><button class="ghost" id="m-cancel">Keep building</button><button id="m-ok">Move in</button></div>`);
      document.getElementById('m-cancel').onclick = () => this.closeModal();
      document.getElementById('m-ok').onclick = moveIn;
    } else moveIn();
  },

  showStart() {
    this.modal(`<div class="start"><canvas id="start-spider" width="260" height="190"></canvas>
      <h1>Little Leaps</h1>
      <p>A tiny <b>regal jumping spider</b> is coming to live with you! Build him a safe, comfy home, care for him every day, and earn credits to make his world even better.</p>
      <label>Name your spider<input id="name-in" maxlength="16" placeholder="e.g. Pip, Biscuit, Sir Hops" autocomplete="off"></label>
      <button id="start-btn">Start building →</button></div>`, true);
    drawPortrait(document.getElementById('start-spider'));
    const go = () => {
      const n = document.getElementById('name-in').value.trim() || 'Pip';
      S = newState(n); S.started = true;
      log(`${n} is on the way! Build an enclosure with your ${START_BUDGET} credit budget.`);
      this.closeModal(); this.tab = 'shop'; this.shopTab = 'enclosure'; this.dirty(); saveGame();
    };
    document.getElementById('start-btn').onclick = go;
    document.getElementById('name-in').onkeydown = e => { if (e.key === 'Enter') go(); };
    setTimeout(() => document.getElementById('name-in').focus(), 50);
  },

  showMenu() {
    this.modal(`<h2>Menu</h2><p>Your game saves automatically in this browser.</p>
      <div class="col"><button class="ghost" id="m-close">Back to game</button><button class="danger" id="m-reset">Start over (erase save)</button></div>`);
    document.getElementById('m-close').onclick = () => this.closeModal();
    document.getElementById('m-reset').onclick = () => {
      if (confirm('Erase your spider and start over?')) { localStorage.removeItem(SAVE_KEY); location.reload(); }
    };
  },

  modal(html, locked) {
    const m = document.getElementById('modal');
    m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false;
    m.onclick = locked ? null : (e => { if (e.target === m) this.closeModal(); });
  },
  closeModal() { document.getElementById('modal').hidden = true; },
};

function moodText() {
  const s = S.spider, sp = R.sp;
  if (s.molt === 'premolt') return `${S.name} is in premolt, resting in his hammock. Don't feed him.`;
  if (s.molt === 'molting') return `${S.name} is molting! Keep things calm and crickets out.`;
  if (s.molt === 'postmolt') return `Freshly molted! His fangs are still soft, so wait to feed.`;
  if (sp && sp.mode === 'eat') return `${S.name} is enjoying a meal 😋`;
  if (sp && (sp.mode === 'stalk' || sp.bug)) return `${S.name} is stalking his prey…`;
  if (sp && sp.mode === 'sleep') return `${S.name} is snoozing${S.hammock.built ? ' in his hammock' : ''} 💤`;
  if (s.health < 30) return `${S.name} looks unwell. Check food, water and mold.`;
  if (s.hydration < 25) return `${S.name} is thirsty. Mist the enclosure!`;
  if (s.fullness < 25) return `${S.name} is hungry and watching for prey.`;
  if (s.fullness > 90) return `${S.name}'s abdomen is plump. He's full!`;
  if (s.sat > 75) return `${S.name} is happily exploring ✨`;
  return `${S.name} is curious and looking around.`;
}
