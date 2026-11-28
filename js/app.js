/**
 * Alpine root component: UI state and actions only.
 * Data rules live in store.js. In Livewire, each section here becomes its own
 * component (Login, SuperAdmin\Dashboard, SuperAdmin\Companies, …).
 */
(function () {
  'use strict';

  const NAV = {
    super_admin: [['dashboard', 'home'], ['companies', 'building'], ['reprocess', 'clipboard'], ['backup', 'archive'], ['access', 'shield']],
    owner: [['dashboard', 'home'], ['reports', 'trend'], ['orders', 'clipboard'], ['customers', 'store'], ['products', 'box'], ['suppliers','truck'], ['purchases','cart'], ['imports','upload'], ['payments', 'wallet'], ['dues', 'wallet'], ['employees', 'users'], ['accounts', 'wallet'], ['monthly', 'clipboard'], ['team', 'users'], ['access', 'shield']],
    operator: [['dashboard', 'home'], ['reports', 'trend'], ['orders', 'clipboard'], ['customers', 'store'], ['products', 'box'], ['suppliers','truck'], ['purchases','cart'], ['imports','upload'], ['payments', 'wallet'], ['dues','wallet'], ['access', 'shield']],
    salesman: [['dashboard', 'home'], ['orders', 'clipboard'], ['customers', 'store'], ['products', 'box'], ['payments', 'wallet'], ['access', 'shield']],
    delivery: [['dashboard', 'home'], ['deliveries', 'truck'], ['dues','wallet'], ['payments', 'wallet'], ['access', 'shield']]
  };

  // 24x24 outline icon paths
  const ICONS = {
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
    globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'
  };

  // Icon + tint for each dashboard stat card
  const STAT_ICON = {
    today_sales: 'trend', today_collection: 'wallet', total_due: 'alert', low_stock: 'box',
    pending_orders: 'clock', ready_dispatch: 'checkc', in_transit: 'truck',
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
  const STATUS_BAR = { pending: 'bg-amber-400', approved: 'bg-sky-500', out_for_delivery: 'bg-violet-500', delivered: 'bg-emerald-500', cancelled: 'bg-rose-400' };
  const WEEKDAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], bn: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'] };

  const blankCompany = () => ({ code: '', nameEn: '', nameBn: '', logo: '', address: '', addressBn: '', phone: '', email: '', printLanguage: 'bn', paymentMethods: ['cash'] });
  const blankOwner = () => ({ mode: 'new', userId: '', name: '', nameBn: '', phone: '', password: '' });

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
            language: { noResults: () => c.empty || '—' }
          });
          const inst = $el.data('select2');
          if (inst && c.label) inst.$selection.attr('aria-label', c.label);
        }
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
        data: { users: [], products: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], supplierPayments: [] },
        companies: [], overview: null,
        accounts: [], accountCompanies: [],
        page: 'dashboard',
        switcherOpen: false, demoTab: '',

        loginForm: { phone: '', password: '' }, loginError: '',
        query: '', statusFilter: 'all', areaFilter: 'all', methodFilter: 'all', stockFilter: 'all',
        dateFrom: '', dateTo: '', reportType: 'stock', reportPeriod: 'daily', reportFrom: Store.localDate(), reportTo: Store.localDate(),
        menuOpen: false,
        modal: null, // 'company' | 'owner' | 'confirm' | operational forms
        supplierForm: {}, purchaseForm: {supplierId:'',productId:'',qty:1,unitCost:0,paid:0,date:Store.localDate(),method:'cash'}, supplierPaymentForm: {supplierId:'',amount:0,date:Store.localDate(),method:'cash'}, selectedSupplier: '', employeeForm:{}, advanceForm:{date:Store.localDate(),amount:0,method:'cash',note:''}, payrollForm:{month:Store.localDate().slice(0,7),date:Store.localDate(),advanceDeduction:0,method:'cash',customDeductions:[],note:''}, selectedEmployee:'', accountMonth:Store.localDate().slice(0,7), utilityTemplateForm:{name:'',nameBn:'',amount:0,method:'cash',active:true}, utilityCostForm:{name:'',nameBn:'',month:Store.localDate().slice(0,7),date:Store.localDate(),amount:0,method:'cash',note:'',kind:'oneoff'}, assetForm:{name:'',nameBn:'',purchaseCost:0,purchaseDate:Store.localDate(),rateMode:'amount',monthlyAmount:0,ratePercent:0,active:true}, depreciationForm:{assetId:'',month:Store.localDate().slice(0,7),date:Store.localDate(),amount:0,note:''}, accountData:{utilities:[],templates:[],assets:[],depreciation:[],closed:false}, accountStatement:null, accountReviewed:false, acTab:'income', obForm:{month:Store.localDate().slice(0,7),cash:{}}, moreMenu:false, acStatus:null, acReport:null, arCompanyId:'', arMonth:Store.localDate().slice(0,7), arRows:[],
        orderForm: {customerId:'',date:Store.localDate(),items:[],discount:0,discountMode:'percent',vat:0,vatMode:'percent',note:''},
        dispatchOrder:null, dispatchDriverId:'', reconcileOrder:null, reconcileForm:{lines:[],paid:0,method:'cash'}, dueCustomer:null, shopForm:{}, shopView:null, shopLedger:null, dueFilter:'all', salesmanFilter:'all', dueForm:{amount:0,date:Store.localDate(),method:'cash',note:''}, importKind:'products', importRows:[], importErrors:[], importPreview:[], importValidCount:0,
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
          this.$watch(() => !!(this.modal || this.switcherOpen), (open) => document.body.classList.toggle('modal-open', open));
          try { Store.init(); } catch (e) { this.fatal = e.code || 'e_unknown'; this.ready = true; return; }
          this.refresh();
          this.route();
          window.addEventListener('hashchange', () => this.route());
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
          this.clearFilters();
          this.moreMenu = false;
          this.closeModal();
          window.scrollTo(0, 0);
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
            ['salesman',bn?'সেলসম্যান পারফরম্যান্স':'Salesman Performance'],
            ['delivery',bn?'ডেলিভারি ম্যান রিকনসিলিয়েশন':'Delivery Man Reconciliation'],
            ['collection',bn?'কাস্টমার কালেকশন ও বকেয়া':'Customer Collection & Due'],
            ['sales',bn?'দৈনিক বিক্রয় ও VAT/Discount':'Daily Sales & VAT/Discount'],
            ['wastage',bn?'অপচয় ও ক্ষতি':'Wastage & Damage'],
            ['profit',bn?'লাভ ও ক্ষতি':'Profit & Loss']
          ].map(x=>({id:x[0],name:x[1]}));
        },
        setReportPeriod(period) {
          this.reportPeriod=period;
          const d=new Date(), iso=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;
          let from=new Date(d), to=new Date(d);
          if(period==='weekly') from.setDate(d.getDate()-6);
          if(period==='monthly') from=new Date(d.getFullYear(),d.getMonth(),1);
          this.reportFrom=iso(from); this.reportTo=iso(to);
        },
        reportInRange(date) { return (!date || (date>=this.reportFrom && date<=this.reportTo)); },
        reportRows() {
          const d=this.data, money=n=>Number(n||0), users=d.users||[], products=d.products||[], customers=d.customers||[];
          const orders=(d.orders||[]).filter(o=>this.reportInRange(o.date)), payments=(d.payments||[]).filter(p=>this.reportInRange(p.date));
          const name=(id,field='nameEn')=>{const x=users.concat(d.suppliers||[],customers).find(v=>v.id===id);return x?(x[field]||x.nameEn||x.shopEn||x.name||id):id||'—';};
          const unitCost=id=>{const p=products.find(x=>x.id===id)||{};if(money(p.cost||p.purchasePrice))return money(p.cost||p.purchasePrice);const latest=(d.purchases||[]).filter(x=>x.productId===id&&money(x.unitCost)>0).sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0];return money(latest?.unitCost);};
          let rows=[], columns=[];
          switch(this.reportType) {
            case 'stock':
              columns=['SKU','Product','Unit','Stock','Reorder level','Stock value'];
              rows=products.map(p=>[p.sku,this.loc(p,'nameEn','nameBn'),p.unit,p.stock,p.reorderLevel,money(p.stock)*unitCost(p.id)]);
              break;
            case 'supplier':
              columns=['Supplier','Opening due','Purchases','Payments','Payable'];
              rows=(d.suppliers||[]).map(s=>{const pur=(d.purchases||[]).filter(x=>x.supplierId===s.id&&this.reportInRange(x.date));const pays=(d.supplierPayments||[]).filter(x=>x.supplierId===s.id&&this.reportInRange(x.date));const allPur=(d.purchases||[]).filter(x=>x.supplierId===s.id), allPays=(d.supplierPayments||[]).filter(x=>x.supplierId===s.id);const pv=pur.reduce((n,x)=>n+money(x.total||x.amount||x.qty*x.unitCost),0), paid=pays.reduce((n,x)=>n+money(x.amount),0), payable=money(s.openingDue)+allPur.reduce((n,x)=>n+money(x.due??(x.total||x.qty*x.unitCost)-(x.paid||0)),0)-allPays.filter(x=>!x.purchaseId).reduce((n,x)=>n+money(x.amount),0);return [this.loc(s,'nameEn','nameBn'),money(s.openingDue),pv,paid,payable];});
              break;
            case 'salesman':
              columns=['Salesman','Orders','Gross sales','Discount','VAT','Net sales','Collected'];
              rows=users.filter(u=>u.role==='salesman').map(u=>{const os=orders.filter(o=>o.salesmanId===u.id),ps=payments.filter(p=>os.some(o=>o.id===p.orderId));return [this.pname(u),os.length,os.reduce((n,o)=>n+money(o.subtotal),0),os.reduce((n,o)=>n+money(o.discount),0),os.reduce((n,o)=>n+money(o.vat),0),os.reduce((n,o)=>n+money(o.netBill??o.total),0),ps.reduce((n,p)=>n+money(p.amount),0)];});
              break;
            case 'delivery':
              columns=['Delivery Man','Orders','Accepted value','Good return','Wastage','Collected'];
              rows=users.filter(u=>u.role==='delivery').map(u=>{const os=orders.filter(o=>o.deliveryManId===u.id&&o.status==='delivered');return [this.pname(u),os.length,os.reduce((n,o)=>n+(o.items||[]).reduce((a,it)=>a+money(it.acceptedQty??it.qty)*money(it.price),0),0),os.reduce((n,o)=>n+money(o.goodReturnValue),0),os.reduce((n,o)=>n+money(o.wastageValue),0),payments.filter(p=>p.collectedBy===u.id).reduce((n,p)=>n+money(p.amount),0)];});
              break;
            case 'collection':
              columns=['Customer','Phone','Opening/current due','Collected in period'];
              rows=customers.map(c=>[this.loc(c,'shopEn','shopBn'),c.phone,money(c.due),payments.filter(p=>p.customerId===c.id).reduce((n,p)=>n+money(p.amount),0)]);
              break;
            case 'sales':
              columns=['Date','Orders','Subtotal','Discount','VAT','Net sales','Paid'];
              rows=[...new Set(orders.map(o=>o.date))].sort().map(date=>{const os=orders.filter(o=>o.date===date);return [date,os.length,os.reduce((n,o)=>n+money(o.subtotal),0),os.reduce((n,o)=>n+money(o.discount),0),os.reduce((n,o)=>n+money(o.vat),0),os.reduce((n,o)=>n+money(o.netBill??o.total),0),payments.filter(p=>os.some(o=>o.id===p.orderId)).reduce((n,p)=>n+money(p.amount),0)];});
              break;
            case 'wastage':
              columns=['Date','Order','Customer','Product','Wastage qty','Wastage loss'];
              rows=orders.flatMap(o=>(o.items||[]).filter(it=>money(it.wastageQty)>0).map(it=>[o.date,o.number,this.cname(customers.find(c=>c.id===o.customerId)),this.loc(products.find(p=>p.id===it.productId)||{},'nameEn','nameBn'),it.wastageQty,money(it.wastageQty)*unitCost(it.productId)]));
              break;
            case 'profit':
              columns=['Date','Net sales ex-VAT','COGS','Wastage loss','Profit / (Loss)'];
              rows=[...new Set(orders.map(o=>o.date))].sort().map(date=>{const os=orders.filter(o=>o.date===date);const net=os.reduce((n,o)=>n+Math.max(0,money(o.netBill??o.total)-money(o.vat)),0);const cogs=os.reduce((n,o)=>n+(o.items||[]).reduce((a,it)=>a+money(it.acceptedQty??it.qty)*unitCost(it.productId),0),0);const loss=os.reduce((n,o)=>n+(o.items||[]).reduce((a,it)=>a+money(it.wastageQty)*unitCost(it.productId),0),0);return [date,net,cogs,loss,net-cogs-loss];});
              break;
          }
          if(this.lang==='bn') {
            const labels={'SKU':'কোড','Product':'পণ্য','Unit':'একক','Stock':'স্টক','Reorder level':'পুনঃঅর্ডার সীমা','Stock value':'স্টক মূল্য','Supplier':'সরবরাহকারী','Opening due':'প্রারম্ভিক বকেয়া','Purchases':'ক্রয়','Payments':'পরিশোধ','Payable':'পরিশোধযোগ্য','Salesman':'সেলসম্যান','Orders':'অর্ডার','Gross sales':'মোট বিক্রয়','Discount':'ছাড়','VAT':'ভ্যাট','Net sales':'নেট বিক্রয়','Collected':'আদায়','Delivery Man':'ডেলিভারি ম্যান','Accepted value':'গৃহীত পণ্যের মূল্য','Good return':'ভালো ফেরত','Wastage':'অপচয়','Customer':'গ্রাহক','Phone':'ফোন','Opening/current due':'বর্তমান বকেয়া','Collected in period':'সময়ে আদায়','Date':'তারিখ','Subtotal':'সাবটোটাল','Paid':'পরিশোধিত','Order':'অর্ডার','Wastage qty':'অপচয়ের পরিমাণ','Wastage loss':'অপচয় ক্ষতি','Net sales ex-VAT':'ভ্যাট বাদে নেট বিক্রয়','COGS':'বিক্রিত পণ্যের ব্যয়','Profit / (Loss)':'লাভ / (ক্ষতি)'};
            columns=columns.map(c=>labels[c]||c);
          }
          return {columns,rows};
        },
        reportExportCsv() {
          const r=this.reportRows(), quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
          const csv='\uFEFF'+[r.columns,...r.rows].map(row=>row.map(quote).join(',')).join('\r\n');
          const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='dealer-report-'+this.reportType+'.csv';a.click();URL.revokeObjectURL(url);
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
        saveOpening() { this.guard(() => { Store.accountOpeningSave(this.obForm); this.loadOpening(); this.toast('ob_saved'); }); },
        companyMethods() { return (this.company && this.company.paymentMethods) || []; },
        bottomItems() { const a = this.navItems(); return a.length > 5 ? a.slice(0, 4) : a; },
        moreItems() { const a = this.navItems(); return a.length > 5 ? a.slice(4) : []; },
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
        openUtilityTemplate(x) { this.utilityTemplateForm=x?Object.assign({description:'',type:'fixed'},x,{type:x.type||'fixed',startMonth:x.startMonth||String(x.createdAt||'').slice(0,7)||this.accountMonth}):{name:'',nameBn:'',description:'',type:'fixed',amount:0,method:'cash',startMonth:this.accountMonth,active:true}; this.modal='util_template'; },
        utType(u) { return (u&&u.type)||'fixed'; },
        utilityHeads() { return (this.accountData.templates||[]).filter(x=>x.active!==false); },
        s2UtilType() { return this.s2Field(this.utilityTemplateForm, 'type', [{id:'fixed',text:this.t('ut_type_fixed')},{id:'monthly',text:this.t('ut_type_monthly')}], { label: this.t('ut_f_utype'), search: false }); },
        s2Utility() { return this.s2Field(this.utilityCostForm, 'templateId', [{id:'none',text:this.t('ut_other')}].concat(this.utilityHeads().map(h=>({id:h.id,text:this.loc(h,'name','nameBn')+' · '+this.t('ut_tag_'+this.utType(h))}))), { label: this.t('ut_f_utility'), onSet: (v)=>{ const f=this.utilityCostForm; if(v==='none') return; const h=(this.accountData.templates||[]).find(x=>x.id===v); if(h){ f.name=h.name; f.nameBn=h.nameBn; f.method=h.method; if(!Number(f.amount)) f.amount=h.amount; } } }); },
        openUtilityCost(x) { this.utilityCostForm=x?Object.assign({},x,{templateId:x.templateId||'none'}):{templateId:'none',name:'',nameBn:'',month:this.accountMonth,date:this.accountMonth+'-01',amount:0,method:'cash',note:'',kind:'oneoff'}; this.modal='util_cost'; },
        openAsset(x) { this.assetForm=x?Object.assign({},x):{name:'',nameBn:'',purchaseCost:0,purchaseDate:Store.localDate(),rateMode:'amount',monthlyAmount:0,ratePercent:0,active:true}; this.modal='asset'; },
        openDepreciation(x) { this.depreciationForm=x?Object.assign({},x):{assetId:'',month:this.accountMonth,date:this.accountMonth+'-01',amount:0,note:''}; this.modal='depreciation'; },
        accDone() { this.closeModal(); this.refresh(); this.loadAccountMonth(); this.toast('ok_acc_saved'); },
        saveUtilityTemplateForm() { this.guard(()=>{Store.saveUtilityTemplate(this.utilityTemplateForm);this.accDone();}); },
        saveUtilityCostForm() { this.guard(()=>{const f=this.utilityCostForm;Store.saveUtilityCost(Object.assign({},f,{month:this.accountMonth,templateId:f.templateId==='none'?'':f.templateId}));this.accDone();}); },
        saveAssetForm() { this.guard(()=>{Store.saveFixedAsset(this.assetForm);this.accDone();}); },
        saveDepreciationForm() { this.guard(()=>{Store.saveDepreciationEntry(Object.assign({},this.depreciationForm,{month:this.accountMonth}));this.accDone();}); },
        printAccountStatement() { window.print(); },
        closeAccountMonth() { if(!this.user||this.user.role!=='owner'){this.toast('e_forbidden','error');return;} if(!this.accountReviewed){this.toast('account_review_required','error');return;} if(!window.confirm(this.t('ma_confirm')))return; this.guard(()=>{Store.closeAccountsMonth(this.accountMonth);this.loadAccountMonth();}); },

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
        selectEmployee(id, tab) { const e=this.empById(id); if(!e) return; this.selectedEmployee=''; this.$nextTick(()=>{ this.selectedEmployee=id; if(tab) this.empTab=tab; this.payrollForm=this.blankPayroll(e); this.advanceForm={date:Store.localDate(),amount:0,method:e.paymentMethod||'cash',note:''}; if(window.innerWidth<1180) this.$nextTick(()=>{ const p=document.querySelector('.hr-panel'); if(p) p.scrollIntoView({behavior:'smooth',block:'start'}); }); }); },
        closeEmployee() { this.selectedEmployee=''; },
        setPayMonth(m) { this.payMonth=m; const e=this.selEmp(); if(e) this.selectEmployee(e.id); },
        openEmployee(e) { this.employeeForm=e?Object.assign({},e):{name:'',nameBn:'',phone:'',designation:'',role:'',joiningDate:Store.localDate(),baseSalary:0,paymentMethod:'cash',active:true}; this.modal='employee'; },
        saveEmployeeForm() { this.guard(()=>{const row=Store.saveEmployee(this.employeeForm);this.closeModal();this.refresh();this.toast('ok_emp_saved');}); },
        saveAdvance() { this.guard(()=>{Store.recordSalaryAdvance(Object.assign({},this.advanceForm,{employeeId:this.selectedEmployee}));const id=this.selectedEmployee;this.refresh();this.selectEmployee(id,'history');this.toast('ok_adv_saved');}); },
        savePayroll() { const e=this.selEmp(); if(!e||this.payrollError()) return; this.guard(()=>{Store.recordSalaryPayout(Object.assign({},this.payrollForm,{employeeId:e.id,baseSalary:e.baseSalary}));this.refresh();this.selectEmployee(e.id,'history');this.toast('ok_salary_saved');}); },
        addPayrollDeduction() { this.payrollForm.customDeductions.push({reason:'',amount:0}); },
        payrollCustomTotal() { return (this.payrollForm.customDeductions||[]).reduce((s,x)=>s+Number(x.amount||0),0); },
        payrollDeductions() { return Number(this.payrollForm.advanceDeduction||0)+this.payrollCustomTotal(); },
        payrollNet() { const e=this.selEmp(); return Math.max(0,Number(e?e.baseSalary:0)-this.payrollDeductions()); },
        payrollError() { const e=this.selEmp(); if(!e) return ''; if(this.employeePayout(e.id,this.payrollForm.month)) return 'hr_already_paid'; const adv=Number(this.payrollForm.advanceDeduction||0); if(adv<0||adv>this.employeeOutstanding(e.id)||this.payrollDeductions()>Number(e.baseSalary||0)||(this.payrollForm.customDeductions||[]).some(x=>!String(x.reason||'').trim()||Number(x.amount)<0)) return 'hr_over_ded'; return ''; },
        /* ------------------------------------------------ supplier / purchase / imports */
        openSupplier(s) { this.supplierForm = s ? Object.assign({},s) : {nameEn:'',nameBn:'',contact:'',phone:'',address:'',addressBn:'',openingDue:0}; this.modal='supplier'; },
        saveSupplierForm() { this.guard(()=>{ Store.saveSupplier(this.supplierForm); this.closeModal(); this.refresh(); this.toast('ok_supplier_saved'); }); },
        supplierName(s) { return this.loc(s,'nameEn','nameBn'); },
        supplierBalance(s) { return Store.supplierLedger(s.id).slice(-1)[0]?.balance || 0; },
        openPurchase() { this.purchaseForm={supplierId:this.data.suppliers[0]?.id||'',productId:this.data.products[0]?.id||'',qty:1,unitCost:0,paid:0,date:Store.localDate(),method:'cash',chequeNo:'',chequeDate:'',note:''}; this.modal='purchase'; },
        purchaseTotal() { return Number(this.purchaseForm.qty||0)*Number(this.purchaseForm.unitCost||0); },
        savePurchaseForm() { this.guard(()=>{ Store.createPurchase(this.purchaseForm); this.closeModal(); this.refresh(); this.toast('ok_purchase_saved'); }); },
        openSupplierPayment(s) { this.supplierPaymentForm={supplierId:s.id,amount:0,date:Store.localDate(),method:'cash',chequeNo:'',chequeDate:'',reference:'',note:''}; this.modal='supplierPayment'; },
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
            suspended: 'badge-red', cancelled: 'badge-red', low: 'badge-red', inactive: 'badge-slate',
            pending: 'badge-amber', approved: 'badge-blue', out_for_delivery: 'badge-violet'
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
        openOrder() {
          this.orderForm={customerId:this.data.customers[0]?.id||'',date:Store.localDate(),items:[],discount:Number(this.company?.defaultDiscount||0),discountMode:'percent',vat:Number(this.company?.defaultVAT ?? 5),vatMode:'percent',note:''};
          this.addOrderLine(); this.modal='order';
        },
        addOrderLine() {
          const p=this.data.products[0]; if(!p)return;
          this.orderForm.items.push({productId:p.id,qty:1,price:Store.effectivePrice(p.id,this.orderForm.date)});
        },
        updateOrderPrice(i) {
          const line=this.orderForm.items[i]; if(!line)return;
          line.price=Store.effectivePrice(line.productId,this.orderForm.date);
        },
        orderSubtotal() { return (this.orderForm.items||[]).reduce((s,x)=>s+Number(x.qty||0)*Number(x.price||0),0); },
        orderDiscount() { const v=Number(this.orderForm.discount||0); return this.orderForm.discountMode==='amount'?Math.min(this.orderSubtotal(),Math.max(0,v)):this.orderSubtotal()*Math.min(100,Math.max(0,v))/100; },
        orderVat() { const base=Math.max(0,this.orderSubtotal()-this.orderDiscount()),v=Number(this.orderForm.vat||0); return this.orderForm.vatMode==='amount'?Math.max(0,v):base*Math.min(100,Math.max(0,v))/100; },
        orderTotal() { return Math.max(0,this.orderSubtotal()-this.orderDiscount()+this.orderVat()); },
        saveOrderForm() {
          this.guard(()=>{const o=Store.createOrder(this.orderForm);this.refresh();this.closeModal();this.toast('ok_order_saved');this.printInvoice(o);});
        },
        async shareInvoice(order) {
          const c=this.data.customers.find(x=>x.id===order.customerId);
          const message=`${this.company?.nameEn||'Dealer'} invoice ${this.esc(order.number)}\nShop: ${this.esc(c?.shopEn||'')}\nDate: ${this.esc(order.date)}\nTotal: ${this.taka(order.total)}`;
          try {
            if(navigator.share) await navigator.share({title:'Invoice '+order.number,text:message});
            else { await navigator.clipboard.writeText(message); this.toast('ok_copied'); }
          } catch(e) { if(e.name!=='AbortError') this.toast('share_unavailable','error'); }
        },
        esc(v) { return String(v ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
        printInvoice(order) {
          const c=this.data.customers.find(x=>x.id===order.customerId), co=this.company;
          const productName=id=>{const p=this.data.products.find(x=>x.id===id);return p?this.loc(p,'nameEn','nameBn'):id;};
          const rows=order.items.map(x=>`<tr><td>${this.esc(productName(x.productId))}</td><td>${x.qty}</td><td>${this.taka(x.price)}</td><td>${this.taka(x.qty*x.price)}</td></tr>`).join('');
          const w=window.open('','_blank'); if(!w){this.toast('popup_blocked','error');return;}
          w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${this.esc(order.number)}</title><style>body{font:14px Arial,sans-serif;color:#172033;padding:32px;max-width:760px;margin:auto}header{display:flex;justify-content:space-between;border-bottom:3px solid #168b80;padding-bottom:18px}h1{margin:0;color:#14766f}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:11px;border-bottom:1px solid #ddd;text-align:left}td:last-child,th:last-child{text-align:right}.totals{margin:20px 0 0 auto;width:260px}.totals div{display:flex;justify-content:space-between;padding:5px}.grand{font-size:20px;font-weight:bold;border-top:2px solid #168b80}@media print{body{padding:0}}</style></head><body><header><div><h1>${this.esc(co?.nameEn||'Dealer')}</h1><p>${this.esc(co?.address||'')}<br>${this.esc(co?.phone||'')}</p></div><div><h2>INVOICE</h2><b>${this.esc(order.number)}</b><p>${this.esc(order.date)}</p></div></header><p><b>Bill to:</b> ${this.esc(c?.shopEn||'')} · ${this.esc(c?.phone||'')}</p><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>Subtotal</span><b>${this.taka(order.subtotal)}</b></div><div><span>Discount</span><b>-${this.taka(order.discount)}</b></div><div><span>VAT</span><b>${this.taka(order.vat)}</b></div><div class="grand"><span>Total</span><b>${this.taka(order.total)}</b></div></div><p style="margin-top:40px;color:#667">Thank you for your business.</p><script>window.onload=()=>window.print()<\/script></body></html>`);
          w.document.close();
        },
        openAssign(o) { this.dispatchOrder=o; this.dispatchDriverId=this.data.users.find(x=>x.role==='delivery'&&x.active)?.id||''; this.modal='assign'; },
        assignOrder() { this.guard(()=>{Store.assignDelivery(this.dispatchOrder.id,this.dispatchDriverId);this.refresh();this.closeModal();this.toast('Delivery assigned');}); },
        openReconcile(o) { this.reconcileOrder=o; this.reconcileForm={lines:o.items.map(x=>({accepted:x.qty,goodReturn:0,wastage:0})),paid:0,method:'cash'}; this.modal='reconcile'; },
        saveReconcile() { this.guard(()=>{Store.reconcileDelivery(this.reconcileOrder.id,this.reconcileForm);this.refresh();this.closeModal();this.toast('Delivery reconciled');}); },
        openDue(c) { this.dueCustomer=c; this.dueForm={amount:Number(c.due)||0,date:Store.localDate(),method:'cash',note:''}; this.modal='collectDue'; },
        saveDue() { this.errors={}; if(this.guard(()=>{Store.collectCustomerDue(this.dueCustomer.id,this.dueForm);})){this.refresh();this.closeModal();this.toast('ok_due_collected');} },
        driverName(id) { const u=this.data.users.find(x=>x.id===id); return u?this.pname(u):'Unassigned'; },
        dueRows() { const q=this.query.trim().toLowerCase(), qd=q.replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d)); return this.data.customers.filter(c=>{ if(!(Number(c.due)>0)) return false; if(!q) return true; const hay=[c.shopEn,c.shopBn,c.phone,c.contact,c.area,c.areaBn].join(' ').toLowerCase(); return hay.includes(q)||hay.includes(qd); }).sort((a,b)=>Number(b.due)-Number(a.due)); },
        printChallan(o) {
          const c=this.data.customers.find(x=>x.id===o.customerId), co=this.company;
          const rows=o.items.map(it=>{const p=this.data.products.find(x=>x.id===it.productId);return `<tr><td>${this.esc(p?this.loc(p,'nameEn','nameBn'):it.productId)}</td><td>${it.qty}</td><td></td><td></td><td></td><td></td><td>${this.taka(it.price)}</td></tr>`}).join('');
          const w=window.open('','_blank'); if(!w){this.toast('popup_blocked','error');return;}
          w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Delivery Challan ${this.esc(o.number)}</title><style>body{font:13px Arial;padding:24px;color:#172033}header{display:flex;justify-content:space-between;border-bottom:2px solid #14766f}h1{color:#14766f}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #999;padding:9px;text-align:center}td:first-child,th:first-child{text-align:left}.tot{margin:20px 0 0 auto;width:300px}.tot div{display:flex;justify-content:space-between;padding:5px;border-bottom:1px solid #ddd}.sign{display:flex;justify-content:space-between;margin-top:70px}@media print{body{padding:0}}</style></head><body><header><div><h1>${this.esc(co?.nameEn||'Dealer')}</h1><p>${this.esc(co?.address||'')} · ${this.esc(co?.phone||'')}</p></div><div><h2>DELIVERY CHALLAN</h2><b>${this.esc(o.number)}</b><p>${this.esc(o.date)}</p></div></header><p><b>Customer:</b> ${this.esc(c?.shopEn||'')} · ${this.esc(c?.phone||'')}<br><b>Delivery Man:</b> ${this.esc(this.driverName(o.deliveryManId))}</p><table><thead><tr><th>Product</th><th>Ordered</th><th>Supplied</th><th>Accepted</th><th>Good Return</th><th>Wastage</th><th>Unit Price</th></tr></thead><tbody>${rows}</tbody></table><div class="tot"><div><span>Discount</span><b>${this.taka(o.discount)}</b></div><div><span>VAT</span><b>${this.taka(o.vat)}</b></div><div><span>Net Bill</span><b>${this.taka(o.netBill??o.total)}</b></div><div><span>Paid</span><b>${this.taka(o.paid||0)}</b></div><div><span>Due</span><b>${this.taka(Math.max(0,(o.netBill??o.total)-(o.paid||0)))}</b></div></div><div class="sign"><span>________________<br>Customer Signature</span><span>________________<br>Delivery Man</span></div><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();
        },
        stats() {
          if (!this.user || this.user.role === 'super_admin') return [];
          const { orders, payments, customers, products } = this.data;
          const today = Store.localDate();
          const todays = orders.filter((o) => o.date === today && o.status !== 'cancelled');
          const sales = this.taka(this.sum(todays, 'total'));
          const collected = this.taka(this.sum(payments.filter((p) => p.date === today), 'amount'));
          const due = this.taka(this.sum(customers, 'due'));
          const count = (status) => this.n(orders.filter((o) => o.status === status).length);
          const low = this.n(products.filter((p) => p.stock <= p.reorderLevel).length);
          const card = (key, value, tone) => ({ key, value, tone, icon: STAT_ICON[key] });
          return {
            owner: [card('today_sales', sales, 'teal'), card('today_collection', collected, 'sky'), card('total_due', due, 'rose'), card('low_stock', low, 'amber')],
            operator: [card('pending_orders', count('pending'), 'amber'), card('ready_dispatch', count('approved'), 'sky'), card('in_transit', count('out_for_delivery'), 'teal'), card('low_stock', low, 'rose')],
            salesman: [card('today_orders', this.n(todays.filter(o=>o.salesmanId===this.user.id).length), 'amber'), card('my_sales_today', this.taka(this.sum(todays.filter(o=>o.salesmanId===this.user.id),'total')), 'teal'), card('accepted_orders', this.n(todays.filter(o=>o.status==='approved'||o.status==='delivered'||o.status==='out_for_delivery').length), 'sky'), card('returned_orders', this.n(todays.filter(o=>o.status==='cancelled').length), 'rose'), card('my_shops', this.n(customers.length), 'amber')],
            delivery: [card('to_deliver', count('out_for_delivery'), 'amber'), card('delivered_today', this.n(orders.filter((o) => o.status === 'delivered' && o.date === today).length), 'teal'), card('today_collection', collected, 'sky'), card('value_in_hand', this.taka(this.sum(orders.filter((o) => o.status === 'out_for_delivery'), 'total')), 'rose')]
          }[this.user.role];
        },
        dashboardOrders() {
          const rows = this.sortedOrders();
          if (this.user && this.user.role === 'operator') return rows.filter((o) => ['pending', 'approved'].includes(o.status));
          if (this.user && this.user.role === 'delivery') return rows.filter((o) => o.status === 'out_for_delivery');
          return rows.slice(0, 5);
        },
        sortedOrders() { return this.data.orders.slice().sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number)); },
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
        hasFilters() {
          return !!(this.query || this.dateFrom || this.dateTo || this.statusFilter !== 'all' || this.areaFilter !== 'all' || this.salesmanFilter !== 'all' || this.dueFilter !== 'all' || this.methodFilter !== 'all' || this.stockFilter !== 'all');
        },
        clearFilters() {
          this.query = ''; this.statusFilter = 'all'; this.areaFilter = 'all'; this.salesmanFilter = 'all'; this.dueFilter = 'all'; this.methodFilter = 'all'; this.stockFilter = 'all';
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
        setAccountMonth(v) {
          this.accountMonth = v;
          this.utilityCostForm = { name: '', nameBn: '', month: v, date: v + '-01', amount: 0, method: 'cash', note: '', kind: 'oneoff' };
          this.loadAccountMonth();
          this.loadAcReport();
        },
        /** Generic Select2 config for any form field: x-select2="s2Field(form,'method',items,{label,placeholder,search,onSet})". */
        s2Field(obj, key, items, o = {}) {
          return { value: obj[key], set: (v) => { obj[key] = v; if (o.onSet) o.onSet(v); }, items, label: o.label || '', placeholder: o.placeholder || '', search: o.search };
        },
        /** Payment-method Select2 for any form: x-select2="s2Pay(form)" or s2Pay(form,'paymentMethod'). */
        s2Pay(obj, key = 'method') { return this.s2Field(obj, key, this.pmItems(), { label: this.t('method'), placeholder: this.t('method') }); },
        s2CostKind() { return this.s2Field(this.utilityCostForm, 'kind', ['oneoff','variable','recurring'].map((k)=>({id:k,text:this.t('ut_k_'+k)})), { label: this.t('ut_f_type'), search: false }); },
        s2RateMode() { return this.s2Field(this.assetForm, 'rateMode', [{ id: 'amount', text: this.t('ut_rate_amount') }, { id: 'percent', text: this.t('ut_rate_percent') }], { label: this.t('ut_f_ratemode'), search: false }); },
        s2Asset() { return this.s2Field(this.depreciationForm, 'assetId', (this.accountData.assets || []).map((a) => ({ id: a.id, text: this.loc(a, 'name', 'nameBn') })), { label: this.t('select_asset'), placeholder: this.t('ut_pick_asset') }); },
        s2Unit(obj, key) { return this.s2Field(obj, key, [{ id: 'percent', text: '%' }, { id: 'amount', text: '৳' }], { label: '% / ৳', search: false }); },
        s2OrderCustomer() { return this.s2Field(this.orderForm, 'customerId', this.data.customers.map((c) => ({ id: c.id, text: this.loc(c, 'shopEn', 'shopBn') + (Number(c.due) > 0 ? ' · ' + this.t('due') + ' ' + this.taka(c.due) : '') })), { label: 'Customer shop', placeholder: this.t('select_customer') }); },
        s2OrderProduct(line, i) { return this.s2Field(line, 'productId', this.data.products.map((p) => ({ id: p.id, text: this.loc(p, 'nameEn', 'nameBn') + (p.sku ? ' · ' + p.sku : '') })), { label: this.t('product'), placeholder: this.t('select_product'), onSet: () => this.updateOrderPrice(i) }); },
        s2Driver() { return this.s2Field(this, 'dispatchDriverId', this.data.users.filter((x) => x.role === 'delivery' && x.active).map((u) => ({ id: u.id, text: this.pname(u) })), { label: this.t('select_driver'), placeholder: this.t('select_driver') }); },
        /** Click on a dialog backdrop closes it, unless a Select2 list / calendar is open (that click only closes the list). */
        backdropClose() { if (document.querySelector('.select2-container--open, .flatpickr-calendar.open')) return; this.closeModal(); },
        pmItems(list) { return (list || Store.PAYMENT_METHODS).map((m) => ({ id: m, text: this.t('pm_' + m) })); },
        purchaseDateConfig() { return this.singleDateConfig(this.purchaseForm.date,(v)=>{this.purchaseForm.date=v;}); },
        purchaseChequeDateConfig() { return this.singleDateConfig(this.purchaseForm.chequeDate,(v)=>{this.purchaseForm.chequeDate=v;}); },
        supplierChequeDateConfig() { return this.singleDateConfig(this.supplierPaymentForm.chequeDate,(v)=>{this.supplierPaymentForm.chequeDate=v;}); },
        supplierPaymentDateConfig() { return this.singleDateConfig(this.supplierPaymentForm.date,(v)=>{this.supplierPaymentForm.date=v;}); },
        s2PurchaseSupplier() { return {value:this.purchaseForm.supplierId,set:v=>{this.purchaseForm.supplierId=v;},label:this.t('name'),placeholder:this.t('select_supplier'),search:true,items:this.data.suppliers.map(s=>({id:s.id,text:this.supplierName(s)}))}; },
        s2PurchaseProduct() { return {value:this.purchaseForm.productId,set:v=>{this.purchaseForm.productId=v;},label:this.t('product'),placeholder:this.t('select_product'),search:true,items:this.data.products.map(p=>({id:p.id,text:this.loc(p,'nameEn','nameBn')+' · '+p.sku}))}; },
        s2PaymentMethod(form) { return {value:form.method,set:v=>{form.method=v;},label:this.t('method'),placeholder:this.t('method'),items:Store.PAYMENT_METHODS.map(m=>({id:m,text:this.t('pm_'+m)}))}; },
        s2ImportKind() { return {value:this.importKind,set:v=>{this.importKind=v;this.clearImport();},label:this.t('import_title_bulk'),placeholder:this.t('all'),items:[{id:'products',text:this.t('import_products')},{id:'customers',text:this.t('import_customers')},{id:'suppliers',text:this.t('import_suppliers')}]}; },
        clearImport() { this.importRows=[];this.importPreview=[];this.importErrors=[];this.importValidCount=0; },
        s2Status(list) {
          return {
            value: this.statusFilter, set: (v) => { this.statusFilter = v || 'all'; }, label: this.t('status'),
            items: [{ id: 'all', text: this.t('all_statuses') }].concat(list.map((s) => ({ id: s, text: this.t('st_' + s) })))
          };
        },
        s2Method() {
          const methods = this.company ? this.company.paymentMethods : this.paymentMethods;
          return {
            value: this.methodFilter, set: (v) => { this.methodFilter = v || 'all'; }, label: this.t('method'),
            items: [{ id: 'all', text: this.t('all_methods') }].concat(methods.map((m) => ({ id: m, text: this.t('pm_' + m) })))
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
            items: [{ id: 'all', text: this.t('all_stock') }, { id: 'low', text: this.t('st_low') }, { id: 'ok', text: this.t('st_ok') }]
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
        canManageShops() { return !!this.user && ['owner', 'operator'].includes(this.user.role); },
        salesmen() { return this.data.users.filter((u) => u.role === 'salesman'); },
        salesmanName(id) { const u = this.data.users.find((x) => x.id === id); return u ? this.pname(u) : '—'; },
        shopDueTotal(rows) { return (rows || []).reduce((n, c) => n + (Number(c.due) || 0), 0); },
        openShop(c) {
          this.shopForm = c
            ? { id: c.id, shopEn: c.shopEn, shopBn: c.shopBn, contact: c.contact, phone: c.phone, area: c.area, areaBn: c.areaBn, salesmanId: c.salesmanId, openingDue: Number(c.openingDue) || 0 }
            : { shopEn: '', shopBn: '', contact: '', phone: '', area: '', areaBn: '', salesmanId: (this.salesmen().find((u) => u.active) || {}).id || '', openingDue: 0 };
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
          if (r.type === 'payment') return this.t('ledger_payment') + (r.ref ? ' · ' + r.ref.replace('_', ' ') : '') + (r.note ? ' · ' + r.note : '');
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
            (this.stockFilter === 'all' || (this.stockFilter === 'low') === (p.stock <= p.reorderLevel)) &&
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
        weekTotal() { return this.weekSeries().reduce((s, r) => s + r.value, 0); },
        statusMix() {
          const total = this.data.orders.length || 1;
          return ['pending', 'approved', 'out_for_delivery', 'delivered', 'cancelled'].map((s) => {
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
          this.closeModal(); this.switcherOpen = false; this.menuOpen = false;
        },
        lowStock() { return this.data.products.filter((p) => p.stock <= p.reorderLevel); },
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
