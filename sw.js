// Need for SP como app: guarda o jogo no celular (abre sem internet) e pega a versão nova quando tem sinal
const VERSAO = '8209e4818a';
const CACHE = 'nfsp-' + VERSAO;
const EXTRA = 'nfsp-extra';   // fontes e a biblioteca do online: não mudam a cada versão
const BASE = ['./', 'manifest.webmanifest', 'apple-touch-icon.png', 'icone-192.png', 'icone-512.png', 'favicon-32.png'];

self.addEventListener('install', (e) => {
  // 'reload': pega da internet mesmo (sem usar a cópia velha que o navegador guarda por 10 min)
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => (k.startsWith('nfsp-') && k !== CACHE && k !== EXTRA) || k.startsWith('mfsp-')).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// o jogo: tenta a internet por até 3 s (pega a versão nova); sem sinal ou sinal ruim, abre a guardada na hora
async function pagina(e) {
  const c = await caches.open(CACHE);
  const guardada = await c.match('./'), marca = (r) => r && (r.headers.get('etag') || r.headers.get('last-modified') || r.headers.get('content-length'));
  const daRede = fetch(e.request, { cache: 'no-cache' }).then(async (r) => {
    if (r && r.ok && r.type === 'basic') {
      await c.put('./', r.clone());
      // abriu a guardada e a da internet é outra: avisa a tela (ela recarrega no menu ou mostra "toque pra atualizar")
      if (guardada && marca(r) && marca(r) !== marca(guardada)) { const cl = await self.clients.matchAll({ type: 'window' }); for (const x of cl) x.postMessage({ nfsp: 'nova' }); }
    }
    return r;
  });
  e.waitUntil(daRede.catch(() => null));   // mesmo se abrir a guardada, termina de baixar a nova pra próxima vez
  if (!guardada) return daRede;
  const tempo = new Promise((ok) => setTimeout(() => ok(null), 3000));
  try { const r = await Promise.race([daRede, tempo]); return r && r.ok ? r : guardada; } catch (er) { return guardada; }
}

// fontes e biblioteca: usa a guardada e atualiza por trás
async function extra(e) {
  const c = await caches.open(EXTRA);
  const g = await c.match(e.request);
  const rede = fetch(e.request).then((r) => {
    if (r && (r.ok || r.type === 'opaque')) c.put(e.request, r.clone());
    return r;
  }).catch(() => g);
  if (g) { e.waitUntil(rede.catch(() => null)); return g; }
  return rede;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (req.mode === 'navigate' && u.origin === self.location.origin) { e.respondWith(pagina(e)); return; }
  if (/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/.test(u.hostname)) { e.respondWith(extra(e)); return; }
  if (u.origin === self.location.origin) e.respondWith(caches.match(req).then((r) => r || fetch(req)));
  // o resto (placar online, salas) vai sempre direto pra internet
});
