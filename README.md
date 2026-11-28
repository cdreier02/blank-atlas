# Blank Atlas

An installable app for learning where countries are. The map starts as a blank outline
and fills in with colour and printed names as you answer.

**Live:** https://cdreier02.github.io/blank-atlas/

## Modes

- **Explore** – every country coloured in; tap one for its name, capital and position.
- **Find** – you get a name and tap the country, with three tries.
  Switch on **Challenge** to keep the map blank: a right answer flashes and counts, but is
  not filled in, so you can still pick that country by mistake later. The coloured map is
  revealed when the round ends.
- **Name** – a country is highlighted and you pick from four nearby options.
- **Shape** – only the country's outline, with no map around it; pick from four options.
  Switch on **Challenge** (top corner of the map) to type the name instead; it keeps its
  own round and best score. Microstates and small atolls are left out here, since their
  outlines are just blobs at this map's detail.
- **Type** – a country is highlighted and you type its name (small spelling slips are fine).

Oceans, seas, gulfs and straits are named on the map, with more appearing as you zoom in.

Pick the whole world or one of six regions. Anything you miss comes back later in the
round, and the round ends with a list of the ones to drill again.

Progress is saved on the device: every region and mode keeps its own round, so switching
away, or closing the app, picks up where you left off. **Reset** (next to the counter,
tap twice) starts that round over. The list is the 193 UN
members plus Vatican City, Palestine, Kosovo and Taiwan.

## Install on a phone

- **iPhone:** open the live link in Safari → Share → **Add to Home Screen**.
- **Android:** open it in Chrome → menu → **Install app** (or **Add to Home screen**).

It then opens full screen from its own icon and works offline. Progress and best scores
are kept on the device (`localStorage`); nothing is sent anywhere.

## How it is built

Plain static files in `docs/`, no build step:

| File | What it is |
| --- | --- |
| `docs/index.html` | The whole app: markup, styles and script. |
| `docs/atlas-data.js` | Country shapes (TopoJSON) plus names, capitals, regions and label points. |
| `docs/sw.js` | Service worker. Caches everything on first visit. Each time the app is opened or brought back to the front it checks the server; if any file changed, all are refreshed together and the app reloads (or offers an Update button if you are mid-session). Bump `VERSION` only if its `ASSETS` list changes. |
| `docs/manifest.webmanifest`, icons | Home-screen name, colours and icons. |
| `docs/vendor/` | d3 7.9.0 and topojson-client, kept locally so the app runs offline. |

Preview locally with any static server, for example `npx serve docs`.

### Rebuilding the map data

```bash
cd tools
npm install
npm run build:data   # rewrites docs/atlas-data.js
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which publishes `docs/` to GitHub
Pages. The repository's Pages source must be set to **GitHub Actions**.

## Data and credits

- Country shapes: [Natural Earth](https://www.naturalearthdata.com/) (public domain) via
  [world-atlas](https://github.com/topojson/world-atlas) (ISC).
- Country names, capitals and regions: [mledoze/countries](https://github.com/mledoze/countries)
  (ODbL 1.0).
- [D3](https://d3js.org/) and [TopoJSON](https://github.com/topojson/topojson-client) (ISC).

Borders follow the Natural Earth dataset and are a study aid, not a statement on any dispute.
