const ACTIVE_URL_KEY = "redwhite_tv_active_url";
const SAVED_LIST_KEY = "redwhite_tv_saved_playlists";
const DEFAULT_PLAYLIST = "https://iptv-org.github.io/iptv/index.m3u";
const BATCH_SIZE = 150;
const MAX_DOM_CARDS = 450;
const LAST_VIEW_KEY = "redwhite_tv_last_view";
const FAV_KEY = "redwhite_tv_favourites";
const CACHE_KEY = "redwhite_tv_playlist_cache";
const FAV_CAT = "\u2605 Favourites";
const LONG_PRESS_MS = 600;

let allChannels = [];
let filteredChannels = [];
let startIndex = 0;
let endIndex = 0;
let categories = ["All"];
let activeCategory = "All";
let savedPlaylists = [];
let currentPlayingIndex = -1;
let savedGridScrollTop = 0;
let hlsInstance = null;
let hudTimer = null;
let streamErrorShown = false;
let scrollLocked = false;
let lockedScrollValue = 0;
let playerHistoryPushed = false;
let pendingRestore = null;
let favSet = new Set();
let favDirty = false;
let fetchToken = 0;
let flashTimer = null;
let enterCard = null;
let enterTimer = null;
let enterLong = false;
let deleteArmed = false;
let deleteTimer = null;

const m3uInput = document.getElementById("m3uInput");
const loadM3uBtn = document.getElementById("loadM3uBtn");
const savedPlaylistsSelect = document.getElementById("savedPlaylistsSelect");
const categoryList = document.getElementById("categoryList");
const searchInput = document.getElementById("searchInput");
const statusText = document.getElementById("statusText");
const channelGrid = document.getElementById("channelGrid");

const playerModal = document.getElementById("playerModal");
const videoPlayer = document.getElementById("videoPlayer");
const playerTopBar = document.getElementById("playerTopBar");
const playerStateBadge = document.getElementById("playerStateBadge");
const playerHud = document.getElementById("playerHud");
const nowPlayingTitle = document.getElementById("nowPlayingTitle");
const prevChannelBtn = document.getElementById("prevChannelBtn");
const nextChannelBtn = document.getElementById("nextChannelBtn");
const favBtn = document.getElementById("favBtn");
const toggleMuteBtn = document.getElementById("toggleMuteBtn");
const deletePlaylistBtn = document.getElementById("deletePlaylistBtn");
const closePlayerBtn = document.getElementById("closePlayerBtn");

const streamErrorBox = document.getElementById("streamErrorBox");
const streamErrorMessage = document.getElementById("streamErrorMessage");
const retryStreamBtn = document.getElementById("retryStreamBtn");
const errorNextBtn = document.getElementById("errorNextBtn");
const errorCloseBtn = document.getElementById("errorCloseBtn");

function initApp() {
  loadSavedList();
  loadFavourites();
  const activeUrl = localStorage.getItem(ACTIVE_URL_KEY) || savedPlaylists[0] || DEFAULT_PLAYLIST;
  m3uInput.value = activeUrl;
  try {
    const rawView = localStorage.getItem(LAST_VIEW_KEY);
    const v = rawView ? JSON.parse(rawView) : null;
    if (v && v.url === activeUrl) pendingRestore = v;
  } catch (e) {
    pendingRestore = null;
  }
  renderSavedDropdown(activeUrl);
  attachEvents();
  fetchPlaylist(activeUrl);
}

