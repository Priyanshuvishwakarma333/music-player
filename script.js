 // =============================================
//  MUSIC PLAYER - script.js
//  Sections:
//  1.  DOM Elements (sab kuch ek jagah)
//  2.  State Variables
//  3.  Helper Functions (format time etc.)
//  4.  File Upload & Parsing
//  5.  Playlist Rendering
//  6.  Load & Play a Track
//  7.  Play / Pause
//  8.  Seek Bar (progress)
//  9.  Volume Control
//  10. Previous / Next
//  11. Shuffle & Repeat
//  12. Audio Events (timeupdate, ended)
//  13. Search & Filter
//  14. Clear Playlist
//  15. Dark / Light Mode Toggle
// =============================================


// ── 1. DOM ELEMENTS ──────────────────────────
const audio        = document.getElementById('audioPlayer');
const playBtn      = document.getElementById('playBtn');
const playIcon     = document.getElementById('playIcon');
const prevBtn      = document.getElementById('prevBtn');
const nextBtn      = document.getElementById('nextBtn');
const shuffleBtn   = document.getElementById('shuffleBtn');
const repeatBtn    = document.getElementById('repeatBtn');

const seekBar      = document.getElementById('seekBar');
const currentTime  = document.getElementById('currentTime');
const totalTime    = document.getElementById('totalTime');

const volumeBar    = document.getElementById('volumeBar');
const volumeValue  = document.getElementById('volumeValue');

const trackTitle   = document.getElementById('trackTitle');
const trackArtist  = document.getElementById('trackArtist');
const genreBadge   = document.getElementById('genreBadge');
const albumArt     = document.getElementById('albumArt');
const discIcon     = document.getElementById('discIcon');

const fileInput    = document.getElementById('fileInput');
const uploadBox    = document.getElementById('uploadBox');
const urlInput     = document.getElementById('urlInput');
const urlAddBtn    = document.getElementById('urlAddBtn');

const searchInput  = document.getElementById('searchInput');
const genreFilter  = document.getElementById('genreFilter');

const playlistEl   = document.getElementById('playlist');
const songCount    = document.getElementById('songCount');
const emptyMsg     = document.getElementById('emptyMsg');
const clearBtn     = document.getElementById('clearPlaylistBtn');

const themeToggle  = document.getElementById('themeToggle');
const themeIcon    = document.getElementById('themeIcon');

const coverImg     = document.getElementById('coverImg');

// Genre list used both by the filter dropdown and each song's genre picker
const GENRES = ['pop', 'rock', 'jazz', 'classical', 'hip-hop', 'electronic', 'other'];


// ── 2. STATE VARIABLES ───────────────────────
let playlist    = [];       // Array of track objects
let currentIdx  = -1;       // Index of currently loaded track
let isPlaying   = false;    // true = audio playing
let isShuffle   = false;    // shuffle mode on/off
let isRepeat    = false;    // repeat mode on/off
let isDark      = true;     // dark mode on by default

// Emojis used as album art placeholders
const EMOJIS = ['🎵','🎸','🎹','🎺','🥁','🎷','🎻','🎤','🎧','🎼','🪗','🪘'];


// ── 3. HELPER FUNCTIONS ──────────────────────

// Format seconds into mm:ss string
// e.g. 125 → "2:05"
function formatTime(seconds) {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// Get a random emoji for album art
function randomEmoji() {
  return EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
}

// Update seek bar fill color dynamically
// This makes the filled part green and empty part grey
function updateSeekFill(value) {
  const pct = value + '%';
  seekBar.style.background =
    `linear-gradient(to right, var(--track-fill) ${pct}, var(--track-bg) ${pct})`;
}

// Same for volume bar
function updateVolFill(value) {
  const pct = value + '%';
  volumeBar.style.background =
    `linear-gradient(to right, var(--track-fill) ${pct}, var(--track-bg) ${pct})`;
}


// ── 4. FILE UPLOAD & PARSING ─────────────────

// When user clicks the upload box → open file picker
uploadBox.addEventListener('click', () => fileInput.click());

// Also open picker on Enter/Space key (accessibility)
uploadBox.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') fileInput.click();
});

// User selected files via the file input
fileInput.addEventListener('change', (e) => {
  handleFiles(e.target.files);
});

