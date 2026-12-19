# 📺 RedWhite TV

[![HTML5](https://img.shields.io/badge/HTML5-Structure-d90429?style=flat-square)](#)
[![CSS3](https://img.shields.io/badge/CSS3-Responsive%20UI-141414?style=flat-square)](#)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6%20%26%20HLS.js-d90429?style=flat-square)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-gray?style=flat-square)](LICENSE)

A web-based **M3U / M3U8 IPTV and live stream player** designed with smooth focus navigation, category/search filtering, local playlist caching, favourites management, and stream error recovery.

---

## ✨ Key Features
- 📋 **Playlist Management:** Add custom M3U/M3U8 URLs, switch between saved playlists, and safely delete entries with two-step confirmation.
- 🔍 **Instant Filtering & Search:** Filter channels by group/category (including `★ Favourites`) or search by channel name in real time.
- 🎮 **Smooth Grid & Focus Navigation:** Batch-renders channel cards for responsive scrolling and supports keyboard / directional navigation (`Arrow` keys, `Enter`, `Esc`, `F`).
- ▶️ **HLS & Native Playback:** Uses `hls.js` when supported for `.m3u8` streams with fallback to native HTML5 `<video>`, live status badges, auto-hiding HUD, and retry/next controls on stream errors.
- 💾 **Local Persistence:** Saves active playlist URL, favourites, last viewed channel/filter state, and parsed channel cache in `localStorage`.

---
## 📸 Screenshots

![RedWhite TV Screenshot 1](<Screenshot of RedWhite TV.png>)
![RedWhite TV Screenshot 2](<Screenshot of RedWhite TV (2).png>)

## 🔄 Application Flow
1. ⚡ **Load & Cache:** Reads active URL and cached channel list from `localStorage` for instant initial display, then fetches and parses fresh M3U data in the background.
2. 🗂️ **Browse & Filter:** Updates channel cards dynamically based on selected category and search input.
3. 🎬 **Play & Recover:** Opens the full-screen player modal, initializes stream playback, shows HUD controls, and provides recovery actions if a stream fails.

---

## 📂 Project Structure
- 📄 `index.html` — Main layout, sidebar controls, channel grid, and player modal.
- 🎨 `style.css` — Theme variables, grid/sidebar layout, focus highlights, and responsive rules.
- ⚙️ `app.js` — M3U parser, `localStorage` cache/favourites, virtualized batch rendering, HLS player, and key handler.

---

## 🚀 How to Run
1. 📥 Clone or download the repository.
2. 🌐 Open `index.html` in a browser (or serve via a local web server).
3. 🔗 Enter an M3U/M3U8 playlist URL or pick from saved playlists to start watching.

## 🌐 Live Demo
👉 **[Click here to watch RedWhite TV Live](https://fahad-hassan-joy.github.io/RedWhite-TV/)**