function loadSavedList() {
  try {
    const raw = localStorage.getItem(SAVED_LIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    savedPlaylists = Array.isArray(parsed) && parsed.length > 0 ? parsed : [DEFAULT_PLAYLIST];
  } catch (e) {
    savedPlaylists = [DEFAULT_PLAYLIST];
  }
}

function savePlaylistToStorage(url) {
  const updated = [url];
  for (let i = 0; i < savedPlaylists.length; i++) {
    if (savedPlaylists[i] !== url) {
      updated.push(savedPlaylists[i]);
    }
  }
  savedPlaylists = updated.slice(0, 15);
  localStorage.setItem(SAVED_LIST_KEY, JSON.stringify(savedPlaylists));
  localStorage.setItem(ACTIVE_URL_KEY, url);
  renderSavedDropdown(url);
}

function renderSavedDropdown(selectedUrl) {
  savedPlaylistsSelect.innerHTML = "";
  for (let i = 0; i < savedPlaylists.length; i++) {
    const url = savedPlaylists[i];
    const opt = document.createElement("option");
    opt.value = url;
    opt.textContent = "Saved #" + (i + 1) + ": " + url;
    if (url === selectedUrl) {
      opt.selected = true;
    }
    savedPlaylistsSelect.appendChild(opt);
  }
}

function disarmDelete() {
  deleteArmed = false;
  clearTimeout(deleteTimer);
  deletePlaylistBtn.textContent = "Delete Selected";
  deletePlaylistBtn.classList.remove("btn-danger");
}

function onDeletePlaylistClick() {
  if (!deleteArmed) {
    deleteArmed = true;
    deletePlaylistBtn.textContent = "Press again to confirm";
    deletePlaylistBtn.classList.add("btn-danger");
    clearTimeout(deleteTimer);
    deleteTimer = setTimeout(disarmDelete, 3000);
    return;
  }
  disarmDelete();
  deleteSelectedPlaylist();
}

function deleteSelectedPlaylist() {
  const url = savedPlaylistsSelect.value;
  if (!url) return;

  if (savedPlaylists.length <= 1) {
    flashStatus("Last playlist can't be deleted");
    return;
  }

  const activeUrl = localStorage.getItem(ACTIVE_URL_KEY) || m3uInput.value.trim();
  savedPlaylists = savedPlaylists.filter(function (u) { return u !== url; });
  try {
    localStorage.setItem(SAVED_LIST_KEY, JSON.stringify(savedPlaylists));
    const rawCache = localStorage.getItem(CACHE_KEY);
    if (rawCache && JSON.parse(rawCache).url === url) localStorage.removeItem(CACHE_KEY);
    const rawView = localStorage.getItem(LAST_VIEW_KEY);
    if (rawView && JSON.parse(rawView).url === url) localStorage.removeItem(LAST_VIEW_KEY);
  } catch (e) {}

  if (url === activeUrl) {
    const next = savedPlaylists[0];
    m3uInput.value = next;
    localStorage.setItem(ACTIVE_URL_KEY, next);
    renderSavedDropdown(next);
    fetchPlaylist(next);
  } else {
    renderSavedDropdown(activeUrl);
  }

  setFocus(deletePlaylistBtn);
  flashStatus("Playlist deleted");
}

function triggerLoadPlaylist() {
  const url = m3uInput.value.trim();
  if (!url) {
    statusText.textContent = "Enter a valid M3U URL";
    return;
  }
  savePlaylistToStorage(url);
  fetchPlaylist(url);
}

function attachEvents() {
  loadM3uBtn.addEventListener("click", function () {
    triggerLoadPlaylist();
  });

  m3uInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.keyCode === 13) {
      e.preventDefault();
      m3uInput.blur();
      triggerLoadPlaylist();
      setFocus(loadM3uBtn);
    }
  });

  searchInput.addEventListener("input", function () {
    applyFilters();
  });

  searchInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.keyCode === 13) {
      e.preventDefault();
      searchInput.blur();
      applyFilters();
      const firstCard = channelGrid.querySelector(".channel-card");
      if (firstCard) {
        setFocus(firstCard);
      }
    }
  });

  deletePlaylistBtn.addEventListener("click", onDeletePlaylistClick);

  savedPlaylistsSelect.addEventListener("change", function () {
    disarmDelete();
    const chosenUrl = savedPlaylistsSelect.value;
    if (!chosenUrl) return;
    m3uInput.value = chosenUrl;
    localStorage.setItem(ACTIVE_URL_KEY, chosenUrl);
    fetchPlaylist(chosenUrl);
  });

  channelGrid.addEventListener("scroll", function () {
    if (scrollLocked) {
      if (channelGrid.scrollTop !== lockedScrollValue) {
        channelGrid.scrollTop = lockedScrollValue;
      }
      return;
    }
    if (!playerModal.classList.contains("hidden")) return;
    if (channelGrid.scrollTop + channelGrid.clientHeight >= channelGrid.scrollHeight - 300) {
      appendNextBatch();
    } else if (channelGrid.scrollTop <= 100 && startIndex > 0) {
      prependPrevBatch();
    }
  });

  prevChannelBtn.addEventListener("click", function () {
    playChannelByOffset(-1);
  });

  nextChannelBtn.addEventListener("click", function () {
    playChannelByOffset(1);
  });

  toggleMuteBtn.addEventListener("click", function () {
    videoPlayer.muted = !videoPlayer.muted;
    toggleMuteBtn.textContent = videoPlayer.muted ? "Unmute" : "Mute";
    showHud();
  });

  favBtn.addEventListener("click", function () {
    const ch = filteredChannels[currentPlayingIndex];
    if (!ch) return;
    const added = toggleFavorite(ch);
    favDirty = true;
    updateFavBtn();
    const card = getCardByIndex(currentPlayingIndex);
    if (card) card.classList.toggle("is-fav", added);
    showHud();
  });

  retryStreamBtn.addEventListener("click", function () {
    const ch = filteredChannels[currentPlayingIndex];
    if (!ch) return;
    startStream(ch.url);
    showHud();
  });

  errorNextBtn.addEventListener("click", function () {
    playChannelByOffset(1);
  });

  errorCloseBtn.addEventListener("click", function () {
    closePlayer();
  });

  channelGrid.addEventListener("contextmenu", function (e) {
    const card = e.target.closest ? e.target.closest(".channel-card") : null;
    if (card) {
      e.preventDefault();
      toggleFavForCard(card);
    }
  });

  document.addEventListener("keyup", function (e) {
    if (e.key === "Enter" || e.keyCode === 13) endEnterPress();
  });

  closePlayerBtn.addEventListener("click", function () {
    closePlayer();
  });

  videoPlayer.addEventListener("click", function () {
    showHud();
  });

  videoPlayer.addEventListener("playing", function () {
    hideStreamError();
    playerStateBadge.textContent = "LIVE";
    showHud();
  });

  videoPlayer.addEventListener("waiting", function () {
    if (!streamErrorShown) {
      playerStateBadge.textContent = "LOADING";
    }
  });

  videoPlayer.addEventListener("error", function () {
    if (playerModal.classList.contains("hidden") || !filteredChannels[currentPlayingIndex]) return;
    const mediaErr = videoPlayer.error;
    let reason = "Stream source could not be loaded or is offline.";
    if (mediaErr) {
      if (mediaErr.code === 1) reason = "Stream playback was aborted.";
      else if (mediaErr.code === 2) reason = "Network error while loading stream.";
      else if (mediaErr.code === 3) reason = "Stream decoding failed or format is unsupported.";
      else if (mediaErr.code === 4) reason = "Stream URL or media format is not supported.";
    }
    showStreamError(reason);
  });

  document.addEventListener("keydown", handleKeyDown);

  window.addEventListener("popstate", function () {
    if (!playerModal.classList.contains("hidden")) {
      playerHistoryPushed = false;
      closePlayer(true);
    }
  });
}

