import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Business } from './types/business';
import { googleMapsScraperService } from './services/googleMapsScraperService';
import { csvExportService, jsonExportService } from './services/csvExportService';

type Phase = 'idle' | 'opening' | 'scrolling' | 'collecting' | 'scraping' | 'done' | 'error';

const PHASES: Phase[] = ['idle', 'opening', 'scrolling', 'collecting', 'scraping', 'done', 'error'];

const App: React.FC = () => {
  const [category,   setCategory]   = useState('');
  const [location,   setLocation]   = useState('');
  const [phase,      setPhase]      = useState<Phase>('idle');
  const [status,     setStatus]     = useState('');
  const [progress,   setProgress]   = useState<{ current: number; total: number; name: string } | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [error,      setError]      = useState('');

  const isLoading = phase !== 'idle' && phase !== 'done' && phase !== 'error';

  const detectPhase = (msg: string): Phase => {
    if (msg.includes('Scrolling'))  return 'scrolling';
    if (msg.includes('Collecting')) return 'collecting';
    if (msg.includes('Visiting') || msg.includes('Found') || msg.includes('Scraping'))
      return 'scraping';
    return 'opening';
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category.trim() || !location.trim()) return;

    setPhase('opening');
    setStatus('Opening Google Maps…');
    setProgress(null);
    setBusinesses([]);
    setError('');

    try {
      const result = await googleMapsScraperService.scrapeBusinesses(
        category.trim(),
        location.trim(),
        (msg) => {
          setStatus(msg);
          setPhase(detectPhase(msg));
        },
        (current, total, name, collected) => {
          setPhase('scraping');
          setProgress({ current, total, name });
          setBusinesses([...collected]);
        }
      );

      if (result.success) {
        setPhase('done');
        if (result.data) setBusinesses(result.data as Business[]);
        setProgress(null);
      } else {
        setPhase('error');
        setError(result.error ?? 'Unknown error');
      }
    } catch (err) {
      setPhase('error');
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  };

  const pct = progress ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <>
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="hdr">
        <span>🗺️</span>
        <h1>Google Business Scraper</h1>
      </div>

      {/* ── Search form ─────────────────────────────────────────────────────── */}
      <div className="s">
        <form onSubmit={handleSearch}>
          <div className="row">
            <div className="fg">
              <label>Category</label>
              <input
                type="text" placeholder="Restaurants, Hotels…"
                value={category} onChange={e => setCategory(e.target.value)}
                disabled={isLoading}
              />
            </div>
            <div className="fg">
              <label>Location</label>
              <input
                type="text" placeholder="Lahore, NYC…"
                value={location} onChange={e => setLocation(e.target.value)}
                disabled={isLoading}
              />
            </div>
            <button
              type="submit" className="btn-go"
              disabled={isLoading || !category.trim() || !location.trim()}
            >
              {isLoading ? '⏳' : '🔍 Go'}
            </button>
          </div>
        </form>
      </div>

      {/* ── Phase steps ─────────────────────────────────────────────────────── */}
      {isLoading && (
        <div className="s">
          <div className="phases">
            {(['opening', 'scrolling', 'collecting', 'scraping'] as Phase[]).map(p => (
              <div
                key={p}
                className={`ph ${
                  phase === p
                    ? 'active'
                    : PHASES.indexOf(phase) > PHASES.indexOf(p)
                    ? 'done'
                    : ''
                }`}
              >
                {p === 'opening'    ? '1. Open Maps'  :
                 p === 'scrolling'  ? '2. Load All'   :
                 p === 'collecting' ? '3. Read List'  :
                                     '4. Scrape Each'}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Live status ─────────────────────────────────────────────────────── */}
      {isLoading && (
        <div className="s">
          <div className="status-row">
            <div className="spinner" />
            <div className="status-txt">
              {progress
                ? `Scraping ${progress.current} / ${progress.total}: ${progress.name}`
                : status}
            </div>
          </div>

          {progress && (
            <div className="pbar-wrap">
              <div className="pbar-track">
                <div className="pbar-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="pbar-info">
                <span>{progress.current} done · {progress.total - progress.current} left</span>
                <span>{pct}%</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Alerts ──────────────────────────────────────────────────────────── */}
      {phase === 'error' && (
        <div className="s">
          <div className="alert err">❌ {error}</div>
          <button className="btn-retry" onClick={() => setPhase('idle')}>↩ Try Again</button>
        </div>
      )}
      {phase === 'done' && (
        <div className="s">
          <div className="alert ok">✅ Done! {businesses.length} businesses scraped</div>
        </div>
      )}

      {/* ── Results table + CSV ─────────────────────────────────────────────── */}
      {businesses.length > 0 && (
        <div className="s">
          <div className="res-hdr">
            <div>
              <span className="res-lbl">Results</span>
              <span className="badge">{businesses.length}{isLoading ? ' so far' : ''}</span>
            </div>
            {!isLoading && (
              <div className="export-btns">
                <button
                  className="btn-csv"
                  onClick={() =>
                    csvExportService.downloadCSV(
                      csvExportService.generateCSV(businesses),
                      category,
                      location
                    )
                  }
                >
                  📥 CSV
                </button>
                <button
                  className="btn-json"
                  onClick={() => jsonExportService.downloadJSON(businesses, category, location)}
                >
                  {'{ }'} JSON
                </button>
              </div>
            )}
          </div>

          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Name</th>
                  <th>⭐</th>
                  <th>Reviews</th>
                  <th>Phone</th>
                  <th>Website</th>
                  <th>Address</th>
                </tr>
              </thead>
              <tbody>
                {businesses.map((b, i) => (
                  <tr
                    key={i}
                    className={isLoading && progress?.name === b.name ? 'cur' : ''}
                  >
                    <td className="dim">{i + 1}</td>
                    <td title={b.name}><strong>{b.name}</strong></td>
                    <td>{b.rating ?? <span className="dim">—</span>}</td>
                    <td>{b.reviewCount?.toLocaleString() ?? <span className="dim">—</span>}</td>
                    <td>
                      {b.phone
                        ? <a href={`tel:${b.phone}`}>{b.phone}</a>
                        : <span className="dim">—</span>}
                    </td>
                    <td>
                      {b.website
                        ? (() => {
                            try {
                              return (
                                <a href={b.website!} target="_blank" rel="noopener noreferrer">
                                  {new URL(b.website!).hostname.replace('www.', '')}
                                </a>
                              );
                            } catch {
                              return <span className="dim">—</span>;
                            }
                          })()
                        : <span className="dim">—</span>}
                    </td>
                    <td title={b.address ?? ''}>{b.address ?? <span className="dim">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="tip">⚠️ Keep this popup open while scraping</div>
    </>
  );
};

const container = document.getElementById('root');
if (container) createRoot(container).render(<App />);