// Drag over → highlight the box
uploadBox.addEventListener('dragover', (e) => {
  e.preventDefault();
  uploadBox.classList.add('drag-over');
});

// Drag leave → remove highlight
uploadBox.addEventListener('dragleave', () => {
  uploadBox.classList.remove('drag-over');
});

// Drop files → process them
uploadBox.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadBox.classList.remove('drag-over');
  handleFiles(e.dataTransfer.files);
});

// Process each dropped/selected audio file
function handleFiles(files) {
  Array.from(files).forEach((file) => {
    // Skip non-audio files
    if (!file.type.startsWith('audio/')) return;

    // Create a browser-local URL for this file
    const url = URL.createObjectURL(file);

    // Try to parse "Artist - Song Title.mp3" format
    const parsed = parseFileName(file.name);

    // Build the track object
    const track = {
      name:     parsed.name,
      artist:   parsed.artist,
      genre:    '',             // will be filled from ID3 tags if available, else user can pick manually
      url:      url,
      emoji:    randomEmoji(),
      cover:    null,           // embedded album art (data URL), filled from ID3 tags if available
      duration: null            // filled once audio loads metadata
    };

    playlist.push(track);

    // Try to read ID3 tags (genre + embedded artist/title/cover art) in the background.
    // Falls back silently to filename-based parsing if tags are missing or unreadable.
    readTags(file, track);
  });

  renderPlaylist();

  // Auto-load first track if nothing was playing
  if (currentIdx === -1 && playlist.length > 0) {
    loadTrack(0, false);
  }
}

// Read ID3 tags off an audio file using jsmediatags (loaded via CDN in index.html).
// Updates the track object in place once tags resolve, then re-renders.
function readTags(file, track) {
  if (typeof jsmediatags === 'undefined') return; // library failed to load (e.g. offline)

  jsmediatags.read(file, {
    onSuccess: (result) => {
      const tags = result.tags || {};

      // Prefer real ID3 title/artist over filename-guessed ones
      if (tags.title) track.name = tags.title;
      if (tags.artist) track.artist = tags.artist;

      // Genre: normalize to match our GENRES list, else fall back to 'other'
      if (tags.genre) {
        const g = tags.genre.toLowerCase();
        track.genre = GENRES.includes(g) ? g : (GENRES.find(x => g.includes(x)) || 'other');
      }

      // Embedded cover art comes as raw bytes — convert to a data URL for <img>
      const pic = tags.picture;
      if (pic) {
        const bytes = new Uint8Array(pic.data);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        track.cover = `data:${pic.format};base64,${btoa(binary)}`;
      }

      renderPlaylist();
      // If this track happens to be the one loaded right now, refresh its text/cover
      // WITHOUT reloading audio.src (that would restart playback).
      if (playlist[currentIdx] === track) refreshNowPlayingInfo(track);
    },
    onError: () => {
      // No tags found or unreadable — that's fine, filename parsing already covered it
    }
  });
}

// Parse filename: "Artist - Song.mp3" → { artist, name }
// If no dash, whole filename becomes name
function parseFileName(filename) {
  // Remove extension
  const noExt = filename.replace(/\.[^/.]+$/, '');

  const parts = noExt.split(/\s*[-–—]\s*/);
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim(),
      name:   parts.slice(1).join(' - ').trim()
    };
  }
  return { artist: 'Unknown Artist', name: noExt.trim() };
}


// Add a song from a direct audio URL (e.g. a link to a hosted .mp3 file).
// Note: this can't play YouTube/Spotify links — only direct audio file URLs
// that the hosting server allows to be streamed cross-origin.
function addTrackFromURL(url) {
  if (!url) return;

  try {
    new URL(url); // throws if not a valid URL
  } catch {
    alert('Please paste a valid URL (e.g. https://example.com/song.mp3)');
    return;
  }

  // Guess a name from the URL's filename, reusing the same "Artist - Song" parser
  const filenameGuess = decodeURIComponent(url.split('/').pop().split('?')[0]) || 'Remote Track';
  const parsed = parseFileName(filenameGuess);

  const track = {
    name:     parsed.name,
    artist:   parsed.artist,
    genre:    '',
    url:      url,       // remote URL, not a blob: URL — used directly as audio.src
    emoji:    randomEmoji(),
    cover:    null,
    duration: null,
    isRemote: true        // used to skip ID3 tag reading (can't read remote file bytes directly)
  };

  playlist.push(track);
  renderPlaylist();

  if (currentIdx === -1 && playlist.length > 0) {
    loadTrack(playlist.length - 1, false);
  }

  urlInput.value = '';
}