function hideStreamError() {
  streamErrorShown = false;
  streamErrorBox.classList.add("hidden");
  nowPlayingTitle.classList.remove("is-error");
  const ch = filteredChannels[currentPlayingIndex];
  if (ch) {
    nowPlayingTitle.textContent = ch.name + " (" + ch.group + ")";
  }
}

function showStreamError(detailMsg) {
  if (playerModal.classList.contains("hidden") || !filteredChannels[currentPlayingIndex]) return;
  const ch = filteredChannels[currentPlayingIndex];
  streamErrorShown = true;
  playerStateBadge.textContent = "ERROR";
  nowPlayingTitle.classList.add("is-error");
  nowPlayingTitle.textContent = ch.name + " - Stream Unavailable";
  streamErrorMessage.textContent = detailMsg || "Unable to play this stream right now.";
  streamErrorBox.classList.remove("hidden");
  playerHud.style.display = "flex";
  playerTopBar.style.display = "flex";
  clearTimeout(hudTimer);
  setFocus(retryStreamBtn);
}

function chKey(ch) {
  return ch.name + "|" + ch.url;
}

function listSignature(list) {
  let h = 5381;
  for (let i = 0; i < list.length; i++) {
    const t = list[i].name + list[i].url;
    for (let j = 0; j < t.length; j++) {
      h = ((h << 5) + h + t.charCodeAt(j)) | 0;
    }
  }
  return list.length + ":" + h;
}

function readCache(url) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || obj.url !== url || !Array.isArray(obj.ch) || obj.ch.length === 0) return null;
    const list = new Array(obj.ch.length);
    for (let i = 0; i < obj.ch.length; i++) {
      const a = obj.ch[i];
      list[i] = { name: a[0], logo: a[1], group: a[2], url: a[3] };
    }
    return { list: list, sig: obj.sig };
  } catch (e) {
    return null;
  }
}

function writeCache(url, list, sig) {
  try {
    const ch = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      ch[i] = [list[i].name, list[i].logo, list[i].group, list[i].url];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify({ url: url, t: Date.now(), sig: sig, ch: ch }));
  } catch (e) {
    try { localStorage.removeItem(CACHE_KEY); } catch (e2) {}
  }
}

