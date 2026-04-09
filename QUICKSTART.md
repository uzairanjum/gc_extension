# Quick Start Guide

## 🚀 Get Running in 2 Minutes

### Step 1: Build
```bash
cd /Users/uzairanjum/Documents/gc_extension
npm install
npm run build
```

### Step 2: Load in Chrome
1. Open Chrome → `chrome://extensions/`
2. Toggle **Developer mode** (top right)
3. Click **Load unpacked**
4. Select the **`dist/`** folder
5. Done! ✅

### Step 3: Use It
1. Click the extension icon in toolbar
2. Enter:
   - Category: `Restaurants`
   - Location: `San Francisco, CA`
3. Click **Search & Scrape**
4. Wait for results
5. Click **📥 Export as CSV**

## 📁 Output Files

After building, the `dist/` folder contains:
```
dist/
├── manifest.json       ← Extension config
├── popup.html         ← UI
├── popup.js           ← React app
├── content-script.js  ← Scraper
└── icons/             ← Icons
```

## 🔄 Development

Auto-rebuild on changes:
```bash
npm run dev
```

Then reload the extension in Chrome.

## ⚙️ Troubleshooting

**Extension not showing?**
- Make sure you're loading the `dist/` folder, not the root

**No results?**
- Try a simpler search (e.g., "Pizza" in "New York")
- Check that Google Maps loads in a regular browser first

**Need to rebuild?**
```bash
npm run build
# Then reload in chrome://extensions/
```

## 📚 Full Documentation

See `README.md` for detailed info.

---

Happy scraping! 🗺️
