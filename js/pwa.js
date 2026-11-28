/** PWA: data-URI manifest, service worker registration and install prompt state. */
(function () {
  'use strict';

  const DISMISS_KEY = 'dealerApp.installDismissed';
  const isHttp = /^https?:$/.test(location.protocol);

  function makeIcon(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#131b30';
    g.fillRect(0, 0, size, size); // full bleed, so it is safe as a maskable icon
    g.fillStyle = '#3cc9b8';
    g.font = `700 ${Math.round(size * 0.5)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('৳', size / 2, size * 0.53);
    return c.toDataURL('image/png');
  }

  function addLink(rel, href) {
    const link = document.createElement('link');
    link.rel = rel;
    link.href = href;
    document.head.appendChild(link);
  }

  const icon192 = makeIcon(192);
  const icon512 = makeIcon(512);
  addLink('icon', icon192);
  addLink('apple-touch-icon', icon192);

  if (isHttp) {
    // A data: manifest has no base URL, so every URL inside it must be absolute.
    const start = new URL('./index.html', location.href).href;
    const manifest = {
      id: start, name: 'Dealer Distribution & Sales', short_name: 'DealerApp',
      description: 'Dealer distribution and sales management (English / বাংলা)',
      start_url: start, scope: new URL('./', location.href).href,
      display: 'standalone', background_color: '#f5f7fb', theme_color: '#131b30',
      icons: [
        { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    };
    addLink('manifest', 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifest)));
  }

  // Service workers need https:// or http://localhost, never file://.
  if (isHttp && 'serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration failed:', e));
    });
  }

  let deferred = null;
  let listener = null;
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mobile = ios || /android|mobile/i.test(ua);
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const dismissed = () => { try { return !!localStorage.getItem(DISMISS_KEY); } catch (e) { return false; } };
  const state = () => ({ show: isHttp && mobile && !standalone() && !dismissed(), canPrompt: !!deferred, ios });
  const emit = () => { if (listener) listener(state()); };

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; window.DealerPWA.dismiss(); });

  window.DealerPWA = {
    onChange(fn) { listener = fn; emit(); },
    async prompt() {
      if (!deferred) return 'manual';
      const event = deferred;
      deferred = null;
      event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'accepted') this.dismiss(); else emit();
      return outcome;
    },
    dismiss() {
      try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) { /* preference only */ }
      if (listener) listener(Object.assign(state(), { show: false }));
    }
  };
})();