async function downloadText(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Network error");
    return await response.text();
  } catch (err) {
    const proxyRes = await fetch("https://corsproxy.io/?" + encodeURIComponent(url));
    if (!proxyRes.ok) throw new Error("Proxy error");
    return await proxyRes.text();
  }
}

async function fetchPlaylist(url) {
  const token = ++fetchToken;
  const cached = readCache(url);
  let showedCache = false;

  if (cached) {
    setChannels(cached.list);
    showedCache = true;
    statusText.textContent = filteredChannels.length + " channels (updating...)";
  } else {
    statusText.textContent = "Loading playlist...";
    channelGrid.innerHTML = '<div class="empty-state">Loading channels...</div>';
  }

  try {
    const text = await downloadText(url);
    if (token !== fetchToken) return;

    const parsed = parseM3UText(text);
    if (parsed.length === 0) throw new Error("Empty playlist");
    const sig = listSignature(parsed);

    if (showedCache) {
      if (sig !== cached.sig) {
        writeCache(url, parsed, sig);
        applyFreshData(parsed);
      }
      updateStatus();
    } else {
      writeCache(url, parsed, sig);
      setChannels(parsed);
    }
  } catch (err) {
    if (token !== fetchToken) return;
    if (showedCache) {
      flashStatus("Offline - showing saved list");
      return;
    }
    allChannels = [];
    filteredChannels = [];
    categories = ["All", FAV_CAT];
    renderCategories();
    renderChannels();
    statusText.textContent = "Failed to load M3U";
  }
}

function parseM3UText(content) {
  const lines = content.split(/\r?\n/);
  const parsed = [];

  let currentName = "";
  let currentLogo = "";
  let currentGroup = "General";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF:")) {
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const commaIndex = line.lastIndexOf(",");

      currentGroup = groupMatch && groupMatch[1].trim() ? groupMatch[1].trim() : "General";
      currentLogo = logoMatch && logoMatch[1].trim() ? logoMatch[1].trim() : "";
      currentName = commaIndex !== -1 ? line.slice(commaIndex + 1).trim() : "Unnamed Channel";
    } else if (!line.startsWith("#")) {
      parsed.push({
        name: currentName || "Unnamed Channel",
        logo: currentLogo,
        group: currentGroup,
        url: line
      });
      currentName = "";
      currentLogo = "";
      currentGroup = "General";
    }
  }
  return parsed;
}

function buildCategories(list) {
  const catSet = new Set(["All", FAV_CAT]);
  for (let i = 0; i < list.length; i++) {
    const rawGroups = list[i].group.split(";");
    for (let g = 0; g < rawGroups.length; g++) {
      const cleanGroup = rawGroups[g].trim();
      if (cleanGroup) catSet.add(cleanGroup);
    }
  }
  return Array.from(catSet);
}

function setChannels(parsed) {
  allChannels = parsed;
  categories = buildCategories(parsed);
  activeCategory = "All";

  const restore = pendingRestore;
  pendingRestore = null;
  if (restore) {
    if (categories.indexOf(restore.cat) !== -1) activeCategory = restore.cat;
    searchInput.value = restore.q || "";
  }

  renderCategories();
  applyFilters();

  if (restore && restore.idx >= 0 && restore.idx < filteredChannels.length) {
    restoreViewToIndex(restore.idx);
  }
}

function getAnchorIndex() {
  const focused = channelGrid.querySelector(".channel-card.tv-focused");
  if (focused) return parseInt(focused.dataset.index, 10);
  const gridTop = channelGrid.getBoundingClientRect().top;
  const cards = channelGrid.querySelectorAll(".channel-card");
  for (let i = 0; i < cards.length; i++) {
    if (cards[i].getBoundingClientRect().top >= gridTop) return parseInt(cards[i].dataset.index, 10);
  }
  return -1;
}

function applyFreshData(parsed) {
  if (!playerModal.classList.contains("hidden")) return;
  if (document.activeElement === m3uInput) return;

  const anchorIdx = getAnchorIndex();
  const anchorKey = anchorIdx >= 0 && filteredChannels[anchorIdx] ? chKey(filteredChannels[anchorIdx]) : null;

  const f = document.querySelector(".tv-focused");
  let keep = null;
  if (f && !f.classList.contains("channel-card")) {
    keep = f.id ? { id: f.id } : { cat: f.dataset.cat };
  }

  const keepCat = activeCategory;
  allChannels = parsed;
  categories = buildCategories(parsed);
  activeCategory = categories.indexOf(keepCat) !== -1 ? keepCat : "All";

  renderCategories();
  applyFilters();

  if (anchorKey && !keep) {
    const newIdx = filteredChannels.findIndex(function (c) { return chKey(c) === anchorKey; });
    if (newIdx >= 0) restoreViewToIndex(newIdx);
  }
  if (keep) {
    const el = keep.id
      ? document.getElementById(keep.id)
      : Array.prototype.find.call(categoryList.children, function (b) { return b.dataset.cat === keep.cat; });
    if (el) setFocus(el);
  }
}

