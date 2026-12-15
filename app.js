/* Abonelik Takip — vanilla JS, veriler localStorage'da. */
(() => {
  'use strict';

  const STORAGE_KEY = 'abonelik.v1';
  const CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP'];
  const COLORS = ['#14532d', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#0d9488', '#475569', '#111827'];
  const CYCLES = {
    weekly:     { label: 'Haftalık', short: 'hafta', perMonth: 52 / 12, days: 7 },
    monthly:    { label: 'Aylık',    short: 'ay',    perMonth: 1,  months: 1 },
    quarterly:  { label: '3 aylık',  short: '3 ay',  perMonth: 1 / 3,  months: 3 },
    semiannual: { label: '6 aylık',  short: '6 ay',  perMonth: 1 / 6,  months: 6 },
    yearly:     { label: 'Yıllık',   short: 'yıl',   perMonth: 1 / 12, months: 12 },
  };
  const DEFAULT_CATEGORIES = ['Eğlence', 'Müzik', 'Yazılım', 'Bulut', 'Oyun', 'Spor', 'Haber', 'Eğitim', 'Faturalar', 'Diğer'];
  const SUGGESTIONS = [
    ['Netflix', 'Eğlence'], ['Spotify', 'Müzik'], ['YouTube Premium', 'Eğlence'], ['Disney+', 'Eğlence'],
    ['Amazon Prime', 'Eğlence'], ['Apple Music', 'Müzik'], ['iCloud+', 'Bulut'], ['Google One', 'Bulut'],
    ['ChatGPT Plus', 'Yazılım'], ['Claude Pro', 'Yazılım'], ['Microsoft 365', 'Yazılım'], ['Adobe Creative Cloud', 'Yazılım'],
    ['Xbox Game Pass', 'Oyun'], ['PlayStation Plus', 'Oyun'], ['Exxen', 'Eğlence'], ['BluTV', 'Eğlence'],
    ['Spor salonu', 'Spor'], ['İnternet', 'Faturalar'], ['Mobil hat', 'Faturalar'],
  ];
  const DOW = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------------- State ---------------- */
  const defaultState = () => ({
    subs: [],
    cards: [],
    settings: { currency: 'TRY', days: 7, theme: 'system', lastNotified: '', listView: 'cards' },
  });

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (raw && Array.isArray(raw.subs)) {
        return {
          subs: raw.subs.map(normalizeSub).filter(Boolean),
          cards: (Array.isArray(raw.cards) ? raw.cards : []).map(normalizeCard).filter(Boolean),
          settings: { ...defaultState().settings, ...raw.settings },
        };
      }
    } catch (err) {
      // Okunamayan veriyi kaybetme: üzerine yazılmadan önce yedekle
      console.error('Kayıtlı veri okunamadı, yedeklendi:', err);
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) localStorage.setItem(`${STORAGE_KEY}.backup-${Date.now()}`, raw);
      } catch (_) { /* depolama dolu olabilir */ }
    }
    return defaultState();
  }

  function normalizeSub(s) {
    if (!s || typeof s !== 'object' || !s.name) return null;
    const price = Number(s.price);
    return {
      id: String(s.id || uid()),
      name: String(s.name).slice(0, 60),
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      currency: CURRENCIES.includes(s.currency) ? s.currency : 'TRY',
      cycle: CYCLES[s.cycle] ? s.cycle : 'monthly',
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(s.startDate) ? s.startDate : toISO(today()),
      category: String(s.category || 'Diğer').slice(0, 30),
      payment: String(s.payment || '').slice(0, 40), // eski sürümden kalan serbest metin
      cardId: s.cardId ? String(s.cardId) : '',
      email: String(s.email || '').trim().slice(0, 120),
      trial: !!s.trial && /^\d{4}-\d{2}-\d{2}$/.test(s.trialEnd),
      trialEnd: /^\d{4}-\d{2}-\d{2}$/.test(s.trialEnd) ? s.trialEnd : '',
      color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : COLORS[0],
      notes: String(s.notes || '').slice(0, 300),
      active: s.active !== false,
      createdAt: s.createdAt || new Date().toISOString(),
    };
  }

  const CARD_BRANDS = ['Visa', 'Mastercard', 'Troy', 'American Express', 'Banka kartı', 'Diğer'];
  function normalizeCard(c) {
    if (!c || typeof c !== 'object' || !c.name) return null;
    const last4 = String(c.last4 || '').replace(/\D/g, '');
    return {
      id: String(c.id || uid()),
      name: String(c.name).slice(0, 40),
      last4: last4.length === 4 ? last4 : '',
      brand: CARD_BRANDS.includes(c.brand) ? c.brand : 'Diğer',
      bank: String(c.bank || '').slice(0, 40),
      expiry: /^(0[1-9]|1[0-2])\/\d{2}$/.test(c.expiry) ? c.expiry : '',
      color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : COLORS[1],
    };
  }

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  // Not: load() yukarıdaki tüm yardımcılar (CARD_BRANDS, uid…) tanımlandıktan SONRA çağrılmalı.
  const state = load();
  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  /* ---------------- Dates ---------------- */
  function today() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function toISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  const daysBetween = (a, b) => Math.round((b - a) / 86400000);

  /** anchor tarihine k periyot ekler; ay sonu taşmalarını (31 → 28/30) korur. */
  function addCycles(anchor, cycle, k) {
    const c = CYCLES[cycle];
    if (c.days) return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + c.days * k);
    const totalMonths = anchor.getMonth() + c.months * k;
    const y = anchor.getFullYear() + Math.floor(totalMonths / 12);
    const m = ((totalMonths % 12) + 12) % 12;
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(anchor.getDate(), last));
  }

  /** from tarihinde veya sonrasındaki ilk ödeme tarihi. */
  function nextDue(sub, from = today()) {
    const anchor = parseISO(sub.startDate);
    if (anchor >= from) return anchor;
    const c = CYCLES[sub.cycle];
    let k = c.days
      ? Math.floor(daysBetween(anchor, from) / c.days)
      : Math.floor(((from.getFullYear() - anchor.getFullYear()) * 12 + from.getMonth() - anchor.getMonth()) / c.months);
    k = Math.max(0, k - 1);
    let d = addCycles(anchor, sub.cycle, k);
    while (d < from) d = addCycles(anchor, sub.cycle, ++k);
    return d;
  }

  /** [start, end] aralığındaki tüm ödeme tarihleri. */
  function occurrences(sub, start, end) {
    const out = [];
    const anchor = parseISO(sub.startDate);
    let d = nextDue(sub, start);
    // nextDue'nun döndürdüğü tarihten k'yı yeniden bulmak yerine ileri yürü
    let guard = 0;
    while (d <= end && guard++ < 400) {
      out.push(d);
      d = nextDue(sub, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
    }
    return out.filter((x) => x >= anchor);
  }

  /* ---------------- Money ---------------- */
  const fmtCache = {};
  function money(amount, currency) {
    const f = fmtCache[currency] || (fmtCache[currency] = new Intl.NumberFormat('tr-TR', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    return f.format(amount);
  }
  const monthlyOf = (s) => s.price * CYCLES[s.cycle].perMonth;

  /** {TRY: 100, USD: 5} → "₺100,00 + $5,00"; varsayılan para birimi önce. */
  function moneyMulti(map) {
    const keys = Object.keys(map).filter((k) => map[k] > 0.004);
    if (!keys.length) return money(0, state.settings.currency);
    keys.sort((a, b) => (a === state.settings.currency ? -1 : b === state.settings.currency ? 1 : a.localeCompare(b)));
    return keys.map((k) => money(map[k], k)).join(' + ');
  }
  function sumBy(subs, fn) {
    const map = {};
    for (const s of subs) map[s.currency] = (map[s.currency] || 0) + fn(s);
    return map;
  }

  /* ---------------- Helpers ---------------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });
  const dateFmtLong = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const monthFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' });
  const monShort = new Intl.DateTimeFormat('tr-TR', { month: 'short' });

  function relDays(n) {
    if (n === 0) return 'Bugün';
    if (n === 1) return 'Yarın';
    return `${n} gün sonra`;
  }
  const cardById = (id) => state.cards.find((c) => c.id === id);
  const cardLabel = (c) => `${c.name}${c.last4 ? ` ••${c.last4}` : ''}`;
  /** Kartın son geçerli günü (AA/YY → ayın son günü). */
  const cardExpiryDate = (c) => {
    if (!c?.expiry) return null;
    const [mm, yy] = c.expiry.split('/').map(Number);
    return new Date(2000 + yy, mm, 0);
  };
  /** Devam eden deneme: {end, n: kalan gün}; deneme yok/bitmişse null. */
  function trialInfo(s, t = today()) {
    if (!s.trial || !s.trialEnd) return null;
    const end = parseISO(s.trialEnd);
    const n = daysBetween(t, end);
    return n >= 0 ? { end, n } : null;
  }
  const trialText = (n) => (n === 0 ? 'Deneme bugün bitiyor' : n === 1 ? 'Deneme yarın bitiyor' : `Denemenin bitmesine ${n} gün`);
  /** Aboneliğin ödeme yöntemi etiketi (kayıtlı kart veya eski serbest metin). */
  const payLabel = (s) => { const c = cardById(s.cardId); return c ? cardLabel(c) : s.payment; };
  /** Kart, bir sonraki ödemeden önce sona eriyor mu? */
  const cardExpiresBefore = (s, d) => { const e = cardExpiryDate(cardById(s.cardId)); return !!e && e < d; };

  const activeSubs = () => state.subs.filter((s) => s.active);
  const categories = () => [...new Set([...DEFAULT_CATEGORIES, ...state.subs.map((s) => s.category)])];
  const initial = (name) => esc((name.trim()[0] || '?').toLocaleUpperCase('tr-TR'));

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------------- Views ---------------- */
  const VIEWS = ['dashboard', 'list', 'calendar', 'cards', 'settings'];
  function currentView() {
    const v = location.hash.slice(1);
    return VIEWS.includes(v) ? v : 'dashboard';
  }
  function showView() {
    const v = currentView();
    for (const name of VIEWS) $(`#view-${name}`).hidden = name !== v;
    $$('.tab').forEach((t) => (t.dataset.view === v ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current')));
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    if (typeof dayDialog !== 'undefined' && dayDialog.open) renderDay();
    const v = currentView();
    if (v === 'dashboard') renderDashboard();
    if (v === 'list') renderList();
    if (v === 'calendar') renderCalendar();
    if (v === 'cards') renderCards();
    if (v === 'settings') renderSettings();
  }

  function emptyState(text) {
    return `<div class="empty"><p>${text}</p><button class="btn btn-primary" data-action="add">+ Abonelik ekle</button></div>`;
  }

  /* ---- Dashboard ---- */
  function renderDashboard() {
    const t = today();
    $('#today-label').textContent = dateFmtLong.format(t);
    const subs = activeSubs();
    const monthly = sumBy(subs, monthlyOf);
    const yearly = Object.fromEntries(Object.entries(monthly).map(([k, v]) => [k, v * 12]));
    const endOfMonth = new Date(t.getFullYear(), t.getMonth() + 1, 0);
    const remaining = sumBy(subs, (s) => occurrences(s, t, endOfMonth).length * s.price);

    $('#stats').innerHTML = [
      ['Aylık toplam', moneyMulti(monthly), 'hero'],
      ['Yıllık toplam', moneyMulti(yearly)],
      ['Bu ay kalan ödeme', moneyMulti(remaining)],
      ['Aktif abonelik', `${subs.length}<small>${state.subs.length - subs.length} durdurulmuş</small>`],
    ].map(([l, v, cls = '']) => `<div class="card stat ${cls}"><div class="stat-label">${l}</div><div class="stat-value">${v}</div></div>`).join('');

    // Deneme sürümleri
    const trials = subs.map((s) => ({ s, tr: trialInfo(s, t) })).filter((x) => x.tr).sort((a, b) => a.tr.end - b.tr.end);
    $('#trials-card').hidden = !trials.length;
    $('#trials').innerHTML = trials.map(({ s, tr }) => `<li data-edit="${esc(s.id)}">
        <div class="date-chip trial"><b>${tr.end.getDate()}</b><span>${monShort.format(tr.end)}</span></div>
        <div><div class="u-name">${esc(s.name)}</div><div class="u-meta">${trialText(tr.n)} · sonra ${money(s.price, s.currency)} / ${CYCLES[s.cycle].short}</div></div>
        <div><span class="pill trial">Deneme</span></div>
      </li>`).join('');

    // Yaklaşan (30 gün)
    const horizon = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 30);
    const upcoming = subs
      .map((s) => ({ s, d: nextDue(s, t) }))
      .filter((x) => x.d <= horizon)
      .sort((a, b) => a.d - b.d);
    $('#upcoming').innerHTML = !state.subs.length
      ? emptyState('Henüz abonelik eklemediniz.')
      : !upcoming.length
        ? '<li class="empty">Önümüzdeki 30 günde ödeme yok.</li>'
        : upcoming.slice(0, 8).map(({ s, d }) => {
          const n = daysBetween(t, d);
          return `<li data-edit="${esc(s.id)}">
            <div class="date-chip ${n <= state.settings.days ? 'soon' : ''}"><b>${d.getDate()}</b><span>${monShort.format(d)}</span></div>
            <div><div class="u-name">${esc(s.name)}</div><div class="u-meta">${relDays(n)} · ${esc(payLabel(s) || s.category)}${cardExpiresBefore(s, d) ? ' · <span class="pill danger">Kartın süresi dolmuş</span>' : ''}</div></div>
            <div class="u-price">${money(s.price, s.currency)}</div>
          </li>`;
        }).join('');

    // Kategoriler (varsayılan para biriminde)
    const cur = state.settings.currency;
    const inCur = subs.filter((s) => s.currency === cur);
    const byCat = {};
    for (const s of inCur) byCat[s.category] = (byCat[s.category] || 0) + monthlyOf(s);
    const rows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const max = rows.length ? rows[0][1] : 1;
    const other = subs.length - inCur.length;
    $('#categories').innerHTML = rows.length
      ? rows.map(([c, v]) => `<li><div class="bar-head"><span>${esc(c)}</span><span>${money(v, cur)}</span></div><div class="bar"><i style="width:${Math.max(3, (v / max) * 100)}%"></i></div></li>`).join('') +
        (other ? `<li class="muted" style="font-size:.8rem">${other} abonelik farklı para biriminde olduğu için dahil değil.</li>` : '')
      : '<li class="empty">Gösterilecek veri yok.</li>';
  }

  /* ---- List ---- */
  function renderList() {
    const catSel = $('#filter-category');
    const prev = catSel.value || 'all';
    const usedCats = [...new Set(state.subs.map((s) => s.category))].sort((a, b) => a.localeCompare(b, 'tr'));
    catSel.innerHTML = `<option value="all">Tüm kategoriler</option>` + usedCats.map((c) => `<option>${esc(c)}</option>`).join('');
    catSel.value = usedCats.includes(prev) ? prev : 'all';

    const q = $('#search').value.trim().toLocaleLowerCase('tr-TR');
    const status = $('#filter-status').value;
    const sort = $('#sort').value;
    const t = today();

    let list = state.subs.filter((s) =>
      (status === 'all' || (status === 'trial' ? !!trialInfo(s, t) : (status === 'active') === s.active)) &&
      (catSel.value === 'all' || s.category === catSel.value) &&
      (!q || `${s.name} ${s.category} ${s.notes} ${payLabel(s)} ${s.email}`.toLocaleLowerCase('tr-TR').includes(q)));

    const withNext = list.map((s) => ({ s, d: nextDue(s, t) }));
    const sorters = {
      next: (a, b) => a.d - b.d,
      'price-desc': (a, b) => monthlyOf(b.s) - monthlyOf(a.s),
      'price-asc': (a, b) => monthlyOf(a.s) - monthlyOf(b.s),
      name: (a, b) => a.s.name.localeCompare(b.s.name, 'tr'),
    };
    withNext.sort(sorters[sort]);

    const mode = state.settings.listView === 'list' ? 'list' : 'cards';
    $$('[data-listview]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.listview === mode)));
    const ul = $('#sub-list');
    ul.className = `sub-list mode-${mode}`;
    const shownActive = withNext.filter(({ s }) => s.active).map(({ s }) => s);
    $('#list-summary').textContent = state.subs.length
      ? `${withNext.length} abonelik · aylık ${moneyMulti(sumBy(shownActive, monthlyOf))}`
      : '';

    const pillsOf = (s, n, tr, expired) => `${s.active ? '' : '<span class="pill">Durduruldu</span>'}${tr ? `<span class="pill trial">Deneme · ${tr.n === 0 ? 'bugün bitiyor' : `${tr.n} gün`}</span>` : ''}${s.active && n <= state.settings.days && !tr ? `<span class="pill warn">${relDays(n)}</span>` : ''}${expired ? '<span class="pill danger">Kartın süresi dolmuş</span>' : ''}`;

    if (!state.subs.length) { ul.innerHTML = `<li>${emptyState('Takip etmek istediğiniz ilk aboneliği ekleyin.')}</li>`; return; }
    if (!withNext.length) { ul.innerHTML = '<li class="empty">Filtreye uyan abonelik yok.</li>'; return; }

    if (mode === 'list') {
      ul.innerHTML = `<li class="row-head" aria-hidden="true"><span>Abonelik</span><span>Kategori</span><span>Ödeme kartı</span><span>Sonraki ödeme</span><span class="r">Tutar</span></li>` +
        withNext.map(({ s, d }) => {
          const n = daysBetween(t, d);
          const c = CYCLES[s.cycle];
          const tr = trialInfo(s, t);
          const pay = payLabel(s);
          const expired = s.active && cardExpiresBefore(s, d);
          return `<li><button class="lrow ${s.active ? '' : 'paused'}" data-edit="${esc(s.id)}">
            <span class="row-name"><i class="dot" style="background:${s.color}"></i><span><b>${esc(s.name)}</b>${s.email ? `<small>${esc(s.email)}</small>` : ''}</span>${pillsOf(s, n, tr, expired)}</span>
            <span class="row-cat">${esc(s.category)}</span>
            <span class="row-pay">${pay ? esc(pay) : '<span class="muted">—</span>'}</span>
            <span class="row-next">${s.active ? `${dateFmt.format(d)}<small>${tr ? 'ilk ödeme' : relDays(n).toLocaleLowerCase('tr-TR')}</small>` : `<span class="muted">${c.label}</span>`}</span>
            <span class="row-price r">${money(s.price, s.currency)}<small>/ ${c.short}</small></span>
          </button></li>`;
        }).join('');
      return;
    }

    ul.innerHTML = withNext.map(({ s, d }) => {
          const n = daysBetween(t, d);
          const c = CYCLES[s.cycle];
          const tr = trialInfo(s, t);
          const pay = payLabel(s);
          const expired = s.active && cardExpiresBefore(s, d);
          return `<li><button class="tile ${s.active ? '' : 'paused'}" data-edit="${esc(s.id)}" style="--c:${s.color}">
            <span class="tile-top">
              <span class="avatar" style="background:${s.color}">${initial(s.name)}</span>
              <span class="tile-pills">${pillsOf(s, n, tr, expired)}</span>
            </span>
            <span class="tile-name">${esc(s.name)}</span>
            <span class="tile-cat">${esc(s.category)} · ${c.label}</span>
            <span class="tile-price">${money(s.price, s.currency)}<small>/ ${c.short}</small></span>
            ${s.cycle !== 'monthly' ? `<span class="tile-monthly">${money(monthlyOf(s), s.currency)} / ay</span>` : ''}
            <span class="tile-facts">
              <span><small>${tr ? 'İlk ödeme' : 'Sonraki ödeme'}</small>${s.active ? `${dateFmt.format(d)} · ${relDays(n).toLocaleLowerCase('tr-TR')}` : 'Durduruldu'}</span>
              <span><small>Kart</small>${pay ? esc(pay) : '—'}</span>
              ${s.email ? `<span class="tile-email"><small>E-posta</small>${esc(s.email)}</span>` : ''}
            </span>
          </button></li>`;
        }).join('');
  }

  /* ---- Calendar ---- */
  let calMonth = new Date(today().getFullYear(), today().getMonth(), 1);
  function renderCalendar() {
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    $('#cal-title').textContent = monthFmt.format(calMonth);
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const offset = (first.getDay() + 6) % 7; // Pazartesi başlangıç
    const gridStart = new Date(y, m, 1 - offset);
    const cells = Math.ceil((offset + last.getDate()) / 7) * 7;
    const gridEnd = new Date(y, m, 1 - offset + cells - 1);

    const events = {};
    const totals = {};
    for (const s of activeSubs()) {
      for (const d of occurrences(s, gridStart, gridEnd)) {
        (events[toISO(d)] ||= []).push(s);
        if (d.getMonth() === m) totals[s.currency] = (totals[s.currency] || 0) + s.price;
      }
    }
    const tISO = toISO(today());
    let html = DOW.map((d) => `<div class="cal-dow">${d}</div>`).join('');
    for (let i = 0; i < cells; i++) {
      const d = new Date(y, m, 1 - offset + i);
      const iso = toISO(d);
      const evs = events[iso] || [];
      html += `<div class="cal-day ${d.getMonth() !== m ? 'out' : ''} ${iso === tISO ? 'today' : ''}" data-date="${iso}" role="button" tabindex="0" aria-label="${dateFmt.format(d)}: ${evs.length ? `${evs.length} ödeme, ayrıntıları göster` : 'abonelik ekle'}">
        <span class="d">${d.getDate()}</span>
        <span class="evs">${evs.map((s) => `<span class="cal-ev" style="background:${s.color}">${esc(s.name)}</span>`).join('')}</span>
      </div>`;
    }
    $('#cal-grid').innerHTML = html;
    $('#cal-total').textContent = `Bu ayki ödemeler: ${moneyMulti(totals)}`;
  }

  /* ---- Day detail ---- */
  const dayDialog = $('#day-dialog');
  let dayISO = null;
  const subsOnDate = (d) => activeSubs().filter((s) => occurrences(s, d, d).length);

  /** anchor'dan upTo'ya (dahil) kadar kaç ödeme günü geçti. */
  function paymentCount(s, upTo) {
    const anchor = parseISO(s.startDate);
    let k = 0;
    while (addCycles(anchor, s.cycle, k) <= upTo && k < 10000) k++;
    return k;
  }

  function openDayOrAdd(iso) {
    if (subsOnDate(parseISO(iso)).length) openDay(iso);
    else openForm(null, { startDate: iso });
  }

  function renderDay() {
    const d = parseISO(dayISO);
    const t = today();
    const n = daysBetween(t, d);
    const subs = subsOnDate(d).sort((a, b) => monthlyOf(b) - monthlyOf(a));
    $('#day-title').textContent = dateFmtLong.format(d);
    $('#day-sub').textContent = subs.length
      ? `${subs.length} ödeme · ${n < 0 ? `${-n} gün önce` : relDays(n).toLocaleLowerCase('tr-TR')}`
      : 'Bu tarihte ödeme yok';
    $('#day-list').innerHTML = subs.length ? subs.map((s) => {
      const c = CYCLES[s.cycle];
      const tr = trialInfo(s, t);
      const pay = payLabel(s);
      const nth = paymentCount(s, d);
      const paidCount = paymentCount(s, t); // bugünkü ödeme dahil
      const paidTotal = paidCount * s.price;
      const nexts = [];
      let nd = d;
      for (let i = 0; i < 3; i++) { nd = nextDue(s, new Date(nd.getFullYear(), nd.getMonth(), nd.getDate() + 1)); nexts.push(nd); }
      const status = n < 0 ? '<span class="pill ok">Ödendi</span>'
        : n === 0 ? '<span class="pill warn">Bugün</span>'
        : `<span class="pill ${n <= state.settings.days ? 'warn' : ''}">${relDays(n)}</span>`;
      const firstAfterTrial = s.trial && s.trialEnd === dayISO;
      return `<li class="day-item">
        <div class="day-item-head">
          <span class="avatar" style="background:${s.color}">${initial(s.name)}</span>
          <div>
            <div class="sub-name">${esc(s.name)}</div>
            <div class="day-pills">${status}${firstAfterTrial ? '<span class="pill trial">Denemeden sonraki ilk ödeme</span>' : tr ? `<span class="pill trial">${tr.n === 0 ? 'Deneme bugün bitiyor' : `Deneme · ${tr.n} gün`}</span>` : ''}${cardExpiresBefore(s, d) ? '<span class="pill danger">Kartın süresi dolmuş</span>' : ''}</div>
          </div>
          <div class="sub-price">${money(s.price, s.currency)}<small>/ ${c.short}</small></div>
        </div>
        <dl class="day-facts">
          <div><dt>Ödeme kartı</dt><dd>${pay ? esc(pay) : '—'}</dd></div>
          <div><dt>Hesap e-postası</dt><dd>${s.email ? esc(s.email) : '—'}</dd></div>
          <div><dt>Kategori · periyot</dt><dd>${esc(s.category)} · ${c.label}</dd></div>
          <div><dt>Kaçıncı ödeme</dt><dd>${nth}. ödeme</dd></div>
          <div><dt>Bugüne kadar ödenen</dt><dd>${money(paidTotal, s.currency)} <span class="muted">(${paidCount} ödeme)</span></dd></div>
          <div><dt>Aylık karşılığı</dt><dd>${money(monthlyOf(s), s.currency)}</dd></div>
        </dl>
        <div class="day-next">Sonraki ödemeler: ${nexts.map((x) => `<b>${dateFmt.format(x)}</b>`).join(' · ')}</div>
        ${s.notes ? `<p class="day-notes">${esc(s.notes)}</p>` : ''}
        <div class="day-item-foot">
          <span class="muted" style="font-size:.78rem">İlk ödeme: ${dateFmt.format(parseISO(s.startDate))} ${parseISO(s.startDate).getFullYear()}</span>
          <button type="button" class="btn btn-ghost" data-edit="${esc(s.id)}">Düzenle</button>
        </div>
      </li>`;
    }).join('') : '<li class="empty">Bu tarihte ödeme kalmadı.</li>';
    $('#day-total').innerHTML = subs.length ? `${moneyMulti(sumBy(subs, (s) => s.price))}<small>günün toplamı</small>` : '';
  }

  function openDay(iso) {
    dayISO = iso;
    renderDay();
    if (!dayDialog.open) dayDialog.showModal();
    $('#day-list').parentElement.scrollTop = 0;
  }
  $('#day-add').addEventListener('click', () => openForm(null, { startDate: dayISO }));

  /* ---- Cards ---- */
  function payCardHTML(c, extra = '') {
    const exp = cardExpiryDate(c);
    const t = today();
    const warn = exp && exp < t ? 'Süresi dolmuş' : exp && daysBetween(t, exp) <= 60 ? 'Süresi yaklaşıyor' : '';
    return `<div class="pc-top">
        <div><div class="pc-name">${esc(c.name || 'Kart adı')}</div>${c.bank ? `<div class="pc-bank">${esc(c.bank)}</div>` : ''}</div>
        <span class="pc-brand" lang="en">${esc(c.brand)}</span>
      </div>
      <div class="pc-num">•••• •••• •••• ${c.last4 ? esc(c.last4) : '••••'}</div>
      <div class="pc-bottom">
        <div>${extra}</div>
        <div style="text-align:right">${warn ? `<span class="pc-warn">${warn}</span>` : ''}${c.expiry ? `<b>${esc(c.expiry)}</b>` : ''}</div>
      </div>`;
  }
  function renderCards() {
    if (!state.cards.length) {
      $('#card-list').innerHTML = `<li class="empty" style="grid-column:1/-1"><p>Henüz kart kaydetmediniz. Kartlarınızı ekleyin, abonelikleri hangi karttan ödediğinizi takip edin.</p><button class="btn btn-primary" data-action="add-card">+ Kart ekle</button></li>`;
      return;
    }
    $('#card-list').innerHTML = state.cards.map((c) => {
      const subs = state.subs.filter((s) => s.cardId === c.id);
      const act = subs.filter((s) => s.active);
      const total = moneyMulti(sumBy(act, monthlyOf));
      return `<li>
        <button class="pay-card" style="background:linear-gradient(135deg, ${c.color}, color-mix(in srgb, ${c.color} 60%, #000))" data-edit-card="${esc(c.id)}">
          ${payCardHTML(c, `<span>${act.length} aktif abonelik</span><b>${total}/ay</b>`)}
        </button>
        <p class="card-subs">${subs.length ? subs.map((s) => esc(s.name)).join(', ') : 'Bu karta bağlı abonelik yok.'}</p>
      </li>`;
    }).join('') + (() => {
      const none = state.subs.filter((s) => !cardById(s.cardId)).length;
      return none ? `<li class="muted" style="grid-column:1/-1;font-size:.85rem">${none} abonelik herhangi bir karta bağlı değil.</li>` : '';
    })();
  }

  const cardDialog = $('#card-dialog');
  const cardForm = $('#card-form');
  let editingCardId = null;
  let cardColor = COLORS[1];
  let cardReturnToSub = false;
  let cardSaved = false;

  function renderCardSwatches() {
    $('#card-swatches').innerHTML = COLORS.map((c) =>
      `<button type="button" class="swatch" role="radio" aria-label="Renk ${c}" aria-checked="${c === cardColor}" style="background:${c}" data-color="${c}"></button>`).join('');
  }
  function cardFromForm() {
    const f = cardForm.elements;
    return { name: f.name.value.trim(), last4: f.last4.value, brand: f.brand.value, bank: f.bank.value.trim(), expiry: f.expiry.value, color: cardColor };
  }
  function renderCardPreview() {
    const c = cardFromForm();
    c.last4 = /^\d{4}$/.test(c.last4) ? c.last4 : '';
    c.expiry = /^(0[1-9]|1[0-2])\/\d{2}$/.test(c.expiry) ? c.expiry : '';
    $('#card-preview').innerHTML = `<div class="pay-card" style="background:linear-gradient(135deg, ${c.color}, color-mix(in srgb, ${c.color} 60%, #000))">${payCardHTML(c)}</div>`;
  }
  function openCardForm(id = null, returnToSub = false) {
    editingCardId = id;
    cardReturnToSub = returnToSub;
    cardSaved = false;
    const c = id ? cardById(id) : null;
    cardForm.reset();
    $('#card-form-title').textContent = c ? 'Kartı düzenle' : 'Yeni kart';
    $('#card-delete-btn').hidden = !c;
    const f = cardForm.elements;
    f.name.value = c?.name ?? '';
    f.last4.value = c?.last4 ?? '';
    f.brand.value = c?.brand ?? 'Visa';
    f.bank.value = c?.bank ?? '';
    f.expiry.value = c?.expiry ?? '';
    cardColor = c?.color ?? COLORS[(state.cards.length + 1) % COLORS.length];
    renderCardSwatches();
    renderCardPreview();
    cardDialog.showModal();
    if (matchMedia('(pointer: fine)').matches) f.name.focus();
  }
  cardForm.addEventListener('input', (e) => {
    if (e.target.name === 'last4') e.target.value = e.target.value.replace(/\D/g, '').slice(-4); // tam numara yapıştırılırsa yalnızca son 4 hane kalır
    if (e.target.name === 'expiry') {
      const d = e.target.value.replace(/\D/g, '').slice(0, 4);
      e.target.value = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
    }
    renderCardPreview();
  });
  $('#card-swatches').addEventListener('click', (e) => {
    const b = e.target.closest('[data-color]');
    if (!b) return;
    cardColor = b.dataset.color;
    renderCardSwatches();
    renderCardPreview();
  });
  cardForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!cardForm.reportValidity()) return;
    const data = normalizeCard({ ...cardFromForm(), id: editingCardId || uid() });
    if (editingCardId) state.cards = state.cards.map((x) => (x.id === editingCardId ? data : x));
    else state.cards.push(data);
    save();
    cardSaved = true;
    cardDialog.close();
    if (cardReturnToSub) { fillCardSelect(data.id); }
    render();
    toast(editingCardId ? 'Kart güncellendi' : `${data.name} kaydedildi`);
  });
  cardDialog.addEventListener('close', () => {
    // Abonelik formundan "yeni kart" seçilip vazgeçildiyse önceki seçime dön
    if (cardReturnToSub && !cardSaved) fillCardSelect(prevCardValue);
    cardReturnToSub = false;
  });
  $('#card-delete-btn').addEventListener('click', () => {
    const c = cardById(editingCardId);
    if (!c) return;
    const used = state.subs.filter((s) => s.cardId === c.id).length;
    if (!confirm(`“${c.name}” silinsin mi?${used ? `\n\n${used} abonelikten bu kart kaldırılacak (abonelikler silinmez).` : ''}`)) return;
    state.cards = state.cards.filter((x) => x.id !== c.id);
    state.subs.forEach((s) => { if (s.cardId === c.id) s.cardId = ''; });
    save();
    cardDialog.close();
    render();
    toast(`${c.name} silindi`);
  });

  /* ---- Settings ---- */
  function renderSettings() {
    const st = state.settings;
    $('#set-currency').value = st.currency;
    $('#set-days').value = st.days;
    $('#set-theme').value = st.theme;
    const btn = $('#set-notify');
    if (!('Notification' in window)) { btn.disabled = true; btn.textContent = 'Bu tarayıcı desteklemiyor'; }
    else if (Notification.permission === 'granted') { btn.disabled = true; btn.textContent = 'Bildirimler açık ✓'; }
    else if (Notification.permission === 'denied') { btn.disabled = true; btn.textContent = 'Tarayıcı ayarlarından engellenmiş'; }
  }

  function applyTheme() {
    const t = state.settings.theme;
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('meta[name="theme-color"]').content = dark ? '#121411' : '#14532d';
  }

  /* ---------------- Form ---------------- */
  const dialog = $('#sub-dialog');
  const form = $('#sub-form');
  let editingId = null;
  let chosenColor = COLORS[0];

  function renderSwatches() {
    $('#swatches').innerHTML = COLORS.map((c) =>
      `<button type="button" class="swatch" role="radio" aria-label="Renk ${c}" aria-checked="${c === chosenColor}" style="background:${c}" data-color="${c}"></button>`).join('');
  }

  let prevCardValue = '';
  function fillCardSelect(selected = '') {
    const sel = form.elements.cardId;
    sel.innerHTML = `<option value="">— Kart seçilmedi —</option>` +
      state.cards.map((c) => `<option value="${esc(c.id)}">${esc(cardLabel(c))}</option>`).join('') +
      `<option value="__new">+ Yeni kart ekle…</option>`;
    sel.value = cardById(selected) ? selected : '';
    prevCardValue = sel.value;
  }
  form.elements.cardId.addEventListener('change', (e) => {
    if (e.target.value === '__new') openCardForm(null, true);
    else prevCardValue = e.target.value;
  });
  function syncTrial() {
    const on = form.elements.trial.checked;
    $('#trial-end-field').hidden = !on;
    form.elements.trialEnd.required = on;
  }
  form.elements.trial.addEventListener('change', () => {
    syncTrial();
    if (form.elements.trial.checked && !form.elements.trialEnd.value) {
      const t = today();
      form.elements.trialEnd.value = toISO(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 30));
      form.elements.startDate.value = form.elements.trialEnd.value;
    }
  });
  // Deneme bitince ilk ücretli ödeme alınır: başlangıç tarihini buna eşitle
  form.elements.trialEnd.addEventListener('change', (e) => { if (e.target.value) form.elements.startDate.value = e.target.value; });

  function openForm(id = null, preset = {}) {
    editingId = id;
    const s = id ? state.subs.find((x) => x.id === id) : null;
    form.reset();
    $('#form-title').textContent = s ? 'Aboneliği düzenle' : 'Yeni abonelik';
    $('#delete-btn').hidden = !s;
    $('#cat-suggest').innerHTML = categories().map((c) => `<option value="${esc(c)}">`).join('');
    $('#name-suggest').innerHTML = SUGGESTIONS.map(([n]) => `<option value="${esc(n)}">`).join('');
    const f = form.elements;
    f.name.value = s?.name ?? '';
    f.price.value = s ? s.price : '';
    f.currency.value = s?.currency ?? state.settings.currency;
    f.cycle.value = s?.cycle ?? 'monthly';
    f.startDate.value = s?.startDate ?? preset.startDate ?? toISO(today());
    f.category.value = s?.category ?? '';
    fillCardSelect(s?.cardId ?? (state.cards.length === 1 ? state.cards[0].id : ''));
    f.email.value = s?.email ?? '';
    $('#email-suggest').innerHTML = [...new Set(state.subs.map((x) => x.email).filter(Boolean))].map((m) => `<option value="${esc(m)}">`).join('');
    f.trial.checked = !!s?.trial;
    f.trialEnd.value = s?.trialEnd ?? '';
    syncTrial();
    f.notes.value = s?.notes ?? '';
    f.active.checked = s ? s.active : true;
    chosenColor = s?.color ?? COLORS[state.subs.length % COLORS.length];
    renderSwatches();
    dialog.showModal();
    if (!s && matchMedia('(pointer: fine)').matches) f.name.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const price = parseFloat(String(f.price.value).replace(',', '.'));
    if (!form.checkValidity() || !f.name.value.trim() || !Number.isFinite(price) || price < 0 || !f.startDate.value) {
      form.reportValidity();
      return;
    }
    const data = normalizeSub({
      id: editingId || uid(),
      name: f.name.value.trim(),
      price,
      currency: f.currency.value,
      cycle: f.cycle.value,
      startDate: f.startDate.value,
      category: f.category.value.trim() || 'Diğer',
      payment: editingId ? state.subs.find((x) => x.id === editingId)?.payment : '',
      cardId: f.cardId.value === '__new' ? '' : f.cardId.value,
      email: f.email.value.trim(),
      trial: f.trial.checked,
      trialEnd: f.trial.checked ? f.trialEnd.value : '',
      color: chosenColor,
      notes: f.notes.value.trim(),
      active: f.active.checked,
      createdAt: editingId ? state.subs.find((x) => x.id === editingId)?.createdAt : undefined,
    });
    if (editingId) state.subs = state.subs.map((x) => (x.id === editingId ? data : x));
    else state.subs.push(data);
    save();
    dialog.close();
    render();
    toast(editingId ? 'Güncellendi' : `${data.name} eklendi`);
  });

  // İsim önerisi seçilince kategoriyi doldur
  form.elements.name.addEventListener('change', (e) => {
    const hit = SUGGESTIONS.find(([n]) => n.toLocaleLowerCase('tr-TR') === e.target.value.trim().toLocaleLowerCase('tr-TR'));
    if (hit && !form.elements.category.value) form.elements.category.value = hit[1];
  });

  $('#delete-btn').addEventListener('click', () => {
    const s = state.subs.find((x) => x.id === editingId);
    if (!s || !confirm(`“${s.name}” silinsin mi?`)) return;
    const idx = state.subs.indexOf(s);
    state.subs.splice(idx, 1);
    save();
    dialog.close();
    render();
    toast(`${s.name} silindi`);
  });

  $('#swatches').addEventListener('click', (e) => {
    const b = e.target.closest('[data-color]');
    if (!b) return;
    chosenColor = b.dataset.color;
    renderSwatches();
  });
  for (const d of [dialog, cardDialog, dayDialog]) {
    $$('[data-close]', d).forEach((b) => b.addEventListener('click', () => d.close()));
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // arka plana tıklama
  }

  /* ---------------- Global events ---------------- */
  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-action="add"]');
    if (add) return openForm();
    if (e.target.closest('[data-action="add-card"]')) return openCardForm();
    const ec = e.target.closest('[data-edit-card]');
    if (ec) return openCardForm(ec.dataset.editCard);
    const ed = e.target.closest('[data-edit]');
    if (ed) return openForm(ed.dataset.edit);
    // Takvimde boş bir yere/güne tıklama: o tarihle yeni abonelik
    const day = e.target.closest('.cal-day[data-date]');
    if (day) return openDayOrAdd(day.dataset.date);
    const tab = e.target.closest('.tab');
    if (tab) location.hash = tab.dataset.view;
  });
  window.addEventListener('hashchange', showView);
  $('#cal-grid').addEventListener('keydown', (e) => {
    const day = e.target.closest?.('.cal-day[data-date]');
    if (day && e.target === day && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openDayOrAdd(day.dataset.date);
    }
  });
  ['#search', '#filter-category', '#filter-status', '#sort'].forEach((s) => $(s).addEventListener('input', renderList));
  $$('[data-listview]').forEach((b) => b.addEventListener('click', () => {
    state.settings.listView = b.dataset.listview;
    save();
    renderList();
  }));

  $('#cal-prev').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); });
  $('#cal-next').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); });
  $('#cal-today').addEventListener('click', () => { calMonth = new Date(today().getFullYear(), today().getMonth(), 1); renderCalendar(); });

  // Ayarlar
  const curOpts = CURRENCIES.map((c) => `<option value="${c}">${c}</option>`).join('');
  $('#set-currency').innerHTML = curOpts;
  form.elements.currency.innerHTML = curOpts;
  $('#set-currency').addEventListener('change', (e) => { state.settings.currency = e.target.value; save(); toast('Kaydedildi'); });
  $('#set-days').addEventListener('change', (e) => {
    state.settings.days = Math.min(90, Math.max(1, parseInt(e.target.value, 10) || 7));
    e.target.value = state.settings.days;
    save(); toast('Kaydedildi');
  });
  $('#set-theme').addEventListener('change', (e) => { state.settings.theme = e.target.value; save(); applyTheme(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  $('#set-notify').addEventListener('click', async () => {
    const p = await Notification.requestPermission();
    renderSettings();
    if (p === 'granted') { state.settings.lastNotified = ''; notifyUpcoming(); }
  });

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('#export-json').addEventListener('click', () => {
    download(`abonelikler-${toISO(today())}.json`, JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), subs: state.subs, cards: state.cards }, null, 2), 'application/json');
  });
  $('#export-csv').addEventListener('click', () => {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Ad', 'Tutar', 'Para birimi', 'Periyot', 'Aylık karşılık', 'Sonraki ödeme', 'Kategori', 'Ödeme kartı', 'E-posta', 'Deneme bitiş', 'Durum', 'Not'];
    const rows = state.subs.map((s) => [s.name, s.price.toFixed(2), s.currency, CYCLES[s.cycle].label, monthlyOf(s).toFixed(2), toISO(nextDue(s)), s.category, payLabel(s), s.email, s.trial ? s.trialEnd : '', s.active ? 'Aktif' : 'Durduruldu', s.notes].map(q).join(';'));
    download(`abonelikler-${toISO(today())}.csv`, '﻿' + [head.map(q).join(';'), ...rows].join('\r\n'), 'text/csv');
  });
  $('#import-json').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const incoming = (Array.isArray(data) ? data : data.subs || []).map(normalizeSub).filter(Boolean);
      const inCards = (Array.isArray(data.cards) ? data.cards : []).map(normalizeCard).filter(Boolean);
      if (!incoming.length && !inCards.length) throw new Error('empty');
      const replace = state.subs.length && confirm(`${incoming.length} abonelik bulundu.\n\nTamam: mevcut verilerin yerine geçsin\nİptal: mevcutlara eklensin`);
      if (replace) { state.subs = incoming; state.cards = inCards; }
      else {
        const cardIds = new Set(state.cards.map((c) => c.id));
        state.cards.push(...inCards.filter((c) => !cardIds.has(c.id)));
        const ids = new Set(state.subs.map((s) => s.id));
        state.subs.push(...incoming.map((s) => (ids.has(s.id) ? { ...s, id: uid() } : s)));
      }
      save(); render();
      toast(`${incoming.length} abonelik içe aktarıldı`);
    } catch (_) {
      toast('Dosya okunamadı — geçerli bir JSON dışa aktarımı seçin');
    }
  });
  $('#load-demo').addEventListener('click', () => {
    if (state.subs.length && !confirm('Örnek veriler mevcut aboneliklerinize eklensin mi?')) return;
    const t = today();
    const day = (n) => toISO(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n));
    const cardA = normalizeCard({ name: 'Maaş kartı', last4: '4821', brand: 'Visa', bank: 'Örnek Bank', expiry: '09/28', color: COLORS[1] });
    const cardB = normalizeCard({ name: 'İş kartı', last4: '1907', brand: 'Mastercard', bank: 'Deneme Bankası', expiry: '01/27', color: COLORS[9] });
    state.cards.push(cardA, cardB);
    const demo = [
      ['Netflix', 229.99, 'TRY', 'monthly', day(-27), 'Eğlence', COLORS[4]],
      ['Spotify', 99, 'TRY', 'monthly', day(-12), 'Müzik', COLORS[0]],
      ['YouTube Premium', 79.99, 'TRY', 'monthly', day(-2), 'Eğlence', COLORS[4]],
      ['iCloud+ 200 GB', 129.99, 'TRY', 'monthly', day(-20), 'Bulut', COLORS[1]],
      ['Claude Pro', 20, 'USD', 'monthly', day(-25), 'Yazılım', COLORS[5]],
      ['Microsoft 365', 1199, 'TRY', 'yearly', day(-300), 'Yazılım', COLORS[1]],
      ['Spor salonu', 4500, 'TRY', 'quarterly', day(-60), 'Spor', COLORS[7]],
      ['Xbox Game Pass', 349, 'TRY', 'monthly', day(-40), 'Oyun', COLORS[0], false],
      ['Disney+', 134.99, 'TRY', 'monthly', day(5), 'Eğlence', COLORS[2], true, { trial: true, trialEnd: day(5) }],
    ];
    const cardFor = { 'Claude Pro': cardB.id, 'Microsoft 365': cardB.id };
    state.subs.push(...demo.map(([name, price, currency, cycle, startDate, category, color, active, extra = {}]) =>
      normalizeSub({ name, price, currency, cycle, startDate, category, color, active, cardId: cardFor[name] || cardA.id, email: 'ornek@mail.com', ...extra })));
    save(); toast('Örnek veriler yüklendi');
    location.hash = 'dashboard'; render();
  });
  $('#clear-all').addEventListener('click', () => {
    if (!state.subs.length && !state.cards.length) return toast('Silinecek veri yok');
    if (!confirm('Tüm abonelikler ve kayıtlı kartlar kalıcı olarak silinsin mi? Bu işlem geri alınamaz.')) return;
    state.subs = []; state.cards = []; save(); render(); toast('Tüm veriler silindi');
  });

  /* ---------------- Notifications ---------------- */
  async function notifyUpcoming() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const t = today();
    const tISO = toISO(t);
    if (state.settings.lastNotified === tISO) return; // günde bir kez
    const due = activeSubs()
      .map((s) => ({ s, n: daysBetween(t, nextDue(s, t)) }))
      .filter((x) => x.n <= state.settings.days)
      .sort((a, b) => a.n - b.n);
    const trials = activeSubs().map((s) => ({ s, tr: trialInfo(s, t) })).filter((x) => x.tr && x.tr.n <= state.settings.days);
    if (!due.length && !trials.length) return;
    const lines = [
      ...trials.map(({ s, tr }) => `${s.name}: ${trialText(tr.n).toLocaleLowerCase('tr-TR')}`),
      ...due.filter(({ s }) => !trialInfo(s, t)).map(({ s, n }) => `${s.name}: ${money(s.price, s.currency)} — ${relDays(n).toLocaleLowerCase('tr-TR')}`),
    ];
    const body = lines.slice(0, 6).join('\n');
    const title = trials.length && !due.length ? 'Deneme sürümü bitiyor' : `${lines.length} hatırlatma`;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'upcoming' });
      else new Notification(title, { body, icon: 'icons/icon-192.png' });
      state.settings.lastNotified = tISO;
      save();
    } catch (_) { /* bildirim gösterilemedi */ }
  }

  /* ---------------- Boot ---------------- */
  applyTheme();
  showView();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(() => notifyUpcoming()).catch(() => notifyUpcoming());
  } else {
    notifyUpcoming();
  }
  // Gün değişirse (uygulama açık kalırsa) yeniden çiz
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); notifyUpcoming(); } });

  // Test/geliştirme için iç fonksiyonları dışa aç
  window.__abonelik = { addCycles, nextDue, occurrences, parseISO, toISO, monthlyOf, trialInfo, cardExpiryDate };
})();
