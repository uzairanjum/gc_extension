import { Business, ScrapingResult } from '../types/business';

export type StatusCallback   = (msg: string) => void;
export type ProgressCallback = (current: number, total: number, bizName: string, collected: Business[]) => void;

export const googleMapsScraperService = {

  async scrapeBusinesses(
    category: string,
    location: string,
    onStatus:   StatusCallback,
    onProgress: ProgressCallback
  ): Promise<ScrapingResult> {

    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(
      category + ' in ' + location
    )}`;

    try {
      // ── STEP 1: Open Maps in BACKGROUND so popup stays open ─────────────
      onStatus('Opening Google Maps in background…');
      const existing = await chrome.tabs.query({ url: 'https://www.google.com/maps/*' });
      let tabId: number;

      if (existing.length > 0 && existing[0].id != null) {
        tabId = existing[0].id;
        await chrome.tabs.update(tabId, { url: searchUrl, active: false });
      } else {
        const tab = await chrome.tabs.create({ url: searchUrl, active: false });
        tabId = tab.id!;
      }

      onStatus('Waiting for Maps to load…');
      await waitForTabComplete(tabId);
      await delay(3500);

      // ── STEP 2: Scroll down to load ALL results ──────────────────────────
      // Run each scroll step from popup so we can update status live
      onStatus('Scrolling results to load all businesses…');
      let prevCount = 0;
      let stable = 0;

      while (stable < 6) {
        // Scroll the results panel one step
        await chrome.scripting.executeScript({
          target: { tabId },
          func: scrollOneStep,
        });

        await delay(1200);

        // Read how many place links are now in the DOM
        const countResult = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => document.querySelectorAll('a[href*="/maps/place/"]').length,
        });
        const count: number = countResult?.[0]?.result ?? 0;

        onStatus(`Scrolling… ${count} businesses loaded so far`);

        if (count === prevCount) stable++;
        else { stable = 0; prevCount = count; }

        // Stop if Google says we've reached the end
        const endResult = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => document.body?.innerText?.includes("You've reached the end") ?? false,
        });
        if (endResult?.[0]?.result) break;

        // no hard cap — scroll until stable or end-of-results
      }

      // Scroll back to top so all cards render
      await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          const p = document.querySelector<HTMLElement>('[role="feed"]');
          if (p) p.scrollTop = 0;
        },
      });
      await delay(600);

      // ── STEP 3: Collect all business entries from the loaded results ─────
      onStatus('Collecting business list…');
      const listResult = await chrome.scripting.executeScript({
        target: { tabId },
        func: collectList,
      });

      const list: ListEntry[] = (listResult?.[0]?.result as ListEntry[]) ?? [];
      if (list.length === 0) {
        return { success: false, error: 'No businesses found. Try a different search.' };
      }

      const limit = list.length;
      onStatus(`Found ${limit} businesses — starting detail scrape…`);

      // ── STEP 4: Visit each business page and extract details ─────────────
      const businesses: Business[] = [];

      for (let i = 0; i < limit; i++) {
        const entry = list[i];

        try {
          await chrome.tabs.update(tabId, { url: entry.url, active: false });
          await waitForTabComplete(tabId);
          await delay(2500); // let detail panel render

          const alive = await chrome.tabs.get(tabId).then(() => true).catch(() => false);
          if (!alive) throw new Error('Maps tab closed');

          const detailResult = await chrome.scripting.executeScript({
            target: { tabId },
            func: extractDetail,
            args: [entry.name, entry.rating, entry.reviewCount, category, location],
          });

          const raw = detailResult?.[0]?.result as Record<string, unknown> | undefined;
          businesses.push(raw ? (raw as unknown as Business) : makeFallback(entry, category, location));

        } catch (e) {
          console.warn('[Scraper] failed on', entry.name, e);
          businesses.push(makeFallback(entry, category, location));
        }

        onProgress(i + 1, limit, entry.name, [...businesses]);
      }

      return businesses.length > 0
        ? { success: true, data: businesses }
        : { success: false, error: 'Could not extract any business details.' };

    } catch (err) {
      return { success: false, error: `Error: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface ListEntry {
  name: string;
  url:  string;
  rating: number | null;
  reviewCount: number | null;
}

function makeFallback(e: ListEntry, category: string, location: string): Business {
  return {
    name: e.name, rating: e.rating, reviewCount: e.reviewCount,
    address: null, phone: null, website: null, email: null, placeUrl: e.url,
    ownerName: null, category, location,
    mapCategory: null, priceLevel: null, hours: null, coordinates: null,
    reviews: [],
  };
}

// ─── Injected helpers (self-contained, no imports) ────────────────────────────

/** Scroll the Maps results panel by one step */
function scrollOneStep(): void {
  const panel =
    document.querySelector<HTMLElement>('[role="feed"]') ??
    document.querySelector<HTMLElement>('[aria-label*="Results for"]') ??
    document.querySelector<HTMLElement>('[aria-label*="Search results"]') ??
    (() => {
      return Array.from(document.querySelectorAll<HTMLElement>('div')).find(el =>
        el.scrollHeight > 600 &&
        el.clientHeight > 200 &&
        el.scrollHeight !== el.clientHeight &&
        el.clientHeight < window.innerHeight
      ) ?? null;
    })();

  if (panel) panel.scrollBy(0, 900);
}

/** Collect all visible business entries after scrolling is done */
function collectList(): ListEntry[] {
  const seen  = new Set<string>();
  const items: ListEntry[] = [];

  const links = Array.from(
    document.querySelectorAll<HTMLAnchorElement>('a[href*="/maps/place/"]')
  );

  for (const link of links) {
    const name = (
      link.getAttribute('aria-label') ??
      decodeURIComponent(
        (link.href.match(/\/maps\/place\/([^/@?]+)/) ?? [])[1]?.replace(/\+/g, ' ') ?? ''
      )
    ).trim();

    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());

    // Walk up to card for rating / review count
    let card: HTMLElement | null = link.parentElement;
    for (let d = 0; d < 10 && card; d++) {
      if ((card.textContent ?? '').length > 80 && card.querySelectorAll('a').length >= 1) break;
      card = card.parentElement;
    }
    const text = card?.innerText ?? card?.textContent ?? '';

    let rating: number | null = null;
    const rEl = card?.querySelector<HTMLElement>(
      '[aria-label*="stars"],[aria-label*="Rated"],[aria-label*="rated"]'
    );
    if (rEl) {
      const m = (rEl.getAttribute('aria-label') ?? '').match(/(\d+\.?\d*)/);
      if (m) rating = parseFloat(m[1]);
    }
    if (!rating) { const m = text.match(/\b([1-5]\.\d)\b/); if (m) rating = parseFloat(m[1]); }

    let reviewCount: number | null = null;
    const rv = text.match(/\(([\d,]+\.?\d*[KMk]?)\s*reviews?\)/i) ??
               text.match(/\(([\d,]+\.?\d*[KMk]?)\)/);
    if (rv) {
      const s = rv[1].replace(/,/g, '').toLowerCase();
      if      (s.endsWith('k')) reviewCount = Math.round(parseFloat(s) * 1000);
      else if (s.endsWith('m')) reviewCount = Math.round(parseFloat(s) * 1_000_000);
      else                      reviewCount = parseInt(s, 10) || null;
    }

    items.push({ name, url: link.href, rating, reviewCount });
  }

  return items;
}