function loadFavourites() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    favSet = new Set(Array.isArray(arr) ? arr : []);
  } catch (e) {
    favSet = new Set();
  }
}

function countFavourites() {
  let n = 0;
  for (let i = 0; i < allChannels.length; i++) {
    if (favSet.has(chKey(allChannels[i]))) n++;
  }
  return n;
}

function categoryLabel(cat) {
  return cat === FAV_CAT ? FAV_CAT + " (" + countFavourites() + ")" : cat;
}

function updateFavCategoryLabel() {
  const btn = Array.prototype.find.call(categoryList.children, function (b) {
    return b.dataset.cat === FAV_CAT;
  });
  if (btn) btn.textContent = categoryLabel(FAV_CAT);
}

function toggleFavorite(ch) {
  if (!ch) return false;
  let added;
  const key = chKey(ch);
  if (favSet.has(key)) {
    favSet.delete(key);
    added = false;
  } else {
    favSet.add(key);
    added = true;
  }
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(favSet)));
  } catch (e) {}
  updateFavCategoryLabel();
  return added;
}

function toggleFavForCard(card) {
  if (!card) return;
  const idx = parseInt(card.dataset.index, 10);
  const ch = filteredChannels[idx];
  if (!ch) return;

  const added = toggleFavorite(ch);
  card.classList.toggle("is-fav", added);

  if (!added && activeCategory === FAV_CAT) {
    refreshFavView(idx);
  }
  flashStatus((added ? "\u2605 Added: " : "\u2606 Removed: ") + ch.name);
}

function refreshFavView(idx) {
  const top = channelGrid.scrollTop;
  applyFilters();
  channelGrid.scrollTop = top;
  if (filteredChannels.length > 0) {
    const target = getCardByIndex(Math.min(idx, filteredChannels.length - 1));
    if (target) setFocus(target);
  }
}

function updateFavBtn() {
  const ch = filteredChannels[currentPlayingIndex];
  favBtn.textContent = ch && favSet.has(chKey(ch)) ? "\u2605 Saved" : "\u2606 Favourite";
}

function updateStatus() {
  statusText.textContent = filteredChannels.length + " channels";
}

function flashStatus(msg) {
  statusText.textContent = msg;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(updateStatus, 1800);
}

function startEnterPress(card) {
  enterCard = card;
  enterLong = false;
  clearTimeout(enterTimer);
  enterTimer = setTimeout(function () {
    enterLong = true;
    toggleFavForCard(enterCard);
  }, LONG_PRESS_MS);
}

function endEnterPress() {
  if (!enterCard) return;
  clearTimeout(enterTimer);
  const card = enterCard;
  const wasLong = enterLong;
  enterCard = null;
  enterLong = false;
  if (!wasLong && document.body.contains(card)) card.click();
}

function restoreViewToIndex(index) {
  let card = getCardByIndex(index);
  if (!card) {
    renderWindowAround(index);
    card = getCardByIndex(index);
  }
  if (!card) return;
  centerCardInGrid(card);
  const prev = document.querySelector(".tv-focused");
  if (prev) prev.classList.remove("tv-focused");
  card.classList.add("tv-focused");
  card.focus({ preventScroll: true });
}

function saveLastView(index) {
  try {
    localStorage.setItem(LAST_VIEW_KEY, JSON.stringify({
      url: m3uInput.value.trim(),
      cat: activeCategory,
      q: searchInput.value.trim(),
      idx: index
    }));
  } catch (e) {}
}

function renderCategories() {
  categoryList.innerHTML = "";

  for (let i = 0; i < categories.length; i++) {
    const cat = categories[i];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "focusable cat-btn" + (cat === activeCategory ? " active" : "");
    btn.dataset.cat = cat;
    btn.textContent = categoryLabel(cat);

    btn.addEventListener("click", function () {
      activeCategory = cat;
      renderCategories();
      applyFilters();
      btn.scrollIntoView({ block: "nearest", inline: "center" });
    });

    categoryList.appendChild(btn);
  }
}