urlAddBtn.addEventListener('click', () => addTrackFromURL(urlInput.value.trim()));

urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addTrackFromURL(urlInput.value.trim());
  }
});


// ── 5. PLAYLIST RENDERING ────────────────────

function renderPlaylist() {
  const query = searchInput.value.toLowerCase();
  const genre = genreFilter.value;

  // Filter based on search and genre
  const filtered = playlist.filter((track) => {
    const matchSearch =
      !query ||
      track.name.toLowerCase().includes(query) ||
      (track.artist || '').toLowerCase().includes(query);

    const matchGenre = !genre || track.genre === genre;

    return matchSearch && matchGenre;
  });

  // Update count
  songCount.textContent = playlist.length;

  // Clear current list (but not the empty message element)
  playlistEl.innerHTML = '';

  // Show empty state if no results
  if (filtered.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty-msg';
    li.innerHTML = `
      <i class="fa-solid fa-headphones"></i>
      <p>${playlist.length === 0 ? 'No songs yet. Upload above!' : 'No results found.'}</p>
    `;
    playlistEl.appendChild(li);
    return;
  }

  // Build each playlist row
  filtered.forEach((track) => {
    // Find real index in original playlist (for playback)
    const realIdx = playlist.indexOf(track);

    const li = document.createElement('li');
    li.className = 'playlist-item' + (realIdx === currentIdx ? ' active' : '');
    li.dataset.idx = realIdx;

    // Build genre <option> list, marking the track's current genre (if any) as selected
    const genreOptions = ['<option value="">Genre</option>']
      .concat(GENRES.map(g => `<option value="${g}"${track.genre === g ? ' selected' : ''}>${g}</option>`))
      .join('');

    li.innerHTML = `
      <span class="item-num">${realIdx === currentIdx ? '▶' : realIdx + 1}</span>
      <span class="item-emoji">${track.cover ? `<img src="${track.cover}" alt="" style="width:22px;height:22px;border-radius:4px;object-fit:cover;">` : track.emoji}</span>
      <div class="item-meta">
        <strong>${track.name}</strong>
        <span>${track.artist || 'Unknown Artist'}</span>
      </div>
      <select class="item-genre-select" title="Set genre">${genreOptions}</select>
      <span class="item-duration">${track.duration || '--:--'}</span>
      <button class="item-del" title="Remove" aria-label="Remove song">
        <i class="fa-solid fa-xmark"></i>
      </button>
    `;

    // Click row → play that track
    li.addEventListener('click', (e) => {
      // If delete button was clicked, remove instead of playing
      if (e.target.closest('.item-del')) {
        removeTrack(realIdx);
        return;
      }
      // Ignore clicks on the genre dropdown itself (handled separately below)
      if (e.target.closest('.item-genre-select')) return;
      loadTrack(realIdx, true);
    });

    // Manually pick/override a genre for this song
    const genreSelect = li.querySelector('.item-genre-select');
    genreSelect.addEventListener('click', (e) => e.stopPropagation()); // don't trigger row click
    genreSelect.addEventListener('change', (e) => {
      track.genre = e.target.value;
      renderPlaylist();
      if (realIdx === currentIdx) refreshNowPlayingInfo(track);
    });

    playlistEl.appendChild(li);
  });
}

// Remove a track from the playlist
function removeTrack(idx) {
  // Free the object URL from memory
  URL.revokeObjectURL(playlist[idx].url);
  playlist.splice(idx, 1);

  if (currentIdx === idx) {
    // The currently playing track was deleted
    stopPlayback();
  } else if (currentIdx > idx) {
    // Adjust index if deleted track was before current
    currentIdx--;
  }

  renderPlaylist();
}


// ── 6. LOAD A TRACK ──────────────────────────

