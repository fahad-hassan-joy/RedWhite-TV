# 📺 RedWhite TV

[![HTML5](https://img.shields.io/badge/HTML5-Structure-d90429?style=for-the-badge&logo=html5&logoColor=white)](#)
[![CSS3](https://img.shields.io/badge/CSS3-Responsive%20UI-141414?style=for-the-badge&logo=css3&logoColor=white)](#)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6%20%26%20HLS.js-d90429?style=for-the-badge&logo=javascript&logoColor=white)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-gray?style=for-the-badge)](LICENSE)

> **M3U / M3U8 IPTV & Live Stream Player** — Smooth directional focus navigation, real-time category/search filtering, `localStorage` caching & favourites, and automatic stream error recovery.

---

## ✨ Key Features

* **Playlist Management:** Add custom M3U/M3U8 URLs, switch saved playlists, and delete entries with two-step confirmation
* **Instant Filtering & Search:** Filter by group/category (including `★ Favourites`) or search by channel name in real time
* **Smooth Grid & Focus Navigation:** Batch-rendered channel cards with keyboard & directional control (`Arrow` keys, `Enter`, `Esc`, `F`)
* **HLS & Native Playback:** `hls.js` support for `.m3u8` streams with HTML5 `<video>` fallback, live badges, auto-hiding HUD, and retry/next recovery
* **Local Persistence:** Stores active playlist URL, favourites, last channel/filter state, and parsed channel cache in `localStorage`

---

## 🔄 Application Flow

```text
[1. Load & Cache]  ──▶  localStorage instant UI + background M3U fetch & parse
        │
        ▼
[2. Browse & Filter] ──▶  Live category/favourite tabs & real-time search
        │
        ▼
[3. Play & Recover]  ──▶  Full-screen modal, HLS/video playback, HUD & error recovery
```

---

## 🛠️ Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Markup** | HTML5 (`index.html`) | Main layout, sidebar controls, channel grid, player modal |
| **Styling** | CSS3 (`style.css`) | Theme tokens, grid/sidebar layout, focus states, responsive rules |
| **Logic & Media** | JavaScript (ES6+), `hls.js`, HTML5 `<video>` | M3U parser, batch rendering, `localStorage` state, stream & key handling |

---

## 📁 Project Structure

```text
RedWhite-TV/
├── index.html
├── style.css
└── app.js
```

---

## 🚀 Quick Start

1. Clone or download the repository
2. Open `index.html` in a browser (or serve via a local web server)
3. Enter an M3U/M3U8 playlist URL or choose a saved playlist to start watching