function applyFilters() {
  const query = searchInput.value.trim().toLowerCase();
  const list = [];

  for (let i = 0; i < allChannels.length; i++) {
    const ch = allChannels[i];
    const chGroups = ch.group.split(";").map(function (item) {
      return item.trim();
    });
    const matchCat = activeCategory === "All" ||
      (activeCategory === FAV_CAT ? favSet.has(chKey(ch)) : chGroups.includes(activeCategory));
    const matchSearch = !query || ch.name.toLowerCase().includes(query);

    if (matchCat && matchSearch) {
      list.push(ch);
    }
  }

  filteredChannels = list;
  renderChannels();
  updateStatus();
}

function buildChannelCard(index) {
  const ch = filteredChannels[index];
  const card = document.createElement("div");
  card.className = "focusable channel-card";
  card.dataset.index = index;
  card.tabIndex = 0;
  if (favSet.has(chKey(ch))) card.classList.add("is-fav");

  if (ch.logo) {
    const img = document.createElement("img");
    img.className = "channel-logo";
    img.src = ch.logo;
    img.alt = ch.name;
    img.loading = "lazy";
    img.onerror = function () {
      const fb = createFallbackBadge(ch.name);
      img.replaceWith(fb);
    };
    card.appendChild(img);
  } else {
    card.appendChild(createFallbackBadge(ch.name));
  }

  const title = document.createElement("div");
  title.className = "channel-title";
  title.textContent = ch.name;

  const group = document.createElement("div");
  group.className = "channel-group";
  group.textContent = ch.group;

  card.appendChild(title);
  card.appendChild(group);

  card.addEventListener("click", function () {
    openPlayer(index);
  });

  return card;
}

function trimTopCardsIfNeeded() {
  while (channelGrid.children.length > MAX_DOM_CARDS && startIndex < endIndex - BATCH_SIZE) {
    channelGrid.removeChild(channelGrid.firstElementChild);
    startIndex++;
  }
}

function trimBottomCardsIfNeeded() {
  while (channelGrid.children.length > MAX_DOM_CARDS && endIndex > startIndex + BATCH_SIZE) {
    channelGrid.removeChild(channelGrid.lastElementChild);
    endIndex--;
  }
}

function renderChannels() {
  const isSearchingNow = document.activeElement === searchInput;

  channelGrid.innerHTML = "";
  channelGrid.scrollTop = 0;
  startIndex = 0;
  endIndex = 0;

  if (filteredChannels.length === 0) {
    channelGrid.innerHTML = activeCategory === FAV_CAT
      ? '<div class="empty-state">No favourites yet. Hold OK on a channel (or press F) to add it.</div>'
      : '<div class="empty-state">No channels found. Paste an M3U link on the left.</div>';
    if (!isSearchingNow) {
      setFocus(loadM3uBtn);
    }
    return;
  }

  appendNextBatch();

  if (!isSearchingNow) {
    const firstCard = channelGrid.querySelector(".channel-card");
    if (firstCard) {
      setFocus(firstCard);
    }
  }
}

function appendNextBatch() {
  if (endIndex >= filteredChannels.length) return;

  const nextEnd = Math.min(endIndex + BATCH_SIZE, filteredChannels.length);
  const fragment = document.createDocumentFragment();

  for (let i = endIndex; i < nextEnd; i++) {
    fragment.appendChild(buildChannelCard(i));
  }

  channelGrid.appendChild(fragment);
  endIndex = nextEnd;
  trimTopCardsIfNeeded();
}

function prependPrevBatch() {
  if (startIndex <= 0) return;

  const nextStart = Math.max(startIndex - BATCH_SIZE, 0);
  const fragment = document.createDocumentFragment();

  for (let i = nextStart; i < startIndex; i++) {
    fragment.appendChild(buildChannelCard(i));
  }

  channelGrid.insertBefore(fragment, channelGrid.firstChild);
  startIndex = nextStart;
  trimBottomCardsIfNeeded();
}

function createFallbackBadge(name) {
  const badge = document.createElement("div");
  badge.className = "channel-logo-fallback";
  badge.textContent = (name || "TV").slice(0, 2).toUpperCase();
  return badge;
}

function openPlayer(index) {
  if (index < 0 || index >= filteredChannels.length) return;

  if (playerModal.classList.contains("hidden")) {
    savedGridScrollTop = channelGrid.scrollTop;
    history.pushState({ rwPlayer: true }, "");
    playerHistoryPushed = true;
  }

  currentPlayingIndex = index;
  saveLastView(index);
  const ch = filteredChannels[index];

  playerModal.classList.remove("hidden");
  hideStreamError();
  playerStateBadge.textContent = "LOADING";
  nowPlayingTitle.textContent = ch.name + " (" + ch.group + ")";
  updateFavBtn();
  startStream(ch.url);
  showHud();
  setFocus(nextChannelBtn);
}