function loadTrack(idx, autoPlay = false) {
  if (idx < 0 || idx >= playlist.length) return;

  currentIdx = idx;
  const track = playlist[idx];

  // Set audio source
  audio.src = track.url;

  // Update Now Playing UI (title, artist, genre badge, cover art)
  refreshNowPlayingInfo(track);

  // Reset progress bar
  seekBar.value = 0;
  updateSeekFill(0);
  currentTime.textContent = '0:00';
  totalTime.textContent   = track.duration || '0:00';

  // Re-render playlist to update active row
  renderPlaylist();

  if (autoPlay) {
    audio.play()
      .then(() => {
        isPlaying = true;
        updatePlayUI();
      })
      .catch((err) => console.error('Playback error:', err));
  }
}

// Update the "Now Playing" text, genre badge, and cover art for a given track,
// without touching audio.src (safe to call anytime, even mid-playback).
function refreshNowPlayingInfo(track) {
  trackTitle.textContent  = track.name;
  trackArtist.textContent = track.artist || 'Unknown Artist';

  if (track.genre) {
    genreBadge.textContent = track.genre;
    genreBadge.style.display = 'inline-block';
  } else {
    genreBadge.style.display = 'none';
  }

  // Show embedded cover art if we have it, else fall back to the spinning emoji disc
  if (track.cover) {
    coverImg.src = track.cover;
    coverImg.style.display = 'block';
    discIcon.style.display = 'none';
  } else {
    coverImg.style.display = 'none';
    discIcon.style.display = 'inline-block';
  }
}

// Stop everything and reset UI
function stopPlayback() {
  audio.pause();
  audio.src   = '';
  isPlaying   = false;
  currentIdx  = -1;

  trackTitle.textContent  = 'No Track Selected';
  trackArtist.textContent = 'Upload a song to begin';
  genreBadge.style.display = 'none';
  coverImg.style.display = 'none';
  discIcon.style.display = 'inline-block';

  seekBar.value = 0;
  updateSeekFill(0);
  currentTime.textContent = '0:00';
  totalTime.textContent   = '0:00';

  updatePlayUI();
  renderPlaylist();
}

// Update play button icon + disc spin + album art glow
function updatePlayUI() {
  if (isPlaying) {
    playIcon.className = 'fa-solid fa-pause';
    discIcon.style.animationPlayState = 'running';
    albumArt.classList.add('playing');
  } else {
    playIcon.className = 'fa-solid fa-play';
    discIcon.style.animationPlayState = 'paused';
    albumArt.classList.remove('playing');
  }
}


// ── 7. PLAY / PAUSE ──────────────────────────

playBtn.addEventListener('click', () => {
  // Nothing loaded yet → load first track
  if (!audio.src && playlist.length > 0) {
    loadTrack(0, true);
    return;
  }

  if (isPlaying) {
    audio.pause();
    isPlaying = false;
  } else {
    audio.play().catch(console.error);
    isPlaying = true;
  }
  updatePlayUI();
});


// ── 8. SEEK BAR ──────────────────────────────

// User drags the seek bar
seekBar.addEventListener('input', () => {
  if (audio.duration) {
    audio.currentTime = (seekBar.value / 100) * audio.duration;
  }
  updateSeekFill(seekBar.value);
});

// Audio is playing → update seek bar position
audio.addEventListener('timeupdate', () => {
  if (!audio.duration) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  seekBar.value = pct;
  updateSeekFill(pct);
  currentTime.textContent = formatTime(audio.currentTime);
});

// Audio metadata loaded → we now know the duration
audio.addEventListener('loadedmetadata', () => {
  totalTime.textContent = formatTime(audio.duration);
  // Store duration in the track object so it shows in playlist
  if (currentIdx >= 0) {
    playlist[currentIdx].duration = formatTime(audio.duration);
    renderPlaylist();
  }
});


// ── 9. VOLUME CONTROL ────────────────────────

volumeBar.addEventListener('input', () => {
  const vol = parseInt(volumeBar.value);
  audio.volume     = vol / 100;
  volumeValue.textContent = vol + '%';
  updateVolFill(vol);
});

// Set initial volume fill on page load
audio.volume = 0.8;
updateVolFill(80);


// ── 10. PREVIOUS / NEXT ──────────────────────

prevBtn.addEventListener('click', () => {
  if (playlist.length === 0) return;

  // If more than 3 seconds in, restart current track
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }

  let idx = currentIdx - 1;
  if (idx < 0) idx = playlist.length - 1; // wrap to last
  loadTrack(idx, isPlaying);
});

