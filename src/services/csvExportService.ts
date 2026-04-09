import { Business } from '../types/business';

// ─── CSV ──────────────────────────────────────────────────────────────────────
export const csvExportService = {
  generateCSV(businesses: Business[]): string {
    const headers = [
      'Name', 'Rating', 'Review Count',
      'Address', 'Phone', 'Website', 'Email',
      'Map Category', 'Price Level', 'Hours', 'Coordinates',
      'Place URL', 'Owner Name', 'Category', 'Location',
      'Top Review 1 – Author', 'Top Review 1 – Stars', 'Top Review 1 – Text', 'Top Review 1 – Date',
      'Top Review 2 – Author', 'Top Review 2 – Stars', 'Top Review 2 – Text', 'Top Review 2 – Date',
      'Top Review 3 – Author', 'Top Review 3 – Stars', 'Top Review 3 – Text', 'Top Review 3 – Date',
    ];

    const rows = businesses.map(b => {
      const base = [
        esc(b.name),
        b.rating?.toString()      ?? '',
        b.reviewCount?.toString() ?? '',
        esc(b.address      ?? ''),
        esc(b.phone        ?? ''),
        esc(b.website      ?? ''),
        esc(b.email        ?? ''),
        esc(b.mapCategory  ?? ''),
        esc(b.priceLevel   ?? ''),
        esc(b.hours        ?? ''),
        esc(b.coordinates  ?? ''),
        esc(b.placeUrl     ?? ''),
        esc(b.ownerName    ?? ''),
        esc(b.category     ?? ''),
        esc(b.location     ?? ''),
      ];

      // Up to 3 reviews inlined as columns
      for (let i = 0; i < 3; i++) {
        const r = b.reviews?.[i];
        base.push(
          esc(r?.author ?? ''),
          r?.rating?.toString() ?? '',
          esc(r?.text   ?? ''),
          esc(r?.date   ?? ''),
        );
      }
      return base;
    });

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  },

  downloadCSV(csvContent: string, category: string, location: string): void {
    const ts       = new Date().toISOString().split('T')[0];
    const filename = `businesses_${san(category)}_${san(location)}_${ts}.csv`;
    triggerDownload(
      new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' }),
      filename
    );
  },
};

// ─── JSON ─────────────────────────────────────────────────────────────────────
export const jsonExportService = {
  downloadJSON(businesses: Business[], category: string, location: string): void {
    const ts       = new Date().toISOString().split('T')[0];
    const filename = `businesses_${san(category)}_${san(location)}_${ts}.json`;
    const payload  = JSON.stringify(businesses, null, 2);
    triggerDownload(
      new Blob([payload], { type: 'application/json' }),
      filename
    );
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function triggerDownload(blob: Blob, filename: string): void {
  const url  = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), {
    href: url, download: filename, style: 'display:none',
  });
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function esc(value: string): string {
  if (!value) return '';
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function san(value: string): string {
  return value.replace(/[^a-z0-9]/gi, '_').toLowerCase().substring(0, 30);
}