function startStream(url) {
  destroyHls();
  hideStreamError();
  playerStateBadge.textContent = "LOADING";
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();

  if (!url) {
    showStreamError("No stream URL found for this channel.");
    return;
  }

  const isHlsUrl = url.toLowerCase().includes(".m3u8");

  if (typeof Hls !== "undefined" && Hls.isSupported() && isHlsUrl) {
    hlsInstance = new Hls({
      enableWorker: true,
      lowLatencyMode: false,
      backBufferLength: 30,
      maxBufferLength: 20
    });
    hlsInstance.loadSource(url);
    hlsInstance.attachMedia(videoPlayer);
    hlsInstance.on(Hls.Events.MANIFEST_PARSED, function () {
      videoPlayer.play().catch(function () {
        showStreamError("Playback blocked or stream could not start.");
      });
    });
    hlsInstance.on(Hls.Events.ERROR, function (event, data) {
      if (data && data.fatal) {
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          showStreamError("Network error or stream link is offline.");
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          showStreamError("Media stream error occurred while decoding.");
        } else {
          showStreamError("Fatal HLS stream error (" + (data.details || "unknown") + ").");
        }
      }
    });
  } else {
    videoPlayer.src = url;
    videoPlayer.play().catch(function () {
      showStreamError("Unable to play stream. Format may be unsupported or offline.");
    });
  }
}

function destroyHls() {
  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = null;
  }
}

function renderWindowAround(index) {
  const s = Math.max(0, index - BATCH_SIZE);
  const e = Math.min(filteredChannels.length, index + BATCH_SIZE);
  const fragment = document.createDocumentFragment();

  channelGrid.innerHTML = "";
  for (let i = s; i < e; i++) {
    fragment.appendChild(buildChannelCard(i));
  }
  channelGrid.appendChild(fragment);
  startIndex = s;
  endIndex = e;
}

function getCardByIndex(index) {
  return channelGrid.querySelector('.channel-card[data-index="' + index + '"]');
}

function centerCardInGrid(card) {
  const gridRect = channelGrid.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  channelGrid.scrollTop += (cardRect.top - gridRect.top) - (gridRect.height - cardRect.height) / 2;
}

function closePlayer(fromPop) {
  if (playerModal.classList.contains("hidden")) return;
  destroyHls();
  hideStreamError();
  videoPlayer.pause();
  playerModal.classList.add("hidden");

  if (document.activeElement && playerModal.contains(document.activeElement)) {
    document.activeElement.blur();
  }

  if (!fromPop && playerHistoryPushed) {
    playerHistoryPushed = false;
    history.back();
  }

  scrollLocked = true;
  lockedScrollValue = channelGrid.scrollTop;

  if (currentPlayingIndex >= 0 && currentPlayingIndex < filteredChannels.length) {
    let card = getCardByIndex(currentPlayingIndex);
    if (!card) {
      renderWindowAround(currentPlayingIndex);
      card = getCardByIndex(currentPlayingIndex);
    }

    if (card) {
      centerCardInGrid(card);
      lockedScrollValue = channelGrid.scrollTop;

      const prev = document.querySelector(".tv-focused");
      if (prev) prev.classList.remove("tv-focused");
      card.classList.add("tv-focused");
      card.focus({ preventScroll: true });
    }
  }

  requestAnimationFrame(function () {
    if (favDirty && activeCategory === FAV_CAT) {
      favDirty = false;
      refreshFavView(Math.max(currentPlayingIndex, 0));
      lockedScrollValue = channelGrid.scrollTop;
    } else {
      favDirty = false;
      const card = getCardByIndex(currentPlayingIndex);
      if (card) {
        centerCardInGrid(card);
        lockedScrollValue = channelGrid.scrollTop;
      }
    }
    setTimeout(function () {
      scrollLocked = false;
    }, 400);
  });
}

function playChannelByOffset(offset) {
  if (filteredChannels.length === 0) return;
  let nextIdx = currentPlayingIndex + offset;
  if (nextIdx < 0) nextIdx = filteredChannels.length - 1;
  if (nextIdx >= filteredChannels.length) nextIdx = 0;
  openPlayer(nextIdx);
}

function showHud() {
  playerHud.style.display = "flex";
  playerTopBar.style.display = "flex";
  clearTimeout(hudTimer);
  if (streamErrorShown) return;
  hudTimer = setTimeout(function () {
    if (!streamErrorShown) {
      playerHud.style.display = "none";
      playerTopBar.style.display = "none";
    }
  }, 4000);
}