/** Extract full business details from an individual Maps business page.
 *  This function runs INSIDE the Maps tab via chrome.scripting.executeScript
 *  and must therefore be completely self-contained (no imports/closures). */
function extractDetail(
  entryName: string,
  entryRating: number | null,
  entryReviewCount: number | null,
  category: string,
  location: string
): Record<string, unknown> {

  /* ── Basic info ─────────────────────────────────────────────────────────── */
  const name  = document.querySelector<HTMLElement>('h1')?.textContent?.trim() ?? entryName;
  const phone = document.querySelector<HTMLAnchorElement>('a[href^="tel:"]')
    ?.href.replace('tel:', '').trim() ?? null;
  const wsEl  = document.querySelector<HTMLAnchorElement>(
    'a[data-item-id*="authority"], a[aria-label*="website" i], a[aria-label*="Website"]'
  );
  const website = wsEl?.href ?? null;
  const addrEl  = document.querySelector<HTMLElement>(
    '[data-item-id="address"], [aria-label*="Address" i]'
  );
  const address = addrEl
    ? (addrEl.getAttribute('aria-label')?.replace(/^.*?:\s*/, '').trim()
        ?? addrEl.textContent?.trim() ?? null)
    : null;
  const emailEl = document.querySelector<HTMLAnchorElement>('a[href^="mailto:"]');
  const email   = emailEl?.href.replace('mailto:', '').trim() ?? null;
  const placeUrl = window.location.href;

  /* ── Map category (e.g. "Italian restaurant") ───────────────────────────── */
  let mapCategory: string | null = null;
  try {
    // Appears as a button or span directly below h1
    const catEl =
      document.querySelector<HTMLElement>('button[jsaction*="category"]') ??
      document.querySelector<HTMLElement>('[jsaction*="category"]') ??
      (() => {
        const h1 = document.querySelector('h1');
        if (!h1) return null;
        // Walk siblings after h1 looking for a short text node
        let sib = h1.nextElementSibling as HTMLElement | null;
        while (sib) {
          const t = sib.textContent?.trim() ?? '';
          if (t.length > 0 && t.length < 60 && !t.includes('@')) return sib;
          sib = sib.nextElementSibling as HTMLElement | null;
        }
        return null;
      })();
    mapCategory = catEl?.textContent?.trim() ?? null;
    if (mapCategory && mapCategory.length > 80) mapCategory = null; // sanity
  } catch { /* ignore */ }

  /* ── Price level ($ / $$ / $$$) ─────────────────────────────────────────── */
  let priceLevel: string | null = null;
  try {
    const priceEl = document.querySelector<HTMLElement>(
      '[aria-label*="Price" i], [aria-label*="price" i]'
    );
    if (priceEl) {
      const m = (priceEl.getAttribute('aria-label') ?? priceEl.textContent ?? '').match(/[\$€£¥₹]{1,4}/);
      priceLevel = m ? m[0] : null;
    }
    if (!priceLevel) {
      // Fallback: look for standalone $ text near the category
      const all = Array.from(document.querySelectorAll<HTMLElement>('span, button'));
      const hit = all.find(el => /^[\$€£¥₹]{1,4}$/.test(el.textContent?.trim() ?? ''));
      priceLevel = hit?.textContent?.trim() ?? null;
    }
  } catch { /* ignore */ }

  /* ── Opening hours ───────────────────────────────────────────────────────── */
  let hours: string | null = null;
  try {
    const ohEl = document.querySelector<HTMLElement>(
      '[data-item-id="oh"], [aria-label*="hours" i], [aria-label*="Opens" i], [aria-label*="Closes" i], [aria-label*="Open now" i]'
    );
    if (ohEl) {
      hours = ohEl.getAttribute('aria-label')?.replace(/^.*?:\s*/, '').trim()
        ?? ohEl.textContent?.trim()
        ?? null;
      if (hours && hours.length > 200) hours = hours.slice(0, 200);
    }
  } catch { /* ignore */ }

  /* ── Coordinates from URL ────────────────────────────────────────────────── */
  let coordinates: string | null = null;
  try {
    const m = window.location.href.match(/@(-?\d+\.?\d+),(-?\d+\.?\d+)/);
    if (m) coordinates = `${m[1]},${m[2]}`;
  } catch { /* ignore */ }

  /* ── Reviews ─────────────────────────────────────────────────────────────── */
  const reviews: Array<{ author: string; rating: number | null; text: string; date: string }> = [];
  try {
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-review-id]')).slice(0, 5);
    for (const card of cards) {
      // Author name — look for the first anchor/button inside the card
      const authorEl =
        card.querySelector<HTMLElement>('a[data-review-id], button[data-review-id]') ??
        card.querySelector<HTMLElement>('[class*="d4r55"]') ??
        card.querySelector<HTMLElement>('a');
      const author = authorEl?.textContent?.trim() ?? '';

      // Star rating
      const starEl = card.querySelector<HTMLElement>('[aria-label*="stars" i],[aria-label*="star" i]');
      const starM  = (starEl?.getAttribute('aria-label') ?? '').match(/(\d+\.?\d*)/);
      const rating = starM ? parseFloat(starM[1]) : null;

      // Review text — try several known class fragments Google uses
      const textEl =
        card.querySelector<HTMLElement>('[data-expandable-section] span') ??
        card.querySelector<HTMLElement>('[class*="wiI7pd"]') ??
        card.querySelector<HTMLElement>('[class*="MyEned"]') ??
        card.querySelector<HTMLElement>('span[jscontroller]');
      const text = textEl?.textContent?.trim() ?? '';

      // Date — usually last small span in the card
      const spans = Array.from(card.querySelectorAll<HTMLElement>('span'));
      const dateEl =
        card.querySelector<HTMLElement>('[class*="rsqaWe"]') ??
        spans[spans.length - 1];
      const date = dateEl?.textContent?.trim() ?? '';

      if (author || text) reviews.push({ author, rating, text, date });
    }
  } catch { /* ignore */ }

  return {
    name, rating: entryRating, reviewCount: entryReviewCount,
    address, phone, website, email, placeUrl, ownerName: null,
    category, location,
    mapCategory, priceLevel, hours, coordinates,
    reviews,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function waitForTabComplete(tabId: number): Promise<void> {
  return new Promise(resolve => {
    chrome.tabs.get(tabId, tab => {
      if (chrome.runtime.lastError || tab.status === 'complete') { resolve(); return; }
      const fn = (id: number, info: chrome.tabs.TabChangeInfo) => {
        if (id === tabId && info.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(fn);
          resolve();
        }
      };
      chrome.tabs.onUpdated.addListener(fn);
    });
  });
}

function delay(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

export function extractBusinessData(_c: string, _l: string): Business[] { return []; }
