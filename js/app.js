/**
 * Alpine root component: UI state and actions only.
 * Data rules live in store.js. In Livewire, each section here becomes its own
 * component (Login, SuperAdmin\Dashboard, SuperAdmin\Companies, …).
 */
(function () {
  'use strict';

  const NAV = {
    super_admin: [['dashboard', 'home'], ['companies', 'building'], ['reprocess', 'clipboard'], ['backup', 'archive'], ['access', 'shield']],
    owner: [['dashboard', 'home'], ['reports', 'trend'], ['orders', 'clipboard'], ['plan', 'calendar'], ['dispatch', 'truck'], ['settlement', 'settle'], ['customers', 'store'], ['products', 'box'], ['stock', 'layers'], ['suppliers','truck'], ['purchases','cart'], ['imports','upload'], ['payments', 'wallet'], ['dues', 'wallet'], ['payaccounts', 'wallet'], ['partners', 'users'], ['employees', 'users'], ['accounts', 'wallet'], ['monthly', 'clipboard'], ['journal', 'layers'], ['vatreturn', 'clipboard'], ['team', 'users'], ['access', 'shield']],
    operator: [['dashboard', 'home'], ['reports', 'trend'], ['orders', 'clipboard'], ['plan', 'calendar'], ['dispatch', 'truck'], ['settlement', 'settle'], ['customers', 'store'], ['products', 'box'], ['stock', 'layers'], ['suppliers','truck'], ['purchases','cart'], ['imports','upload'], ['payments', 'wallet'], ['dues','wallet'], ['access', 'shield']],
    salesman: [['dashboard', 'home'], ['orders', 'clipboard'], ['customers', 'store'], ['products', 'box'], ['payments', 'wallet'], ['access', 'shield']],
    delivery: [['dashboard', 'home'], ['deliveries', 'truck'], ['dues','wallet'], ['payments', 'wallet'], ['access', 'shield']]
  };

  // Sidebar / More-sheet groups (owner and operator). Dashboard stays on top and "My Access" at the bottom, ungrouped.
  const NAV_GROUPS = [
    ['nav_g_sell', ['orders', 'plan', 'dispatch', 'settlement', 'customers']],
    ['nav_g_stock', ['products', 'stock', 'suppliers', 'purchases']],
    ['nav_g_money', ['payments', 'dues', 'payaccounts', 'partners']],
    ['nav_g_employees', ['employees', 'team']],
    ['nav_g_accounts', ['monthly', 'accounts', 'vatreturn', 'journal']],
    ['nav_g_setup', ['reports', 'imports']]
  ];

  // 24x24 outline icon paths
  const ICONS = {
    layers: 'M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5',
    settle: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
    truck: 'M3 6h11v12H3zM14 10h4l3 3v5h-7zM7 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    cart: 'M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6M10 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM18 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
    upload: 'M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4',
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    building: 'M4 21V5l8-2v18M12 9h8v12M3 21h18M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2',
    archive: 'M4 4h16v4H4zM5 8v12h14V8M10 12h4',
    shield: 'M12 3l8 3v6c0 5-3.5 7.7-8 9-4.5-1.3-8-4-8-9V6zM9 12l2 2 4-4',
    clipboard: 'M9 4h6v3H9zM9 5H5v16h14V5h-4M8 12h8M8 16h5',
    store: 'M4 10v11h16V10M3 10l2-6h14l2 6zM9 21v-6h6v6',
    box: 'M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8',
    wallet: 'M3 7h18v13H3zM3 7l13-3v3M16 13.5h2',
    users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 100-6M18 15c2.5.5 4 2.5 4 6',
    truck: 'M3 5h11v11H3zM14 9h4l3 4v3h-7M7 20a2 2 0 100-4 2 2 0 000 4zM17 20a2 2 0 100-4 2 2 0 000 4z',
    search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
    calendar: 'M4 7a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 10h16M8 3v4M16 3v4',
    plus: 'M12 5v14M5 12h14',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    key: 'M15 7a4 4 0 11-3.2 6.4L4 21v-3h3v-2h2l2.8-2.8A4 4 0 0115 7z',
    pause: 'M9 5v14M15 5v14',
    play: 'M7 4l13 8-13 8z',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    download: 'M12 4v12m0 0l-4-4m4 4l4-4M4 20h16',
    upload: 'M12 16V4m0 0L8 8m4-4l4 4M4 20h16',
    trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    alert: 'M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 001.7 3h16.6a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
    clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    check: 'M5 13l4 4L19 7',
    checkc: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 12.5l3 3 5-6',
    logout: 'M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 17l5-5-5-5M15 12H3',
    swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
    phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    pin: 'M12 21s-7-6-7-11a7 7 0 1114 0c0 5-7 11-7 11zM12 12a2 2 0 100-4 2 2 0 000 4z',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 118 0v3',
    x: 'M6 6l12 12M18 6L6 18',
    filter: 'M3 5h18l-7 8v6l-4-2v-4z',
    bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
    menu: 'M4 7h16M4 12h16M4 17h16',
    arrowur: 'M7 17L17 7M8 7h9v9',
    sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    moon: 'M21 13A9 9 0 1111 3a7 7 0 0010 10z',
    globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'
  };

  // Icon + tint for each dashboard stat card
  const STAT_ICON = {
    today_sales: 'trend', today_collection: 'wallet', total_due: 'alert', out_of_stock: 'alert', low_stock: 'box',
    pending_orders: 'clock', in_transit: 'truck',
    my_sales_today: 'trend', my_collection_today: 'wallet', my_shops: 'store', my_due: 'alert', today_orders: 'clipboard',
    accepted_orders: 'checkc', returned_orders: 'swap',
    to_deliver: 'truck', delivered_today: 'checkc', value_in_hand: 'wallet',
    total_companies: 'building', active_companies: 'checkc', suspended_companies: 'pause', company_users: 'users'
  };
  const TONE = {
    teal: 'bg-brand-50 text-brand-700', sky: 'bg-sky-50 text-sky-700',
    rose: 'bg-rose-50 text-rose-600', amber: 'bg-amber-50 text-amber-600', emerald: 'bg-emerald-50 text-emerald-600'
  };
  const ROLE_TONE = {
    super_admin: 'bg-ink-800 text-white', owner: 'bg-brand-100 text-brand-800', operator: 'bg-sky-100 text-sky-700',
    salesman: 'bg-amber-100 text-amber-700', delivery: 'bg-violet-100 text-violet-700'
  };
  const STATUS_BAR = { pending: 'bg-amber-400', assigned: 'bg-sky-500', out_for_delivery: 'bg-violet-500', delivered: 'bg-emerald-500', cancelled: 'bg-rose-400' };
  const WEEKDAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], bn: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'] };

  const blankCompany = () => ({ code: '', nameEn: '', nameBn: '', logo: '', address: '', addressBn: '', phone: '', email: '', printLanguage: 'bn', paymentMethods: ['cash'] });
  const blankOwner = () => ({ mode: 'new', userId: '', name: '', nameBn: '', phone: '', password: '' });
  /** Fixed first words of ledger memos (English, longest first) and the text key that translates them. Used by jrMemo() to show the Journal in Bangla. */
  const JR_MEMO = [['Salary advance', 'jm_salary_advance'], ['Salary paid', 'jm_salary_paid'], ['Salary', 'jm_salary'], ['Opening balance', 'jm_opening_balance'], ['Opening due', 'jm_opening_due'], ['Opening payable', 'jm_opening_payable'], ['Opening stock', 'jm_opening_stock'],
    ['Old-sale return', 'jm_old_return'], ['Old-sale wastage', 'jm_old_wastage'], ['Out for delivery', 'jm_out_for_delivery'], ['Bad debt written off', 'jm_bad_debt'], ['Customer refund', 'jm_refund'], ['Refund from supplier', 'jm_supplier_refund'], ['Supplier payment', 'jm_supplier_payment'],
    ['Return to supplier', 'jm_supplier_return'], ['Stock added', 'jm_stock_added'], ['Fixed asset', 'jm_fixed_asset'], ['Bill paid', 'jm_bill_paid'], ['Capital introduced', 'jm_capital'], ['Owner withdrawal', 'jm_withdrawal'], ['Partner payout', 'jm_payout'], ['VAT paid', 'jm_vat_paid'],
    ['Depreciation', 'jm_depreciation'], ['Collection', 'jm_collection'], ['Purchase', 'jm_purchase'], ['Wastage', 'jm_wastage'], ['Sale', 'jm_sale']];

  function resizeLogo(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2 * 1024 * 1024) return reject(new Error('type'));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 256 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        let out = canvas.toDataURL('image/png');
        if (out.length > 200000) out = canvas.toDataURL('image/webp', 0.85);
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const dateOf = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  };

  /**
   * x-select2="{ value, set, items:[{id,text}], placeholder, search, multiple, label }"
   * Wraps Select2 for an Alpine-driven <select>. Rebuilds when items/labels change.
   */
  function registerSelect2(Alpine) {
    Alpine.directive('select2', (el, { expression }, { evaluate, effect, cleanup }) => {
      const $ = window.jQuery;
      const $el = $(el);
      let sig = null;
      let live = null;
      const destroy = () => { try { if ($el.hasClass('select2-hidden-accessible')) $el.select2('destroy'); } catch (e) { /* element already gone */ } };
      const onChange = () => { if (live) live.set(el.multiple ? ($el.val() || []) : $el.val()); };
      // Put the cursor in the search box as soon as the list opens (single selects only).
      const onOpen = () => {
        if (el.multiple) return;
        setTimeout(() => { const f = document.querySelector('.select2-container--open .select2-search__field'); if (f) f.focus(); }, 0);
      };
      $el.on('change', onChange);
      $el.on('select2:open', onOpen);

      effect(() => {
        const c = evaluate(expression);
        live = c;
        const value = c.value; // read here so Alpine tracks it
        const searchable = c.search !== false; // every list is searchable unless a config opts out (tiny toggles like % / ৳)
        const next = JSON.stringify([c.items, c.placeholder || '', searchable, c.label || '']);
        if (next !== sig) {
          sig = next;
          destroy();
          el.innerHTML = '';
          if (!el.multiple) el.appendChild(new Option('', '')); // lets Select2 show a placeholder
          c.items.forEach((i) => el.appendChild(new Option(i.text, i.id)));
          $el.select2({
            width: '100%',
            placeholder: c.placeholder || '',
            minimumResultsForSearch: searchable ? 0 : Infinity,
            dropdownParent: $(document.body),
            language: { noResults: () => c.empty || '—' },
            // tags: the person may type a value that is not in the list yet
            ...(c.tags ? {
              tags: true,
              createTag: (p) => {
                const term = String(p.term || '').trim().replace(/\s+/g, ' ');
                if (!term) return null;
                const low = term.toLowerCase();
                if (c.items.some((i) => String(i.id).toLowerCase() === low || String(i.text).toLowerCase() === low)) return null; // already in the list
                return { id: term, text: term, isNew: true };
              },
              templateResult: (d) => (d.isNew ? (c.addLabel || '+ Add') + ' “' + d.text + '”' : d.text),
              language: { noResults: () => c.empty || '—', inputTooShort: () => '' }
            } : {})
          });
          const inst = $el.data('select2');
          if (inst && c.label) inst.$selection.attr('aria-label', c.label);
        }
        // a typed (tag) value has no <option> yet after a rebuild: add it so it stays selected
        if (c.tags && value && !Array.from(el.options).some((o) => o.value === value)) el.appendChild(new Option(value, value));
        $el.val(Array.isArray(value) ? value.slice() : value).trigger('change.select2');
      });
      cleanup(() => { $el.off('change', onChange); $el.off('select2:open', onOpen); destroy(); });
    });
  }

  /**
   * x-datepicker supports range configs ({ from, to, set(a,b) }) and single configs
   * ({ mode:'single', value, set(value) }). Model values are 'YYYY-MM-DD'.
   */
  // 'YYYY-MM-DD' -> '28 Nov 2026'; month label drops the day, month name drops the year.
  const monthLabel = (lang, iso) => window.I18n.date(lang, iso).replace(/^\S+\s/, '');
  const monthName = (lang, y, m) => monthLabel(lang, `${y}-${pad2(m)}-01`).replace(/\s\S+$/, '');

  function registerDatepicker(Alpine) {
    Alpine.directive('datepicker', (el, { expression }, { evaluate, effect, cleanup }) => {
      const flatpickr = window.flatpickr;
      let fp = null;
      let sig = null;
      let live = null;

      const build = (c) => {
        if (fp) fp.destroy();
        const base = c.lang === 'bn' && flatpickr.l10ns.bn ? flatpickr.l10ns.bn : flatpickr.l10ns.default;
        const isMonth = c.mode === 'month';
        fp = flatpickr(el, {
          mode: isMonth ? 'single' : (c.mode || 'range'),
          locale: Object.assign({}, base, { rangeSeparator: '  →  ' }),
          disableMobile: true,
          maxDate: c.max || null,
          minDate: c.min || null,
          allowInput: false,
          monthSelectorType: 'static',
          showMonths: 1,
          // The date format drives the visible text, so digits and month names follow the language.
          formatDate: (d) => (isMonth ? monthLabel(c.lang, isoOf(d)) : window.I18n.date(c.lang, isoOf(d))),
          onOpen: (_d, _s, inst) => {
            // The calendar lives on <body>; keep it glued to its input while a dialog scrolls underneath.
            inst._rp = () => { if (inst._positionCalendar) inst._positionCalendar(); };
            window.addEventListener('scroll', inst._rp, true);
            if (isMonth && inst._paintMonths) inst._paintMonths(true);
          },
          onClose: (dates, _s, inst) => {
            if (inst._rp) { window.removeEventListener('scroll', inst._rp, true); inst._rp = null; }
            if (c.mode !== 'single' && !isMonth && dates.length === 1) live.set(isoOf(dates[0]), isoOf(dates[0]));
          },
          onChange: (dates) => {
            if (isMonth) return;
            if (c.mode === 'single' && dates.length) { live.set(isoOf(dates[0])); fp.close(); }
            else if (dates.length === 2) { live.set(isoOf(dates[0]), isoOf(dates[1])); fp.close(); }
          },
          onReady: (_d, _s, inst) => {
            if (isMonth) {
              // Month grid (no day view): ‹ 2026 › and 12 month buttons.
              inst.calendarContainer.classList.add('fp-month-mode');
              const panel = document.createElement('div');
              panel.className = 'mp';
              panel.innerHTML = '<div class="mp-head"><button type="button" class="mp-prev" aria-label="Previous year">‹</button><strong class="mp-year"></strong><button type="button" class="mp-next" aria-label="Next year">›</button></div><div class="mp-grid"></div>';
              let year = new Date().getFullYear();
              inst._paintMonths = (fromValue) => {
                const cur = /^(\d{4})-(\d{2})$/.exec((live && live.value) || '');
                if (fromValue) year = cur ? +cur[1] : new Date().getFullYear();
                panel.querySelector('.mp-year').textContent = window.I18n.digits(c.lang, String(year));
                const grid = panel.querySelector('.mp-grid');
                grid.innerHTML = '';
                for (let m = 1; m <= 12; m++) {
                  const b = document.createElement('button');
                  b.type = 'button';
                  b.textContent = monthName(c.lang, year, m);
                  b.className = 'mp-m' + (cur && +cur[1] === year && +cur[2] === m ? ' sel' : '');
                  b.addEventListener('click', () => { live.set(`${year}-${pad2(m)}`); inst.close(); });
                  grid.appendChild(b);
                }
              };
              panel.querySelector('.mp-prev').addEventListener('click', () => { year -= 1; inst._paintMonths(false); });
              panel.querySelector('.mp-next').addEventListener('click', () => { year += 1; inst._paintMonths(false); });
              inst.calendarContainer.appendChild(panel);
              inst._paintMonths(true);
            }
            const foot = document.createElement('div');
            foot.className = 'dp-foot';
            const mk = (cls, text, fn) => {
              const b = document.createElement('button');
              b.type = 'button'; b.className = cls; b.textContent = text;
              b.addEventListener('click', () => { fn(); inst.close(); });
              foot.appendChild(b);
            };
            mk('dp-today', c.today, () => { const t = isoOf(new Date()); if (isMonth) live.set(t.slice(0, 7)); else if (c.mode === 'single') live.set(t); else live.set(t, t); });
            if (!isMonth) mk('dp-clear', c.clear, () => { if (c.mode === 'single') live.set(''); else live.set('', ''); });
            inst.calendarContainer.appendChild(foot);
          }
        });
        el.placeholder = c.placeholder || '';
      };

      effect(() => {
        const c = evaluate(expression);
        live = c;
        const from = c.from; const to = c.to; // tracked
        const next = JSON.stringify([c.mode, c.lang, c.placeholder, c.today, c.clear]);
        if (next !== sig) { sig = next; build(c); }
        if (c.mode === 'month') { const m = /^(\d{4})-(\d{2})$/.exec(c.value || ''); if (m) fp.setDate(new Date(+m[1], +m[2] - 1, 1), false); else fp.clear(false); if (fp._paintMonths) fp._paintMonths(false); }
        else if (c.mode === 'single') { const d = dateOf(c.value); if (d) fp.setDate(d, false); else fp.clear(false); }
        else { const a = dateOf(from); const b = dateOf(to); if (a && b) fp.setDate([a, b], false); else fp.clear(false); }
      });
      cleanup(() => { if (fp) fp.destroy(); });
    });
  }

  document.addEventListener('alpine:init', () => {
    registerSelect2(window.Alpine);
    registerDatepicker(window.Alpine);
    window.Alpine.data('dealerApp', () => {
      const Store = window.DealerAppStore;
      const I18n = window.I18n;

      return {
        ready: false, fatal: '',
        lang: I18n.getLang(),
        online: navigator.onLine,
        user: null, company: null,
        data: { users: [], products: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], purchaseOrders: [], supplierPayments: [], supplierRefunds: [], paymentAccounts: [], accountTransfers: [], partners: [], partnerDistributions: [], ownerWithdrawals: [], ownerCapital: [], vatPayments: [], badDebts: [] },
        companies: [], overview: null,
        accounts: [], accountCompanies: [],
        page: 'dashboard',
        switcherOpen: false, demoTab: '',
        /** Demo-only controls (Switch role). Off unless index.html says window.DEALER_CONFIG.demo = true. */
        demoControls: !!(window.DEALER_CONFIG && window.DEALER_CONFIG.demo),
        /** Row actions menu (Products): one shared menu, opened under the ⋯ button that was tapped. */
        rowMenu: { id: null, x: 0, y: 0 },

        loginForm: { phone: '', password: '' }, loginError: '',
        ordExp: {}, ordMenu: {}, dxSel: null, filtersOpen: false, focusOrderId: null, saleAdjOrder: null, saleAdjForm: null, query: '', statusFilter: 'all', areaFilter: 'all', methodFilter: 'all', stockFilter: 'all', stkFilter: 'all', pendingNav: null, stkShowEmpty: false, movView: null, navClosed: (() => { try { const v = JSON.parse(localStorage.getItem('dealerApp.navClosed') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } })(), osForm: { date: '', rows: {} }, osQ: '', initForm: {}, adjForm: {}, adjBatchId: '',
        dateFrom: '', dateTo: '', reportType: 'stock', reportQuery: '', reportDriver: 'all', payTab: 'transfers', obEdit: false, reportPeriod: 'daily', reportFrom: Store.localDate(), reportTo: Store.localDate(),
        menuOpen: false,
        modal: null, // 'company' | 'owner' | 'confirm' | operational forms
        productForm: {}, batchForm: {}, batchProductId: '', supplierForm: {}, purchaseForm: {supplierId:'',invoiceNo:'',items:[],paid:0,paidFull:false,date:Store.localDate(),method:'cash'}, poForm: {supplierId:'',items:[],date:Store.localDate(),note:''}, purQ:'', purChip:'all', purTab:'all', purView:null, purNote:false, supplierPaymentForm: {supplierId:'',amount:0,date:Store.localDate(),method:'cash'}, supplierRefundForm: {supplierId:'',amount:0,date:Store.localDate(),method:'cash'}, payAccountForm: {}, transferForm: {}, withdrawForm: {}, capitalForm: {}, vatForm: {}, woForm: {}, billPayForm: {}, reportAccount: '', partnerForm: {}, distForm: {}, accountTypes: ['bkash','nagad','rocket','bank_transfer'], selectedSupplier: '', employeeForm:{}, advanceForm:{date:Store.localDate(),amount:0,method:'cash',note:''}, payrollForm:{month:Store.localDate().slice(0,7),date:Store.localDate(),advanceDeduction:0,method:'cash',customDeductions:[],note:''}, selectedEmployee:'', accountMonth:Store.localDate().slice(0,7), utilityTemplateForm:{name:'',nameBn:'',amount:0,method:'cash',active:true}, utilityCostForm:{name:'',nameBn:'',month:Store.localDate().slice(0,7),date:Store.localDate(),amount:0,method:'cash',note:'',kind:'oneoff'}, assetForm:{name:'',nameBn:'',purchaseCost:0,purchaseDate:Store.localDate(),rateMode:'amount',monthlyAmount:0,ratePercent:0,active:true}, depreciationForm:{assetId:'',month:Store.localDate().slice(0,7),date:Store.localDate(),amount:0,note:''}, accountData:{utilities:[],templates:[],assets:[],depreciation:[],closed:false}, accountStatement:null, accountReviewed:false, acTab:'income', obForm:{month:Store.localDate().slice(0,7),cash:{}}, moreMenu:false, theme: (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'), jrMonth:Store.localDate().slice(0,7), vrMonth:Store.localDate().slice(0,7), vr:null, jrTab:'entries', jr:null, jrHeads:[], jrVouchers:[], voucherForm:{type:'payment',date:Store.localDate(),method:'cash',narration:'',lines:[]}, headForm:{}, voidForm:{}, jrRows:[], jrTotal:0, jrKinds:[], jrFilter:{account:'*',kind:'*',q:'',all:false,offset:0}, jrTrial:null, jrRec:null, acStatus:null, acReport:null, arCompanyId:'', arMonth:Store.localDate().slice(0,7), arRows:[],
        orderForm: {editId:'',customerId:'',date:Store.localDate(),items:[],discount:0,discountMode:'percent',vat:0,vatMode:'percent',note:''}, orderQ:'', orderAdj:false,
        ds:{date:'',drivers:[],loaded:false}, planPg:{day:'',sel:{},driverId:''}, replanRow:null, replanForm:{driverId:'',on:''}, startRow:null, startPick:{}, outNow:[], dispatchOrder:null, dispatchDriverId:'', dispatchLines:[], dispatchOn:'', planOpen:false, planForm:{from:'',to:'',driverId:''}, plan:null, cancelOrderRow:null, cancelReason:'', reconcileOrder:null, settle:{driverId:'',date:Store.localDate(),allDates:false,entries:{},adj:[],note:'',editId:''}, settleView:null, reconcileForm:{lines:[],paid:0,method:'cash'}, dueCustomer:null, shopForm:{}, shopView:null, shopLedger:null, dueFilter:'all', salesmanFilter:'all', dueForm:{amount:0,date:Store.localDate(),method:'cash',note:''}, importKind:'products', importRows:[], importErrors:[], importPreview:[], importValidCount:0,
        form: blankCompany(), editingId: null,
        ownerForm: blankOwner(), ownerCompany: null, ownerUsers: [], currentOwner: null,
        confirm: { type: '', company: null, typed: '' },
        errors: {}, formError: '',
        backupCompanyId: '', importPayload: null, preview: null, importError: null,
        toasts: [],
        install: { show: false, canPrompt: false, ios: false, help: false },

        paymentMethods: Store.PAYMENT_METHODS,
        printLanguages: Store.PRINT_LANGUAGES,
        companyRoles: Store.COMPANY_ROLES,
        roles: Store.ROLES,
        demoPassword: Store.DEMO_PASSWORD,

        init() {
          this.applyLang();
          // Lock page scroll while any dialog is open (the dialog itself scrolls).
          this.$watch(() => !!(this.modal || this.switcherOpen || this.moreMenu), (open) => document.body.classList.toggle('modal-open', open));
          try { Store.init(); } catch (e) { this.fatal = e.code || 'e_unknown'; this.ready = true; return; }
          this.refresh();
          this.route();
          window.addEventListener('hashchange', () => this.route());
          window.addEventListener('resize', () => this.closeRowMenu());
          window.addEventListener('scroll', () => { if (this.rowMenu.id) this.closeRowMenu(); }, true);
          window.addEventListener('online', () => { this.online = true; });
          window.addEventListener('offline', () => { this.online = false; });
          Store.subscribe(() => { // changes made in another tab
            const before = this.user && this.user.id;
            this.refresh();
            const sameUser = before === (this.user && this.user.id);
            if (!sameUser || !this.navItems().some((i) => i.id === this.page)) this.route();
          });
          window.DealerPWA.onChange((state) => { this.install = Object.assign({}, this.install, state); });
          this.ready = true;
        },

        /* ---------------------------------------------------------- i18n */
        t(key, params) { return I18n.t(this.lang, key, params); },
        n(v) { return I18n.number(this.lang, v); },
        d(v) { return I18n.digits(this.lang, v); },
        taka(v) { return I18n.taka(this.lang, v); },
        date(v) { return I18n.date(this.lang, v); },
        dateTime(v) { return I18n.dateTime(this.lang, v); },
        /** Picks the Bangla or English variant of a record field. */
        loc(row, en, bn) {
          if (!row) return '';
          return this.lang === 'bn' ? (row[bn] || row[en]) : row[en];
        },
        cname(c) { return this.loc(c, 'nameEn', 'nameBn'); },
        pname(u) { return this.loc(u, 'name', 'nameBn'); },
        setLang(lang) { this.lang = lang; I18n.setLang(lang); this.applyLang(); },
        applyLang() {
          document.documentElement.lang = this.lang;
          document.title = I18n.t(this.lang, 'app_name');
        },

        /* ------------------------------------------------- state & routing */
        refresh() {
          const had = !!this.user;
          this.user = Store.currentUser();
          this.accounts = Store.demoAccounts();
          this.accountCompanies = Store.demoCompanies();
          this.company = Store.myCompany();
          this.data = Store.tenantData();
          const isSuper = this.user && this.user.role === 'super_admin';
          this.companies = isSuper ? Store.companies() : [];
          this.overview = isSuper ? Store.overview() : null;
          if (!this.companies.some((c) => c.id === this.backupCompanyId)) {
            this.backupCompanyId = this.companies.length ? this.companies[0].id : '';
          }
          if (!isSuper) this.resetImport();
          if (had && !this.user) { this.closeModal(); this.toast('e_session_ended', 'error'); }
          if (this.user && this.page === 'settlement') this.loadSettle();
          if (this.user && this.page === 'dispatch') this.loadDispatch();
        },
        navItems() {
          return this.user ? NAV[this.user.role].map(([id, icon]) => ({ id, icon })) : [];
        },
        icon(name) { return ICONS[name]; },
        route() {
          const wanted = location.hash.replace(/^#\/?/, '') || 'dashboard';
          const allowed = this.navItems().some((i) => i.id === wanted);
          this.page = allowed ? wanted : 'dashboard';
          if (this.user && !allowed) history.replaceState(null, '', '#/dashboard');
          this.clearFilters(); this.movView = null;
          if (this.pendingNav) { Object.assign(this, this.pendingNav); this.pendingNav = null; }
          this.filtersOpen = false; this.ordMenu = {};
          /* Delivery man: open on the orders still to deliver, so the day's work is the first thing on screen. */
          if (this.user && this.user.role === 'delivery' && this.page === 'deliveries' && this.statusFilter === 'all' && !this.dateFrom && !this.dateTo && this.data.orders.some((o) => o.status === 'out_for_delivery')) this.statusFilter = 'out_for_delivery';
          if (this.page === 'settlement') this.loadSettle();
          if (this.page === 'dispatch') this.loadDispatch();
          if (this.page === 'plan') this.initPlanPage();
          this.moreMenu = false;
          this.closeModal();
          window.scrollTo(0, 0);
          if (this.focusOrderId) { const id = this.focusOrderId; this.focusOrderId = null; if (this.page === 'orders') setTimeout(() => this.revealOrder(id), 80); }
        },
        /* After saving an order: show it on the Orders page, scrolled into view, opened and highlighted. */
        revealOrder(id) {
          this.ordExp[id] = true;
          setTimeout(() => {
            const el = document.querySelector('[data-oid="' + id + '"]'); if (!el) return;
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('ox-focus'); setTimeout(() => el.classList.remove('ox-focus'), 4000);
          }, 60);
        },
        go(page) {
          if (location.hash === '#/' + page) this.route();
          else location.hash = '#/' + page;
        },

        /* ------------------------------------------------------------ auth */
        afterAuth() {
          this.loginForm = { phone: '', password: '' };
          this.loginError = ''; this.switcherOpen = false;
          this.resetImport();
          this.user = null; // avoids a false "session ended" while switching
          this.refresh();
          history.replaceState(null, '', '#/dashboard');
          this.route();
        },
        login() {
          try { Store.login(this.loginForm.phone, this.loginForm.password); this.afterAuth(); }
          catch (e) { this.loginError = this.errorKey(e); }
        },
        quickLogin(id) {
          try { Store.quickLogin(id); this.afterAuth(); }
          catch (e) { this.toast(this.errorKey(e), 'error'); }
        },
        logout() {
          Store.logout();
          this.user = null; this.switcherOpen = false;
          this.closeModal(); this.refresh();
          history.replaceState(null, '', location.pathname + location.search);
          this.page = 'dashboard';
        },

        reportDefinitions() {
          const bn=this.lang==='bn';
          return [
            ['stock',bn?'দৈনিক স্টক':'Daily Stock'],
            ['supplier',bn?'সরবরাহকারী লেজার ও বকেয়া':'Supplier Ledger & Payable'],
            ['salesman',bn?'সেলস রিপ্রেজেন্টেটিভ পারফরম্যান্স':'Sales Representative Performance'],
            ['delivery',bn?'ডেলিভারি ম্যান রিকনসিলিয়েশন':'Delivery Man Reconciliation'],
            ['delivery_plan',bn?'ডেলিভারি প্ল্যান (পণ্য অনুযায়ী)':'Delivery Plan (product-wise)'],
            ['delivery_summary',bn?'ডেলিভারি সামারি (দিন ও ডেলিভারি ম্যান অনুযায়ী)':'Delivery Summary (by day and delivery man)'],
            ['collection',bn?'কাস্টমার কালেকশন ও বকেয়া':'Customer Collection & Due'],
            ['sales',bn?'দৈনিক বিক্রয় ও VAT/Discount':'Daily Sales & VAT/Discount'],
            ['wastage',bn?'অপচয় ও ক্ষতি':'Wastage & Damage'],
            ['profit',bn?'লাভ ও ক্ষতি':'Profit & Loss'],
            ['product_profit',bn?'পণ্য অনুযায়ী লাভ-ক্ষতি':'Product-wise Profit & Loss'],
            ['batch_profit',bn?'ব্যাচ অনুযায়ী লাভ':'Batch-wise Profit'],
            ['batch_stock',bn?'ব্যাচ অনুযায়ী স্টক':'Batch-wise Stock']
          ].concat(this.user&&this.user.role==='owner'?[['cashbook',bn?'ক্যাশ বুক (অ্যাকাউন্ট অনুযায়ী)':'Cash Book (per account)'],['aging_customer',bn?'গ্রাহকের বকেয়া — বয়স অনুযায়ী':'Customer Dues by Age'],['aging_supplier',bn?'সরবরাহকারীর পাওনা — বয়স অনুযায়ী':'Supplier Payables by Age']]:[]).map(x=>({id:x[0],name:x[1]}));
        },
        setReportPeriod(period) {
          this.reportPeriod=period;
          const d=new Date(), iso=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;
          let from=new Date(d), to=new Date(d);
          if(period==='weekly') from.setDate(d.getDate()-6);
          if(period==='monthly') from=new Date(d.getFullYear(),d.getMonth(),1);
          this.reportFrom=iso(from); this.reportTo=iso(to);
        },
        /** The report period with a reversed range put the right way round (From later than To would show nothing). */
        reportBounds() { let f=this.reportFrom||'', t=this.reportTo||''; if(f&&t&&f>t) [f,t]=[t,f]; return [f,t]; },
        reportInRange(date) { const [f,t]=this.reportBounds(); return (!date || ((!f||date>=f) && (!t||date<=t))); },
        reportRows() {
          const d=this.data, money=n=>Number(n||0), users=d.users||[], products=d.products||[], customers=d.customers||[];
          const settlementsIn=(d.settlements||[]).filter(s=>this.reportInRange(s.date)), orders=(d.orders||[]).filter(o=>this.reportInRange(o.date)), payments=(d.payments||[]).filter(p=>this.reportInRange(p.date));
          const name=(id,field='nameEn')=>{const x=users.concat(d.suppliers||[],customers).find(v=>v.id===id);return x?(x[field]||x.nameEn||x.shopEn||x.name||id):id||'—';};
          const unitCost=id=>{const p=products.find(x=>x.id===id)||{};if(money(p.cost||p.purchasePrice))return money(p.cost||p.purchasePrice);const latest=(d.purchases||[]).filter(x=>Store.purchaseLines(x).some(l=>l.productId===id&&money(l.unitCost)>0)).sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0];return money(latest&&Store.purchaseLines(latest).find(l=>l.productId===id)?.unitCost);};
          // Batch costing: a line carries the cost of the batches it was drawn from; older lines fall back to the last purchase cost.
          const lineCogs=it=>it.cost!=null?money(it.cost):money(it.acceptedQty??it.qty)*unitCost(it.productId);
          const lineWaste=it=>it.wasteCost!=null?money(it.wasteCost):money(it.wastageQty)*unitCost(it.productId);
          const stockValue=p=>{const bs=(d.batches||[]).filter(b=>b.productId===p.id);return bs.length?bs.reduce((n,b)=>n+money(b.remaining)*money(b.unitCost),0):money(p.stock)*unitCost(p.id);};
          // a cancelled order is never a sale; only a delivered order has sold goods and cost (same rule as the ledger and the product-wise report)
          const live=orders.filter(o=>o.status!=='cancelled'), delivered=orders.filter(o=>o.status==='delivered');
          const [rFrom,rTo]=this.reportBounds();
          let rows=[], columns=[];
          switch(this.reportType) {
            case 'stock':
              columns=['SKU','Product','Unit','Stock','Reorder level','Stock value','Status'];
              rows=products.map(p=>{const st=this.stockState(p);return [p.sku,this.loc(p,'nameEn','nameBn'),p.unit,p.stock,p.reorderLevel,stockValue(p),st==='out'?this.t('st_out'):st==='low'?this.t('low_stock'):this.t('stk_in_stock')];});
              break;
            case 'batch_stock':
              columns=['SKU','Product','Batch','Received','Expiry','Qty in','Left','Unit cost','Stock value'];
              rows=(d.batches||[]).filter(b=>money(b.remaining)>0).sort((a,b)=>String(a.productId).localeCompare(String(b.productId))||String(a.date).localeCompare(String(b.date))).map(b=>{const p=products.find(x=>x.id===b.productId)||{};return [p.sku||'',this.loc(p,'nameEn','nameBn'),b.batchNo,b.date,b.expiry||'—',b.qty,b.remaining,money(b.unitCost),money(b.remaining)*money(b.unitCost)];});
              break;
            case 'product_profit': {
              columns=['SKU','Product','Sold','Revenue','COGS','Wastage loss','Profit / (Loss)','Margin'];
              const acc=new Map();
              orders.filter(o=>o.status==='delivered').forEach(o=>{
                const f=money(o.subtotal)>0?Math.max(0,money(o.subtotal)-money(o.discount))/money(o.subtotal):1;
                (o.items||[]).forEach(it=>{const q=money(it.acceptedQty??it.qty);const r=acc.get(it.productId)||{q:0,rev:0,cogs:0,waste:0};r.q+=q;r.rev+=q*money(it.price)*f;r.cogs+=lineCogs(it);r.waste+=lineWaste(it);acc.set(it.productId,r);});
              });
              const pct=(p,r)=>r>0?(Math.round(p/r*1000)/10)+'%':'—';
              rows=[...acc.entries()].map(([id,r])=>{const p=products.find(x=>x.id===id)||{};return [p.sku||'',this.loc(p,'nameEn','nameBn'),r.q,r.rev,r.cogs,r.waste,r.rev-r.cogs-r.waste,pct(r.rev-r.cogs-r.waste,r.rev)];}).sort((a,b)=>b[6]-a[6]);
              if(rows.length){const t=rows.reduce((n,r)=>[n[0]+r[3],n[1]+r[4],n[2]+r[5],n[3]+r[6]],[0,0,0,0]);rows.push(['',this.lang==='bn'?'মোট':'Total',rows.reduce((n,r)=>n+r[2],0),t[0],t[1],t[2],t[3],pct(t[3],t[0])]);}
              break;}
            case 'batch_profit':
              columns=['SKU','Product','Batch','Received','Unit cost','Qty in','Sold','Left','Revenue','COGS','Wastage loss','Profit / (Loss)'];
              rows=Store.batchReport(rFrom,rTo).filter(r=>r.soldQty>0||r.wasteQty>0).map(r=>[r.sku,this.lang==='bn'?r.nameBn:r.nameEn,r.batchNo,r.date,r.unitCost,r.qtyIn,r.soldQty,r.remaining,r.revenue,r.cogs,r.wasteCost,r.profit]);
              break;
            case 'supplier':
              columns=['Supplier','Opening due','Purchases','Payments','Returns','Refunds','Payable','Receivable'];
              rows=(d.suppliers||[]).map(s=>{const inR=x=>this.reportInRange(x.date), mine=a=>(a||[]).filter(x=>x.supplierId===s.id), sum=(a,f)=>a.reduce((n,x)=>n+money(f(x)),0), allRet=mine(d.stockAdjustments).filter(x=>x.kind==='return');const bal=money(s.openingDue)+sum(mine(d.purchases),x=>x.total||x.qty*x.unitCost)-sum(mine(d.supplierPayments),x=>x.amount)-sum(allRet,x=>money(x.amount)+money(x.vat))+sum(mine(d.supplierRefunds),x=>x.amount);return [this.loc(s,'nameEn','nameBn'),money(s.openingDue),sum(mine(d.purchases).filter(inR),x=>x.total||x.amount||x.qty*x.unitCost),sum(mine(d.supplierPayments).filter(inR),x=>x.amount),sum(allRet.filter(inR),x=>money(x.amount)+money(x.vat)),sum(mine(d.supplierRefunds).filter(inR),x=>x.amount),Math.max(0,bal),Math.max(0,-bal)];});
              break;
            case 'salesman':
              columns=['Sales Representative','Orders','Gross sales','Discount','VAT','Net sales','Collected'];
              rows=users.filter(u=>u.role==='salesman').map(u=>{const os=live.filter(o=>o.salesmanId===u.id),ps=payments.filter(p=>os.some(o=>o.id===p.orderId));return [this.pname(u),os.length,os.reduce((n,o)=>n+money(o.subtotal),0),os.reduce((n,o)=>n+money(o.discount),0),os.reduce((n,o)=>n+money(o.vat),0),os.reduce((n,o)=>n+money(o.netBill??o.total),0),ps.reduce((n,p)=>n+money(p.amount),0)];});
              break;
            case 'delivery':
              columns=['Delivery Man','Orders','Accepted value','Good return','Wastage','Collected'];
              rows=users.filter(u=>u.role==='delivery').map(u=>{const os=orders.filter(o=>o.deliveryManId===u.id&&o.status==='delivered');return [this.pname(u),os.length,os.reduce((n,o)=>n+(o.items||[]).reduce((a,it)=>a+money(it.acceptedQty??it.qty)*money(it.price),0),0),os.reduce((n,o)=>n+money(o.goodReturnValue),0),os.reduce((n,o)=>n+money(o.wastageValue),0),payments.filter(p=>p.collectedBy===u.id).reduce((n,p)=>n+money(p.amount),0)];});
              break;
            case 'delivery_plan': {
              /* flat copy of the plan report for the CSV: the summary first, then each delivery man (the screen shows them as separate tables) */
              const bnp=this.lang==='bn', pr=this.planReport();
              columns=[bnp?'ডেলিভারি ম্যান':'Delivery Man',bnp?'পণ্য':'Product',bnp?'একক':'Unit',bnp?'পরিমাণ':'Quantity'];
              rows=pr.summary.map(r=>[bnp?'সব ডেলিভারি ম্যান (মোট)':'All delivery men (summary)',r.name,r.unit,r.qty])
                .concat(pr.drivers.flatMap(m=>m.rows.map(r=>[m.name,r.name,r.unit,r.qty])));
              break; }
            case 'delivery_summary':
              columns=['Date','Delivery Man','Orders sent','Delivered','Still out','Sent value','Delivered value','Good return','Wastage','Collected','Unpaid'];
              try { rows=Store.deliverySummary({from:rFrom,to:rTo}).map(r=>[r.date,this.lang==='bn'?(r.nameBn||r.name):r.name,r.sent,r.delivered,r.out,r.sentValue,r.deliveredValue,r.goodReturn,r.wastage,r.collected,r.unpaid]); } catch(e) { rows=[]; }
              break;
            case 'collection':
              columns=['Customer','Phone','Opening/current due','Collected in period'];
              rows=customers.filter(c=>!c.walkIn).map(c=>[this.loc(c,'shopEn','shopBn'),c.phone,money(c.due),payments.filter(p=>p.customerId===c.id).reduce((n,p)=>n+money(p.amount),0)]);
              break;
            case 'sales':
              columns=['Date','Orders','Subtotal','Discount','VAT','Net sales','Paid'];
              rows=[...new Set(live.map(o=>o.date))].sort().map(date=>{const os=live.filter(o=>o.date===date);return [date,os.length,os.reduce((n,o)=>n+money(o.subtotal),0),os.reduce((n,o)=>n+money(o.discount),0),os.reduce((n,o)=>n+money(o.vat),0),os.reduce((n,o)=>n+money(o.netBill??o.total),0),payments.filter(p=>os.some(o=>o.id===p.orderId)).reduce((n,p)=>n+money(p.amount),0)];});
              break;
            case 'wastage':
              columns=['Date','Order','Customer','Product','Wastage qty','Wastage loss'];
              rows=orders.flatMap(o=>(o.items||[]).filter(it=>money(it.wastageQty)>0).map(it=>[o.date,o.number,this.cname(customers.find(c=>c.id===o.customerId)),this.loc(products.find(p=>p.id===it.productId)||{},'nameEn','nameBn'),it.wastageQty,lineWaste(it)]))
                .concat(settlementsIn.flatMap(s=>(s.adjustments||[]).filter(x=>x.kind==='wastage').map(x=>[s.date,s.number,this.cname(customers.find(c=>c.id===x.customerId)),this.loc(products.find(p=>p.id===x.productId)||{},'nameEn','nameBn'),x.qty,money(x.cost)])));
              break;
            case 'cashbook': {
              columns=['Date','Type','Details','In','Out','Balance'];
              try { const acct=this.reportAccount||((this.pocketRows()[0]||{}).method)||'cash', cb=Store.cashBook(acct,rFrom,rTo); rows=cb.rows.map(r=>[r.date,r.type,r.details,r.in||'',r.out||'',r.balance]); } catch(e) { rows=[]; }
              break; }
            case 'aging_customer': case 'aging_supplier': {
              columns=[this.reportType==='aging_customer'?'Customer':'Supplier','Phone','0–30 days','31–60 days','61–90 days','Over 90 days','Total','Advance / credit'];
              try { rows=Store.agingReport(this.reportType==='aging_customer'?'customer':'supplier',rTo).map(r=>[this.lang==='bn'?r.nameBn:r.name,r.phone,r.b[0],r.b[1],r.b[2],r.b[3],r.total,r.advance]); } catch(e) { rows=[]; }
              break; }
            case 'profit':
              columns=['Date','Net sales ex-VAT','COGS','Wastage loss','Profit / (Loss)'];
              /* old-sale return / wastage from delivery settlements: sales reversed by the credited amount; returned stock reverses its cost */
              rows=[...new Set(delivered.map(o=>o.date).concat(settlementsIn.map(s=>s.date)))].sort().map(date=>{const os=delivered.filter(o=>o.date===date), ss=settlementsIn.filter(s=>s.date===date);const adj=ss.flatMap(s=>s.adjustments||[]);const net=os.reduce((n,o)=>n+Math.max(0,money(o.netBill??o.total)-money(o.vat)),0)-adj.reduce((n,x)=>n+money(x.amount),0);const cogs=os.reduce((n,o)=>n+(o.items||[]).reduce((a,it)=>a+lineCogs(it),0),0)-adj.filter(x=>x.kind==='return').reduce((n,x)=>n+money(x.cost),0);const loss=os.reduce((n,o)=>n+(o.items||[]).reduce((a,it)=>a+lineWaste(it),0),0);return [date,net,cogs,loss,net-cogs-loss];});
              break;
          }
          if(this.lang==='bn') {
            const labels={'Status':'অবস্থা','Date':'তারিখ','Type':'ধরন','Details':'বিবরণ','In':'জমা','Out':'খরচ','Balance':'স্থিতি','Phone':'ফোন','0–30 days':'০–৩০ দিন','31–60 days':'৩১–৬০ দিন','61–90 days':'৬১–৯০ দিন','Over 90 days':'৯০ দিনের বেশি','Total':'মোট','Advance / credit':'অগ্রিম / ক্রেডিট','Customer':'গ্রাহক','SKU':'কোড','Product':'পণ্য','Unit':'একক','Stock':'স্টক','Reorder level':'পুনঃঅর্ডার সীমা','Stock value':'স্টক মূল্য','Supplier':'সরবরাহকারী','Opening due':'প্রারম্ভিক বকেয়া','Purchases':'ক্রয়','Payments':'পরিশোধ','Payable':'পরিশোধযোগ্য','Refunds':'ফেরত পাওয়া','Receivable':'সরবরাহকারীর কাছে পাওনা','Returns':'ফেরত','Sales Representative':'সেলস রিপ্রেজেন্টেটিভ','Orders':'অর্ডার','Gross sales':'মোট বিক্রয়','Discount':'ছাড়','VAT':'ভ্যাট','Net sales':'নেট বিক্রয়','Collected':'আদায়','Delivery Man':'ডেলিভারি ম্যান','Orders sent':'পাঠানো অর্ডার','Delivered':'ডেলিভারি হয়েছে','Still out':'এখনও বাইরে','Sent value':'পাঠানো মূল্য','Delivered value':'ডেলিভারি মূল্য','Unpaid':'বাকি','Accepted value':'গৃহীত পণ্যের মূল্য','Good return':'ভালো ফেরত','Wastage':'অপচয়','Customer':'গ্রাহক','Phone':'ফোন','Opening/current due':'বর্তমান বকেয়া','Collected in period':'সময়ে আদায়','Date':'তারিখ','Subtotal':'সাবটোটাল','Paid':'পরিশোধিত','Order':'অর্ডার','Wastage qty':'অপচয়ের পরিমাণ','Wastage loss':'অপচয় ক্ষতি','Net sales ex-VAT':'ভ্যাট বাদে নেট বিক্রয়','COGS':'বিক্রিত পণ্যের ব্যয়','Batch':'ব্যাচ','Margin':'মার্জিন','Received':'প্রাপ্তির তারিখ','Expiry':'মেয়াদ','Qty in':'আসা পরিমাণ','Left':'অবশিষ্ট','Unit cost':'প্রতি ইউনিট খরচ','Sold':'বিক্রিত','Revenue':'বিক্রয়','Profit / (Loss)':'লাভ / (ক্ষতি)'};
            columns=columns.map(c=>labels[c]||c);
          }
          // columns that hold counts/quantities (shown as plain numbers, not as taka)
          const qty={product_profit:[2],stock:[3,4],batch_stock:[5,6],batch_profit:[5,6,7],salesman:[1],delivery:[1],delivery_summary:[2,3,4],delivery_plan:[3],sales:[1],wastage:[4]}[this.reportType]||[];
          return {columns,rows,qty};
        },
        /** Reports grouped for the left-hand list (Sales, Stock, Money, People, Profit). Only reports this role can open. */
        reportGroups() {
          const bn = this.lang === 'bn', by = Object.fromEntries(this.reportDefinitions().map((d) => [d.id, d.name]));
          const G = [[bn ? 'বিক্রয়' : 'Sales', ['sales', 'collection']], [bn ? 'স্টক' : 'Stock', ['stock', 'batch_stock', 'wastage']], [bn ? 'টাকা' : 'Money', ['cashbook', 'supplier', 'aging_customer', 'aging_supplier']], [bn ? 'মানুষ' : 'People', ['delivery_plan', 'salesman', 'delivery', 'delivery_summary']], [bn ? 'লাভ' : 'Profit', ['profit', 'product_profit', 'batch_profit']]];
          return G.map((g) => ({ title: g[0], items: g[1].filter((id) => by[id]).map((id) => ({ id, name: by[id] })) })).filter((g) => g.items.length);
        },
        /** Delivery Plan report: how much of each product is planned / out for delivery in the period. Summary of all products first, then one table per delivery man.
            Uses the report period and the delivery-man filter; the search box matches a product or a delivery man. */
        planReport() {
          void this.data.orders;   // re-run when the data is refreshed
          const [f,t]=this.reportBounds(), id=this.reportDriver, q=(this.reportQuery||'').trim().toLowerCase();
          let p=null; try { p=Store.deliveryPlan({from:f,to:t,deliveryManId:(!id||id==='all')?'':id}); } catch(e) { p=null; }
          if(!p) return {orders:0,summary:[],drivers:[]};
          const hit=(r)=>!q||r.name.toLowerCase().includes(q);
          const drivers=p.drivers.map(m=>{ const name=this.driverName(m.deliveryManId), all=this.planProducts(m.products), mine=!q||name.toLowerCase().includes(q);
            return {deliveryManId:m.deliveryManId,name,orders:m.orders,rows:mine?all:all.filter(hit)}; }).filter(m=>m.rows.length).sort((a,b)=>a.name.localeCompare(b.name));
          return {orders:p.orders,summary:this.planProducts(p.products).filter(hit),drivers};
        },
        s2ReportDriver() {
          const all=[{id:'all',text:this.bl('All delivery men','সব ডেলিভারি ম্যান')}].concat((this.data.users||[]).filter(x=>x.role==='delivery').map(u=>({id:u.id,text:this.pname(u)})));
          return this.s2Field(this,'reportDriver',all,{label:this.bl('Delivery Man','ডেলিভারি ম্যান'),placeholder:this.bl('Delivery Man','ডেলিভারি ম্যান'),search:false});
        },
        /** One day for the report (Today / Tomorrow buttons of the Delivery Plan report). */
        setReportDay(k) { const d=this.dispatchDay(k); this.reportPeriod='custom'; this.reportFrom=d; this.reportTo=d; },
        setReportType(id) { this.reportType = id; this.reportQuery = ''; },
        s2ReportType() {
          return this.s2Field(this, 'reportType', this.reportDefinitions().map((d) => ({ id: d.id, text: d.name })), { label: this.bl('Report', 'রিপোর্ট'), search: false, onSet: () => { this.reportQuery = ''; } });
        },
        /** What the Reports page shows: search-filtered rows, 4 summary tiles, a totals row and which columns are numbers. */
        reportView() {
          const r = this.reportRows(), bn = this.lang === 'bn', q = (this.reportQuery || '').trim().toLowerCase();
          const isTotal = (row) => row.some((c) => c === 'Total' || c === 'মোট');
          const data = r.rows.filter((row) => !isTotal(row));
          const shown = q ? data.filter((row) => row.join(' ').toLowerCase().includes(q)) : r.rows;
          const shownData = shown.filter((row) => !isTotal(row));
          const SUM = { stock: [3, 5], batch_stock: [6, 8], product_profit: [3, 4, 6], batch_profit: [8, 9, 11], supplier: [2, 3, 6], salesman: [2, 5, 6], delivery: [1, 5], delivery_summary: [2, 6, 9, 3, 4, 5, 7, 8, 10], collection: [2, 3], sales: [2, 5, 6], wastage: [4, 5], cashbook: [3, 4], aging_customer: [6, 5, 2], aging_supplier: [6, 5, 2], profit: [1, 2, 4] };
          const cols = SUM[this.reportType] || [];
          const fmt = (i, v) => (r.qty.includes(i) ? this.n(v) : this.taka(v));
          const sum = (i) => shownData.reduce((a, row) => a + (typeof row[i] === 'number' ? row[i] : 0), 0);
          const tiles = [{ l: bn ? 'রেকর্ড' : 'Records', v: this.n(shownData.length) }].concat(cols.slice(0, 3).map((i) => ({ l: r.columns[i], v: fmt(i, sum(i)) })));
          const hasFoot = this.reportType !== 'product_profit' && cols.length && shownData.length;
          const footNum = hasFoot ? r.columns.map((c, i) => (i === 0 ? (bn ? 'মোট' : 'Total') : cols.includes(i) ? sum(i) : '')) : null;   // numbers, for the CSV
          const foot = footNum ? footNum.map((v, i) => (typeof v === 'number' ? fmt(i, v) : v)) : null;
          const num = r.columns.map((c, i) => { const v = (shownData.find((row) => row[i] !== '' && row[i] != null) || [])[i]; return typeof v === 'number' || (typeof v === 'string' && /^-?[\d.,]+%$/.test(v)); });
          return { columns: r.columns, rows: shown, qty: r.qty, tiles, foot, footNum, num, count: shownData.length };
        },
        /** Compact CSV: exactly what the screen shows (search applied, totals row), numbers rounded (money to the paisa, quantities to 3 places) and no spreadsheet formulas. */
        reportExportCsv() {
          const v=this.reportView(), [f,t]=this.reportBounds();
          const cell=(x,i)=>{
            if(typeof x==='number'){ if(!Number.isFinite(x)) return ''; const k=v.qty.includes(i)?1000:100; return String(Math.round(x*k)/k); }
            let str=String(x==null?'':x); if(/^[=+\-@\t\r]/.test(str) && !/^-?[\d.,]+%?$/.test(str)) str="'"+str;   // a text cell must never start a formula
            return '"'+str.replace(/"/g,'""')+'"';
          };
          const lines=[v.columns.map((c)=>cell(String(c),-1))].concat(v.rows.map(row=>row.map(cell)));
          if(v.footNum) lines.push(v.footNum.map(cell));
          const csv='\uFEFF'+lines.map(r=>r.join(',')).join('\r\n');
          const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='dealer-report-'+this.reportType+'-'+(f||'start')+(t&&t!==f?'_'+t:'')+'.csv';a.click();URL.revokeObjectURL(url);
        },
        printReport() { window.print(); },
        resetDemo() {
          if (!window.confirm(this.t('reset_confirm'))) return;
          this.guard(() => { Store.resetDemo(); this.logout(); this.toast('ok_reset'); });
        },
        /** Demo-account group shown in the login tabs (defaults to the first company). */
        activeGroup() {
          const groups = this.accountGroups();
          return groups.find((g) => g.id === this.demoTab) || groups[1] || groups[0];
        },
        accountGroups() {
          const platform = { id: 'platform', company: null, users: this.accounts.filter((u) => !u.companyId) };
          return [platform].concat(this.accountCompanies.map((c) => ({
            id: c.id, company: c,
            users: this.accounts.filter((u) => u.companyId === c.id && u.active)
              .sort((a, b) => this.roles.indexOf(a.role) - this.roles.indexOf(b.role))
          })));
        },



        loadOpening() { if (this.user && this.user.role === 'owner') { const o = Store.accountOpeningGet(); this.obForm = { month: o.month, cash: Object.assign({}, o.cash) }; } },
        dpOpeningMonth() { const c = this.dpMonth(this.obForm, 'month'); c.max = Store.localDate().slice(0, 7); return c; },   // an opening balance cannot start in a month that has not begun
        saveOpening() { this.errors = {}; this.formError = ''; this.guard(() => { Store.accountOpeningSave(this.obForm); this.loadOpening(); this.loadAcReport(); this.toast('ob_saved'); }); },
        companyMethods() {
          const base = this.accountKeys((this.company && this.company.paymentMethods) || []);
          const extra = Object.keys((this.obForm && this.obForm.cash) || {}).filter((k) => Number(this.obForm.cash[k]) && !base.includes(k));
          return base.concat(extra);
        },
        /* ---- payment accounts: a method type expands to one entry per active account ('bkash:pa_x'); a type with no accounts stays plain ---- */
        accountsOf(type) { return (this.data.paymentAccounts || []).filter((a) => a.method === type).sort((a, b) => a.name.localeCompare(b.name)); },
        accountKeys(types) { const out = []; (types || []).forEach((m) => { const act = this.accountsOf(m).filter((a) => a.active !== false); if (act.length) act.forEach((a) => out.push(m + ':' + a.id)); else out.push(m); }); return out; },
        pmLabel(m) {
          m = String(m || ''); const i = m.indexOf(':'), type = i < 0 ? m : m.slice(0, i), base = this.t('pm_' + type);
          if (i >= 0) { const a = (this.data.paymentAccounts || []).find((x) => x.id === m.slice(i + 1)); return a ? base + ' · ' + a.name : base; }
          return this.accountsOf(type).length ? base + ' · ' + this.t('pa_unassigned') : base;
        },
        /* ---- transfers between accounts ---- */
        pocketRows() { void this.data; try { return Store.pocketBalances(); } catch (e) { return []; } },
        retiredMethod(m) { const s = String(m == null ? '' : m), i = s.indexOf(':'); if (i < 0) return false; const a = (this.data.paymentAccounts || []).find((x) => x.id === s.slice(i + 1)); return !!a && a.active === false; },
        /** Pockets that can take part in a NEW entry: a switched-off account is left out (it can still be the FROM side of a transfer). */
        livePockets() { return this.pocketRows().filter((r) => !this.retiredMethod(r.method)); },
        pocketBalance(k) { const r = this.pocketRows().find((x) => x.method === k); return r ? r.balance : 0; },
        openTransfer() { this.errors = {}; this.formError = ''; const r = this.pocketRows(); this.transferForm = { fromMethod: r[0] ? r[0].method : '', toMethod: ((this.livePockets().find((x) => x.method !== (r[0] ? r[0].method : '')) || {}).method) || '', amount: '', date: Store.localDate(), note: '' }; this.modal = 'transfer'; },
        saveTransfer() { const f = this.transferForm; this.guard(() => { Store.transferMoney({ fromMethod: f.fromMethod, toMethod: f.toMethod, amount: f.amount === '' ? NaN : Number(f.amount), date: f.date, note: f.note }); this.closeModal(); this.refresh(); this.toast('ok_transfer_saved'); }); },
        transferDateConfig() { return this.dpPastDate(this.transferForm, 'date'); },
        /* ---- owner withdrawals ---- */
        openWithdraw() { this.errors = {}; this.formError = ''; const r = this.pocketRows(); this.withdrawForm = { method: (this.livePockets()[0] || {}).method || '', amount: '', date: Store.localDate(), note: '' }; this.modal = 'withdraw'; },
        saveWithdraw() { const f = this.withdrawForm; this.guard(() => { Store.withdrawMoney({ method: f.method, amount: f.amount === '' ? NaN : Number(f.amount), date: f.date, note: f.note }); this.closeModal(); this.refresh(); this.toast('ok_withdraw_saved'); }); },
        withdrawDateConfig() { return this.dpPastDate(this.withdrawForm, 'date'); },
        sortedWithdrawals() { return (this.data.ownerWithdrawals || []).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))); },
        openCapital() { this.errors = {}; this.formError = ''; const r = this.pocketRows(); this.capitalForm = { method: (this.livePockets()[0] || {}).method || '', amount: '', date: Store.localDate(), note: '' }; this.modal = 'capital'; },
        saveCapital() { const f = this.capitalForm; this.guard(() => { Store.introduceCapital({ method: f.method, amount: f.amount === '' ? NaN : Number(f.amount), date: f.date, note: f.note }); this.closeModal(); this.refresh(); this.toast('ok_capital_saved'); }); },
        capitalDateConfig() { return this.dpPastDate(this.capitalForm, 'date'); },
        sortedCapital() { return (this.data.ownerCapital || []).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))); },
        loadVatReturn() { this.guard(() => { this.vr = Store.vatReturn(this.vrMonth); }); },
        setVrMonth(v) { this.vrMonth = v; this.loadVatReturn(); },
        openVat() { this.errors = {}; this.formError = ''; const r = this.pocketRows(); let due = 0; try { due = Math.max(0, Store.vatReturn(Store.localDate().slice(0,7)).closing); } catch (e) { /* hint only */ } this.vatForm = { method: r[0] ? r[0].method : '', amount: due || '', due, date: Store.localDate(), note: '' }; this.modal = 'vat'; },
        saveVat() { const f = this.vatForm; this.guard(() => { Store.payVat({ method: f.method, amount: f.amount === '' ? NaN : Number(f.amount), date: f.date, note: f.note }); this.closeModal(); this.refresh(); if (this.page === 'vatreturn') this.loadVatReturn(); this.toast('ok_vat_saved'); }); },
        vatDateConfig() { return this.dpPastDate(this.vatForm, 'date'); },
        sortedVat() { return (this.data.vatPayments || []).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))); },
        openWriteOff(c) { this.errors = {}; this.formError = ''; this.dueCustomer = c; this.woForm = { amount: Number(c.due) || 0, date: Store.localDate(), note: '' }; this.modal = 'writeoff'; },
        saveWriteOff() { this.errors = {}; if (this.guard(() => { Store.writeOffCustomerDue(this.dueCustomer.id, this.woForm); })) { this.refresh(); this.closeModal(); this.toast('ok_writeoff_saved'); } },
        openBillPay(x) { this.errors = {}; this.formError = ''; this.billPayForm = { id: x.id, name: x.name, amount: x.amount, method: 'cash', date: Store.localDate() }; this.modal = 'bill_pay'; },
        saveBillPay() { const f = this.billPayForm; this.guard(() => { Store.payUtilityBill(f.id, { method: f.method, date: f.date }); this.accDone(); this.toast('ok_bill_paid'); }); },
        sortedTransfers() { return (this.data.accountTransfers || []).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))); },
        /* ---- partners & profit distribution ---- */
        sortedPartners() { return (this.data.partners || []).slice().sort((a, b) => a.name.localeCompare(b.name)); },
        partnerName(id) { const x = (this.data.partners || []).find((p) => p.id === id); return x ? this.loc(x, 'name', 'nameBn') : '—'; },
        shareTotal() { return Math.round((this.data.partners || []).filter((x) => x.active !== false).reduce((n, x) => n + Number(x.share || 0), 0) * 100) / 100; },
        profitNow() { void this.data; try { return Store.profitSummary(Store.localDate().slice(0, 7)); } catch (e) { return { monthProfit: 0, cumulativeProfit: 0, distributed: 0, undistributed: 0 }; } },
        partnerPaid(id) { return (this.data.partnerDistributions || []).filter((x) => x.partnerId === id).reduce((n, x) => n + Number(x.amount), 0); },
        partnerEntitled(p) { return Math.round(Math.max(0, this.profitNow().cumulativeProfit) * Number(p.share || 0)) / 100; },
        sortedDistributions() { return (this.data.partnerDistributions || []).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))); },
        openPartner(x) { this.errors = {}; this.formError = ''; this.partnerForm = x ? Object.assign({}, x) : { name: '', nameBn: '', phone: '', share: '', active: true }; this.modal = 'partner'; },
        savePartnerForm() { const f = this.partnerForm; this.guard(() => { Store.savePartner(Object.assign({}, f, { share: f.share === '' ? NaN : Number(f.share) })); this.closeModal(); this.refresh(); this.toast('ok_partner_saved'); }); },
        openDistribute() {
          this.errors = {}; this.formError = ''; const m = Store.localDate().slice(0, 7), r = this.pocketRows(), sum = Store.profitSummary(m);
          this.distForm = { month: m, amount: Math.max(0, sum.monthProfit > 0 ? sum.monthProfit : sum.undistributed), method: (this.livePockets()[0] || {}).method || '', date: Store.localDate(), note: '' }; this.modal = 'distribute';
        },
        distSummary() { void this.data; try { return Store.profitSummary(this.distForm.month); } catch (e) { return { monthProfit: 0, cumulativeProfit: 0, distributed: 0, undistributed: 0 }; } },
        distSplit() {
          const list = (this.data.partners || []).filter((x) => x.active !== false && Number(x.share) > 0), amt = Math.round(Number(this.distForm.amount || 0) * 100) / 100;
          if (!list.length || !(amt > 0)) return list.map((x) => ({ id: x.id, name: this.loc(x, 'name', 'nameBn'), share: x.share, amount: 0 }));
          const parts = list.map((x) => Math.floor(amt * Number(x.share)) / 100); let big = 0; list.forEach((x, i) => { if (Number(x.share) > Number(list[big].share)) big = i; });
          parts[big] = Math.round((parts[big] + amt - parts.reduce((n, v) => n + v, 0)) * 100) / 100;
          return list.map((x, i) => ({ id: x.id, name: this.loc(x, 'name', 'nameBn'), share: x.share, amount: Math.round(parts[i] * 100) / 100 }));
        },
        saveDistribute() { const f = this.distForm; this.guard(() => { Store.distributeProfit({ month: f.month, amount: f.amount === '' ? NaN : Number(f.amount), method: f.method, date: f.date, note: f.note }); this.closeModal(); this.refresh(); this.toast('ok_distribute_saved'); }); },
        distMonthConfig() { return this.dpMonth(this.distForm, 'month'); },
        distDateConfig() { return this.dpPastDate(this.distForm, 'date'); },
        sortedAccounts() { return (this.data.paymentAccounts || []).slice().sort((a, b) => a.method.localeCompare(b.method) || a.name.localeCompare(b.name)); },
        openPayAccount(a) { this.errors = {}; this.formError = ''; this.payAccountForm = a ? Object.assign({}, a) : { method: 'bkash', name: '', number: '', active: true, openingBalance: '', openingMonth: Store.localDate().slice(0, 7) }; this.modal = 'payAccount'; },
        savePayAccountForm() { this.guard(() => { Store.savePaymentAccount(this.payAccountForm); this.closeModal(); this.refresh(); this.toast('ok_account_saved'); }); },
        bottomItems() { const a = this.navItems(); return a.length > 5 ? a.slice(0, 4) : a; },
        moreItems() { const a = this.navItems(); return a.length > 5 ? a.slice(4) : []; },
        /** Sidebar group open/closed. A group that holds the current page never stays hidden. Choice is remembered on this device. */
        navIsOpen(g) { return !g.label || !this.navClosed.includes(g.key) || g.items.some((i) => i.id === this.page); },
        navToggle(g) {
          this.navClosed = this.navClosed.includes(g.key) ? this.navClosed.filter((k) => k !== g.key) : [...this.navClosed, g.key];
          try { localStorage.setItem('dealerApp.navClosed', JSON.stringify(this.navClosed)); } catch (e) { /* private mode: still works for this session */ }
        },
        /** Menu items split into labelled groups. Short menus (sales rep, delivery man, super admin) stay one flat list. */
        navGroups(items) {
          const all = this.navItems();
          if (all.length <= 8) return [{ key: 'flat', label: '', items }];
          const grouped = new Set(NAV_GROUPS.flatMap((g) => g[1]));
          const pick = (list) => items.filter((i) => list.includes(i.id)).sort((a, b) => list.indexOf(a.id) - list.indexOf(b.id));
          const out = [{ key: 'top', label: '', items: items.filter((i) => i.id === 'dashboard') }];
          NAV_GROUPS.forEach(([label, list]) => out.push({ key: label, label, items: pick(list) }));
          out.push({ key: 'end', label: '', items: items.filter((i) => i.id !== 'dashboard' && !grouped.has(i.id)) });
          return out.filter((g) => g.items.length);
        },
        moreActive() { return this.moreItems().some((i) => i.id === this.page); },
        /* ----------------------------------------- accounts: process -> view (Income Statement / Balance Sheet) */
        loadAcReport() {
          if (!this.user || this.user.role !== 'owner') return;
          this.acStatus = Store.accountReportStatus(this.accountMonth);
          this.acReport = this.acStatus.processed ? Store.accountReport(this.accountMonth) : null;
        },
        processAccounts() {
          const s = this.acStatus; if (!s || !s.canProcess) return;
          if (s.processed && !window.confirm(this.t('ac_confirm'))) return;
          this.guard(() => { Store.processAccountReports(this.accountMonth); this.loadAcReport(); this.toast('ok_ac_processed'); });
        },
        acNote() {
          const s = this.acStatus; if (!s) return '';
          if (s.month > Store.localDate().slice(0, 7)) return this.t('ac_future');
          if (!s.openingSet) return this.t('ac_need_opening');
          return s.canProcess ? this.t('ac_window', { d: this.fmtDate(s.deadline) }) : this.t('ac_locked', { d: this.fmtDate(s.deadline) });
        },
        fmtDate(iso) { return I18n.date(this.lang, iso); },
        acBy() { const r = this.acReport; return r ? (this.lang === 'bn' ? (r.log && r.log[0] && r.log[0].nameBn) || r.lastByName : r.lastByName) : ''; },
        acMethodRows() { return ((this.acReport && this.acReport.balance.cash) || []); },
        /* super admin */
        loadArRows() { if (!this.user || this.user.role !== 'super_admin') return; if (!this.arCompanyId && this.companies.length) this.arCompanyId = this.companies[0].id; this.arRows = this.arCompanyId ? Store.adminAccountReports(this.arCompanyId) : []; },
        s2ArCompany() { return { value: this.arCompanyId, set: (v) => { this.arCompanyId = v; this.loadArRows(); }, label: this.t('company'), items: this.companies.map((c) => ({ id: c.id, text: this.cname(c) + ' (' + c.code + ')' })) }; },
        runArReprocess(month) {
          const m = month || this.arMonth;
          if (!this.arCompanyId || !window.confirm(this.t('ar_confirm', { m: this.monthLabel(m) }))) return;
          this.guard(() => { Store.adminReprocessAccounts(this.arCompanyId, m); this.loadArRows(); this.toast('ok_ac_processed'); });
        },
        /* ----------------------------------------- utilities & depreciation */
        loadAccountMonth() { this.accountData=Store.accountMonth(this.accountMonth); this.accountStatement=this.user&&this.user.role==='owner'?Store.monthlyAccountStatement(this.accountMonth):null; this.accountReviewed=false; },
        accountTotals() { return {utilities:(this.accountData.utilities||[]).reduce((s,x)=>s+Number(x.amount||0),0),depreciation:(this.accountData.depreciation||[]).reduce((s,x)=>s+Number(x.amount||0),0)}; },
        accTab: 'costs',
        accStats() { const d=this.accountData, tpl=(d.templates||[]).filter(x=>x.active!==false&&(x.type||'fixed')==='fixed'), as=d.assets||[]; return {tplCount:tpl.length, tplTotal:tpl.reduce((s,x)=>s+Number(x.amount||0),0), assetCount:as.length, assetCost:as.reduce((s,x)=>s+Number(x.purchaseCost||0),0)}; },
        assetName(id) { const a=((this.accountData.assets)||[]).find(x=>x.id===id); return a?this.loc(a,'name','nameBn'):'—'; },
        assetRate(a) { return a.rateMode==='percent' ? this.n(a.ratePercent)+'%' : this.taka(a.monthlyAmount); },
        accAdd() { ({costs:()=>this.openUtilityCost(), rec:()=>this.openUtilityTemplate(), assets:()=>this.openAsset(), dep:()=>this.openDepreciation()})[this.accTab](); },
        openUtilityTemplate(x) { this.errors={}; this.formError=''; this.utilityTemplateForm=x?Object.assign({description:'',type:'fixed'},x,{type:x.type||'fixed',startMonth:x.startMonth||String(x.createdAt||'').slice(0,7)||this.accountMonth}):{name:'',nameBn:'',description:'',type:'fixed',amount:0,method:'cash',startMonth:this.accountMonth,active:true}; this.modal='util_template'; },
        utType(u) { return (u&&u.type)||'fixed'; },
        utilityHeads() { return (this.accountData.templates||[]).filter(x=>x.active!==false); },
        s2UtilType() { return this.s2Field(this.utilityTemplateForm, 'type', [{id:'fixed',text:this.t('ut_type_fixed')},{id:'monthly',text:this.t('ut_type_monthly')}], { label: this.t('ut_f_utype'), search: false }); },
        s2Utility() { return this.s2Field(this.utilityCostForm, 'templateId', [{id:'none',text:this.t('ut_other')}].concat(this.utilityHeads().map(h=>({id:h.id,text:this.loc(h,'name','nameBn')+' · '+this.t('ut_tag_'+this.utType(h))}))), { label: this.t('ut_f_utility'), onSet: (v)=>{ const f=this.utilityCostForm; if(v==='none') return; const h=(this.accountData.templates||[]).find(x=>x.id===v); if(h){ f.name=h.name; f.nameBn=h.nameBn; f.method=h.method; if(!Number(f.amount)) f.amount=h.amount; } } }); },
        openUtilityCost(x) { this.errors={}; this.formError=''; this.utilityCostForm=x?Object.assign({},x,{templateId:x.templateId||'none'}):{templateId:'none',name:'',nameBn:'',month:this.accountMonth,date:this.accountMonth+'-01',amount:0,method:'cash',note:'',kind:'oneoff',unpaid:false}; if(x) this.utilityCostForm.unpaid=x.status==='unpaid'; this.modal='util_cost'; },
        openAsset(x) { this.errors={}; this.formError=''; const rows=this.pocketRows(), first=rows[0]?rows[0].method:'__opening'; this.assetForm=x?Object.assign({},x,{payFrom:x.payMode==='account'&&x.payMethod?x.payMethod:(x.payMode==='owner'?'__owner':'__opening')}):{name:'',nameBn:'',purchaseCost:0,purchaseDate:Store.localDate(),rateMode:'amount',monthlyAmount:0,ratePercent:0,active:true,payFrom:first}; this.modal='asset'; },
        openDepreciation(x) { this.errors={}; this.formError=''; this.depreciationForm=x?Object.assign({},x):{assetId:'',month:this.accountMonth,date:this.accountMonth+'-01',amount:0,note:''}; this.modal='depreciation'; },
        accDone() { this.closeModal(); this.refresh(); this.loadAccountMonth(); this.toast('ok_acc_saved'); },
        saveUtilityTemplateForm() { this.guard(()=>{Store.saveUtilityTemplate(this.utilityTemplateForm);this.accDone();}); },
        saveUtilityCostForm() { this.guard(()=>{const f=this.utilityCostForm;Store.saveUtilityCost(Object.assign({},f,{month:this.accountMonth,status:f.unpaid?'unpaid':'paid',templateId:f.templateId==='none'?'':f.templateId}));this.accDone();}); },
        saveAssetForm() { const f=this.assetForm, pf=f.payFrom||'__opening', payMode=pf==='__owner'?'owner':(pf==='__opening'?'opening':'account'); this.guard(()=>{Store.saveFixedAsset(Object.assign({},f,{payMode,payMethod:payMode==='account'?pf:''}));this.accDone();}); },
        saveDepreciationForm() { this.guard(()=>{Store.saveDepreciationEntry(Object.assign({},this.depreciationForm,{month:this.accountMonth}));this.accDone();}); },
        printAccountStatement() { window.print(); },
        closeAccountMonth() { if(!this.user||this.user.role!=='owner'){this.toast('e_forbidden','error');return;} if(!this.accountReviewed){this.toast('account_review_required','error');return;} if(!window.confirm(this.t('ma_confirm')))return; this.errors={}; this.guard(()=>{Store.closeAccountsMonth(this.accountMonth);this.loadAccountMonth();}); if(this.errors&&this.errors.month) this.toast(this.errors.month,'error'); },

        /* --------------------------------------------------------- helpers */
        /* ------------------------------------------------ employee & payroll */
        payMonth: Store.localDate().slice(0,7), empFilter: 'all', empTab: 'salary',
        emps() { return this.data.employees||[]; },
        empById(id) { return this.emps().find(e=>e.id===id); },
        selEmp() { return this.empById(this.selectedEmployee); },
        emp() { return this.selEmp() || {id:'',name:'',nameBn:'',baseSalary:0,phone:'',designation:'',role:''}; },
        monthLabel(m) { const [y,mo]=String(m||'').split('-').map(Number); if(!y||!mo) return ''; return new Date(y,mo-1,1).toLocaleDateString(this.lang==='bn'?'bn-BD':'en-GB',{month:'short',year:'numeric'}); },
        employeeOutstanding(id) { const advances=(this.data.salaryAdvances||[]).filter(x=>x.employeeId===id).reduce((s,x)=>s+Number(x.amount),0); const deducted=(this.data.salaryPayouts||[]).filter(x=>x.employeeId===id).reduce((s,x)=>s+Number(x.advanceDeduction),0); return Math.max(0,advances-deducted); },
        employeePayout(id,month) { return (this.data.salaryPayouts||[]).find(x=>x.employeeId===id&&x.month===(month||this.payMonth)); },
        payrollStats() {
          const act=this.emps().filter(e=>e.active!==false), paid=act.map(e=>this.employeePayout(e.id)).filter(Boolean);
          const base=act.reduce((n,e)=>n+Number(e.baseSalary||0),0), paidAmt=paid.reduce((n,x)=>n+Number(x.netPayable||0),0);
          const paidBase=paid.reduce((n,x)=>n+Number(x.baseSalary||0),0);
          return {staff:act.length, payroll:base, paidCount:paid.length, paidAmt, toPay:Math.max(0,base-paidBase), advance:act.reduce((n,e)=>n+this.employeeOutstanding(e.id),0)};
        },
        employeeRows() {
          const q=(this.query||'').trim().toLowerCase();
          return this.emps().filter(e=>{
            if(q && !(`${e.name} ${e.nameBn} ${e.designation} ${e.role} ${e.phone}`).toLowerCase().includes(q)) return false;
            if(this.empFilter==='paid') return !!this.employeePayout(e.id);
            if(this.empFilter==='unpaid') return e.active!==false && !this.employeePayout(e.id);
            return true;
          }).sort((a,b)=>(b.active!==false)-(a.active!==false)||String(a.name).localeCompare(b.name));
        },
        employeeHistory(id) {
          const adv=(this.data.salaryAdvances||[]).filter(x=>x.employeeId===id).map(x=>({id:x.id,kind:'advance',date:x.date,month:'',amount:x.amount,method:x.method,note:x.note,extra:[]}));
          const pay=(this.data.salaryPayouts||[]).filter(x=>x.employeeId===id).map(x=>({id:x.id,kind:'salary',date:x.date,month:x.month,amount:x.netPayable,method:x.method,note:x.note,extra:[].concat(x.advanceDeduction>0?[this.t('hr_adv_ded')+' '+this.taka(x.advanceDeduction)]:[], (x.customDeductions||[]).map(c=>c.reason+' '+this.taka(c.amount)))}));
          return adv.concat(pay).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
        },
        blankPayroll(e) { return {month:this.payMonth,date:Store.localDate(),advanceDeduction:Math.min(this.employeeOutstanding(e.id),Number(e.baseSalary||0)),method:e.paymentMethod||'cash',customDeductions:[],note:''}; },
        /** Re-mounts the detail panel (x-if) so Select2/Flatpickr bind to fresh form objects. */
        selectEmployee(id, tab) { const e=this.empById(id); if(!e) return; this.errors={}; this.formError=''; this.selectedEmployee=''; this.$nextTick(()=>{ this.selectedEmployee=id; if(tab) this.empTab=tab; this.payrollForm=this.blankPayroll(e); this.advanceForm={date:Store.localDate(),amount:0,method:e.paymentMethod||'cash',note:''}; if(window.innerWidth<1180) this.$nextTick(()=>{ const p=document.querySelector('.hr-panel'); if(p) p.scrollIntoView({behavior:'smooth',block:'start'}); }); }); },
        closeEmployee() { this.selectedEmployee=''; },
        setPayMonth(m) { this.payMonth=m; const e=this.selEmp(); if(e) this.selectEmployee(e.id); },
        openEmployee(e) { this.errors={}; this.formError=''; this.employeeForm=e?Object.assign({},e):{name:'',nameBn:'',phone:'',designation:'',role:'',joiningDate:Store.localDate(),baseSalary:0,paymentMethod:'cash',active:true}; this.modal='employee'; },
        saveEmployeeForm() { this.guard(()=>{const row=Store.saveEmployee(this.employeeForm);this.closeModal();this.refresh();this.toast('ok_emp_saved');}); },
        saveAdvance() { this.guard(()=>{Store.recordSalaryAdvance(Object.assign({},this.advanceForm,{employeeId:this.selectedEmployee}));const id=this.selectedEmployee;this.refresh();this.selectEmployee(id,'history');this.toast('ok_adv_saved');}); },
        savePayroll() { const e=this.selEmp(); if(!e||this.payrollError()) return; this.guard(()=>{Store.recordSalaryPayout(Object.assign({},this.payrollForm,{employeeId:e.id,baseSalary:e.baseSalary}));this.refresh();this.selectEmployee(e.id,'history');this.toast('ok_salary_saved');}); },
        dpPayMonth() { const c=this.dpMonth(this.payrollForm,'month'); c.max=Store.localDate().slice(0,7); return c; },
        addPayrollDeduction() { this.payrollForm.customDeductions.push({reason:'',amount:0}); },
        payrollCustomTotal() { return (this.payrollForm.customDeductions||[]).reduce((s,x)=>s+Number(x.amount||0),0); },
        payrollDeductions() { return Number(this.payrollForm.advanceDeduction||0)+this.payrollCustomTotal(); },
        payrollNet() { const e=this.selEmp(); return Math.max(0,Number(e?e.baseSalary:0)-this.payrollDeductions()); },
        payrollError() { const e=this.selEmp(); if(!e) return ''; if(this.employeePayout(e.id,this.payrollForm.month)) return 'hr_already_paid'; const adv=Number(this.payrollForm.advanceDeduction||0); if(adv<0||adv>this.employeeOutstanding(e.id)||this.payrollDeductions()>Number(e.baseSalary||0)||(this.payrollForm.customDeductions||[]).some(x=>!String(x.reason||'').trim()||Number(x.amount)<0)) return 'hr_over_ded'; return ''; },
        /* ------------------------------------------------ supplier / purchase / imports */
        openSupplier(s) { this.errors={}; this.formError=''; this.supplierForm = s ? Object.assign({},s) : {nameEn:'',nameBn:'',contact:'',phone:'',address:'',addressBn:'',openingDue:0}; this.modal='supplier'; },
        supplierOpeningLocked() { return !!this.supplierForm.id && !this.isOwner(); },
        ledgerText(r) { return this.t('sled_'+r.type) + (r.method ? ' · ' + this.pmLabel(r.method) : '') + (r.ref ? ' · ' + r.ref : ''); },
        saveSupplierForm() { this.guard(()=>{ Store.saveSupplier(this.supplierForm); this.closeModal(); this.refresh(); this.toast('ok_supplier_saved'); }); },
        supplierName(s) { return this.loc(s,'nameEn','nameBn'); },
        supplierBalance(s) { return Store.supplierLedger(s.id).slice(-1)[0]?.balance || 0; },
        /* positive balance = we owe the supplier; negative = the supplier owes us (receivable) */
        supplierPayable(s) { return Math.max(0, this.supplierBalance(s)); },
        supplierReceivable(s) { return Math.max(0, -this.supplierBalance(s)); },
        totalPayable() { return this.data.suppliers.reduce((v,s)=>v+this.supplierPayable(s),0); },
        totalSupplierReceivable() { return this.data.suppliers.reduce((v,s)=>v+this.supplierReceivable(s),0); },
        ledgerBalText(v) { return v < 0 ? this.taka(-v)+' '+this.t('sup_recv_tag') : this.taka(v); },
        /* ------------------------------------------------ purchase orders & purchases received */
        canReceivePO() { return !!this.user && this.user.role==='owner'; },
        openPO() {
          this.errors={}; this.formError=''; this.purQ=''; this.purChip='all'; this.purNote=false;
          this.poForm={supplierId:this.data.suppliers[0]?.id||'',items:[],date:Store.localDate(),note:''}; this.modal='po';
        },
        /** Opens "Purchase received". With an order it is that order, supplier fixed, its items preselected at the last known cost. */
        openPurchase(order) {
          this.errors={}; this.formError=''; this.purQ=''; this.purChip='all'; this.purNote=false;
          this.purchaseForm={orderId:order?order.id:'',supplierId:order?order.supplierId:(this.data.suppliers[0]?.id||''),invoiceNo:'',vat:0,date:Store.localDate(),paid:0,paidFull:false,method:'cash',chequeNo:'',chequeDate:'',note:order?(order.note||''):'',
            items:order?order.items.filter(l=>this.data.products.some(p=>p.id===l.productId)).map(l=>({productId:l.productId,qty:l.qty,unitCost:this.lastCost(l.productId),expiry:''})):[]};
          this.purView=null; this.modal='purchase';
        },
        /** Last cost we paid for a product: newest stock batch, else the product's own cost. */
        lastCost(pid) {
          const b=(this.data.batches||[]).filter(x=>x.productId===pid&&Number(x.unitCost)>0).sort((x,y)=>String(y.date).localeCompare(String(x.date))||String(y.createdAt).localeCompare(String(x.createdAt)))[0];
          if(b) return Number(b.unitCost);
          const p=this.data.products.find(x=>x.id===pid); return Number(p&&p.costPrice)||0;
        },
        stockState(p) { const st=Number(p.stock)||0; return st<=0?'out':(st<=Number(p.reorderLevel||0)?'low':'ok'); },
        outOfStockProducts() { return this.data.products.filter(p=>this.stockState(p)==='out'); },
        lowStockProducts() { return this.data.products.filter(p=>this.stockState(p)==='low'); },
        /** Product list for the item picker: search + chip (all / out of stock / low stock / selected). */
        purProducts(form) {
          const q=this.purQ.trim().toLowerCase(), chosen=new Set((form.items||[]).map(x=>x.productId));
          return this.data.products.filter(p=>{
            if(q && ![p.nameEn,p.nameBn,p.sku].join(' ').toLowerCase().includes(q)) return false;
            if(this.purChip==='out') return this.stockState(p)==='out';
            if(this.purChip==='low') return this.stockState(p)==='low';
            if(this.purChip==='sel') return chosen.has(p.id);
            return true;
          });
        },
        purLine(form,pid) { return (form.items||[]).find(x=>x.productId===pid); },
        purStep(form,p,d,po) {
          const items=form.items, i=items.findIndex(x=>x.productId===p.id);
          if(i<0){ if(d>0) items.push(po?{productId:p.id,qty:this.suggestQty(p)}:{productId:p.id,qty:1,unitCost:this.lastCost(p.id),expiry:''}); return; }
          const q=Number(items[i].qty||0)+d; if(q<=0) items.splice(i,1); else items[i].qty=q;
        },
        /** Suggested order quantity: up to the reorder level, at least 1. */
        suggestQty(p) { return Math.max(1,Math.ceil(Number(p.reorderLevel||0)-Number(p.stock||0))); },
        poAddOutOfStock() { this.outOfStockProducts().forEach(p=>{ if(!this.purLine(this.poForm,p.id)) this.poForm.items.push({productId:p.id,qty:this.suggestQty(p)}); }); },
        poQty() { return (this.poForm.items||[]).reduce((n,x)=>n+Number(x.qty||0),0); },
        poCanSave() { return !!this.poForm.supplierId && this.poForm.items.length>0 && this.poForm.items.every(x=>Number(x.qty)>0); },
        savePOForm() { this.guard(()=>{ Store.createPurchaseOrder(this.poForm); this.closeModal(); this.refresh(); this.toast('ok_po_saved'); }); },
        cancelPO(o) {
          if(!confirm(this.bl('Cancel purchase order '+o.number+'? Nothing was received, so stock and accounts are not affected.','ক্রয় অর্ডার '+o.number+' বাতিল করবেন? কিছু গ্রহণ করা হয়নি, তাই স্টক ও হিসাব বদলাবে না।'))) return;
          this.guard(()=>{ Store.cancelPurchaseOrder(o.id); this.purView=null; this.closeModal(); this.refresh(); this.toast('ok_po_cancelled'); });
        },
        purchaseGoods() { return Math.round((this.purchaseForm.items||[]).reduce((n,x)=>n+Number(x.qty||0)*Number(x.unitCost||0),0)*100)/100; },
        purchaseTotal() { return Math.round((this.purchaseGoods()+Math.max(0,Number(this.purchaseForm.vat)||0))*100)/100; },
        purPaid() { const t=this.purchaseTotal(); return this.purchaseForm.paidFull?t:Math.max(0,Math.min(t,Number(this.purchaseForm.paid)||0)); },
        purCanSave() { const f=this.purchaseForm; return !!f.supplierId && !!String(f.invoiceNo||'').trim() && f.items.length>0 && f.items.every(x=>Number(x.qty)>0&&Number(x.unitCost)>=0&&x.unitCost!==''&&x.unitCost!==null); },
        savePurchaseForm() {
          const f=this.purchaseForm, rec=f.orderId;
          this.guard(()=>{ Store.createPurchase(Object.assign({},f,{paid:this.purPaid()})); this.closeModal(); this.refresh(); this.toast(rec?'ok_po_received':'ok_purchase_saved'); });
        },
        /** One list for both kinds, newest first. */
        purchaseRows() {
          const sup=id=>this.data.suppliers.find(s=>s.id===id);
          const po=(this.data.purchaseOrders||[]).map(o=>({kind:'po',id:o.id,number:o.number,date:o.date,sortKey:o.createdAt||o.date,supplierId:o.supplierId,invoiceNo:'',items:o.items,total:null,paid:null,due:null,status:o.status,src:o}));
          const pr=(this.data.purchases||[]).map(x=>({kind:'pur',id:x.id,number:x.number,date:x.date,sortKey:x.date+x.number,supplierId:x.supplierId,invoiceNo:x.invoiceNo||'',items:Store.purchaseLines(x),total:x.total,paid:x.paid,due:x.due,status:x.due>0?'due':'paid',src:x}));
          return po.concat(pr).filter(r=>this.purTab==='all'||(this.purTab==='po'?r.kind==='po':r.kind==='pur')).sort((a,b)=>b.date.localeCompare(a.date)||String(b.sortKey).localeCompare(String(a.sortKey)));
        },
        purCount(kind) { return kind==='po'?(this.data.purchaseOrders||[]).length:(this.data.purchases||[]).length; },
        openPOCount() { return (this.data.purchaseOrders||[]).filter(o=>o.status==='open').length; },
        prodOf(id) { return this.data.products.find(p=>p.id===id)||{}; },
        itemName(l) { return this.loc(this.prodOf(l.productId),'nameEn','nameBn'); },
        itemsSummary(r) {
          const live=r.kind==='po'&&r.status==='open';
          const a=r.items.slice(0,3).map(l=>{ const st=Number(this.prodOf(l.productId).stock)||0; return {t:this.itemName(l)+' × '+this.n(l.qty), s:live?(st<=0?this.bl('Out of stock','স্টক নেই'):this.bl('Stock ','স্টক ')+this.n(st)):'', bad:live&&st<=0}; });
          if(r.items.length>3) a.push({t:'+'+this.n(r.items.length-3)+' '+this.bl('more','আরও'),s:'',bad:false});
          return a;
        },
        poStatusClass(st) { return st==='open'?'badge-amber':(st==='received'?'badge-green':'badge-slate'); },
        poStatusText(st) { return ({open:this.bl('Open','অপেক্ষমান'),received:this.bl('Received','গৃহীত'),cancelled:this.bl('Cancelled','বাতিল'),due:this.bl('Due','বাকি'),paid:this.bl('Paid','পরিশোধিত')})[st]||st; },
        openPurView(r) { this.purView=r; this.modal='purView'; },
        purViewReceivedAs() { const r=this.purView; if(!r||r.kind!=='po'||!r.src.receivedPurchaseId) return null; return (this.data.purchases||[]).find(x=>x.id===r.src.receivedPurchaseId)||null; },
        purViewOrder() { const r=this.purView; if(!r||r.kind!=='pur'||!r.src.orderId) return null; return (this.data.purchaseOrders||[]).find(x=>x.id===r.src.orderId)||null; },
        s2Supplier(form) { return this.s2Field(form,'supplierId',this.data.suppliers.map(s=>({id:s.id,text:this.supplierName(s)})),{label:this.t('name'),placeholder:this.t('select_supplier')}); },
        /* ------------------------------------------------ products & batches */
        isOwner() { return !!this.user && this.user.role==='owner'; },
        canSeeCost() { return !!this.user && ['owner','operator'].includes(this.user.role); },
        openProduct(p) { this.errors={}; this.formError=''; this.productForm = p ? {id:p.id,sku:p.sku,nameEn:p.nameEn,nameBn:p.nameBn,unit:p.unit,price:p.price,reorderLevel:p.reorderLevel} : {sku:'',nameEn:'',nameBn:'',unit:'piece',price:0,reorderLevel:0,openingStock:0,openingCost:0,openingBatchNo:'',openingDate:Store.localDate(),openingExpiry:''}; this.modal='product'; },
        saveProductForm() { this.guard(()=>{ const editing=!!this.productForm.id; Store.saveProduct(this.productForm); this.closeModal(); this.refresh(); this.toast(editing?'ok_product_updated':'ok_product_saved'); }); },
        BASE_UNITS: ['piece','bottle','bag','packet','carton','case','box','kg','litre','dozen'],
         /** Label for a unit: built-in units are translated, units the owner typed are shown as typed. */
         unitLabel(u) { return this.BASE_UNITS.includes(u) ? this.t('unit_'+u) : (u||''); },
         /** Built-in units, then every other unit saved on a product (so a unit typed once shows up in the list next time). */
         unitList() {
           const seen=new Set(this.BASE_UNITS.map(u=>u.toLowerCase())), extra=[];
           (this.data.products||[]).forEach(p=>{ const u=String(p.unit||'').trim(); if(u&&!seen.has(u.toLowerCase())){ seen.add(u.toLowerCase()); extra.push(u); } });
           extra.sort((a,b)=>a.localeCompare(b));
           return this.BASE_UNITS.concat(extra);
         },
         s2ProductUnit() { return this.s2Field(this.productForm,'unit',this.unitList().map(u=>({id:u,text:this.unitLabel(u)})),{label:this.t('unit'),placeholder:this.bl('Select or type a unit','একক বাছুন বা লিখুন'),tags:true,addLabel:this.bl('+ Add','+ যোগ করুন')}); },
        /* ------------------------------------------------ Stock menu (owner + operator) */
        stockRows() {
          const q = this.query.trim().toLowerCase();
          return this.data.products.filter((p) =>
            (this.stkFilter === 'all' || (this.stkFilter === 'low' ? this.stockState(p) === 'low' : (this.stkFilter === 'in') === (p.stock > 0))) &&
            (!q || [p.nameEn, p.nameBn, p.sku].join(' ').toLowerCase().includes(q)))
            .sort((a, b) => String(a.nameEn).localeCompare(String(b.nameEn)));
        },
        stockSummary() {
          const ps = this.data.products, live = (this.data.batches || []).filter((b) => b.remaining > 0);
          return { total: ps.length, inStock: ps.filter((p) => p.stock > 0).length, qty: live.reduce((n, b) => n + b.remaining, 0), value: live.reduce((n, b) => n + b.remaining * b.unitCost, 0) };
        },
        /** Newest date first. Finished batches (nothing left) only when the box is ticked. */
        stockBatches(pid) {
          return (this.data.batches || []).filter((b) => b.productId === pid && (this.stkShowEmpty || b.remaining > 0))
            .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
        },
        batchValue(pid) { return (this.data.batches || []).filter((b) => b.productId === pid).reduce((v, b) => v + b.remaining * b.unitCost, 0); },
        s2StockLevel() {
          return { value: this.stkFilter, set: (v) => { this.stkFilter = v || 'all'; }, label: this.t('stock'),
            items: [{ id: 'all', text: this.t('all_stock') }, { id: 'in', text: this.t('stk_in_stock') }, { id: 'low', text: this.t('low_stock') }, { id: 'out', text: this.t('stk_no_stock') }] };
        },
        /* Opening stock sheet: every product that has never had stock, one qty + cost field each, one Save. */
        openingCandidates() {
          const had = new Set((this.data.batches || []).map((b) => b.productId));
          return this.data.products.filter((p) => !(Number(p.stock) > 0) && !had.has(p.id))
            .sort((a, b) => String(a.nameEn).localeCompare(String(b.nameEn)));
        },
        openOpeningStock() {
          this.errors = {}; this.formError = ''; this.osQ = '';
          const rows = {}; this.openingCandidates().forEach((p) => { rows[p.id] = { qty: '', cost: '' }; });
          this.osForm = { date: Store.localDate(), rows };
          this.modal = 'initStock';
        },
        osRows() {
          const q = (this.osQ || '').trim().toLowerCase();
          return this.openingCandidates().filter((p) => !q || [p.nameEn, p.nameBn, p.sku].join(' ').toLowerCase().includes(q));
        },
        osRow(id) { return (this.osForm.rows && this.osForm.rows[id]) || { qty: '', cost: '' }; },
        osFilled() { return Object.values(this.osForm.rows || {}).filter((r) => String(r.qty).trim() !== '' || String(r.cost).trim() !== '').length; },
        osTotal() { return Object.values(this.osForm.rows || {}).reduce((v, r) => v + (Number(r.qty) > 0 && Number(r.cost) > 0 ? Number(r.qty) * Number(r.cost) : 0), 0); },
        saveOpeningStock() {
          const rows = this.osForm.rows || {}, items = [];
          Object.keys(rows).forEach((id) => { const r = rows[id]; if (String(r.qty).trim() !== '' || String(r.cost).trim() !== '') items.push({ productId: id, qty: r.qty === '' ? NaN : Number(r.qty), unitCost: r.cost === '' ? NaN : Number(r.cost) }); });
          if (!items.length) { this.errors = {}; this.formError = 'err_os_none'; return; }
          this.errors = {}; this.formError = '';
          let saved = 0;
          const ok = this.guard(() => { saved = Store.addInitialStockBulk({ date: this.osForm.date, items }); });
          if (ok) { this.closeModal(); this.refresh(); this.toast('ok_stock_added'); }
        },
        /* wastage / damage and return to supplier: both act on one batch */
        adjBatch() { return (this.data.batches || []).find((b) => b.id === this.adjBatchId) || {}; },
        adjProduct() { return this.data.products.find((p) => p.id === this.adjBatch().productId) || {}; },
        batchSupplier(b) {
          const pur = b && b.purchaseId ? (this.data.purchases || []).find((x) => x.id === b.purchaseId) : null;
          return pur ? (this.data.suppliers || []).find((x) => x.id === pur.supplierId) || null : null;
        },
        canReturn(b) { return b.remaining > 0 && !!this.batchSupplier(b); },
        dpAdjDate() { const c = this.dpField(this.adjForm, 'date'); c.max = Store.localDate(); const b = this.adjBatch(); if (b && b.date) c.min = b.date; return c; },
        openWastage(b) { this.errors = {}; this.formError = ''; this.adjBatchId = b.id; this.adjForm = { batchId: b.id, qty: '', cause: '', note: '', date: Store.localDate() }; this.modal = 'wastage'; },
        openReturn(b) { this.errors = {}; this.formError = ''; this.adjBatchId = b.id; this.adjForm = { batchId: b.id, qty: '', note: '', date: Store.localDate() }; this.modal = 'supReturn'; },
        wastageCauses() { return ['expired', 'damaged_handling', 'water_damage', 'pests', 'broken_packaging', 'lost_theft', 'bad_quality', 'other']; },
        s2WastageCause() {
          return { value: this.adjForm.cause, set: (v) => { this.adjForm.cause = v || ''; }, label: this.t('wst_cause'), placeholder: this.t('wst_pick_cause'),
            items: this.wastageCauses().map((c) => ({ id: c, text: this.t('wc_' + c) })) };
        },
        adjQtyNum() { const q = Number(this.adjForm.qty); return Number.isFinite(q) && q > 0 ? q : 0; },
        stkAdjAmount() { return Math.round(this.adjQtyNum() * (this.adjBatch().unitCost || 0) * 100) / 100; },
        saveWastage() {
          const f = this.adjForm;
          this.guard(() => { Store.recordWastage({ batchId: f.batchId, qty: f.qty === '' ? NaN : Number(f.qty), cause: f.cause, note: f.note, date: f.date }); this.closeModal(); this.refresh(); this.toast('ok_wastage_saved'); });
        },
        saveReturn() {
          const f = this.adjForm, sup = this.batchSupplier(this.adjBatch());
          this.guard(() => { Store.returnToSupplier({ batchId: f.batchId, supplierId: sup ? sup.id : '', qty: f.qty === '' ? NaN : Number(f.qty), note: f.note, date: f.date }); this.closeModal(); this.refresh(); this.toast('ok_return_saved'); });
        },
        openMovements(b) { this.guard(() => { this.movView = Store.stockMovements(b.id); window.scrollTo(0, 0); }); },
        closeMovements() { this.movView = null; window.scrollTo(0, 0); },
        movProduct() { return this.movView ? (this.data.products.find((p) => p.id === this.movView.productId) || {}) : {}; },
        movText(r) {
          if (r.type === 'in') return this.t('mv_in_' + (['opening', 'purchase'].includes(r.source) ? r.source : 'manual'), { ref: r.ref });
          if (r.type === 'wastage') return this.t('mv_wastage', { cause: this.t('wc_' + (r.cause || 'other')) });
          if (r.type === 'return') return this.t('mv_return');
          return this.t('mv_' + r.type, { ref: r.ref });
        },
        movSub(r) {
          const bn = this.lang === 'bn', parts = [];
          if (r.type === 'in') { const s = bn ? r.supplierBn : r.supplierEn; if (s) parts.push(this.t('mv_supplier') + ': ' + s); if (r.note && r.source !== 'opening') parts.push(r.note); }
          else if (r.type === 'wastage') { if (r.note) parts.push(r.note); }
          else if (r.type === 'return') { const s = bn ? r.supplierBn : r.supplierEn; if (s) parts.push(this.t('mv_supplier') + ': ' + s); parts.push(this.t('mv_credit') + ' ' + this.taka(r.amount)); if (r.note) parts.push(r.note); }
          else {
            const shop = bn ? r.shopBn : r.shopEn; if (shop) parts.push(shop);
            if (r.type === 'out') { const dm = bn ? r.driverBn : r.driverEn; if (dm) parts.push(this.t('mv_by', { name: dm })); }
          }
          return parts.join(' · ');
        },
        productBatches(pid) { return (this.data.batches||[]).filter(b=>b.productId===pid).sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.createdAt).localeCompare(String(b.createdAt))); },
        productAvgCost(p) { const bs=this.productBatches(p.id).filter(b=>b.remaining>0), q=bs.reduce((n,b)=>n+b.remaining,0); return q?bs.reduce((n,b)=>n+b.remaining*b.unitCost,0)/q:0; },
        productMargin(p) { const c=this.productAvgCost(p); return c>0&&p.price>0?Math.round((p.price-c)/p.price*1000)/10:null; },
        /** Margin as the table shows it: one decimal at most (28.6%, 0%, -33.3%), digits follow the language. */
        marginText(p) { const m = this.productMargin(p); return m === null ? '—' : this.d(String(m)) + '%'; },
        openBatches(p) { this.batchProductId=p.id; this.modal='batches'; },
        openRowMenu(ev, p) {
          if (this.rowMenu.id === p.id) { this.closeRowMenu(); return; }
          const r = ev.currentTarget.getBoundingClientRect(), w = 184, h = this.isOwner() ? 96 : 52;
          const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
          const below = r.bottom + 6 + h <= window.innerHeight - 8;
          this.rowMenu = { id: p.id, x: Math.round(x), y: Math.round(below ? r.bottom + 6 : Math.max(8, r.top - h - 6)) };
        },
        closeRowMenu() { this.rowMenu = { id: null, x: 0, y: 0 }; },
        rowMenuProduct() { return this.data.products.find((p) => p.id === this.rowMenu.id) || null; },
        rowMenuBatchCount() { const p = this.rowMenuProduct(); return p ? this.productBatches(p.id).filter((b) => b.remaining > 0).length : 0; },
        rowMenuBatches() { const p = this.rowMenuProduct(); this.closeRowMenu(); if (p) this.openBatches(p); },
        rowMenuEdit() { const p = this.rowMenuProduct(); this.closeRowMenu(); if (p) this.openProduct(p); },
        batchProduct() { return this.data.products.find(p=>p.id===this.batchProductId)||{}; },
        openBatchAdd() { this.errors={}; this.formError=''; this.batchForm={productId:this.batchProductId,qty:0,unitCost:0,batchNo:'',date:Store.localDate(),expiry:'',note:''}; this.modal='batchAdd'; },
        saveBatchForm() { this.guard(()=>{ Store.addBatch(this.batchForm); this.errors={}; this.formError=''; this.refresh(); this.modal='batches'; this.toast('ok_batch_saved'); }); },
        batchSoldQty(b) { return Math.round((b.qty-b.remaining)*1000)/1000; },
        openSupplierPayment(s) { this.errors={}; this.formError=''; this.supplierPaymentForm={supplierId:s.id,amount:0,date:Store.localDate(),method:'cash',chequeNo:'',chequeDate:'',reference:'',note:''}; this.modal='supplierPayment'; },
        openSupplierRefund(s) { this.errors={}; this.formError=''; this.supplierRefundForm={supplierId:s.id,amount:this.supplierReceivable(s),date:Store.localDate(),method:'cash',chequeNo:'',chequeDate:'',reference:'',note:''}; this.modal='supplierRefund'; },
        saveSupplierRefundForm() { this.guard(()=>{ Store.refundSupplier(this.supplierRefundForm); this.closeModal(); this.refresh(); this.toast('ok_refund_saved'); }); },
        supplierRefundName() { return this.supplierName(this.data.suppliers.find(x=>x.id===this.supplierRefundForm.supplierId)); },
        saveSupplierPaymentForm() { this.guard(()=>{ Store.paySupplier(this.supplierPaymentForm); this.closeModal(); this.refresh(); this.toast('ok_payment_saved'); }); },
        ledgerRows() { return this.selectedSupplier ? Store.supplierLedger(this.selectedSupplier) : []; },
        async readImportFile(file) {
          this.importRows=[]; this.importErrors=[]; this.importPreview=[]; this.importValidCount=0;
          if(!file)return;
          const ext=file.name.toLowerCase().split('.').pop();
          const parseCsv=(raw)=>{const lines=raw.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim());const parseLine=(line)=>{const out=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++;}else if(c==='"')q=!q;else if(c===','&&!q){out.push(v.trim());v='';}else v+=c;}out.push(v.trim());return out;};if(!lines.length)return [];const headers=parseLine(lines[0]).map(x=>x.trim());return lines.slice(1).map(line=>{const vals=parseLine(line),r={};headers.forEach((h,i)=>r[h]=vals[i]||'');return r;});};
          try {
            if(ext==='csv'||ext==='txt') this.importRows=parseCsv(await file.text());
            else if(ext==='xlsx') this.importRows=await this.readXlsx(file);
            else {this.toast('import_csv_only','error');return;}
            this.importPreview=this.importRows.slice(0,8);
            const check=Store.previewImport(this.importKind,this.importRows); this.importErrors=check.errors; this.importValidCount=check.valid.length;
            this.toast('import_preview_ready');
          } catch(e) { console.error(e); this.toast('import_csv_only','error'); }
        },
        async readXlsx(file) {
          const buf=await file.arrayBuffer(), view=new DataView(buf), bytes=new Uint8Array(buf);
          let eocd=-1; for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--){if(view.getUint32(i,true)===0x06054b50){eocd=i;break;}}
          if(eocd<0)throw new Error('Invalid XLSX archive');
          const count=view.getUint16(eocd+10,true), cdOffset=view.getUint32(eocd+16,true), entries={};let p=cdOffset;const decoder=new TextDecoder();
          for(let i=0;i<count;i++){if(view.getUint32(p,true)!==0x02014b50)break;const method=view.getUint16(p+10,true),csize=view.getUint32(p+20,true),nlen=view.getUint16(p+28,true),elen=view.getUint16(p+30,true),clen=view.getUint16(p+32,true),local=view.getUint32(p+42,true);const name=decoder.decode(bytes.slice(p+46,p+46+nlen));entries[name]={method,csize,local};p+=46+nlen+elen+clen;}
          const getText=async name=>{const e=entries[name];if(!e)return '';const off=e.local,nl=view.getUint16(off+26,true),el=view.getUint16(off+28,true),data=bytes.slice(off+30+nl+el,off+30+nl+el+e.csize);if(e.method===0)return decoder.decode(data);if(e.method!==8)throw new Error('Unsupported compression');return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();};
          const sharedXml=await getText('xl/sharedStrings.xml'),workbookXml=await getText('xl/workbook.xml'),relsXml=await getText('xl/_rels/workbook.xml.rels');
          let sheetPath='xl/worksheets/sheet1.xml';
          if(workbookXml&&relsXml){const wbDoc=new DOMParser().parseFromString(workbookXml,'application/xml'),relDoc=new DOMParser().parseFromString(relsXml,'application/xml');const first=wbDoc.getElementsByTagName('sheet')[0],rid=first&&first.getAttribute('r:id');const rel=Array.from(relDoc.getElementsByTagName('Relationship')).find(x=>x.getAttribute('Id')===rid);if(rel){const target=rel.getAttribute('Target')||'';sheetPath=target.startsWith('/')?target.slice(1):('xl/'+target.replace(/^\.\//,''));}}
          const sheetXml=await getText(sheetPath);if(!sheetXml)throw new Error('First worksheet missing');
          const sx=new DOMParser().parseFromString(sharedXml||'<sst/>','application/xml'),shared=Array.from(sx.getElementsByTagName('si')).map(si=>Array.from(si.getElementsByTagName('t')).map(t=>t.textContent).join(''));
          const doc=new DOMParser().parseFromString(sheetXml,'application/xml'), rows=Array.from(doc.getElementsByTagName('row')).map(row=>{const cells={};Array.from(row.getElementsByTagName('c')).forEach(c=>{const ref=c.getAttribute('r')||'A',col=(ref.match(/[A-Z]+/)||['A'])[0],type=c.getAttribute('t');let v=(c.getElementsByTagName('v')[0]||{}).textContent||'';if(type==='s')v=shared[Number(v)]||'';else if(type==='inlineStr')v=(c.getElementsByTagName('t')[0]||{}).textContent||'';cells[col]=v;});return cells;});
          const num=x=>{let n=0;for(const c of x)n=n*26+c.charCodeAt(0)-64;return n-1;}, max=Math.max(0,...rows.map(r=>Math.max(-1,...Object.keys(r).map(num))));
          const matrix=rows.map(r=>Array.from({length:max+1},(_,i)=>{let n=i+1,l='';while(n){const q=(n-1)%26;l=String.fromCharCode(65+q)+l;n=Math.floor((n-1)/26);}return r[l]||'';}));
          const headers=(matrix.shift()||[]).map(x=>String(x).trim());return matrix.filter(r=>r.some(x=>String(x).trim())).map(row=>{const o={};headers.forEach((h,i)=>o[h]=row[i]||'');return o;});
        },
        saveImportRows() { this.guard(()=>{const result=Store.importRows(this.importKind,this.importRows);this.importErrors=result.errors;this.importValidCount=0;this.refresh();if(result.saved){this.toast('import_saved',{count:result.saved});this.importRows=[];this.importPreview=[];}}); },
        downloadExcelTemplate(kind) { const link=document.createElement('a');link.href='templates/'+kind+'-template.xlsx';link.download=kind+'-template.xlsx';link.click(); },
        downloadTemplate(kind) {
          const schemas={products:['sku,nameEn,nameBn,unit,price,stock,reorderLevel','SKU-001,Product name,পণ্যের নাম,carton,100,20,5'],customers:['shopEn,shopBn,contact,phone,area,areaBn,due','Shop name,দোকানের নাম,Owner name,01712345678,Area,এলাকা,500'],suppliers:['nameEn,nameBn,contact,phone,address,addressBn,openingDue','Supplier name,সরবরাহকারীর নাম,Contact,01712345678,Address,ঠিকানা,0']};
          const blob=new Blob(['\uFEFF'+schemas[kind].join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=kind+'-import-template.csv';link.click();URL.revokeObjectURL(url);
        },
        errorKey(e) { return e && e.name === 'StoreError' ? 'e_' + e.code : 'e_unknown'; },
        guard(fn) {
          try { fn(); return true; }
          catch (e) {
            if (!(e && e.name === 'StoreError')) console.error(e);
            if (e && e.code === 'validation') {
              this.errors = e.fields; this.formError = 'e_validation';
            } else {
              this.formError = this.errorKey(e);
              this.toast(this.formError, 'error');
            }
            return false;
          }
        },
        toast(key, type = 'ok') {
          const id = Date.now() + Math.random();
          this.toasts.push({ id, key, type });
          setTimeout(() => { this.toasts = this.toasts.filter((x) => x.id !== id); }, 3500);
        },
        closeModal() {
          this.modal = null; this.errors = {}; this.formError = '';
          this.ownerForm = blankOwner();
        },
        initials(name) { return String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(); },
        badgeClass(status) {
          return {
            active: 'badge-green', delivered: 'badge-green', ok: 'badge-green',
            suspended: 'badge-red', cancelled: 'badge-red', low: 'badge-amber', out: 'badge-red', inactive: 'badge-slate',
            pending: 'badge-amber', assigned: 'badge-blue', out_for_delivery: 'badge-violet'
          }[status] || 'badge-slate';
        },

        /* --------------------------------------------- companies (super) */
        filteredCompanies() {
          const q = this.query.trim().toLowerCase();
          return this.companies.filter((c) =>
            (this.statusFilter === 'all' || c.status === this.statusFilter) &&
            (!q || [c.nameEn, c.nameBn, c.code, c.phone].join(' ').toLowerCase().includes(q)));
        },
        openCompany(company) {
          this.closeModal();
          this.editingId = company ? company.id : null;
          const base = blankCompany();
          if (company) Object.keys(base).forEach((k) => { base[k] = Array.isArray(company[k]) ? company[k].slice() : company[k]; });
          this.form = base;
          this.modal = 'company';
        },
        async pickLogo(event) {
          const file = event.target.files[0];
          event.target.value = '';
          if (!file) return;
          const target = this.form;
          try { target.logo = await resizeLogo(file); delete this.errors.logo; }
          catch (e) { this.errors = Object.assign({}, this.errors, { logo: 'err_logo' }); }
        },
        saveCompany() {
          this.errors = {}; this.formError = '';
          let created = null;
          const ok = this.guard(() => {
            if (this.editingId) Store.updateCompany(this.editingId, this.form);
            else created = Store.createCompany(this.form);
          });
          if (!ok) return;
          this.closeModal(); this.refresh(); this.toast('ok_company_saved');
          if (created) this.openOwner(this.companies.find((c) => c.id === created.id));
        },
        toggleStatus(company) {
          if (company.status === 'active') return this.openConfirm('suspend', company);
          if (this.guard(() => Store.setCompanyStatus(company.id, 'active'))) { this.refresh(); this.toast('ok_status'); }
        },
        openConfirm(type, company) {
          this.closeModal();
          this.confirm = { type, company, typed: '' };
          this.modal = 'confirm';
        },
        confirmReady() {
          const c = this.confirm;
          return !!c.company && (c.type !== 'delete' || c.typed.trim().toUpperCase() === c.company.code);
        },
        runConfirm() {
          if (!this.confirmReady()) return;
          const { type, company } = this.confirm;
          const ok = this.guard(() => {
            if (type === 'delete') Store.deleteCompany(company.id);
            else Store.setCompanyStatus(company.id, 'suspended');
          });
          if (!ok) return;
          this.closeModal(); this.refresh();
          this.toast(type === 'delete' ? 'ok_company_deleted' : 'ok_status');
        },

        /* ----------------------------------------------------------- owner */
        openOwner(company) {
          this.closeModal();
          this.ownerCompany = company;
          if (!this.guard(() => { this.ownerUsers = Store.companyUsers(company.id); })) return;
          this.currentOwner = this.ownerUsers.find((u) => u.role === 'owner' && u.active) || null;
          this.setOwnerMode(this.currentOwner ? 'edit' : 'new');
          this.modal = 'owner';
        },
        setOwnerMode(mode) {
          this.errors = {}; this.formError = '';
          this.ownerForm = Object.assign(blankOwner(), { mode });
          if (mode === 'edit' && this.currentOwner) {
            const { name, nameBn, phone } = this.currentOwner;
            Object.assign(this.ownerForm, { name, nameBn, phone });
          }
        },
        eligibleUsers() { return this.ownerUsers.filter((u) => u.active && u.role !== 'owner'); },
        saveOwner() {
          this.errors = {}; this.formError = '';
          if (!this.guard(() => Store.saveOwner(this.ownerCompany.id, this.ownerForm))) return;
          this.closeModal(); this.refresh(); this.toast('ok_owner');
        },

        /* ---------------------------------------------------------- backup */
        exportCompany(id) {
          this.guard(() => {
            const payload = Store.exportCompany(id);
            const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `dealer-backup-${payload.company.code}-${Store.localDate()}.json`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            this.toast('ok_export');
          });
        },
        resetImport() { this.importPayload = null; this.preview = null; this.importError = null; },
        async readBackup(event) {
          const file = event.target.files[0];
          event.target.value = '';
          this.resetImport();
          if (!file) return;
          if (file.size > 4 * 1024 * 1024) { this.importError = 'imp_size'; return; }
          let payload;
          try { payload = JSON.parse(await file.text()); }
          catch (e) { this.importError = 'imp_json'; return; }
          try { this.preview = Store.previewImport(payload); this.importPayload = payload; }
          catch (e) { this.importError = (e.fields && e.fields.reason) || this.errorKey(e); }
        },
        runImport() {
          try {
            Store.importCompany(this.importPayload); // re-validated at write time
            this.resetImport(); this.refresh(); this.toast('ok_import');
          } catch (e) {
            this.importError = (e.fields && e.fields.reason) || this.errorKey(e);
            this.preview = null; this.importPayload = null;
          }
        },

        /* ------------------------------------------------- role dashboards */
        byId(table, id) { return this.data[table].find((r) => r.id === id) || null; },
        shopName(id) { return this.loc(this.byId('customers', id), 'shopEn', 'shopBn'); },
        shopArea(id) { return this.loc(this.byId('customers', id), 'area', 'areaBn'); },
        shopPhone(id) { const c = this.byId('customers', id); return c ? c.phone : ''; },
        sum(rows, key) { return rows.reduce((s, r) => s + r[key], 0); },
        openOrder(direct) {
          this.orderQ=''; this.orderAdj=false; this.formError=''; this.errors={}; this.orderForm={editId:'',customerId:'',date:Store.localDate(),items:[],discount:Number(this.company?.defaultDiscount||0),discountMode:'percent',vat:Number(this.company?.defaultVAT ?? 5),vatMode:'percent',note:'',direct:direct===true,walkIn:false,paid:0,paidFull:true,method:'cash'};
          this.modal='order';
        },
        /* Edit / cancel a pending order. A salesman can edit his own order until it is sent for delivery; owner / operator can edit or cancel any pending order. */
        canEditOrder(o) { const u=this.user; return !!u && !!o && o.status==='pending' && !o.direct && (u.role==='salesman' ? o.salesmanId===u.id : ['owner','operator'].includes(u.role)); },
        canCancelOrder(o) { const u=this.user; return !!u && !!o && o.status==='pending' && !o.direct && ['owner','operator'].includes(u.role); },
        dpOrderDate() { const c=this.dpField(this.orderForm,'date',()=>this.orderForm.items.forEach((x,i)=>this.updateOrderPrice(i))); c.max=Store.localDate(); return c; },
        openEditOrder(o) {
          if(!this.canEditOrder(o)) return;
          const rate=(v)=>Math.round(v*10000)/10000, sub=Number(o.subtotal)>0?Number(o.subtotal):o.items.reduce((n,x)=>n+x.qty*x.price,0), disc=Number(o.discount)||0, taxable=Math.max(0,sub-disc);
          const dRate=o.discountRate!=null?Number(o.discountRate):(sub>0?rate(disc/sub*100):0), vRate=o.vatRate!=null?Number(o.vatRate):(taxable>0?rate((Number(o.vat)||0)/taxable*100):0);
          this.orderQ=''; this.orderAdj=!!o.note; this.formError=''; this.errors={};
          this.orderForm={editId:o.id,customerId:o.customerId,date:o.date,items:o.items.map(x=>({productId:x.productId,qty:x.qty,price:Store.effectivePrice(x.productId,o.date)})),discount:dRate,discountMode:'percent',vat:vRate,vatMode:'percent',note:o.note||'',direct:false,walkIn:false,paid:0,paidFull:true,method:'cash'};
          this.modal='order';
        },
        openCancelOrder(o) { if(!this.canCancelOrder(o)) return; this.cancelOrderRow=o; this.cancelReason=''; this.formError=''; this.modal='cancelOrder'; },
        saveCancelOrder() { this.guard(()=>{ Store.cancelOrder(this.cancelOrderRow.id,this.cancelReason); this.refresh(); this.closeModal(); this.toast('ok_order_cancelled'); }); },
        /* Direct sale: amount received now (defaults to the full bill) and whether the buyer is a registered shop or a walk-in. */
        orderPaid() { const t=this.orderTotal(); return this.orderForm.paidFull ? t : Math.max(0,Math.min(t,Number(this.orderForm.paid)||0)); },
        orderCanSave() { const f=this.orderForm; if(!this.orderCount()) return false; if(f.direct && f.walkIn) return this.orderPaid()+0.005>=this.orderTotal(); return !!f.customerId; },
        setWalkIn(v) { this.orderForm.walkIn=v; if(v) this.orderForm.customerId=''; },
        addOrderLine() {
          const p=this.data.products[0]; if(!p)return;
          this.orderForm.items.push({productId:p.id,qty:1,price:Store.effectivePrice(p.id,this.orderForm.date)});
        },
        updateOrderPrice(i) {
          const line=this.orderForm.items[i]; if(!line)return;
          line.price=Store.effectivePrice(line.productId,this.orderForm.date);
        },
        orderLine(pid) { return (this.orderForm.items||[]).find(x=>x.productId===pid); },
  orderPrice(p) { return Store.effectivePrice(p.id,this.orderForm.date); },
  orderProducts() { const q=this.orderQ.trim().toLowerCase(); return this.data.products.filter(p=>!q||[p.nameEn,p.nameBn,p.sku].join(' ').toLowerCase().includes(q)); },
  orderStep(p,d) {
    const items=this.orderForm.items, i=items.findIndex(x=>x.productId===p.id);
    if(i<0){ if(d>0) items.push({productId:p.id,qty:1,price:this.orderPrice(p)}); return; }
    const q=Number(items[i].qty||0)+d; if(q<=0) items.splice(i,1); else items[i].qty=q;
  },
  orderCount() { return (this.orderForm.items||[]).length; },
  lastOrderOf(cid) { return (this.data.orders||[]).filter(o=>o.customerId===cid&&o.items&&o.items.length).sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0]||null; },
  repeatLastOrder() {
    const o=this.lastOrderOf(this.orderForm.customerId); if(!o) return;
    this.orderForm.items=o.items.filter(x=>this.data.products.some(p=>p.id===x.productId)).map(x=>({productId:x.productId,qty:x.qty,price:Store.effectivePrice(x.productId,this.orderForm.date)}));
  },
  setOrderPct(key,v) { this.orderForm[key]=v; this.orderForm[key+'Mode']='percent'; },
  orderSubtotal() { return (this.orderForm.items||[]).reduce((s,x)=>s+Number(x.qty||0)*Number(x.price||0),0); },
        orderDiscount() { const v=Number(this.orderForm.discount||0); return this.orderForm.discountMode==='amount'?Math.min(this.orderSubtotal(),Math.max(0,v)):this.orderSubtotal()*Math.min(100,Math.max(0,v))/100; },
        orderVat() { const base=Math.max(0,this.orderSubtotal()-this.orderDiscount()),v=Number(this.orderForm.vat||0); return this.orderForm.vatMode==='amount'?Math.max(0,v):base*Math.min(100,Math.max(0,v))/100; },
        orderTotal() { return Math.max(0,this.orderSubtotal()-this.orderDiscount()+this.orderVat()); },
        saveOrderForm() {
          this.guard(()=>{
            const f=this.orderForm; let o;
            if(f.direct) o=Store.directSell(Object.assign({},f,{customerId:f.walkIn?'':f.customerId,paid:this.orderPaid()}));
            else if(f.editId) o=Store.editOrder(f.editId,f);
            else o=Store.createOrder(f);
            this.refresh();this.closeModal();this.toast(f.direct?'ok_sale_done':(f.editId?'ok_order_updated':'ok_order_saved'));this.focusOrderId=o.id;this.go('orders');
          });
        },
        /* ---- return / damage against a delivered sale ---- */
        openSaleAdj(o) {
          this.saleAdjOrder=o; this.saleAdjForm={lines:o.items.map(()=>({goodReturn:0,wastage:0})),refundAmount:null,method:'cash',note:''}; this.formError=''; this.modal='saleAdj';
        },
        saleAdjCalc() {
          const o=this.saleAdjOrder, f=this.saleAdjForm; if(!o||!f) return {rows:[],credit:0,excess:0,refund:0,any:false,dueBefore:0,dueAfter:0,net:0,newNet:0,over:false};
          const c=this.byId('customers',o.customerId), dueBefore=Math.max(0,Number(c&&c.due)||0), m=(x)=>Math.round(x*100)/100; let over=false, soldValue=0, any=false;
          const rows=o.items.map((it,i)=>{ const v=f.lines[i]||{}, acc=Number(it.acceptedQty!=null?it.acceptedQty:it.qty)||0;
            const ret=Math.max(0,Math.min(acc,Number(v.goodReturn)||0)), wst=Math.max(0,Math.min(acc-ret,Number(v.wastage)||0));
            if((Number(v.goodReturn)||0)>acc||(Number(v.wastage)||0)>acc-ret) over=true; if(ret>0||wst>0) any=true;
            soldValue+=(acc-ret-wst)*it.price; return {acc,ret,wst,left:acc-ret-wst}; });
          const sub=Number(o.subtotal)>0?Number(o.subtotal):o.items.reduce((n,x)=>n+x.qty*x.price,0), net=Number(o.netBill!=null?o.netBill:o.total)||0;
          const newNet=m(Math.max(0,Math.min(Number(o.total),Number(o.total)*(soldValue/(sub||1))))), credit=m(Math.max(0,net-newNet)), excess=m(Math.max(0,credit-Math.min(dueBefore,credit)));
          const asked=f.refundAmount===null||f.refundAmount===''?excess:m(Number(f.refundAmount)||0), refund=Math.min(credit,Math.max(excess,asked));
          return {rows,credit,excess,refund,any,over,net,newNet,dueBefore,dueAfter:m(Math.max(0,dueBefore-credit+refund))};
        },
        saveSaleAdj() {
          const k=this.saleAdjCalc();
          this.guard(()=>{ Store.adjustSale(this.saleAdjOrder.id,{lines:this.saleAdjForm.lines,refundAmount:k.refund,method:this.saleAdjForm.method,note:this.saleAdjForm.note}); const id=this.saleAdjOrder.id; this.refresh(); this.closeModal(); this.toast('ok_sale_adjusted'); this.ordExp[id]=true; });
        },
        async shareInvoice(order) {
          const c=this.data.customers.find(x=>x.id===order.customerId);
          const message=`${this.company?.nameEn||'Dealer'} invoice ${order.number}\nShop: ${c?.shopEn||''}\nDate: ${order.date}\nTotal: ${this.taka(order.total)}`;
          try {
            if(navigator.share) await navigator.share({title:'Invoice '+order.number,text:message});
            else { await navigator.clipboard.writeText(message); this.toast('ok_copied'); }
          } catch(e) { if(e.name!=='AbortError') this.toast('share_unavailable','error'); }
        },
        esc(v) { return String(v ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
        /* ---- printed forms in the Alam Enterprise paper style (cash memo + দৈনিক হিসাব) ---- */
        bn(v) { return window.I18n.digits('bn', v); },
        dsrName(id) { const u = this.data.users.find(x => x.id === id); return u ? (u.nameBn || u.name) : ''; },
        printMoney(v) { const n = Number(v) || 0; return n ? this.bn(window.I18n.number('bn', n)) : ''; },
        printQty(v) { const n = Number(v) || 0; return n ? this.bn(n) : ''; },
        printCss() {
          const f = (n) => new URL('fonts/' + n, location.href).href;
          return `@font-face{font-family:HS;font-weight:400;src:url(${f('hind-siliguri-bengali-400-normal.woff2')})}@font-face{font-family:HS;font-weight:700;src:url(${f('hind-siliguri-bengali-700-normal.woff2')})}
*{box-sizing:border-box}body{margin:0;font-family:HS,'Noto Sans Bengali','Nirmala UI',Kalpurush,Vrinda,Arial,sans-serif;color:#000;font-size:11px}
.sheet{padding:10px 12px}.top{display:flex;align-items:center;justify-content:space-between;gap:10px}.logo{font:italic 700 34px Georgia,serif;letter-spacing:-2px}
.title{text-align:center;flex:1}.title h1{margin:0;font-size:34px;line-height:1.1;font-weight:700}.title .sub{display:inline-block;margin-top:2px;padding:1px 14px;border:1.5px solid #000;border-radius:3px;font-weight:700;font-size:14px}
.title .adr{margin-top:3px;font-size:12px;font-weight:700;border-top:1.5px solid #000;padding-top:2px}.pill{background:#111;color:#fff;border-radius:22px;padding:8px 16px;font-weight:700;font-size:17px;white-space:nowrap}
.meta{display:flex;flex-wrap:wrap;gap:4px 18px;margin:7px 0;font-size:12px}.meta div{flex:1 1 45%;display:flex;gap:4px;white-space:nowrap}.meta div.full{flex-basis:100%}.meta span.v{flex:1;border-bottom:1px dotted #000;font-weight:700;overflow:hidden;min-height:14px;padding-left:3px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #000;padding:1px 4px;height:17px;font-size:11px}th{font-weight:700;text-align:center;background:#fff}td.n{text-align:right}td.c{text-align:center}td.l{white-space:nowrap}
.memo{display:flex;gap:0;margin-top:2px}.memo table{flex:1}.memo table+table{border-left:0}.memo td{font-size:10.5px;height:18px}.tot td{font-weight:700;height:20px}
.sum{display:flex;gap:14px;justify-content:flex-end;margin:5px 0;font-size:11.5px}.sum b{border-bottom:1px dotted #000;padding:0 6px}.note{margin-top:6px;border-top:1px solid #000;padding-top:3px;font-size:10px;text-align:center}
.sign{display:flex;justify-content:space-between;margin-top:26px;font-weight:700;font-size:12px}.sign span{border-top:1px solid #000;padding-top:2px;min-width:130px;text-align:center}.pb{page-break-after:always}
@media print{.sheet{padding:0}}`;
        },
        printHeader(co, pill) {
          return `<div class="top"><div class="logo">mgi</div><div class="title"><h1>${this.esc(co?.nameBn||co?.nameEn||'')}</h1><div class="sub">পরিবেশক : মেঘনা গ্রুপ অব ইন্ডাস্ট্রিজ</div><div class="adr">${this.esc(co?.addressBn||co?.address||'')}${co?.phone?' । মোবাইল : '+this.esc(this.bn(co.phone)):''}</div></div><div class="pill">${pill}</div></div>`;
        },
        openPrint(title, body, page) {
          const w = window.open('', '_blank'); if (!w) { this.toast('popup_blocked', 'error'); return; }
          const bar = `<div class="bar"><button type="button" onclick="closeView()">← বন্ধ করুন</button><button type="button" class="p" onclick="window.print()">▤ প্রিন্ট</button></div>`;
          const barCss = '.bar{position:sticky;top:0;z-index:9;display:flex;gap:8px;justify-content:space-between;padding:10px 12px;background:#14766f}.bar button{font:700 15px HS,Arial,sans-serif;padding:10px 16px;border:0;border-radius:8px;background:#fff;color:#14766f}.bar button.p{background:#111;color:#fff}@media print{.bar{display:none!important}}';
          const js = `function closeView(){window.close();setTimeout(function(){if(history.length>1)history.back();else location.href=${JSON.stringify(location.href)}},150)}if(window.matchMedia&&window.matchMedia('(pointer:fine)').matches)window.onload=function(){setTimeout(function(){window.print()},400)}`;
          w.document.write(`<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=820"><title>${this.esc(title)}</title><style>${this.printCss()}${barCss}${page||''}</style></head><body>${bar}${body}<script>${js}<\/script></body></html>`);
          w.document.close();
        },
        /* Cash memo: every product printed in two columns, ordered quantities filled in. */
        printInvoice(order) {
          const c = this.data.customers.find(x => x.id === order.customerId), co = this.company;
          const qtyOf = id => order.items.filter(i => i.productId === id).reduce((n, i) => n + Number(i.qty || 0), 0);
          const priceOf = p => { const it = order.items.find(i => i.productId === p.id); return it ? Number(it.price) : Number(p.price) || 0; };
          const prods = this.data.products.slice().sort((a, b) => String(a.sku).localeCompare(String(b.sku)));
          const half = Math.ceil(prods.length / 2), cols = [prods.slice(0, half), prods.slice(half)];
          const bnName = p => this.esc(p.nameBn || p.nameEn);
          const rowsOf = (list, last) => {
            const rows = list.map(p => { const q = qtyOf(p.id), pr = priceOf(p); return `<tr><td class="l">${bnName(p)}</td><td class="c">${this.printQty(q)}</td><td class="n">${q ? this.printMoney(pr) : ''}</td><td class="n">${q ? this.printMoney(q * pr) : ''}</td></tr>`; });
            if (last && rows.length < half + 1) { /* keep columns level */ }
            return rows.join('') + (list.length < half ? '<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>' : '');
          };
          const head = '<thead><tr><th>পণ্যের নাম</th><th style="width:34px">গ্রহণ</th><th style="width:36px">দর</th><th style="width:56px">টাকা</th></tr></thead>';
          const net = Number(order.netBill ?? order.total) || 0, paid = Number(order.paid) || 0;
          const body = `<div class="sheet">${this.printHeader(co, 'ক্যাশ মেমো')}
            <div class="meta"><div>নং: <span class="v">${this.esc(this.bn(order.number))}</span></div><div>ডেলিভেরি তারিখ: <span class="v">${this.esc(window.I18n.date('bn', order.date))}</span></div>
            <div>নাম: <span class="v">${this.esc(c ? (c.shopBn || c.shopEn) : '')}</span></div><div>অর্ডার তারিখ: <span class="v">${this.esc(window.I18n.date('bn', order.date))}</span></div>
            <div class="full">ঠিকানা: <span class="v">${this.esc(c ? ((c.areaBn || c.area || '') + (c.phone ? ' । ' + this.bn(c.phone) : '')) : '')}</span></div></div>
            <div class="memo"><table>${head}<tbody>${rowsOf(cols[0])}</tbody></table><table>${head}<tbody>${rowsOf(cols[1])}</tbody><tfoot><tr class="tot"><td colspan="3" class="n">সর্বমোট</td><td class="n">${this.printMoney(order.total)}</td></tr></tfoot></table></div>
            <div class="sum"><span>ছাড়: <b>${this.printMoney(order.discount) || '০'}</b></span><span>ভ্যাট: <b>${this.printMoney(order.vat) || '০'}</b></span><span>নিট বিল: <b>${this.printMoney(net)}</b></span><span>জমা: <b>${this.printMoney(paid) || '০'}</b></span><span>বাকি: <b>${this.printMoney(Math.max(0, net - paid)) || '০'}</b></span></div>
            <div class="note">বিঃদ্রঃ বিক্রিত মাল ফেরত নেওয়া হয় না। * ইঁদুরের কাটা ও মেয়াদোত্তীর্ণ মাল ফেরত যোগ্য নয়। * চেক ডিজঅনার হইলে ১৫০ টাকা চার্জ দিতে হবে।</div>
            <div class="sign"><span>ক্রেতার স্বাক্ষর</span><span>বিক্রয়কারীর স্বাক্ষর</span></div></div>`;
          this.openPrint('ক্যাশ মেমো ' + order.number, body, '@page{size:A4;margin:10mm}');
        },
        /* দৈনিক হিসাব sheet. `groups` = [{serial, dsr, shop, address, mobile, date, orders:[…]}] */
        hisabSheet(g) {
          const co = this.company;
          const prods = this.data.products.slice().sort((a, b) => String(a.sku).localeCompare(String(b.sku)));
          let tOut = 0, tAmt = 0;
          const rows = prods.map((p, i) => {
            let out = 0, ret = 0, sold = 0, dmg = 0, done = true, price = Number(p.price) || 0;
            g.orders.forEach(o => o.items.filter(it => it.productId === p.id).forEach(it => {
              out += Number(it.qty) || 0; price = Number(it.price) || price;
              if (it.acceptedQty != null) { sold += Number(it.acceptedQty) || 0; ret += Number(it.goodReturnQty) || 0; dmg += Number(it.wastageQty) || 0; } else done = false;
            }));
            const rem = done ? Math.max(0, out - sold - ret - dmg) : 0, amt = sold * price;
            tAmt += amt;
            return `<tr><td class="c">${this.bn(i + 1)}</td><td class="l">${this.esc(p.nameBn || p.nameEn)}</td><td class="n">${out ? this.printMoney(price) : ''}</td><td class="c">${this.printQty(out)}</td><td class="c">${done ? this.printQty(ret) : ''}</td><td class="c">${done ? this.printQty(sold) : ''}</td><td class="n">${done ? this.printMoney(amt) : ''}</td><td class="c">${done ? this.printQty(rem) : ''}</td><td class="c">${done ? this.printQty(dmg) : ''}</td></tr>`;
          }).join('');
          return `<div class="sheet pb">${this.printHeader(co, 'দৈনিক হিসাব')}
            <div class="meta"><div>ক্রমিক নং: <span class="v">${this.esc(g.serial)}</span></div><div>তারিখ: <span class="v">${this.esc(g.date)}</span></div>
            <div class="full">ডিএসআর নাম: <span class="v">${this.esc(g.dsr)}</span></div><div class="full">প্রতিষ্ঠানের নাম: <span class="v">${this.esc(g.shop)}</span></div>
            <div>ঠিকানা: <span class="v">${this.esc(g.address)}</span></div><div>মোবাইল নং: <span class="v">${this.esc(g.mobile)}</span></div></div>
            <table><thead><tr><th style="width:28px">ক্রঃ নং</th><th>পণ্যের নাম</th><th style="width:44px">মূল্য</th><th style="width:44px">বাহির</th><th style="width:44px">ফেরত</th><th style="width:44px">বিক্রয়</th><th style="width:70px">সর্বমোট টাকা</th><th style="width:50px">অবশিষ্ট</th><th style="width:50px">ড্যামেজ</th></tr></thead>
            <tbody>${rows}</tbody><tfoot><tr class="tot"><td colspan="6">মোট হিসাব</td><td class="n">${this.printMoney(tAmt)}</td><td></td><td></td></tr></tfoot></table>
            <div class="sign"><span>বিক্রয় প্রতিনিধির স্বাক্ষর</span><span>মালিকের স্বাক্ষর</span></div></div>`;
        },
        /* Challan for one order (sales + delivery) in the দৈনিক হিসাব style. */
        printChallan(o) {
          const c = this.data.customers.find(x => x.id === o.customerId);
          const body = this.hisabSheet({ serial: this.bn(o.number), date: window.I18n.date('bn', o.date), dsr: this.dsrName(o.deliveryManId), shop: c ? (c.shopBn || c.shopEn) : '', address: c ? (c.areaBn || c.area || '') : '', mobile: c ? this.bn(c.phone || '') : '', orders: [o] });
          this.openPrint('দৈনিক হিসাব ' + o.number, body, '@page{size:A4;margin:8mm}.pb{page-break-after:auto}');
        },
        /* One দৈনিক হিসাব per delivery man for the orders currently shown in the list. */
        printDailyHisab() {
          const list = this.orderRows().filter(o => o.deliveryManId && o.status !== 'cancelled');
          if (!list.length) { this.toast('no_data', 'error'); return; }
          const byMan = {}; list.forEach(o => { (byMan[o.deliveryManId] = byMan[o.deliveryManId] || []).push(o); });
          const dates = list.map(o => o.date).sort(), d1 = dates[0], d2 = dates[dates.length - 1];
          const dateLabel = d1 === d2 ? window.I18n.date('bn', d1) : window.I18n.date('bn', d1) + ' – ' + window.I18n.date('bn', d2);
          const body = Object.keys(byMan).map((id, i) => {
            const shops = [...new Set(byMan[id].map(o => { const c = this.data.customers.find(x => x.id === o.customerId); return c ? (c.shopBn || c.shopEn) : ''; }))].filter(Boolean);
            return this.hisabSheet({ serial: this.bn(i + 1), date: dateLabel, dsr: this.dsrName(id), shop: shops.join('، '), address: '', mobile: '', orders: byMan[id] });
          }).join('');
          this.openPrint('দৈনিক হিসাব', body, '@page{size:A4;margin:8mm}');
        },
        /* Assign dialog: the office reviews each line first. "Sending" starts at the ordered quantity (or what is in stock, if that is less) and can be lowered. */
        openAssign(o) {
          this.errors={}; this.formError=''; this.dispatchOrder=o; this.dispatchOn=Store.localDate();
          this.dispatchLines=o.items.map(it=>{ const have=this.availOf(it.productId).free; return String(Math.min(Number(it.qty)||0,have)); });
          this.dispatchDriverId=this.data.users.find(x=>x.role==='delivery'&&x.active)?.id||''; this.modal='assign';
        },
        dispatchStock(it) { return this.availOf(it.productId).free; },
        dispatchPlanned(it) { return this.availOf(it.productId).planned; },
        dispatchShort() { const o=this.dispatchOrder; return !!o && o.items.some((it,i)=>(Number(this.dispatchLines[i])||0)<Number(it.qty)-0.0005); },
        dispatchOnConfig() { const c=this.dpField(this,'dispatchOn'); const t=new Date(Store.localDate()+'T00:00:00'); t.setDate(t.getDate()+30); const pad=(n)=>String(n).padStart(2,'0'); c.min=Store.localDate(); c.max=t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate()); return c; },
        dispatchDay(k) { const t=new Date(Store.localDate()+'T00:00:00'); t.setDate(t.getDate()+(k==='tomorrow'?1:0)); const pad=(n)=>String(n).padStart(2,'0'); return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate()); },
        setDispatchDay(k) { this.dispatchOn=this.dispatchDay(k); },
        assignOrder() { this.guard(()=>{ const short=this.dispatchShort(); Store.assignDelivery(this.dispatchOrder.id,this.dispatchDriverId,{lines:this.dispatchLines.map(q=>({qty:q})),deliverOn:this.dispatchOn}); this.refresh();this.closeModal();this.toast(short?'ok_assigned_split':'ok_assigned'); }); },
        /* ---- Delivery Plan page: orders waiting to be planned + what is planned for the chosen day, per delivery man. ---- */
        initPlanPage() {
          const t=Store.localDate(); const first=this.data.users.find(x=>x.role==='delivery'&&x.active);
          this.planPg={day:t,sel:{},driverId:(this.planPg.driverId&&this.data.users.some(x=>x.id===this.planPg.driverId))?this.planPg.driverId:(first?first.id:'')};
        },
        /* Stock in hand, quantity already planned (promised, not out yet) and what is still free to plan. Same rule as the store. */
        availOf(pid) {
          const p=this.byId('products',pid); const stock=p?Math.max(0,Number(p.stock)||0):0; let planned=0;
          this.data.orders.forEach(o=>{ if(o.status==='assigned') (o.items||[]).forEach(it=>{ if(it.productId===pid) planned+=Number(it.qty)||0; }); });
          planned=Math.round(planned*1000)/1000; return {stock,planned,free:Math.max(0,Math.round((stock-planned)*1000)/1000)};
        },
        planStockRows() { return this.data.products.map(p=>Object.assign({productId:p.id,name:this.productName(p.id),unit:p.unit||''},this.availOf(p.id))).filter(r=>r.stock>0||r.planned>0).sort((a,b)=>a.name.localeCompare(b.name)); },
        planDay() { return this.planPg.day || Store.localDate(); },
        planDayCfg() { const c=this.dpField(this.planPg,'day',()=>{ this.planPg.sel={}; }); const t=new Date(Store.localDate()+'T00:00:00'); t.setDate(t.getDate()+30); const pad=(n)=>String(n).padStart(2,'0'); c.min=Store.localDate(); c.max=t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate()); return c; },
        setPlanPgDay(k) { this.planPg.day=this.dispatchDay(k); },
        s2PlanPgDriver() { return this.s2Field(this.planPg,'driverId',this.data.users.filter(x=>x.role==='delivery'&&x.active).map(u=>({id:u.id,text:this.pname(u)})),{label:this.t('select_driver'),placeholder:this.t('select_driver'),search:false}); },
        planPending() { return this.data.orders.filter(o=>o.status==='pending'&&!o.direct).sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.number).localeCompare(String(b.number))); },
        planOrderText(o) { return (o.items||[]).map(it=>this.productName(it.productId)+' × '+this.n(it.qty)).join(', '); },
        planDayOrders(day) { const t=Store.localDate(); return this.data.orders.filter(o=>o.status==='assigned'&&o.deliveryManId&&(day===t?(o.deliverOn||o.date)<=day:o.deliverOn===day)); },
        planDayCount(k) { return this.planDayOrders(this.dispatchDay(k)).length; },
        planGroups() {
          const rows=this.planDayOrders(this.planDay()), men={};
          rows.forEach(o=>{ const m=men[o.deliveryManId]=men[o.deliveryManId]||{id:o.deliveryManId,orders:[],need:{}}; m.orders.push(o); (o.items||[]).forEach(it=>{ m.need[it.productId]=Math.round(((m.need[it.productId]||0)+it.qty)*1000)/1000; }); });
          return Object.keys(men).map(id=>{ const m=men[id]; return {id,orders:m.orders.sort((a,b)=>String(a.number).localeCompare(String(b.number))),total:m.orders.reduce((n,o)=>n+(Number(o.total)||0),0),products:this.dsProducts(Object.keys(m.need).map(pid=>{ const have=Math.max(0,Number((this.byId('products',pid)||{}).stock)||0); return {productId:pid,qty:m.need[pid],stock:have,short:Math.max(0,Math.round((m.need[pid]-have)*1000)/1000)}; }))}; });
        },
        planSelIds() { return this.planPending().filter(o=>this.planPg.sel[o.id]).map(o=>o.id); },
        planSelAll() { const all=this.planSelIds().length===this.planPending().length&&this.planPending().length>0; const sel={}; if(!all) this.planPending().forEach(o=>{ sel[o.id]=true; }); this.planPg.sel=sel; },
        /* Selected orders: product totals against the stock in hand (warning only; the hard check is when the delivery starts). */
        planSelCalc() {
          const need={}; let total=0; const list=this.planPending().filter(o=>this.planPg.sel[o.id]);
          list.forEach(o=>{ total+=Number(o.total)||0; (o.items||[]).forEach(it=>{ need[it.productId]=Math.round(((need[it.productId]||0)+it.qty)*1000)/1000; }); });
          const products=this.dsProducts(Object.keys(need).map(pid=>{ const have=this.availOf(pid).free; return {productId:pid,qty:need[pid],stock:have,short:Math.max(0,Math.round((need[pid]-have)*1000)/1000)}; }));
          const single=list.some(o=>(o.items||[]).some(it=>this.availOf(it.productId).free<it.qty));
          return {count:list.length,total,products,enough:!products.some(x=>x.short>0),single};
        },
        doPlan() {
          this.guard(()=>{
            const ids=this.planSelIds(); if(!ids.length) { this.formError='err_required'; return; }
            const day=this.planDay(); Store.planDelivery({orderIds:ids,deliveryManId:this.planPg.driverId,deliverOn:day});
            this.planPg.sel={}; this.refresh(); this.toast('ok_planned');
          });
        },
        openReplan(o) { this.errors={}; this.formError=''; this.replanRow=o; this.replanForm={driverId:o.deliveryManId,on:o.deliverOn||Store.localDate()}; this.modal='replan'; },
        replanDayCfg() { const c=this.dpField(this.replanForm,'on'); const t=new Date(Store.localDate()+'T00:00:00'); t.setDate(t.getDate()+30); const pad=(n)=>String(n).padStart(2,'0'); c.min=Store.localDate(); c.max=t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate()); return c; },
        s2ReplanDriver() { return this.s2Field(this.replanForm,'driverId',this.data.users.filter(x=>x.role==='delivery'&&x.active).map(u=>({id:u.id,text:this.pname(u)})),{label:this.t('select_driver'),placeholder:this.t('select_driver'),search:false}); },
        saveReplan() { this.guard(()=>{ Store.replanDelivery({orderIds:[this.replanRow.id],deliveryManId:this.replanForm.driverId,deliverOn:this.replanForm.on}); this.refresh(); this.closeModal(); this.toast('ok_replanned'); }); },
        /* ---- Delivery start page: one card per delivery man with planned orders due today. Owner / operator confirms, then stock goes down. ---- */
        loadDispatch() {
          try { const r=Store.dispatchSummary({}); this.ds={date:r.date,drivers:r.drivers,loaded:true}; }
          catch(e) { this.ds={date:Store.localDate(),drivers:[],loaded:true}; }
          const t=Store.localDate(); this.outNow=[...new Set(this.data.orders.filter(o=>o.status==='out_for_delivery'&&o.deliveryManId).map(o=>o.deliveryManId))].map(id=>({deliveryManId:id,orders:this.data.orders.filter(o=>o.status==='out_for_delivery'&&o.deliveryManId===id).length,since:(this.data.orders.find(o=>o.status==='out_for_delivery'&&o.deliveryManId===id)||{}).assignedDate||t}));
        },
        dsProducts(list) { return (list||[]).map(r=>({productId:r.productId,name:this.productName(r.productId),unit:(this.byId('products',r.productId)||{}).unit||'',qty:r.qty,stock:r.stock,short:r.short})).sort((a,b)=>a.name.localeCompare(b.name)); },
        openStart(row) {
          this.errors={}; this.formError=''; this.startRow=row; this.startPick={}; row.orders.forEach(o=>{ this.startPick[o.id]=true; }); this.modal='startDelivery';
        },
        /* Totals of the ticked orders only, against the stock in hand (recalculated when a tick changes). */
        startCalc() {
          const row=this.startRow; if(!row) return {products:[],orders:0,total:0,enough:true};
          const need={}; let cnt=0, total=0;
          row.orders.filter(o=>this.startPick[o.id]).forEach(o=>{ cnt++; total+=o.total; o.items.forEach(it=>{ need[it.productId]=Math.round(((need[it.productId]||0)+it.qty)*1000)/1000; }); });
          const stockOf=(id)=>{ const r=row.products.find(x=>x.productId===id); return r?r.stock:0; };
          const products=Object.keys(need).map(id=>({productId:id,qty:need[id],stock:stockOf(id),short:Math.max(0,Math.round((need[id]-stockOf(id))*1000)/1000)}));
          return {products:this.dsProducts(products),orders:cnt,total,enough:!products.some(x=>x.short>0)};
        },
        confirmStart() {
          this.guard(()=>{
            const ids=this.startRow.orders.filter(o=>this.startPick[o.id]).map(o=>o.id); if(!ids.length) { this.formError='err_required'; return; }
            Store.startDelivery({deliveryManId:this.startRow.deliveryManId,orderIds:ids});
            this.refresh(); this.closeModal(); this.loadDispatch(); this.toast('ok_started');
          });
        },
        unassignOrder(o) { this.guard(()=>{ Store.unassignDelivery(o.id); this.refresh(); this.toast('ok_unassigned'); }); },
        printStartSheet(row) {
          const e=(x)=>this.esc(x), bn=this.lang==='bn', L=(en,b)=>bn?b:en;
          const prods=this.dsProducts(row.products);
          const body='<h2 style="margin:0 0 4px">'+e(L('Loading sheet','মাল তোলার তালিকা'))+'</h2><p style="margin:0 0 10px">'+e(this.driverName(row.deliveryManId))+' · '+e(this.date(this.ds.date))+' · '+e(this.n(row.orderCount))+' '+e(L('orders','অর্ডার'))+'</p>'
            +'<table class="tbl"><thead><tr><th>'+e(L('Product','পণ্য'))+'</th><th class="r">'+e(L('Quantity','পরিমাণ'))+'</th></tr></thead><tbody>'+prods.map(r=>'<tr><td>'+e(r.name)+'</td><td class="r">'+e(this.n(r.qty))+' '+e(r.unit)+'</td></tr>').join('')+'</tbody></table>'
            +'<h3 style="margin-top:14px">'+e(L('Shops','দোকান'))+'</h3><table class="tbl"><tbody>'+row.orders.map(o=>'<tr><td>'+e(o.number)+'</td><td>'+e(this.shopName(o.customerId))+'</td><td class="r">'+e(this.taka(o.total))+'</td></tr>').join('')+'</tbody></table>';
          this.openPrint(L('Loading sheet','মাল তোলার তালিকা'), body, '@page{size:A4;margin:10mm}');
        },
        goSettleFor(id) { this.pendingNav={settle:Object.assign({},this.settle,{driverId:id,allDates:true,entries:{},adj:[],editId:''})}; this.go('settlement'); },
        /* Delivery plan: how much of each product is out for delivery in a date range, in total and per delivery man. */
        openPlan() {
          this.errors={}; this.formError=''; const t=Store.localDate(); this.planForm={from:t,to:t,driverId:'all'}; this.loadPlan(); this.modal='plan';
        },
        loadPlan() { try { const f=this.planForm; this.plan=Store.deliveryPlan({from:f.from,to:f.to,deliveryManId:f.driverId==='all'?'':f.driverId}); this.formError=''; } catch(e) { this.plan=null; this.formError='e_validation'; } },
        planRange() { return { from:this.planForm.from, to:this.planForm.to, set:(a,b)=>{ this.planForm.from=a; this.planForm.to=b||a; this.loadPlan(); }, lang:this.lang, placeholder:this.t('date_range'), today:this.t('today'), clear:this.t('clear') }; },
        setPlanDay(k) { const d=this.dispatchDay(k); this.planForm.from=d; this.planForm.to=d; this.loadPlan(); },
        s2PlanDriver() { return this.s2Field(this.planForm,'driverId',[{id:'all',text:this.bl('All delivery men','সব ডেলিভারি ম্যান')}].concat(this.data.users.filter(x=>x.role==='delivery').map(u=>({id:u.id,text:this.pname(u)}))),{label:this.t('select_driver'),placeholder:this.t('select_driver'),search:false,onSet:()=>this.loadPlan()}); },
        planProducts(list) { return (list||[]).map(r=>({productId:r.productId,name:this.productName(r.productId),unit:(this.byId('products',r.productId)||{}).unit||'',qty:r.qty})).sort((a,b)=>a.name.localeCompare(b.name)); },
        planDayLabel() { const f=this.planForm; return f.from===f.to?this.date(f.from):this.date(f.from)+' – '+this.date(f.to); },
        printPlan() {
          const p=this.plan; if(!p||!p.orders){ this.toast('no_data','error'); return; }
          const e=(x)=>this.esc(x), bn=this.lang==='bn', L=(en,b)=>bn?b:en;
          const tbl=(rows)=>'<table class="tbl"><thead><tr><th>'+e(L('Product','পণ্য'))+'</th><th class="r">'+e(L('Quantity','পরিমাণ'))+'</th></tr></thead><tbody>'+this.planProducts(rows).map(r=>'<tr><td>'+e(r.name)+'</td><td class="r">'+e(this.n(r.qty))+' '+e(r.unit)+'</td></tr>').join('')+'</tbody></table>';
          let body='<h2 style="margin:0 0 4px">'+e(L('Delivery plan','ডেলিভারি পরিকল্পনা'))+'</h2><p style="margin:0 0 12px">'+e(this.planDayLabel())+' · '+e(this.n(p.orders))+' '+e(L('orders','অর্ডার'))+'</p>';
          body+='<h3>'+e(L('Total to deliver','মোট ডেলিভারি'))+'</h3>'+tbl(p.products);
          p.drivers.forEach(m=>{ body+='<h3 style="margin-top:16px">'+e(this.driverName(m.deliveryManId))+' · '+e(this.n(m.orders))+' '+e(L('orders','অর্ডার'))+'</h3>'+tbl(m.products); });
          this.openPrint(L('Delivery plan','ডেলিভারি পরিকল্পনা'),body,'@page{size:A4;margin:10mm}.tbl{width:100%;border-collapse:collapse}.tbl th,.tbl td{border:1px solid #444;padding:5px 8px;text-align:left}.tbl .r{text-align:right}');
        },        openReconcile(o) { this.reconcileOrder=o; this.reconcileForm={lines:o.items.map(x=>({delivered:x.qty,goodReturn:0,wastage:0})),paid:0,method:'cash'}; this.modal='reconcile'; },
        /* live figures for the reconcile dialog: sold = delivered - return - wastage; bill scales discount/VAT in proportion */
        reconcileCalc() {
          const o=this.reconcileOrder; if(!o) return {rows:[],sold:0,soldValue:0,net:0,paid:0,balance:0,customerDue:0,over:false};
          const c=this.byId('customers',o.customerId);
          return Object.assign(this.calcEntry(o,this.reconcileForm),{customerDue:c?Number(c.due)||0:0});
        },
        /* One order's delivery figures from the entered quantities: sold = delivered - return - wastage; bill = total x sold value / subtotal. */
        calcEntry(o,e) {
          const clamp=(v,max)=>Math.max(0,Math.min(max,Number(v)||0)); let over=false;
          const rows=o.items.map((it,i)=>{const v=(e&&e.lines&&e.lines[i])||{};
            const raw=(v.delivered===''||v.delivered==null)?it.qty:(Number(v.delivered)||0); const del=clamp(raw,it.qty), ret=clamp(v.goodReturn,del), wst=clamp(v.wastage,del-ret);
            if(raw>it.qty||(Number(v.goodReturn)||0)>del||(Number(v.wastage)||0)>del-ret) over=true;
            const sold=del-ret-wst; return {del,ret,wst,sold,short:it.qty-del,amt:sold*it.price,retV:ret*it.price,wstV:wst*it.price,shortV:(it.qty-del)*it.price};});
          const sub=Number(o.subtotal)>0?Number(o.subtotal):o.items.reduce((n,x)=>n+x.qty*x.price,0);
          const sum=(k)=>rows.reduce((n,r)=>n+r[k],0), soldValue=sum('amt'), net=Math.round(Math.max(0,Math.min(Number(o.total),Number(o.total)*(soldValue/(sub||1))))*100)/100;
          const paid=Math.max(0,Math.min(net,Number(e&&e.paid)||0));
          return {rows,over,sold:sum('sold'),soldValue,net,paid,balance:Math.round((net-paid)*100)/100,retV:sum('retV'),wstV:sum('wstV'),shortV:sum('shortV')};
        },
        reconcileFillPaid() { this.reconcileForm.paid=this.reconcileCalc().net; },
        saveReconcile() { this.guard(()=>{Store.reconcileDelivery(this.reconcileOrder.id,this.reconcileForm);this.refresh();this.closeModal();this.toast('Delivery reconciled');}); },

        /* ------------------------------------------------ delivery settlement (owner / operator) */
        settleDispatchDate(o) {
          if (o.assignedDate) return o.assignedDate;
          const t = o.assignedAt ? new Date(o.assignedAt) : null;
          if (t && !isNaN(t)) { const p = (n) => String(n).padStart(2, '0'); return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()); }
          return o.date;
        },
        /** Date picker that greys out future days (stock entries cannot be dated after today). */
        dpPastDate(obj, key) { const c=this.dpField(obj,key); c.max=Store.localDate(); return c; },
        dpSettleDate() { const c=this.dpField(this.settle,'date',()=>this.loadSettle()); c.max=Store.localDate(); return c; },
        settleEditing() { return this.settle.editId ? (this.data.settlements || []).find((x) => x.id === this.settle.editId) || null : null; },
        settleIsOwner() { return !!this.user && this.user.role === 'owner'; },
        settleOrders() {
          const s = this.settle; if (!s.driverId) return [];
          const ed = this.settleEditing();
          if (ed) return (ed.orders || []).map((so) => this.data.orders.find((o) => o.id === so.orderId)).filter(Boolean).sort((x, y) => String(x.number).localeCompare(String(y.number)));
          return this.data.orders.filter((o) => o.deliveryManId === s.driverId && o.status === 'out_for_delivery' && (s.allDates || this.settleDispatchDate(o) === s.date || o.date === s.date))
            .sort((x, y) => String(x.number).localeCompare(String(y.number)));
        },
        loadSettle() {
          const s = this.settle;
          if (s.editId && (!this.settleIsOwner() || !this.settleEditing())) { s.editId = ''; s.entries = {}; s.adj = []; s.note = ''; }
          if (!this.data.users.some((u) => u.id === s.driverId && u.role === 'delivery')) s.driverId = '';
          const next = {};
          this.settleOrders().forEach((o) => { next[o.id] = s.entries[o.id] || { on: true, lines: o.items.map((it) => ({ delivered: it.qty, goodReturn: '', wastage: '' })), paid: '', method: 'cash' }; });
          s.entries = next;
        },
        settleShown() { return this.settleOrders().filter((o) => this.settle.entries[o.id]); },
        settleDrivers() { return this.data.users.filter((u) => u.role === 'delivery'); },
        settleValidAdj() { return this.settle.adj.filter((r) => r.customerId && r.productId && Number(r.qty) > 0 && (r.price === '' || Number(r.price) >= 0)); },
        settleIncomplete() { return this.settle.adj.filter((r) => (r.customerId || r.productId || r.qty !== '') && !(r.customerId && r.productId && Number(r.qty) > 0 && (r.price === '' || Number(r.price) >= 0))).length; },
        adjAmount(r) { const p = this.byId('products', r.productId); const price = (r.price === '' || r.price == null) ? (p ? Number(p.price) || 0 : 0) : Number(r.price) || 0; return Math.round((Number(r.qty) || 0) * price * 100) / 100; },
        settleTotals() {
          const T = { count: 0, ordered: 0, ret: 0, wst: 0, short: 0, net: 0, paid: 0, due: 0, byMethod: [], adjRet: 0, adjWst: 0, adjTotal: 0, adjApplied: 0, adjExcess: 0, shops: [] };
          const methods = {}, shops = new Map();
          const touch = (id) => { if (!shops.has(id)) { const due = this.settleBaseDue(id); shops.set(id, { id, before: due, after: due }); } return shops.get(id); };
          this.settleOrders().forEach((o) => {
            const e = this.settle.entries[o.id]; if (!e || !e.on) return;
            const c = this.calcEntry(o, e); T.count++; T.ordered += Number(o.total) || 0; T.ret += c.retV; T.wst += c.wstV; T.short += c.shortV; T.net += c.net; T.paid += c.paid;
            if (c.paid > 0) methods[e.method] = (methods[e.method] || 0) + c.paid;
            const sh = touch(o.customerId); sh.after = Math.round((sh.after + c.net - c.paid) * 100) / 100;
          });
          this.settleValidAdj().forEach((r) => {
            const amt = this.adjAmount(r); const sh = touch(r.customerId); const applied = Math.min(sh.after, amt);
            sh.after = Math.round((sh.after - applied) * 100) / 100; T.adjTotal += amt; T.adjApplied += applied; T.adjExcess += amt - applied;
            if (r.kind === 'wastage') T.adjWst += amt; else T.adjRet += amt;
          });
          T.due = Math.round((T.net - T.paid) * 100) / 100;
          T.byMethod = Object.keys(methods).map((m) => ({ m, v: methods[m] }));
          T.shops = [...shops.values()];
          return T;
        },
        /* A shop's due as it was before the settlement being edited (its effect taken out), so "before / after" is true while editing. */
        settleBaseDue(id) {
          const c = this.byId('customers', id); let due = c ? Number(c.due) || 0 : 0; const ed = this.settleEditing();
          if (ed) {
            (ed.orders || []).forEach((o) => { if (o.customerId === id) due -= (Number(o.netBill) || 0) - (Number(o.paid) || 0); });
            (ed.adjustments || []).forEach((a) => { if (a.customerId === id) due += Number(a.applied) || 0; });
          }
          return Math.max(0, Math.round(due * 100) / 100);
        },
        startSettleEdit(x) {
          if (!this.settleIsOwner()) { this.toast('e_forbidden', 'error'); return; }
          const s = this.settle, entries = {};
          (x.orders || []).forEach((so) => {
            const o = this.data.orders.find((y) => y.id === so.orderId); if (!o) return;
            entries[o.id] = { on: true, lines: o.items.map((it) => ({ delivered: it.deliveredQty != null ? it.deliveredQty : it.qty, goodReturn: it.goodReturnQty || '', wastage: it.wastageQty || '' })), paid: so.paid || '', method: so.method || 'cash' };
          });
          s.editId = x.id; s.driverId = x.deliveryManId; s.date = x.date; s.allDates = false; s.note = x.note || '';
          s.adj = (x.adjustments || []).map((a) => ({ customerId: a.customerId, productId: a.productId, kind: a.kind, qty: a.qty, price: a.price }));
          s.entries = entries; this.closeModal(); window.scrollTo(0, 0);
        },
        cancelSettleEdit() { const s = this.settle; s.editId = ''; s.entries = {}; s.adj = []; s.note = ''; this.loadSettle(); },
        settleCanSave() { const T = this.settleTotals(); return !!this.settle.driverId && (T.count > 0 || this.settleValidAdj().length > 0); },
        addAdj() { this.settle.adj.push({ customerId: '', productId: '', kind: 'return', qty: '', price: '' }); },
        removeAdj(i) { this.settle.adj.splice(i, 1); },
        s2SettleDriver() { return this.s2Field(this.settle, 'driverId', this.settleDrivers().map((u) => ({ id: u.id, text: this.pname(u) + (u.active ? '' : ' · ' + this.t('st_inactive')) })), { label: this.bl('Delivery man', 'ডেলিভারি ম্যান'), placeholder: this.bl('Search delivery man…', 'ডেলিভারি ম্যান খুঁজুন…'), onSet: () => { this.settle.adj = []; this.loadSettle(); } }); },
        s2AdjShop(r) { return this.s2Field(r, 'customerId', this.data.customers.map((c) => ({ id: c.id, text: this.loc(c, 'shopEn', 'shopBn') + (Number(c.due) > 0 ? ' · ' + this.taka(c.due) : '') })), { label: this.bl('Shop', 'দোকান'), placeholder: this.bl('Search shop…', 'দোকান খুঁজুন…') }); },
        s2AdjProduct(r) { return this.s2Field(r, 'productId', this.data.products.map((p) => ({ id: p.id, text: this.loc(p, 'nameEn', 'nameBn') + (p.sku ? ' · ' + p.sku : '') })), { label: this.bl('Product', 'পণ্য'), placeholder: this.bl('Search product…', 'পণ্য খুঁজুন…'), onSet: (v) => { const p = this.byId('products', v); if (p) r.price = Number(p.price) || 0; } }); },
        s2AdjKind(r) { return this.s2Field(r, 'kind', [{ id: 'return', text: this.bl('Return', 'ফেরত') }, { id: 'wastage', text: this.bl('Wastage', 'ড্যামেজ') }], { label: this.bl('Type', 'ধরন'), search: false }); },
        settleHistory() { return this.data.settlements.filter((x) => x.deliveryManId === this.settle.driverId).slice().sort((x, y) => String(y.date).localeCompare(String(x.date)) || String(y.createdAt).localeCompare(String(x.createdAt))).slice(0, 30); },
        productName(id) { return this.loc(this.byId('products', id) || {}, 'nameEn', 'nameBn'); },
        driverName(id) { const u = this.data.users.find((x) => x.id === id); return u ? this.pname(u) : '—'; },
        openSettleConfirm() {
          if (this.settleIncomplete()) { this.toast('Complete or remove the unfinished return / wastage rows', 'error'); return; }
          if (!this.settleCanSave()) { this.toast('Nothing to save', 'error'); return; }
          this.formError = ''; this.modal = 'settleConfirm';
        },
        saveSettlement() {
          const s = this.settle;
          const orders = this.settleOrders().filter((o) => s.entries[o.id] && s.entries[o.id].on).map((o) => { const e = s.entries[o.id]; return { orderId: o.id, lines: e.lines.map((l) => ({ delivered: l.delivered, goodReturn: l.goodReturn, wastage: l.wastage })), paid: e.paid, method: e.method }; });
          const adjustments = this.settleValidAdj().map((r) => ({ customerId: r.customerId, productId: r.productId, kind: r.kind, qty: r.qty, price: r.price }));
          let saved = null; const ed = this.settleEditing();
          if (!this.guard(() => { saved = ed ? Store.updateSettlement(ed.id, { note: s.note, orders, adjustments }) : Store.settleDelivery({ deliveryManId: s.driverId, date: s.date, note: s.note, orders, adjustments }); })) return;
          s.adj = []; s.note = ''; s.entries = {}; s.editId = '';
          this.refresh(); this.loadSettle(); this.closeModal();
          this.toast(ed ? 'Settlement updated' : 'Settlement saved'); this.settleView = saved; this.modal = 'settleView';
        },
        viewSettlement(x) { this.settleView = x; this.modal = 'settleView'; },
        printSettlement(x) {
          const e = (v) => this.esc(v), m = (v) => this.taka(v), T = x.totals || {};
          const row = (cells) => '<tr>' + cells.map((c, i) => '<td' + (i > 1 ? ' style="text-align:right"' : '') + '>' + c + '</td>').join('') + '</tr>';
          const orders = (x.orders || []).map((o) => row([e(o.number), e(this.shopName(o.customerId)), m(o.netBill), m(o.paid), m(o.due)])).join('');
          const adjs = (x.adjustments || []).map((a) => row([e(this.shopName(a.customerId)), e(this.productName(a.productId)), a.kind === 'wastage' ? 'Wastage' : 'Return', a.qty, m(a.amount)])).join('');
          const body = `<div class="sheet"><h2 style="margin:0 0 4px">Delivery settlement ${e(x.number)}</h2><p style="margin:0 0 10px">${e(this.driverName(x.deliveryManId))} · ${e(this.fmtDate(x.date))}</p>
            ${x.editCount ? '<p style="margin:0 0 6px"><i>Edited ' + x.editCount + ' time(s), last ' + e(this.fmtDate(String(x.editedAt || '').slice(0, 10))) + '</i></p>' : ''}<p>Orders ${T.orderCount || 0} · Net bill <b>${m(T.netBill)}</b> · Collected <b>${m(T.collected)}</b> · Due <b>${m(T.orderDue)}</b> · Old-sale return ${m(T.oldReturnValue)} · Old-sale wastage ${m(T.oldWastageValue)}</p>
            <h3>Orders</h3><table style="width:100%;border-collapse:collapse" border="1" cellpadding="4"><tr><th>Order</th><th>Shop</th><th>Net bill</th><th>Paid</th><th>Due</th></tr>${orders}</table>
            ${adjs ? '<h3>Old-sale return / wastage</h3><table style="width:100%;border-collapse:collapse" border="1" cellpadding="4"><tr><th>Shop</th><th>Product</th><th>Type</th><th>Qty</th><th>Amount</th></tr>' + adjs + '</table>' : ''}</div>`;
          this.openPrint('Settlement ' + x.number, body, '@page{size:A4;margin:12mm}');
        },
        openDue(c) { this.errors={}; this.formError=''; this.dueCustomer=c; this.dueForm={amount:Number(c.due)||0,date:Store.localDate(),method:'cash',note:''}; this.modal='collectDue'; },
        saveDue() { this.errors={}; this.formError=''; if(this.guard(()=>{Store.collectCustomerDue(this.dueCustomer.id,this.dueForm);})){this.refresh();this.closeModal();this.toast('ok_due_collected');} },
        driverName(id) { const u=this.data.users.find(x=>x.id===id); return u?this.pname(u):'Unassigned'; },
        dueRows() { const q=this.query.trim().toLowerCase(), qd=q.replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)); return this.data.customers.filter(c=>{ if(!(Number(c.due)>0)) return false; if(!q) return true; const hay=[c.shopEn,c.shopBn,c.phone,c.contact,c.area,c.areaBn].join(' ').toLowerCase(); return hay.includes(q)||hay.includes(qd); }).sort((a,b)=>Number(b.due)-Number(a.due)); },
        stats() {
          if (!this.user || this.user.role === 'super_admin') return [];
          const { orders, payments, customers, products } = this.data;
          const today = Store.localDate();
          const todays = orders.filter((o) => o.date === today && o.status !== 'cancelled');
          const sales = this.taka(this.sum(todays, 'total'));
          const collected = this.taka(this.sum(payments.filter((p) => p.date === today), 'amount'));
          const due = this.taka(this.sum(customers, 'due'));
          const count = (status) => this.n(orders.filter((o) => o.status === status).length);
          const out = this.n(products.filter((p) => this.stockState(p) === 'out').length);
          const low = this.n(products.filter((p) => this.stockState(p) === 'low').length);
          const dt = new Date(); dt.setDate(dt.getDate() - 1);
          const yday = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
          const ySales = this.sum(orders.filter((o) => o.date === yday && o.status !== 'cancelled'), 'total');
          const yColl = this.sum(payments.filter((p) => p.date === yday), 'amount');
          const todaySales = this.sum(todays, 'total'), todayColl = this.sum(payments.filter((p) => p.date === today), 'amount');
          /* change vs. yesterday, shown under the value; empty when yesterday had nothing to compare with */
          const vs = (cur, prev) => {
            if (!prev) return null;
            const pc = Math.round(((cur - prev) / prev) * 100);
            return { text: (pc >= 0 ? '▲ ' : '▼ ') + this.d(Math.abs(pc)) + '% ' + this.t('vs_yday'), cls: pc >= 0 ? 'up' : 'down' };
          };
          const card = (key, value, tone, delta) => ({ key, value, tone, icon: STAT_ICON[key], delta: delta || null });
          return {
            owner: [card('today_sales', sales, 'teal', vs(todaySales, ySales)), card('today_collection', collected, 'sky', vs(todayColl, yColl)), card('total_due', due, 'rose'), card('pending_orders', count('pending'), 'amber', { text: this.n(orders.filter((o) => o.status === 'out_for_delivery').length) + ' ' + this.t('in_transit'), cls: '' })],
            operator: [card('pending_orders', count('pending'), 'amber'), card('in_transit', count('out_for_delivery'), 'teal')],
            salesman: [card('today_orders', this.n(todays.filter(o=>o.salesmanId===this.user.id).length), 'amber'), card('my_sales_today', this.taka(this.sum(todays.filter(o=>o.salesmanId===this.user.id),'total')), 'teal'), card('accepted_orders', this.n(todays.filter(o=>o.status==='delivered'||o.status==='out_for_delivery').length), 'sky'), card('returned_orders', this.n(todays.filter(o=>o.status==='cancelled').length), 'rose'), card('my_shops', this.n(customers.length), 'amber')],
            delivery: [card('to_deliver', count('out_for_delivery'), 'amber'), card('delivered_today', this.n(orders.filter((o) => o.status === 'delivered' && o.date === today).length), 'teal'), card('today_collection', collected, 'sky'), card('value_in_hand', this.taka(this.sum(orders.filter((o) => o.status === 'out_for_delivery'), 'total')), 'rose')]
          }[this.user.role];
        },
        dashboardOrders() {
          const rows = this.sortedOrders();
          if (this.user && this.user.role === 'operator') return rows.filter((o) => ['pending', 'assigned', 'out_for_delivery'].includes(o.status));
          if (this.user && this.user.role === 'delivery') return rows.filter((o) => o.status === 'out_for_delivery');
          return rows.slice(0, 5);
        },
        bl(en, bn) { return this.lang === 'bn' ? bn : en; },
        shopInitial(id) { const c = this.byId('customers', id); const nm = String((c && (this.lang === 'bn' ? (c.shopBn || c.shopEn) : (c.shopEn || c.shopBn))) || '?').trim(); return nm.charAt(0).toUpperCase(); },
        orderItems(o) { return (o.items || []).map((it, i) => { const p = this.byId('products', it.productId); return { sl: i + 1, name: p ? this.loc(p, 'nameEn', 'nameBn') : it.productId, qty: it.qty, price: it.price, amt: it.qty * it.price }; }); },
        orderDue(o) { return Math.max(0, (Number(o.netBill ?? o.total) || 0) - (Number(o.paid) || 0)); },
        statusTiles() {
          const rows = this.sortedOrders().filter((o) => this.inRange(o.date));
          return ['all', 'pending', 'assigned', 'out_for_delivery', 'delivered', 'cancelled'].map((k) => {
            const list = k === 'all' ? rows : rows.filter((o) => o.status === k);
            return { k, count: list.length, amount: list.filter((o) => o.status !== 'cancelled' || k === 'cancelled').reduce((n, o) => n + this.orderBill(o), 0) };
          });
        },
        sortedOrders() { return this.data.orders.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || b.number.localeCompare(a.number)); },
        /** What an order is worth now: the net bill once delivered (after returns / wastage), otherwise the ordered total. */
        orderBill(o) { return Number(o.status === 'delivered' ? (o.netBill ?? o.total) : o.total) || 0; },
        /** Sales page: totals for the orders currently in view (cancelled excluded). */
        salesSummary() {
          const rows = this.orderRows().filter((o) => o.status !== 'cancelled');
          const bill = (o) => this.orderBill(o);
          const del = rows.filter((o) => o.status === 'delivered');
          const delBill = del.reduce((a, o) => a + bill(o), 0);
          const collected = del.reduce((a, o) => a + (Number(o.paid) || 0), 0);
          return { count: rows.length, total: rows.reduce((a, o) => a + bill(o), 0), collected,
            due: del.reduce((a, o) => a + this.orderDue(o), 0), open: rows.filter((o) => o.status !== 'delivered').reduce((a, o) => a + bill(o), 0),
            pct: delBill ? Math.min(100, Math.round(collected / delBill * 100)) : 0 };
        },
        /** Day divider data for row i (null when the row is on the same day as the one above). */
        dayHead(i) {
          const rows = this.orderRows(); const o = rows[i];
          if (!o || (i > 0 && rows[i - 1].date === o.date)) return null;
          const day = rows.filter((x) => x.date === o.date);
          const today = Store.localDate(), yest = Store.localDate(-1);
          const label = o.date === today ? this.bl('Today', 'আজ') : o.date === yest ? this.bl('Yesterday', 'গতকাল') : this.date(o.date);
          return { label, count: day.length, total: day.filter((x) => x.status !== 'cancelled').reduce((a, x) => a + this.orderBill(x), 0) };
        },
        payPct(o) { const b = Number(o.netBill ?? o.total) || 0; return b ? Math.max(0, Math.min(100, Math.round((Number(o.paid) || 0) / b * 100))) : 100; },
        orderRows() {
          if (this.page === 'dashboard') return this.dashboardOrders();
          const q = this.query.trim().toLowerCase();
          return this.sortedOrders().filter((o) =>
            (this.statusFilter === 'all' || o.status === this.statusFilter) &&
            this.inRange(o.date) &&
            (!q || (o.number + ' ' + this.shopNames(o.customerId)).toLowerCase().includes(q)));
        },

        /* ------------------------------------------- filters, pickers, charts */
        inRange(iso) { return (!this.dateFrom || iso >= this.dateFrom) && (!this.dateTo || iso <= this.dateTo); },
        shopNames(id) { const c = this.byId('customers', id); return c ? [c.shopEn, c.shopBn, c.contact].join(' ') : ''; },
        /** Filters hidden behind the mobile Filters button (status is already shown by the tiles). */
        filterCount() { return (this.dateFrom || this.dateTo) ? 1 : 0; },
        mapUrl(id) { const c = this.byId('customers', id); if (!c) return '#'; const q = [c.shopEn, c.area || c.areaBn].filter(Boolean).join(', '); return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q); },
        hasFilters() {
          return !!(this.query || this.dateFrom || this.dateTo || this.statusFilter !== 'all' || this.areaFilter !== 'all' || this.salesmanFilter !== 'all' || this.dueFilter !== 'all' || this.methodFilter !== 'all' || this.stockFilter !== 'all' || this.stkFilter !== 'all');
        },
        clearFilters() {
          this.query = ''; this.statusFilter = 'all'; this.areaFilter = 'all'; this.salesmanFilter = 'all'; this.dueFilter = 'all'; this.methodFilter = 'all'; this.stockFilter = 'all'; this.stkFilter = 'all';
          this.dateFrom = ''; this.dateTo = '';
        },
        setRange(a, b) { this.dateFrom = a; this.dateTo = b; },
        presetRange(kind) {
          const today = Store.localDate();
          if (kind === 'today') this.setRange(today, today);
          else if (kind === 'week') this.setRange(Store.localDate(-6), today);
          else this.setRange(today.slice(0, 8) + '01', today);
        },
        presetActive(kind) {
          const today = Store.localDate();
          const want = kind === 'today' ? [today, today] : kind === 'week' ? [Store.localDate(-6), today] : [today.slice(0, 8) + '01', today];
          return this.dateFrom === want[0] && this.dateTo === want[1];
        },
        /** Config object consumed by x-datepicker. */
        dpConfig() {
          return {
            from: this.dateFrom, to: this.dateTo, set: (a, b) => this.setRange(a, b), lang: this.lang,
            placeholder: this.t('date_range'), today: this.t('today'), clear: this.t('clear')
          };
        },
        /** Config objects consumed by x-select2. */
        singleDateConfig(value, setter) { return {mode:'single',value,lang:this.lang,placeholder:this.t('date'),today:this.t('today'),clear:this.t('clear'),set:setter}; },
        /** Generic single-date config for any form field: x-datepicker="dpField(form,'date')". onSet runs after the value is stored. */
        dpField(obj, key, onSet) { return this.singleDateConfig(obj[key], (v) => { obj[key] = v; if (onSet) onSet(v); }); },
        /** Month picker (value 'YYYY-MM'): x-datepicker="dpMonth(form,'month')". */
        dpMonth(obj, key, onSet) {
          return { mode: 'month', value: obj[key], lang: this.lang, placeholder: this.t('select_month'), today: this.t('this_month'), clear: '', set: (v) => { if (!v) return; obj[key] = v; if (onSet) onSet(v); } };
        },
        /** Move the Accounts month by delta months (YYYY-MM). */
        shiftAccountMonth(delta) { const [y, m] = String(this.accountMonth).split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); this.setAccountMonth(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); },
        /** The four steps of the monthly Accounts page, with their state: done / now / lock. */
        maSteps() {
          const st = this.acStatus || {}, closed = !!(this.accountData && this.accountData.closed);
          const open = !!st.openingSet, proc = !!st.processed, rev = proc && (this.accountReviewed || closed);
          const state = [open ? 'done' : 'now', !open ? 'lock' : proc ? 'done' : 'now', !proc ? 'lock' : rev ? 'done' : 'now', !proc ? 'lock' : closed ? 'done' : rev ? 'now' : 'lock'];
          return ['ma_step_open', 'ma_step_process', 'ma_step_review', 'ma_step_close'].map((k, i) => ({ k, n: i + 1, state: state[i] }));
        },
        payTotal() { return this.pocketRows().reduce((s, r) => s + (Number(r.balance) || 0), 0); },
        payAccountFor(method) { return this.sortedAccounts().find((a) => a.id === method) || null; },
        setAccountMonth(v) {
          this.accountMonth = v;
          this.utilityCostForm = { name: '', nameBn: '', month: v, date: v + '-01', amount: 0, method: 'cash', note: '', kind: 'oneoff' };
          this.loadAccountMonth();
          this.loadAcReport();
        },
        /* ---- light / dark theme (saved per browser; the page itself is themed by css/theme-dash.css) ---- */
        setTheme(mode) {
          this.theme = mode === 'dark' ? 'dark' : 'light';
          document.documentElement.setAttribute('data-theme', this.theme);
          try { localStorage.setItem('dealerApp.theme', this.theme); } catch (e) { /* private mode: the choice just is not remembered */ }
          const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', this.theme === 'dark' ? '#0a1217' : '#e9eff3');
        },
        toggleTheme() { this.setTheme(this.theme === 'dark' ? 'light' : 'dark'); },
        /** Page a dashboard stat card opens, only when the signed-in role has that page. */
        dxTarget(key) {
          const map = { today_sales: 'orders', pending_orders: 'orders', today_orders: 'orders', my_sales_today: 'orders', in_transit: 'orders', to_deliver: 'deliveries', delivered_today: 'deliveries', today_collection: 'payments', total_due: 'customers', out_of_stock: 'stock', low_stock: 'stock' };
          const id = map[key]; return id && this.navItems().some((i) => i.id === id) ? id : '';
        },
        /** Go to a page and set its filter in the same step (route() clears filters, so they are applied after it). */
        goWith(page, filters) { this.pendingNav = filters || null; this.go(page); },
        /** "Needs attention" strip for the owner and operator. Only items that have something to do are returned. */
        attentionItems() {
          if (!this.user || !['owner', 'operator'].includes(this.user.role)) return [];
          const isOwner = this.user.role === 'owner', has = (id) => this.navItems().some((i) => i.id === id), rows = [];
          if (isOwner && has('dues')) {
            let aged = []; try { aged = Store.agingReport('customer', Store.localDate()); } catch (e) { aged = []; }
            const late = aged.map((r) => (r.b[1] || 0) + (r.b[2] || 0) + (r.b[3] || 0)).filter((v) => v > 0);
            if (late.length) rows.push({ key: 'overdue', tone: 'rose', icon: 'alert', value: this.taka(late.reduce((s, v) => s + v, 0)), label: this.t('att_overdue'), sub: late.length === 1 ? this.t('att_overdue_sub1') : this.t('att_overdue_sub', { n: this.n(late.length) }), page: 'dues' });
          }
          const po = this.openPOCount();
          if (po && has('purchases')) rows.push({ key: 'po', tone: 'amber', icon: 'cart', value: this.n(po), label: this.t('att_po'), sub: this.t('att_po_sub'), page: 'purchases', nav: { purTab: 'po' } });
          const out = this.outOfStockProducts().length;
          if (out && has('stock')) rows.push({ key: 'out', tone: 'rose', icon: 'box', value: this.n(out), label: this.t('out_of_stock'), sub: this.t('att_out_sub'), page: 'stock', nav: { stkFilter: 'out' } });
          const low = this.lowStockProducts().length;
          if (low && has('stock')) rows.push({ key: 'low', tone: 'amber', icon: 'box', value: this.n(low), label: this.t('low_stock'), sub: this.t('att_low_sub'), page: 'stock', nav: { stkFilter: 'low' } });
          if (isOwner && has('suppliers')) {
            let owed = []; try { owed = this.data.suppliers.map((s) => this.supplierPayable(s)).filter((v) => v > 0); } catch (e) { owed = []; }
            if (owed.length) rows.push({ key: 'payable', tone: 'sky', icon: 'wallet', value: this.taka(owed.reduce((s, v) => s + v, 0)), label: this.t('att_payable'), sub: owed.length === 1 ? this.t('att_payable_sub1') : this.t('att_payable_sub', { n: this.n(owed.length) }), page: 'suppliers' });
          }
          return rows;
        },
        /** First-run empty state for the dashboard: the one thing a new dealer should do next. */
        nextStep() {
          const d = this.data, owner = this.user && this.user.role === 'owner';
          if (!d.products.length) return owner ? { t: 'es_prod_t', s: 'es_prod_s', b: 'es_prod_b', fn: () => { this.openProduct(); } } : { t: 'es_prod_t', s: 'es_prod_ask' };
          if (!d.customers.some((c) => !c.walkIn) && this.canAddShop()) return { t: 'es_shops_t', s: 'es_shops_s', b: 'es_shops_b', fn: () => { this.openShop(); } };
          return { t: 'es_orders_t', s: 'es_orders_s', b: 'es_orders_b', fn: () => { this.openOrder(); } };
        },
        /** Add/create action for an empty list. Opens the dialog directly on the page the person is already on. */
        emptyAdd(kind) { ({ shop: () => this.openShop(), product: () => this.openProduct(), supplier: () => this.openSupplier(), order: () => this.openOrder(), po: () => this.openPO(), purchase: () => this.openPurchase() })[kind](); },
        /* ---- double-entry journal (owner) ---- */
        loadJournal() { this.guard(() => { this.jr = Store.journalOverview(); this.jrHeads = Store.ledgerHeads(); this.loadJrTab(); }); },
        loadJrTab() {
          this.jrHeads = Store.ledgerHeads();
          if (this.jrTab === 'entries') this.loadJrEntries();
          else if (this.jrTab === 'vouchers') this.jrVouchers = Store.vouchers({});
          else if (this.jrTab === 'heads') this.jrHeads = Store.ledgerHeads();
          else if (this.jrTab === 'trial') this.jrTrial = Store.journalTrialBalance(this.jrMonth);
          else this.jrRec = Store.journalReconcile(this.jrMonth);
        },
        setJrTab(tab) { this.jrTab = tab; this.guard(() => this.loadJrTab()); },
        setJrMonth(v) { this.jrMonth = v; this.jrFilter.offset = 0; this.guard(() => this.loadJrTab()); },
        loadJrEntries() {
          const f = this.jrFilter, r = Store.journalEntries({ from: f.all ? '' : this.jrMonth + '-01', to: f.all ? '' : this.jrMonth + '-31', account: f.account === '*' ? '' : f.account, kind: f.kind === '*' ? '' : f.kind, q: f.q, offset: f.offset, limit: 50 });
          this.jrRows = r.rows; this.jrTotal = r.total; this.jrKinds = r.kinds;
        },
        jrFilterChanged() { this.jrFilter.offset = 0; this.guard(() => this.loadJrEntries()); },
        jrPage(dir) { this.jrFilter.offset = Math.max(0, this.jrFilter.offset + dir * 50); this.guard(() => this.loadJrEntries()); },
        jrAcct(id) { const a = window.DealerJournal.ACCOUNTS[id]; if (a) return this.lang === 'bn' ? a.bn : a.en; const h = this.jrHeads.find((x) => x.id === id); return h ? (this.lang === 'bn' ? (h.nameBn || h.nameEn) : h.nameEn) : id; },
        jrCode(id) { const a = window.DealerJournal.ACCOUNTS[id]; if (a) return a.code; const h = this.jrHeads.find((x) => x.id === id); return h ? h.code : ''; },
        /** The memo of a ledger entry in the current language. The stored memo stays English; only the fixed first words are translated. Voucher text is the owner's own and is never changed. */
        jrMemo(e) {
          let m = String(e.memo || ''), pre = '';
          if (m.indexOf('Reversal: ') === 0) { m = m.slice(10); pre = this.t('jr_reversal_tag') + ': '; }
          if ((e.kind === 'reversal' ? e.of : e.kind) === 'voucher') return pre + m;
          const tr = m.match(/^Transfer (\S+) to (\S+)$/);
          if (tr) return pre + this.t('jm_transfer') + ' ' + this.pmLabel(tr[1]) + ' → ' + this.pmLabel(tr[2]);
          if (this.lang === 'bn') for (const [en, key] of JR_MEMO) if (m === en || m.indexOf(en + ' ') === 0 || m.indexOf(en + ':') === 0) { m = this.t(key) + m.slice(en.length); break; }
          return pre + m;
        },
        /* ---- account heads and vouchers (owner) ---- */
        jrActiveHeads() { return this.jrHeads.filter((h) => h.active !== false); },
        jrHeadName(h) { return this.lang === 'bn' ? (h.nameBn || h.nameEn) : h.nameEn; },
        jrVoucherLines(v) { return v.lines.map((l) => l.a === 'CASH' ? this.pmLabel(l.s) : (this.lang === 'bn' ? (l.nameBn || l.nameEn) : l.nameEn)).join(', '); },
        openVoucher(type) {
          this.errors = {}; this.formError = '';
          this.voucherForm = { type: type || 'payment', date: Store.localDate(), method: (this.pmItems()[0] || { id: 'cash' }).id, narration: '', lines: [this.voucherBlankLine(), this.voucherBlankLine()] };
          this.modal = 'voucher';
        },
        voucherBlankLine() { return { k: Math.random().toString(36).slice(2), headId: '', amount: '', debit: '', credit: '' }; },
        addVoucherLine() { this.voucherForm.lines.push(this.voucherBlankLine()); },
        removeVoucherLine(i) { if (this.voucherForm.lines.length > 1) this.voucherForm.lines.splice(i, 1); },
        voucherTotals() {
          const f = this.voucherForm, r2 = (v) => Math.round((Number(v) || 0) * 100) / 100, ls = f.lines || [];
          if (f.type === 'journal') { const dr = r2(ls.reduce((n, l) => n + (Number(l.debit) || 0), 0)), cr = r2(ls.reduce((n, l) => n + (Number(l.credit) || 0), 0)); return { dr, cr, diff: r2(dr - cr) }; }
          const t = r2(ls.reduce((n, l) => n + (Number(l.amount) || 0), 0)); return { dr: t, cr: t, diff: 0 };
        },
        saveVoucher() {
          const f = this.voucherForm;
          const used = f.lines.filter((l) => l.headId || l.amount !== '' || l.debit !== '' || l.credit !== '');   // untouched rows are ignored
          const lines = used.map((l) => f.type === 'journal' ? { headId: l.headId, debit: l.debit === '' ? 0 : Number(l.debit), credit: l.credit === '' ? 0 : Number(l.credit) } : { headId: l.headId, amount: l.amount === '' ? NaN : Number(l.amount) });
          this.guard(() => { Store.saveVoucher({ type: f.type, date: f.date, method: f.type === 'journal' ? '' : f.method, narration: f.narration, lines }); this.closeModal(); this.loadJournal(); this.toast('ok_voucher_saved'); });
        },
        openVoid(v) { this.errors = {}; this.formError = ''; this.voidForm = { id: v.id, number: v.number, reason: '' }; this.modal = 'voidvoucher'; },
        saveVoid() { const f = this.voidForm; this.guard(() => { Store.voidVoucher({ id: f.id, reason: f.reason }); this.closeModal(); this.loadJournal(); this.toast('ok_voucher_void'); }); },
        openHead(h) {
          this.errors = {}; this.formError = '';
          this.headForm = h ? { id: h.id, code: h.code, nameEn: h.nameEn, nameBn: h.nameBn, group: h.group, active: h.active !== false, used: !!h.used } : { id: '', code: '', nameEn: '', nameBn: '', group: 'expense', active: true, used: false };
          this.modal = 'head';
        },
        saveHead() { const f = this.headForm; this.guard(() => { Store.saveLedgerHead({ id: f.id || undefined, nameEn: f.nameEn, nameBn: f.nameBn, group: f.group, active: f.active }); this.closeModal(); this.loadJournal(); this.toast('ok_head_saved'); }); },
        s2VoucherType() { return this.s2Field(this.voucherForm, 'type', ['payment', 'receipt', 'journal'].map((k) => ({ id: k, text: this.t('jv_' + k) })), { label: this.t('jr_v_type'), search: false }); },
        s2VoucherHead(line) { return this.s2Field(line, 'headId', this.jrActiveHeads().map((h) => ({ id: h.id, text: h.code + ' · ' + this.jrHeadName(h) })), { label: this.t('jr_v_head'), placeholder: this.t('jr_v_pick_head') }); },
        s2HeadGroup() { return this.s2Field(this.headForm, 'group', window.DealerJournal.HEAD_GROUPS.map((g) => ({ id: g, text: this.t('jg_' + g) })), { label: this.t('jr_h_group'), search: false }); },
        jrSub(l) { if (l.a === 'CASH') return this.pmLabel(l.s); return (this.lang === 'bn' ? (l.sBn || l.sEn) : (l.sEn || l.sBn)) || ''; },
        jrParty(e) { return (this.lang === 'bn' ? (e.partyBn || e.partyEn) : (e.partyEn || e.partyBn)) || ''; },
        jrRowLabel(r) { return r.key.indexOf('cash:') === 0 ? this.pmLabel(r.key.slice(5)) : this.t('jr_row_' + r.key); },
        jrRecRows(group) { return this.jrRec ? this.jrRec.rows.filter((r) => r.group === group) : []; },
        jrShowing() { const a = this.jrTotal ? this.jrFilter.offset + 1 : 0, b = Math.min(this.jrTotal, this.jrFilter.offset + 50); return this.t('jr_showing', { a: this.n(a), b: this.n(b), n: this.n(this.jrTotal) }); },
        s2JrAccount() { return this.s2Field(this.jrFilter, 'account', [{ id: '*', text: this.t('jr_all_accounts') }].concat(window.DealerJournal.ACCOUNT_IDS.concat(this.jrHeads.map((h) => h.id)).map((id) => ({ id, text: this.jrCode(id) + ' · ' + this.jrAcct(id) }))), { label: this.t('jr_f_account'), onSet: () => this.jrFilterChanged() }); },
        s2JrKind() { return this.s2Field(this.jrFilter, 'kind', [{ id: '*', text: this.t('jr_all_kinds') }].concat((this.jrKinds || []).map((k) => ({ id: k, text: this.t('jk_' + k) }))), { label: this.t('jr_f_kind'), onSet: () => this.jrFilterChanged() }); },
        /** Generic Select2 config for any form field: x-select2="s2Field(form,'method',items,{label,placeholder,search,onSet})". */
        s2Field(obj, key, items, o = {}) {
          return { value: obj[key], set: (v) => { obj[key] = v; if (o.onSet) o.onSet(v); }, items, label: o.label || '', placeholder: o.placeholder || '', search: o.search, tags: !!o.tags, addLabel: o.addLabel || '' };
        },
        /** Payment-method Select2 for any form: x-select2="s2Pay(form)" or s2Pay(form,'paymentMethod'). */
        s2Pay(obj, key = 'method') { return this.s2Field(obj, key, this.pmItems(), { label: this.t('method'), placeholder: this.t('method') }); },
        s2CostKind() { return this.s2Field(this.utilityCostForm, 'kind', ['oneoff','variable','recurring'].map((k)=>({id:k,text:this.t('ut_k_'+k)})), { label: this.t('ut_f_type'), search: false }); },
        s2RateMode() { return this.s2Field(this.assetForm, 'rateMode', [{ id: 'amount', text: this.t('ut_rate_amount') }, { id: 'percent', text: this.t('ut_rate_percent') }], { label: this.t('ut_f_ratemode'), search: false }); },
        s2Asset() { return this.s2Field(this.depreciationForm, 'assetId', (this.accountData.assets || []).map((a) => ({ id: a.id, text: this.loc(a, 'name', 'nameBn') })), { label: this.t('select_asset'), placeholder: this.t('ut_pick_asset') }); },
        s2Unit(obj, key) { return this.s2Field(obj, key, [{ id: 'percent', text: '%' }, { id: 'amount', text: '৳' }], { label: '% / ৳', search: false }); },
        s2OrderCustomer() { return this.s2Field(this.orderForm, 'customerId', this.data.customers.filter((c) => !c.walkIn).map((c) => ({ id: c.id, text: this.loc(c, 'shopEn', 'shopBn') + (Number(c.due) > 0 ? ' · ' + this.t('due') + ' ' + this.taka(c.due) : '') })), { label: 'Customer shop', placeholder: this.t('select_customer') }); },
        s2OrderProduct(line, i) { return this.s2Field(line, 'productId', this.data.products.map((p) => ({ id: p.id, text: this.loc(p, 'nameEn', 'nameBn') + (p.sku ? ' · ' + p.sku : '') })), { label: this.t('product'), placeholder: this.t('select_product'), onSet: () => this.updateOrderPrice(i) }); },
        s2Driver() { return this.s2Field(this, 'dispatchDriverId', this.data.users.filter((x) => x.role === 'delivery' && x.active).map((u) => ({ id: u.id, text: this.pname(u) })), { label: this.t('select_driver'), placeholder: this.t('select_driver') }); },
        /** Click on a dialog backdrop closes it, unless a Select2 list / calendar is open (that click only closes the list). */
        backdropClose() { if (document.querySelector('.select2-container--open, .flatpickr-calendar.open')) return; this.closeModal(); },
        pmItems(list) { return this.accountKeys(list || Store.PAYMENT_METHODS).map((m) => ({ id: m, text: this.pmLabel(m) })); },
        supplierChequeDateConfig() { return this.singleDateConfig(this.supplierPaymentForm.chequeDate,(v)=>{this.supplierPaymentForm.chequeDate=v;}); },
        supplierRefundDateConfig() { const c=this.singleDateConfig(this.supplierRefundForm.date,(v)=>{this.supplierRefundForm.date=v;}); c.max=Store.localDate(); return c; },
        supplierRefundChequeDateConfig() { return this.singleDateConfig(this.supplierRefundForm.chequeDate,(v)=>{this.supplierRefundForm.chequeDate=v;}); },
        supplierPaymentDateConfig() { const c=this.singleDateConfig(this.supplierPaymentForm.date,(v)=>{this.supplierPaymentForm.date=v;}); c.max=Store.localDate(); return c; },
        s2PaymentMethod(form) { return {value:form.method,set:v=>{form.method=v;},label:this.t('method'),placeholder:this.t('method'),items:this.pmItems()}; },
        s2ImportKind() { return {value:this.importKind,set:v=>{this.importKind=v;this.clearImport();},label:this.t('import_title_bulk'),placeholder:this.t('all'),items:[{id:'products',text:this.t('import_products')},{id:'customers',text:this.t('import_customers')},{id:'suppliers',text:this.t('import_suppliers')}]}; },
        clearImport() { this.importRows=[];this.importPreview=[];this.importErrors=[];this.importValidCount=0; },
        s2Status(list) {
          return {
            value: this.statusFilter, set: (v) => { this.statusFilter = v || 'all'; }, label: this.t('status'),
            items: [{ id: 'all', text: this.t('all_statuses') }].concat(list.map((s) => ({ id: s, text: this.t('st_' + s) })))
          };
        },
        s2Method() {
          const types = this.company ? this.company.paymentMethods : this.paymentMethods, keys = [];
          types.forEach((m) => { const all = this.accountsOf(m); all.forEach((a) => keys.push(m + ':' + a.id)); if (!all.length || (this.data.payments || []).some((x) => x.method === m)) keys.push(m); });
          const methods = keys;
          return {
            value: this.methodFilter, set: (v) => { this.methodFilter = v || 'all'; }, label: this.t('method'),
            items: [{ id: 'all', text: this.t('all_methods') }].concat(methods.map((m) => ({ id: m, text: this.pmLabel(m) })))
          };
        },
        s2Area() {
          const seen = new Map();
          this.data.customers.forEach((c) => { if (c.area && !seen.has(c.area)) seen.set(c.area, this.loc(c, 'area', 'areaBn')); });
          return {
            value: this.areaFilter, set: (v) => { this.areaFilter = v || 'all'; }, label: this.t('area'),
            items: [{ id: 'all', text: this.t('all_areas') }].concat(Array.from(seen, ([id, text]) => ({ id, text })))
          };
        },
        s2Stock() {
          return {
            value: this.stockFilter, set: (v) => { this.stockFilter = v || 'all'; }, label: this.t('stock'),
            items: [{ id: 'all', text: this.t('all_stock') }, { id: 'out', text: this.t('st_out') }, { id: 'low', text: this.t('st_low') }, { id: 'ok', text: this.t('st_ok') }]
          };
        },
        s2CompanyStatus() {
          return {
            value: this.statusFilter, set: (v) => { this.statusFilter = v || 'all'; }, label: this.t('status'),
            items: [{ id: 'all', text: this.t('all_statuses') }, { id: 'active', text: this.t('st_active') }, { id: 'suspended', text: this.t('st_suspended') }]
          };
        },
        s2BackupCompany() {
          return {
            value: this.backupCompanyId, set: (v) => { this.backupCompanyId = v; }, label: this.t('company'),
            items: this.companies.map((c) => ({ id: c.id, text: this.cname(c) + ' (' + c.code + ')' }))
          };
        },
        s2OwnerUser() {
          return {
            value: this.ownerForm.userId, set: (v) => { this.ownerForm.userId = v; }, label: this.t('select_user'),
            placeholder: this.t('select_user'),
            items: this.eligibleUsers().map((u) => ({ id: u.id, text: this.pname(u) + ' · ' + this.t('role_' + u.role) }))
          };
        },
        s2Payments() {
          return {
            value: this.form.paymentMethods, set: (v) => { this.form.paymentMethods = v; }, label: this.t('payment_methods'), multiple: true,
            placeholder: this.t('payment_methods'),
            items: this.paymentMethods.map((m) => ({ id: m, text: this.t('pm_' + m) }))
          };
        },

        customerRows() {
          const q = this.query.trim().toLowerCase();
          const qd = q.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
          return this.data.customers.filter((c) => {
            if (c.walkIn) return false;   // the system Walk-in customer is not a shop
            if (this.areaFilter !== 'all' && c.area !== this.areaFilter) return false;
            if (this.salesmanFilter !== 'all' && c.salesmanId !== this.salesmanFilter) return false;
            if (this.dueFilter === 'due' && !(Number(c.due) > 0)) return false;
            if (this.dueFilter === 'clear' && Number(c.due) > 0) return false;
            if (!q) return true;
            const hay = [c.shopEn, c.shopBn, c.contact, c.phone, c.area, c.areaBn].join(' ').toLowerCase();
            return hay.includes(q) || hay.includes(qd);
          });
        },
        /* ---- Customer / shop directory ---- */
        canAddShop() { return !!this.user && ['owner', 'operator', 'salesman'].includes(this.user.role); },
        canManageShops() { return !!this.user && ['owner', 'operator'].includes(this.user.role); },
        salesmen() { return this.data.users.filter((u) => u.role === 'salesman'); },
        salesmanName(id) { const u = this.data.users.find((x) => x.id === id); return u ? this.pname(u) : '—'; },
        shopDueTotal(rows) { return (rows || []).reduce((n, c) => n + (Number(c.due) || 0), 0); },
        openShop(c) {
          this.shopForm = c
            ? { id: c.id, shopEn: c.shopEn, shopBn: c.shopBn, contact: c.contact, phone: c.phone, area: c.area, areaBn: c.areaBn, salesmanId: c.salesmanId, openingDue: Number(c.openingDue) || 0 }
            : { shopEn: '', shopBn: '', contact: '', phone: '', area: '', areaBn: '', salesmanId: this.user.role === 'salesman' ? this.user.id : ((this.salesmen().find((u) => u.active) || {}).id || ''), openingDue: 0 };
          this.errors = {}; this.formError = ''; this.modal = 'shop';
        },
        saveShopForm() {
          if (this.guard(() => { Store.saveCustomer(this.shopForm); })) { this.closeModal(); this.refresh(); this.toast('ok_shop_saved'); }
        },
        viewShop(c) {
          if (this.guard(() => { this.shopLedger = Store.customerLedger(c.id); })) { this.shopView = c; this.modal = 'shopView'; }
        },
        ledgerLabel(r) {
          if (r.type === 'bill') return this.t('ledger_bill') + ' · ' + r.ref;
          if (r.type === 'payment') return this.t('ledger_payment') + (r.ref ? ' · ' + this.pmLabel(r.ref) : '') + (r.note ? ' · ' + r.note : '');
          if (r.type === 'refund') return this.t('ledger_refund') + (r.ref ? ' · ' + this.pmLabel(r.ref) : '') + (r.note ? ' · ' + r.note : '');
          if (r.type === 'writeoff') return this.t('ledger_writeoff') + (r.note ? ' · ' + r.note : '');
          if (r.type === 'oldreturn') return this.t('ledger_oldreturn') + (r.ref ? ' · ' + r.ref : '');
          return this.t('ledger_adjustment');
        },
        orderCustomer() { return this.data.customers.find((c) => c.id === this.orderForm.customerId) || null; },
        s2SalesmanFilter() {
          return { value: this.salesmanFilter, set: (v) => { this.salesmanFilter = v || 'all'; }, label: this.t('assigned_salesman'),
            items: [{ id: 'all', text: this.t('all_salesmen') }].concat(this.salesmen().map((u) => ({ id: u.id, text: this.pname(u) }))) };
        },
        s2DueFilter() {
          return { value: this.dueFilter, set: (v) => { this.dueFilter = v || 'all'; }, label: this.t('due'), search: false,
            items: [{ id: 'all', text: this.t('all_dues') }, { id: 'due', text: this.t('with_due') }, { id: 'clear', text: this.t('no_due') }] };
        },
        s2ShopSalesman() {
          return this.s2Field(this.shopForm, 'salesmanId', this.salesmen().filter((u) => u.active || u.id === this.shopForm.salesmanId).map((u) => ({ id: u.id, text: this.pname(u) })),
            { label: this.t('assigned_salesman'), placeholder: this.t('select_salesman') });
        },
        productRows() {
          const q = this.query.trim().toLowerCase();
          return this.data.products.filter((p) =>
            (this.stockFilter === 'all' || this.stockState(p) === this.stockFilter) &&
            (!q || [p.nameEn, p.nameBn, p.sku].join(' ').toLowerCase().includes(q)));
        },
        paymentRows() {
          const q = this.query.trim().toLowerCase();
          return this.sortedPayments().filter((p) =>
            (this.methodFilter === 'all' || p.method === this.methodFilter) && this.inRange(p.date) &&
            (!q || this.shopNames(p.customerId).toLowerCase().includes(q)));
        },
        stockPct(p) { return Math.max(4, Math.min(100, Math.round((p.stock / Math.max(1, p.reorderLevel * 3)) * 100))); },
        StoreDateToday() { return Store.localDate(); },
        todayLabel() { return I18n.date(this.lang, Store.localDate()); },
        statIcon(key) { return STAT_ICON[key]; },
        roleTone(role) { return ROLE_TONE[role] || 'bg-ink-100 text-ink-600'; },
        toneClass(tone) { return TONE[tone] || TONE.teal; },
        statusBar(s) { return STATUS_BAR[s]; },
        pageTitle() {
          if (!this.user) return '';
          if (this.page === 'companies') return this.t('company_mgmt');
          if (this.page === 'orders' && this.user.role === 'delivery') return this.t('nav_deliveries');
          return this.t('nav_' + this.page);
        },
        /** 1,20,000 -> "1.2L" / "১.২ লা"; keeps small numbers readable. */
        compact(v) {
          const bn = this.lang === 'bn';
          const f = (x) => (Math.round(x * 10) / 10).toString();
          if (v >= 100000) return this.d(f(v / 100000)) + (bn ? ' লা' : 'L');
          if (v >= 1000) return this.d(f(v / 1000)) + (bn ? ' হা' : 'k');
          return this.d(Math.round(v));
        },
        weekSeries() {
          const rows = [];
          for (let i = 6; i >= 0; i--) {
            const iso = Store.localDate(-i);
            const day = dateOf(iso).getDay();
            const value = this.data.orders.filter((o) => o.date === iso && o.status !== 'cancelled').reduce((s, o) => s + o.total, 0);
            rows.push({ iso, value, day: WEEKDAYS[this.lang][day], num: this.d(+iso.slice(8)), today: i === 0 });
          }
          const max = Math.max(1, ...rows.map((r) => r.value));
          rows.forEach((r) => { r.h = r.value ? Math.max(8, Math.round((r.value / max) * 100)) : 3; });
          return rows;
        },
        /** Day picked on the 7-day chart (defaults to today). */
        dxPick() {
          const rows = this.weekSeries();
          const r = rows.find((x) => x.iso === this.dxSel) || rows[rows.length - 1];
          const label = r.today ? this.bl('Today', 'আজ') : r.day + ' ' + r.num;
          return { iso: r.iso, value: r.value, label };
        },
        /** Shops with the highest outstanding due, with a bar relative to the largest. */
        topDueShops() {
          const list = this.data.customers.filter((c) => (Number(c.due) || 0) > 0).sort((a, b) => b.due - a.due).slice(0, 4);
          const max = list.length ? Number(list[0].due) : 1;
          return list.map((c) => Object.assign({}, c, { pct: Math.max(6, Math.round((Number(c.due) / max) * 100)) }));
        },
        /** Customers page helpers. */
        visitsDueCount() { const t = Store.localDate(); return this.customerRows().filter((c) => { const v = c.routeDueDate || c.visitDueDate; return v && v <= t; }).length; },
        custDuePct(c) { const max = Math.max(1, ...this.customerRows().map((x) => Number(x.due) || 0)); return Math.max(6, Math.round(((Number(c.due) || 0) / max) * 100)); },
        /** Purchases page: share of a received purchase already paid. */
        puPct(r) { return r.total ? Math.max(0, Math.min(100, Math.round(((Number(r.paid) || 0) / r.total) * 100))) : 100; },
        /** Stock page: counts of low / out products, and how full a product is against its reorder level. */
        stockAlerts() { const ps = this.data.products; return { low: ps.filter((p) => this.stockState(p) === 'low').length, out: ps.filter((p) => this.stockState(p) === 'out').length }; },
        stkPct(p) { const lvl = Number(p.reorderLevel) || 0; const target = lvl > 0 ? lvl * 3 : Math.max(Number(p.stock) || 0, 1); return Math.max(4, Math.min(100, Math.round(((Number(p.stock) || 0) / target) * 100))); },
        /** Suppliers page: balance bar relative to the largest balance. */
        supDuePct(s) { const max = Math.max(1, ...this.data.suppliers.map((x) => Math.max(0, this.supplierBalance(x)))); return Math.max(6, Math.round((Math.max(0, this.supplierBalance(s)) / max) * 100)); },
        weekTotal() { return this.weekSeries().reduce((s, r) => s + r.value, 0); },
        statusMix() {
          const total = this.data.orders.length || 1;
          return ['pending', 'assigned', 'out_for_delivery', 'delivered', 'cancelled'].map((s) => {
            const count = this.data.orders.filter((o) => o.status === s).length;
            return { id: s, count, pct: Math.round((count / total) * 100), w: (count / total) * 100 };
          });
        },
        roleBars() {
          const by = this.overview ? this.overview.byRole : {};
          const max = Math.max(1, ...this.roles.map((r) => by[r] || 0));
          return this.roles.map((r) => ({ id: r, count: by[r] || 0, w: Math.round(((by[r] || 0) / max) * 100) }));
        },
        onEscape() {
          // Runs in the capture phase. While a Select2 list or calendar is open, Escape belongs to it
          // (it closes itself); otherwise Escape closes the dialog.
          if (document.querySelector('.select2-container--open, .flatpickr-calendar.open')) return;
          this.closeModal(); this.switcherOpen = false; this.menuOpen = false; this.closeRowMenu();
        },
        sortedPayments() { return this.data.payments.slice().sort((a, b) => b.date.localeCompare(a.date)); },
        permissions() { return this.user ? Store.PERMISSIONS[this.user.role] : []; },
        permKey(p) { return 'perm_' + p.replace('.', '_'); },

        /* ------------------------------------------------------------- pwa */
        async installApp() {
          const result = await window.DealerPWA.prompt();
          if (result === 'manual') this.install.help = true;
        },
        dismissInstall() { window.DealerPWA.dismiss(); }
      };
    });
  });
})();
