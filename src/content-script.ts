// ─── Google Business Scraper — Content Script ────────────────────────────────
// Uses Shadow DOM + documentElement injection to survive Google Maps' DOM resets.

interface GbsBiz {
  name: string; rating: number | null; reviewCount: number | null;
  address: string | null; phone: string | null; website: string | null;
  email: string | null; placeUrl: string | null; ownerName: string | null;
  category: string; location: string;
}
interface GbsEntry {
  name: string; url: string; rating: number | null; reviewCount: number | null;
}

// ─── Guard ───────────────────────────────────────────────────────────────────
if (document.getElementById('gbs-host')) {
  // Panel already alive — handle auto-start payload if present
  tryAutoStart();
} else {
  try { init(); } catch (e) { console.error('[GBS] init error', e); }
}

function tryAutoStart() {
  const raw = sessionStorage.getItem('gbs-auto');
  if (!raw) return;
  sessionStorage.removeItem('gbs-auto');
  try {
    const { category, location } = JSON.parse(raw) as { category: string; location: string };
    const host   = document.getElementById('gbs-host')!;
    const shadow = host.shadowRoot!;
    const catEl  = shadow.querySelector<HTMLInputElement>('#gbs-cat');
    const locEl  = shadow.querySelector<HTMLInputElement>('#gbs-loc');
    if (catEl) catEl.value = category;
    if (locEl) locEl.value = location;
    setTimeout(() => (window as any).__gbsStart?.(category, location), 800);
  } catch { /* ignore */ }
}