nextBtn.addEventListener('click', () => {
  if (playlist.length === 0) return;
  playNext();
});

// Central "play next" logic (also used when track ends)
function playNext() {
  if (playlist.length === 0) return;

  let idx;
  if (isShuffle) {
    // Pick a random track (different from current if possible)
    do {
      idx = Math.floor(Math.random() * playlist.length);
    } while (playlist.length > 1 && idx === currentIdx);
  } else {
    idx = (currentIdx + 1) % playlist.length; // wrap around
  }

  loadTrack(idx, true);
}


// ── 11. SHUFFLE & REPEAT ─────────────────────

shuffleBtn.addEventListener('click', () => {
  isShuffle = !isShuffle;
  shuffleBtn.classList.toggle('active', isShuffle);
});

repeatBtn.addEventListener('click', () => {
  isRepeat = !isRepeat;
  repeatBtn.classList.toggle('active', isRepeat);
  audio.loop = isRepeat;
});


// ── 12. AUDIO EVENTS ─────────────────────────

// Track finished playing
audio.addEventListener('ended', () => {
  if (isRepeat) return; // audio.loop handles it

  if (currentIdx < playlist.length - 1 || isShuffle) {
    playNext();
  } else {
    // End of playlist, not shuffling
    isPlaying = false;
    updatePlayUI();
  }
});


// Audio failed to load/play (common with remote URLs blocked by CORS, or a dead link)
audio.addEventListener('error', () => {
  if (currentIdx >= 0 && playlist[currentIdx]?.isRemote) {
    trackArtist.textContent = 'Could not play this URL (broken link or blocked by CORS)';
    isPlaying = false;
    updatePlayUI();
  }
});


// ── 13. SEARCH & FILTER ──────────────────────

searchInput.addEventListener('input', renderPlaylist);
genreFilter.addEventListener('change', renderPlaylist);


// ── 14. CLEAR PLAYLIST ───────────────────────

clearBtn.addEventListener('click', () => {
  if (playlist.length === 0) return;
  const confirmed = confirm('Clear the entire playlist?');
  if (!confirmed) return;

  // Free all object URLs from memory
  playlist.forEach((track) => URL.revokeObjectURL(track.url));
  playlist = [];

  stopPlayback();
  renderPlaylist();
});


// ── 15. DARK / LIGHT MODE TOGGLE ─────────────

themeToggle.addEventListener('click', () => {
  isDark = !isDark;
  document.body.classList.toggle('dark-mode', isDark);
  document.body.classList.toggle('light-mode', !isDark);

  // Change icon
  themeIcon.className = isDark ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
});


// ── 16. KEYBOARD SHORTCUTS ────────────────────
// Space = play/pause, ←/→ = seek 5s, ↑/↓ = volume, N/P = next/prev,
// S = shuffle, R = repeat, M = mute. Disabled while typing in search/inputs.
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return; // don't hijack typing

  switch (e.code) {
    case 'Space':
      e.preventDefault();
      playBtn.click();
      break;

    case 'ArrowRight':
      if (audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
      break;

    case 'ArrowLeft':
      if (audio.duration) audio.currentTime = Math.max(0, audio.currentTime - 5);
      break;

    case 'ArrowUp':
      e.preventDefault();
      volumeBar.value = Math.min(100, Number(volumeBar.value) + 5);
      volumeBar.dispatchEvent(new Event('input'));
      break;

    case 'ArrowDown':
      e.preventDefault();
      volumeBar.value = Math.max(0, Number(volumeBar.value) - 5);
      volumeBar.dispatchEvent(new Event('input'));
      break;

    case 'KeyN':
      nextBtn.click();
      break;

    case 'KeyP':
      prevBtn.click();
      break;

    case 'KeyS':
      shuffleBtn.click();
      break;

    case 'KeyR':
      repeatBtn.click();
      break;

    case 'KeyM':
      volumeBar.value = Number(volumeBar.value) > 0 ? 0 : 80;
      volumeBar.dispatchEvent(new Event('input'));
      break;
  }
});


// ── INIT ──────────────────────────────────────
// Render empty playlist on page load
renderPlaylist();