function setFocus(el) {
  if (!el) return;
  const prev = document.querySelector(".tv-focused");
  if (prev) prev.classList.remove("tv-focused");
  el.classList.add("tv-focused");
  el.focus({ preventScroll: true });

  if (playerModal.classList.contains("hidden")) {
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

function getFocusableElements() {
  const all = Array.from(document.querySelectorAll(".focusable"));
  return all.filter(function (el) {
    if (playerModal.classList.contains("hidden")) {
      return !playerModal.contains(el) && el.offsetParent !== null;
    }
    return playerModal.contains(el) && el.offsetParent !== null;
  });
}

function handleKeyDown(e) {
  const key = e.key;
  const isPlayerOpen = !playerModal.classList.contains("hidden");
  const isTypingField = document.activeElement === m3uInput || document.activeElement === searchInput;

  if (key === "Escape" || e.keyCode === 461 || e.keyCode === 27) {
    if (isTypingField) {
      e.preventDefault();
      document.activeElement.blur();
      setFocus(isPlayerOpen ? closePlayerBtn : loadM3uBtn);
      return;
    }
    if (isPlayerOpen) {
      e.preventDefault();
      closePlayer();
      return;
    }
  }

  if (key === "Backspace" && !isTypingField && isPlayerOpen) {
    e.preventDefault();
    closePlayer();
    return;
  }

  if (isPlayerOpen) {
    showHud();
    if (key === "ChannelUp" || e.keyCode === 166) {
      e.preventDefault();
      playChannelByOffset(1);
      return;
    }
    if (key === "ChannelDown" || e.keyCode === 167) {
      e.preventDefault();
      playChannelByOffset(-1);
      return;
    }
  }

  if (isTypingField) {
    return;
  }

  let direction = null;
  if (key === "ArrowUp" || e.keyCode === 38) direction = "up";
  if (key === "ArrowDown" || e.keyCode === 40) direction = "down";
  if (key === "ArrowLeft" || e.keyCode === 37) direction = "left";
  if (key === "ArrowRight" || e.keyCode === 39) direction = "right";

  if (!direction) {
    if (key === "Enter" || e.keyCode === 13) {
      const current = document.querySelector(".tv-focused");
      if (current) {
        e.preventDefault();
        if (current === m3uInput || current === searchInput) {
          current.focus();
        } else if (current.classList.contains("channel-card") && !isPlayerOpen) {
          if (!e.repeat) startEnterPress(current);
        } else {
          current.click();
        }
      }
    } else if (key === "f" || key === "F" || key === "ContextMenu") {
      if (isPlayerOpen) {
        e.preventDefault();
        favBtn.click();
      } else {
        const cur = document.querySelector(".tv-focused");
        if (cur && cur.classList.contains("channel-card")) {
          e.preventDefault();
          toggleFavForCard(cur);
        }
      }
    }
    return;
  }

  e.preventDefault();
  const focusables = getFocusableElements();
  if (focusables.length === 0) return;

  let current = document.querySelector(".tv-focused");
  if (!current || !focusables.includes(current)) {
    setFocus(focusables[0]);
    return;
  }

  const currentRect = current.getBoundingClientRect();
  const cx = currentRect.left + currentRect.width / 2;
  const cy = currentRect.top + currentRect.height / 2;

  let bestEl = null;
  let bestScore = Infinity;

  for (let i = 0; i < focusables.length; i++) {
    const candidate = focusables[i];
    if (candidate === current) continue;

    const r = candidate.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;

    let valid = false;
    if (direction === "up" && dy < -8) valid = true;
    if (direction === "down" && dy > 8) valid = true;
    if (direction === "left" && dx < -8) valid = true;
    if (direction === "right" && dx > 8) valid = true;

    if (!valid) continue;

    let primaryDist = 0;
    let secondaryDist = 0;

    if (direction === "up" || direction === "down") {
      primaryDist = Math.abs(dy);
      secondaryDist = Math.abs(dx) * 1.5;
    } else {
      primaryDist = Math.abs(dx);
      secondaryDist = Math.abs(dy) * 1.5;
    }

    const score = primaryDist + secondaryDist;
    if (score < bestScore) {
      bestScore = score;
      bestEl = candidate;
    }
  }

  if (bestEl) {
    setFocus(bestEl);
    if (bestEl.classList.contains("channel-card")) {
      const cards = channelGrid.querySelectorAll(".channel-card");
      if (cards.length > 0 && bestEl === cards[cards.length - 1]) {
        appendNextBatch();
      } else if (cards.length > 0 && bestEl === cards[0]) {
        prependPrevBatch();
      }
    }
  }
}

initApp();