function init() {

  // ── CSS (no !important needed — Shadow DOM is fully isolated) ──────────────
  const CSS = `
    :host { all: initial; }

    #gbs-panel {
      position: fixed;
      top: 70px;
      right: 12px;
      width: 340px;
      max-height: calc(100vh - 90px);
      display: flex;
      flex-direction: column;
      background: #fff;
      border: 1px solid #dadce0;
      border-radius: 10px;
      box-shadow: 0 6px 28px rgba(0,0,0,.24);
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 13px;
      color: #111;
      overflow: hidden;
      pointer-events: auto;
    }

    /* drag bar */
    #gbs-drag {
      background: #1a56db; color: #fff;
      padding: 9px 12px;
      display: flex; align-items: center; gap: 7px;
      cursor: move; user-select: none; flex-shrink: 0;
    }
    .gbs-t { flex: 1; font-size: 13px; font-weight: 700; }
    #gbs-min-btn { cursor: pointer; font-size: 18px; line-height: 1; opacity: .8; }
    #gbs-min-btn:hover { opacity: 1; }

    /* scrollable body */
    #gbs-body { overflow-y: auto; flex: 1; }

    /* section */
    .gbs-sec { padding: 11px 13px; border-bottom: 1px solid #f0f0f0; }
    .gbs-sec:last-child { border-bottom: none; }

    /* form */
    .gbs-lbl {
      display: block; font-size: 10px; font-weight: 700;
      color: #888; text-transform: uppercase; letter-spacing: .4px;
      margin-bottom: 3px; margin-top: 9px;
    }
    .gbs-lbl:first-child { margin-top: 0; }
    .gbs-inp {
      width: 100%; padding: 7px 9px;
      border: 1.5px solid #d1d5db; border-radius: 5px;
      font-size: 13px; font-family: inherit;
      box-sizing: border-box; color: #111; background: #fff;
    }
    .gbs-inp:focus { outline: none; border-color: #1a56db; }
    .gbs-inp:disabled { background: #f5f5f5; color: #aaa; }
    #gbs-btn-start {
      margin-top: 10px; width: 100%; padding: 8px;
      background: #1a56db; color: #fff;
      border: none; border-radius: 5px;
      font-size: 13px; font-weight: 600; cursor: pointer;
    }
    #gbs-btn-start:hover:not(:disabled) { background: #1447b5; }
    #gbs-btn-start:disabled { background: #9ca3af; cursor: not-allowed; }

    /* phases */
    .gbs-phase-row { display: flex; gap: 4px; margin-bottom: 9px; }
    .gbs-ph {
      flex: 1; text-align: center; padding: 3px 2px;
      border-radius: 4px; font-size: 9px; font-weight: 600;
      background: #f3f4f6; color: #9ca3af;
    }
    .gbs-ph.active { background: #dbeafe; color: #1a56db; }
    .gbs-ph.done   { background: #dcfce7; color: #166534; }

    /* spinner */
    .gbs-srow { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 8px; }
    .gbs-spin {
      width: 14px; height: 14px; flex-shrink: 0;
      border: 2.5px solid #c3ddfd; border-top-color: #1a56db;
      border-radius: 50%; animation: gbs-spin .65s linear infinite;
      margin-top: 1px;
    }
    @keyframes gbs-spin { to { transform: rotate(360deg); } }
    #gbs-stxt { font-size: 12px; color: #1e3a8a; font-weight: 500; line-height: 1.4; }

    /* progress bar */
    .gbs-track { background: #dbeafe; border-radius: 99px; height: 6px; }
    #gbs-fill  { background: #1a56db; height: 100%; border-radius: 99px; transition: width .3s; width: 0%; }
    .gbs-pinfo { display: flex; justify-content: space-between; margin-top: 4px; font-size: 11px; color: #6b7280; }

    /* alerts */
    .gbs-ok  { background: #dcfce7; color: #166534; border-radius: 5px; padding: 8px 10px; font-size: 12px; margin-bottom: 8px; }
    .gbs-err { background: #fee2e2; color: #991b1b; border-radius: 5px; padding: 8px 10px; font-size: 12px; margin-bottom: 8px; }

    /* action buttons */
    #gbs-btn-csv {
      width: 100%; padding: 8px;
      background: #059669; color: #fff;
      border: none; border-radius: 5px;
      font-size: 13px; font-weight: 600; cursor: pointer; margin-bottom: 6px;
    }
    #gbs-btn-csv:hover { background: #047857; }
    #gbs-btn-new {
      width: 100%; padding: 7px;
      background: #f3f4f6; color: #374151;
      border: none; border-radius: 5px;
      font-size: 12px; font-weight: 600; cursor: pointer;
    }
    #gbs-btn-new:hover { background: #e5e7eb; }

    /* results list */
    #gbs-results-sec { display: none; }
    .gbs-res-hdr { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .gbs-res-lbl { font-size: 12px; font-weight: 700; color: #111; }
    .gbs-badge {
      background: #dbeafe; color: #1a56db;
      font-size: 10px; font-weight: 700;
      padding: 2px 7px; border-radius: 99px; margin-left: 5px;
    }
    .gbs-csv-sm {
      padding: 4px 10px; background: #059669; color: #fff;
      border: none; border-radius: 4px;
      font-size: 11px; font-weight: 600; cursor: pointer;
    }
    .gbs-csv-sm:hover { background: #047857; }
    #gbs-list {
      max-height: 300px; overflow-y: auto;
      border: 1px solid #e5e7eb; border-radius: 6px;
    }
    .gbs-item {
      padding: 8px 10px;
      border-bottom: 1px solid #f3f4f6;
    }
    .gbs-item:last-child { border-bottom: none; }
    .gbs-item.gbs-cur { background: #eff6ff; border-left: 3px solid #1a56db; padding-left: 7px; }
    .gbs-item-name {
      font-size: 12px; font-weight: 700; color: #111;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      margin-bottom: 3px;
    }
    .gbs-item-row { font-size: 11px; color: #6b7280; display: flex; gap: 8px; flex-wrap: wrap; }
    .gbs-item-row a { color: #1a56db; text-decoration: none; }
    .gbs-item-row a:hover { text-decoration: underline; }
  `;

  // ── HTML ────────────────────────────────────────────────────────────────────
  const HTML = `
<div id="gbs-panel">
  <div id="gbs-drag">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0">
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
    </svg>
    <span class="gbs-t">Business Scraper</span>
    <span id="gbs-min-btn">—</span>
  </div>

  <div id="gbs-body">

    <!-- ① Form -->
    <div class="gbs-sec" id="gbs-form">
      <label class="gbs-lbl">Category</label>
      <input class="gbs-inp" id="gbs-cat" type="text" placeholder="Restaurants, Hotels…"/>
      <label class="gbs-lbl">Location</label>
      <input class="gbs-inp" id="gbs-loc" type="text" placeholder="Lahore, NYC…"/>
      <button id="gbs-btn-start">🔍 Start Scraping</button>
    </div>

    <!-- ② Progress -->
    <div class="gbs-sec" id="gbs-prog" style="display:none">
      <div class="gbs-phase-row">
        <div class="gbs-ph" id="gbs-p0">1. Scroll</div>
        <div class="gbs-ph" id="gbs-p1">2. Collect</div>
        <div class="gbs-ph" id="gbs-p2">3. Scrape Each</div>
      </div>
      <div class="gbs-srow">
        <div class="gbs-spin"></div>
        <div id="gbs-stxt">Starting…</div>
      </div>
      <div class="gbs-track"><div id="gbs-fill"></div></div>
      <div class="gbs-pinfo">
        <span id="gbs-cnt">0 done</span>
        <span id="gbs-pct">0%</span>
      </div>
    </div>

    <!-- ③ Done / error -->
    <div class="gbs-sec" id="gbs-done" style="display:none">
      <div id="gbs-done-msg" class="gbs-ok">✅ Done!</div>
      <button id="gbs-btn-csv">📥 Download CSV</button>
      <button id="gbs-btn-new">🔄 New Search</button>
    </div>

    <!-- ④ Live results (appears after first business) -->
    <div class="gbs-sec" id="gbs-results-sec">
      <div class="gbs-res-hdr">
        <div>
          <span class="gbs-res-lbl">Results</span>
          <span class="gbs-badge" id="gbs-res-count">0</span>
        </div>
        <button class="gbs-csv-sm" id="gbs-btn-csv2" style="display:none">📥 CSV</button>
      </div>
      <div id="gbs-list"></div>
    </div>

  </div>
</div>`;

  // ── Create host on <html> — survives Google Maps' body resets ──────────────
  const host = document.createElement('div');
  host.id = 'gbs-host';
  host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  document.documentElement.appendChild(host);

  // ── Shadow DOM — CSS fully isolated from Maps' stylesheets ─────────────────
  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = CSS;
  shadow.appendChild(styleEl);

  const panelWrap = document.createElement('div');
  panelWrap.innerHTML = HTML;
  shadow.appendChild(panelWrap.firstElementChild!);

  // ── Keep host alive — re-attach if Maps somehow removes it ─────────────────
  new MutationObserver(() => {
    if (!document.getElementById('gbs-host')) {
      document.documentElement.appendChild(host);
    }
  }).observe(document.documentElement, { childList: true });

  // ── State ──────────────────────────────────────────────────────────────────
  let isRunning  = false;
  let businesses: GbsBiz[] = [];
  let gCategory  = '';
  let gLocation  = '';

  // ── DOM refs (inside shadow) ────────────────────────────────────────────────
  const $  = (id: string) => shadow.querySelector<HTMLElement>(`#${id}`)!;
  const formSect   = $('gbs-form');
  const progSect   = $('gbs-prog');
  const doneSect   = $('gbs-done');
  const resultsSec = $('gbs-results-sec');
  const gbsBody    = $('gbs-body');
  const catInput   = $('gbs-cat')  as HTMLInputElement;
  const locInput   = $('gbs-loc')  as HTMLInputElement;
  const btnStart   = $('gbs-btn-start') as HTMLButtonElement;
  const statusTxt  = $('gbs-stxt');
  const fillEl     = $('gbs-fill');
  const cntEl      = $('gbs-cnt');
  const pctEl      = $('gbs-pct');
  const doneMsg    = $('gbs-done-msg');
  const btnCsv     = $('gbs-btn-csv');
  const btnCsv2    = $('gbs-btn-csv2');
  const btnNew     = $('gbs-btn-new');
  const minBtn     = $('gbs-min-btn');
  const dragBar    = $('gbs-drag');
  const listEl     = $('gbs-list');
  const resCount   = $('gbs-res-count');
  const panel      = $('gbs-panel');

  // ── Drag ───────────────────────────────────────────────────────────────────
  let dragOffX = 0, dragOffY = 0;
  dragBar.addEventListener('mousedown', (e: MouseEvent) => {
    const r = panel.getBoundingClientRect();
    dragOffX = e.clientX - r.left;
    dragOffY = e.clientY - r.top;
    const onMove = (ev: MouseEvent) => {
      panel.style.left  = `${ev.clientX - dragOffX}px`;
      panel.style.top   = `${ev.clientY - dragOffY}px`;
      panel.style.right = 'auto';
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', () => document.removeEventListener('mousemove', onMove), { once: true });
    e.preventDefault();
  });

  // ── Minimize ───────────────────────────────────────────────────────────────
  let minimized = false;
  minBtn.addEventListener('click', () => {
    minimized = !minimized;
    gbsBody.style.display = minimized ? 'none' : '';
    minBtn.textContent    = minimized ? '+' : '—';
  });

  // ── Button events ──────────────────────────────────────────────────────────
  btnStart.addEventListener('click', () => {
    const cat = catInput.value.trim();
    const loc = locInput.value.trim();
    if (!cat || !loc || isRunning) return;
    startScraping(cat, loc);
  });
  btnCsv.addEventListener('click',  doDownloadCSV);
  btnCsv2.addEventListener('click', doDownloadCSV);
  btnNew.addEventListener('click',  resetPanel);

  // Expose for cross-context calls
  (window as any).__gbsStart = startScraping;

  // ── Auto-start from sessionStorage ─────────────────────────────────────────
  const autoRaw = sessionStorage.getItem('gbs-auto');
  if (autoRaw) {
    sessionStorage.removeItem('gbs-auto');
    try {
      const { category, location } = JSON.parse(autoRaw) as { category: string; location: string };
      catInput.value = category;
      locInput.value = location;
      setTimeout(() => startScraping(category, location), 1500);
    } catch { /* ignore */ }
  }

  // ── UI helpers ─────────────────────────────────────────────────────────────
  function showProgress() {
    formSect.style.display = 'none';
    progSect.style.display = 'block';
    doneSect.style.display = 'none';
  }
  function showDone(msg: string, isErr = false) {
    progSect.style.display = 'none';
    doneSect.style.display = 'block';
    doneMsg.className   = isErr ? 'gbs-err' : 'gbs-ok';
    doneMsg.textContent = msg;
    btnCsv.style.display  = (!isErr && businesses.length > 0) ? '' : 'none';
    btnCsv2.style.display = (!isErr && businesses.length > 0) ? '' : 'none';
  }
  function resetPanel() {
    businesses = []; isRunning = false;
    formSect.style.display   = 'block';
    progSect.style.display   = 'none';
    doneSect.style.display   = 'none';
    resultsSec.style.display = 'none';
    listEl.innerHTML         = '';
    resCount.textContent     = '0';
    btnCsv2.style.display    = 'none';
    btnStart.disabled = false;
    catInput.disabled = false;
    locInput.disabled = false;
    setPhase(-1); setProgress(0, 0);
  }
  function setStatus(msg: string) { statusTxt.textContent = msg; }
  function setPhase(n: number) {
    ['gbs-p0','gbs-p1','gbs-p2'].forEach((id, i) => {
      const el = $(id);
      el.className = 'gbs-ph';
      if (i < n) el.classList.add('done');
      else if (i === n) el.classList.add('active');
    });
  }
  function setProgress(cur: number, tot: number) {
    const pct = tot > 0 ? Math.round((cur / tot) * 100) : 0;
    fillEl.style.width = `${pct}%`;
    cntEl.textContent  = `${cur} done · ${tot - cur} left`;
    pctEl.textContent  = `${pct}%`;
  }
  function lock(v: boolean) {
    btnStart.disabled = v;
    catInput.disabled = v;
    locInput.disabled = v;
  }

  // ── Live results renderer ──────────────────────────────────────────────────
  function renderResults(currentName?: string) {
    if (businesses.length === 0) return;
    resultsSec.style.display = 'block';
    resCount.textContent     = String(businesses.length);
    btnCsv2.style.display    = '';

    listEl.innerHTML = businesses.map((b, i) => {
      const isCur = currentName === b.name;
      const meta  = [
        b.rating    != null ? `⭐ ${b.rating}` : '',
        b.reviewCount != null ? `(${b.reviewCount.toLocaleString()})` : '',
      ].filter(Boolean).join(' ');
      const phoneHtml = b.phone
        ? `<a href="tel:${escHtml(b.phone)}">📞 ${escHtml(b.phone)}</a>` : '';
      const webHtml = b.website
        ? (() => {
            try {
              const host2 = new URL(b.website!).hostname.replace('www.','');
              return `<a href="${escHtml(b.website!)}" target="_blank" rel="noopener noreferrer">🌐 ${escHtml(host2)}</a>`;
            } catch { return ''; }
          })() : '';
      const detail = [phoneHtml, webHtml].filter(Boolean).join(' · ');
      return `
        <div class="gbs-item${isCur ? ' gbs-cur' : ''}">
          <div class="gbs-item-name" title="${escHtml(b.name)}">${i+1}. ${escHtml(b.name)}</div>
          ${meta   ? `<div class="gbs-item-row">${meta}</div>` : ''}
          ${detail ? `<div class="gbs-item-row">${detail}</div>` : ''}
          ${b.address ? `<div class="gbs-item-row" style="color:#9ca3af;font-size:10px">${escHtml(b.address)}</div>` : ''}
        </div>`;
    }).join('');

    if (currentName) {
      const idx = businesses.findIndex(b => b.name === currentName);
      const items = listEl.querySelectorAll('.gbs-item');
      if (idx >= 0 && items[idx]) (items[idx] as HTMLElement).scrollIntoView({ block: 'nearest' });
    } else {
      listEl.scrollTop = listEl.scrollHeight;
    }
  }

  function escHtml(s: string): string {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ── Main scraper ───────────────────────────────────────────────────────────
  async function startScraping(category: string, location: string): Promise<void> {
    isRunning = true; businesses = [];
    gCategory = category; gLocation = location;
    lock(true);

    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(category + ' in ' + location)}`;

    if (!window.location.pathname.startsWith('/maps/search/')) {
      showProgress(); setStatus('Navigating to Google Maps…');
      sessionStorage.setItem('gbs-auto', JSON.stringify({ category, location }));
      window.location.href = searchUrl;
      return;
    }

    showProgress();

    // Phase 1 — scroll
    setPhase(0); setStatus('Waiting for results to load…');
    await delay(4500);
    setStatus('Scrolling to load all businesses…');
    await scrollAll();

    // Phase 2 — collect
    setPhase(1); setStatus('Collecting business list…');
    const list = collectList();
    if (list.length === 0) {
      showDone('❌ No businesses found. Try a different search.', true);
      isRunning = false; lock(false); return;
    }

    const limit = Math.min(list.length, 60);
    setStatus(`Found ${list.length} businesses — scraping details…`);
    setProgress(0, limit);
    await delay(400);

    // Phase 3 — scrape each
    setPhase(2);
    for (let i = 0; i < limit; i++) {
      const entry = list[i];
      setStatus(`Scraping ${i+1}/${limit}: ${entry.name}`);
      try {
        const link = findCardLink(entry);
        if (link) {
          link.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          await delay(350); link.click();
        } else {
          const a = Object.assign(document.createElement('a'), { href: entry.url, style: 'display:none' });
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
        }
        await waitForDetail();
        const biz = extractDetail(entry, category, location);
        businesses.push(biz);
        renderResults(biz.name);
        history.back();
        await waitForFeed();
        await delay(600);
      } catch (err) {
        console.warn('[GBS] failed on', entry.name, err);
        businesses.push(makeFallback(entry, category, location));
        renderResults();
      }
      setProgress(i + 1, limit);
    }

    isRunning = false; lock(false);
    renderResults();
    showDone(`✅ Done! ${businesses.length} businesses scraped`);
  }

  // ── Scroll all results ─────────────────────────────────────────────────────
  async function scrollAll(): Promise<void> {
    let prevCount = 0, stable = 0;
    while (stable < 3) {
      const feed = document.querySelector<HTMLElement>('[role="feed"]')
        ?? document.querySelector<HTMLElement>('[aria-label*="Results for"]')
        ?? document.querySelector<HTMLElement>('[aria-label*="Search results"]');
      if (feed) feed.scrollBy(0, 1000);
      await delay(1300);
      const count = document.querySelectorAll('a[href*="/maps/place/"]').length;
      setStatus(`Scrolling… ${count} businesses loaded`);
      if (count === prevCount) stable++; else { stable = 0; prevCount = count; }
      if (document.body.innerText.includes("You've reached the end")) break;
      if (count >= 80) break;
    }
    const feed = document.querySelector<HTMLElement>('[role="feed"]');
    if (feed) { feed.scrollTop = 0; await delay(500); }
  }

  // ── Collect list ───────────────────────────────────────────────────────────
  function collectList(): GbsEntry[] {
    const seen = new Set<string>(); const items: GbsEntry[] = [];
    for (const link of Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/maps/place/"]'))) {
      const raw  = link.getAttribute('aria-label')
        ?? decodeURIComponent((link.href.match(/\/maps\/place\/([^/@?]+)/)?.[1] ?? '').replace(/\+/g,' '));
      const name = raw.trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      let card: HTMLElement | null = link.parentElement;
      for (let d = 0; d < 12 && card; d++) {
        if ((card.textContent ?? '').length > 80 && card.querySelectorAll('a').length >= 1) break;
        card = card.parentElement;
      }
      const text = card?.innerText ?? card?.textContent ?? '';
      let rating: number | null = null;
      const rEl = card?.querySelector<HTMLElement>('[aria-label*="stars"],[aria-label*="Rated"],[aria-label*="rated"]');
      if (rEl) { const m = (rEl.getAttribute('aria-label') ?? '').match(/(\d+\.?\d*)/); if (m) rating = parseFloat(m[1]); }
      if (!rating) { const m = text.match(/\b([1-5]\.\d)\b/); if (m) rating = parseFloat(m[1]); }
      let reviewCount: number | null = null;
      const rv = text.match(/\(([\d,]+\.?\d*[KMk]?)\s*reviews?\)/i) ?? text.match(/\(([\d,]+\.?\d*[KMk]?)\)/);
      if (rv) {
        const s = rv[1].replace(/,/g,'').toLowerCase();
        reviewCount = s.endsWith('k') ? Math.round(parseFloat(s)*1000)
                    : s.endsWith('m') ? Math.round(parseFloat(s)*1_000_000)
                    : parseInt(s,10) || null;
      }
      items.push({ name, url: link.href, rating, reviewCount });
    }
    return items;
  }

  // ── Find card link ─────────────────────────────────────────────────────────
  function findCardLink(entry: GbsEntry): HTMLAnchorElement | null {
    const feed = document.querySelector('[role="feed"]');
    if (!feed) return null;
    return Array.from(feed.querySelectorAll<HTMLAnchorElement>('a[href*="/maps/place/"]'))
      .find(a => (a.getAttribute('aria-label') ?? '').toLowerCase() === entry.name.toLowerCase() || a.href === entry.url)
      ?? null;
  }

  // ── Wait for detail panel ──────────────────────────────────────────────────
  function waitForDetail(): Promise<void> {
    return new Promise(resolve => {
      const start = Date.now();
      const check = () => {
        const h1 = document.querySelector('h1');
        const ok = document.querySelector('a[href^="tel:"]')
          ?? document.querySelector('[data-item-id="address"]')
          ?? document.querySelector('a[data-item-id*="authority"]')
          ?? document.querySelector('button[data-item-id]');
        if (h1?.textContent?.trim() && ok) { setTimeout(resolve, 800); return; }
        if (Date.now() - start > 10_000) { resolve(); return; }
        setTimeout(check, 350);
      };
      setTimeout(check, 700);
    });
  }

  // ── Wait for feed ──────────────────────────────────────────────────────────
  function waitForFeed(): Promise<void> {
    return new Promise(resolve => {
      const start = Date.now();
      const check = () => {
        const feed = document.querySelector('[role="feed"]');
        if (feed && feed.querySelectorAll('a[href*="/maps/place/"]').length > 0) { resolve(); return; }
        if (Date.now() - start > 6_000) { resolve(); return; }
        setTimeout(check, 350);
      };
      setTimeout(check, 400);
    });
  }

  // ── Extract detail ─────────────────────────────────────────────────────────
  function extractDetail(entry: GbsEntry, category: string, location: string): GbsBiz {
    const name    = document.querySelector<HTMLElement>('h1')?.textContent?.trim() ?? entry.name;
    const phone   = document.querySelector<HTMLAnchorElement>('a[href^="tel:"]')?.href.replace('tel:','').trim() ?? null;
    const wsEl    = document.querySelector<HTMLAnchorElement>('a[data-item-id*="authority"],a[aria-label*="website" i],a[aria-label*="Website"]');
    const website = wsEl?.href ?? null;
    const addrEl  = document.querySelector<HTMLElement>('[data-item-id="address"],[aria-label*="Address" i]');
    const address = addrEl
      ? (addrEl.getAttribute('aria-label')?.replace(/^.*?:\s*/,'').trim() ?? addrEl.textContent?.trim() ?? null)
      : null;
    const email   = document.querySelector<HTMLAnchorElement>('a[href^="mailto:"]')?.href.replace('mailto:','').trim() ?? null;
    return { name, rating: entry.rating, reviewCount: entry.reviewCount, address, phone, website, email, placeUrl: window.location.href, ownerName: null, category, location };
  }

  function makeFallback(entry: GbsEntry, category: string, location: string): GbsBiz {
    return { name: entry.name, rating: entry.rating, reviewCount: entry.reviewCount, address: null, phone: null, website: null, email: null, placeUrl: entry.url, ownerName: null, category, location };
  }

  // ── CSV download ───────────────────────────────────────────────────────────
  function doDownloadCSV() {
    if (!businesses.length) return;
    const hdrs = ['Name','Rating','Review Count','Address','Phone','Website','Email','Place URL','Owner Name','Category','Location'];
    const rows = businesses.map(b => [
      esc(b.name), b.rating?.toString()??'', b.reviewCount?.toString()??'',
      esc(b.address??''), esc(b.phone??''), esc(b.website??''),
      esc(b.email??''), esc(b.placeUrl??''), esc(b.ownerName??''),
      esc(b.category??''), esc(b.location??''),
    ]);
    const csv  = [hdrs.join(','), ...rows.map(r=>r.join(','))].join('\n');
    const ts   = new Date().toISOString().split('T')[0];
    const name = `businesses_${san(gCategory)}_${san(gLocation)}_${ts}.csv`;
    const blob = new Blob(['\uFEFF'+csv], { type:'text/csv;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), { href:url, download:name, style:'display:none' });
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ── Utilities ──────────────────────────────────────────────────────────────
  function delay(ms: number) { return new Promise<void>(r => setTimeout(r, ms)); }
  function esc(v: string): string {
    if (!v) return '';
    return (v.includes(',')||v.includes('"')||v.includes('\n')) ? `"${v.replace(/"/g,'""')}"` : v;
  }
  function san(v: string) { return v.replace(/[^a-z0-9]/gi,'_').toLowerCase().slice(0,30); }
}
