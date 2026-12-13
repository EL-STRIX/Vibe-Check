// app.js - Main Application Logic, Visual Extras, Edge Cases & Game Features
import { analyzeProfile, evaluateBattle } from './reactions.js';

// Loading screen lines that rotate every 1.5 seconds
const LOADING_LINES = [
  'stalking your commits...',
  'judging your commit messages...',
  'counting your stars, relax...',
  'asking your repos how they feel...'
];

let loadingInterval = null;
let lastAttemptedUser = '';
let currentVibeData = null;
let currentAnalysis = null;
let activeLookupController = null;
let activeBattleController = null;
let isExportingCard = false;
const countUpFrames = new WeakMap();
const reactionHistory = new Set();
const THEME_STORAGE_KEY = 'vibe-check-theme';
const SOUND_STORAGE_KEY = 'vibe-sound-muted';

let audioCtx = null;
let soundMuted = false;
let typingTimeoutId = null;
let currentTypingState = { isTyping: false, fullText: [] };

// Standard GitHub language colors
const LANGUAGE_COLORS = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Rust: '#dea584',
  Go: '#00ADD8',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Java: '#b07219',
  PHP: '#4F5D95',
  Ruby: '#701516',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Dart: '#00B4AB',
  Shell: '#89e051',
  Vue: '#41b883',
  Svelte: '#ff3e00'
};

const FALLBACK_PALETTE = ['#A78BFA', '#F472B6', '#FB923C', '#38BDF8', '#4ADE80', '#FBBF24'];

function getLanguageColor(name, index) {
  if (LANGUAGE_COLORS[name]) return LANGUAGE_COLORS[name];
  return FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
}

// Helper: Safely get DOM element
function getEl(id) {
  return typeof document !== 'undefined' ? document.getElementById(id) : null;
}

// --- 1. AUDIO & HAPTICS ---
export function initAudio() {
  if (typeof localStorage === 'undefined') return;
  soundMuted = localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
  updateSoundIcon();
}

export function updateSoundIcon() {
  const icon = getEl('sound-icon');
  if (icon) {
    icon.innerHTML = soundMuted
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  }
}

export function toggleSound() {
  soundMuted = !soundMuted;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SOUND_STORAGE_KEY, soundMuted ? 'true' : 'false');
  }
  updateSoundIcon();
  if (!soundMuted) {
    playPop();
  }
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

export function triggerHaptic(duration = 30) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(duration);
    } catch (_) {}
  }
}

export function playPop() {
  if (soundMuted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.05);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch (_) {}
}

export function playChime() {
  if (soundMuted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Note 1 (C5 - 523Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(523.25, now);
    gain1.gain.setValueAtTime(0.15, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.2);

    // Note 2 (E5 - 659Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(659.25, now + 0.09);
    gain2.gain.setValueAtTime(0.16, now + 0.09);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.09);
    osc2.stop(now + 0.33);
  } catch (_) {}
}

export function playFanfare() {
  if (soundMuted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.08;
      const dur = idx === notes.length - 1 ? 0.36 : 0.12;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  } catch (_) {}
}

// --- 2. THEME MANAGEMENT ---
export function initTheme() {
  if (typeof localStorage === 'undefined' || typeof document === 'undefined') return;
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  applyTheme(savedTheme);
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }
  const themeIcon = getEl('theme-icon');
  if (themeIcon) {
    themeIcon.innerHTML = theme === 'dark'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  }
}

export function toggleTheme() {
  if (typeof document === 'undefined') return;
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  applyTheme(newTheme);
  playPop();
}

// --- 3. NAVIGATION & SCREENS ---
export function showScreen(screenName) {
  if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }

  const screenLanding = getEl('screen-landing');
  const screenLoading = getEl('screen-loading');
  const screenResult = getEl('screen-result');
  const screenCompare = getEl('screen-compare');

  if (screenLanding) screenLanding.hidden = (screenName !== 'landing');
  if (screenLoading) screenLoading.hidden = (screenName !== 'loading');
  if (screenResult) screenResult.hidden = (screenName !== 'result');
  if (screenCompare) screenCompare.hidden = (screenName !== 'compare');

  const snapToTop = () => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    }
  };

  snapToTop();
  if (typeof requestAnimationFrame !== 'undefined') {
    requestAnimationFrame(() => {
      snapToTop();
      setTimeout(snapToTop, 50);
      setTimeout(snapToTop, 150);
    });
  }
}

// Clean and normalize username input (removes @, extracts owner from profile/repo URLs)
export function cleanInputUsername(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let cleaned = raw.trim();

  // If pasted GitHub link (e.g., https://github.com/octocat/repo -> octocat)
  cleaned = cleaned.split('?')[0].split('#')[0].replace(/\/+$/, '');
  if (/github\.com/i.test(cleaned)) {
    const match = cleaned.match(/github\.com\/([^/]+)/i);
    cleaned = match ? match[1] : '';
  } else if (cleaned.includes('/')) {
    const parts = cleaned.split('/').filter(Boolean);
    cleaned = parts[0] || '';
  }

  // Remove leading @
  cleaned = cleaned.replace(/^@+/, '').trim();
  return cleaned;
}

// Shake animation helper for input errors
export function triggerInputShake(customPlaceholder) {
  const usernameInput = getEl('username-input');
  if (!usernameInput) return;
  usernameInput.classList.remove('shake');
  void usernameInput.offsetWidth; // Force DOM reflow to restart animation
  usernameInput.classList.add('shake');
  if (customPlaceholder) {
    usernameInput.value = '';
    usernameInput.placeholder = customPlaceholder;
  }
  usernameInput.focus();
}

// Error Banner handling with Retry button
export function showError(message, showRetry = false) {
  const banner = getEl('error-banner');
  const msgEl = getEl('error-message');
  const retryBtn = getEl('retry-btn');

  if (!banner || !msgEl) return;
  msgEl.textContent = message;
  if (retryBtn) {
    retryBtn.hidden = !showRetry;
  }
  banner.hidden = false;
}

export function hideError() {
  const banner = getEl('error-banner');
  if (banner) banner.hidden = true;
}

// Abbreviate numbers (1.2k, 3.4M) so cards never break
export function formatNumber(num) {
  if (num === null || num === undefined) return '0';
  const n = Number(num);
  if (isNaN(n)) return '0';
  if (n >= 999_950) {
    const formatted = (n / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${formatted}M`;
  }
  if (n >= 1_000) {
    const formatted = (n / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${formatted}k`;
  }
  return n.toLocaleString();
}

// Count-up animation for numbers (under 0.8s)
export function animateCountUp(element, target, duration = 600, isFormatted = false) {
  if (!element) return;
  const prevFrame = countUpFrames.get(element);
  if (prevFrame !== undefined && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(prevFrame);
    countUpFrames.delete(element);
  }
  const targetNum = Number(target) || 0;
  if (targetNum <= 0) {
    element.textContent = isFormatted ? formatNumber(0) : '0';
    return;
  }
  const startTime = performance.now();
  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    const ease = 1 - (1 - progress) * (1 - progress);
    const current = Math.round(targetNum * ease);
    element.textContent = isFormatted ? formatNumber(current) : current;
    if (progress < 1) {
      countUpFrames.set(element, requestAnimationFrame(update));
    } else {
      countUpFrames.delete(element);
      element.textContent = isFormatted ? formatNumber(targetNum) : targetNum;
    }
  }
  countUpFrames.set(element, requestAnimationFrame(update));
}

// Loading Animation
export function startLoading() {
  hideError();
  showScreen('loading');
  const loadingLineEl = getEl('loading-line');
  let lineIndex = 0;
  if (loadingLineEl) {
    loadingLineEl.textContent = LOADING_LINES[0];
  }

  if (loadingInterval) clearInterval(loadingInterval);
  loadingInterval = setInterval(() => {
    lineIndex = (lineIndex + 1) % LOADING_LINES.length;
    if (loadingLineEl) {
      loadingLineEl.classList.add('fade-out');
      setTimeout(() => {
        loadingLineEl.textContent = LOADING_LINES[lineIndex];
        loadingLineEl.classList.remove('fade-out');
      }, 250);
    }
  }, 1500);
}

export function stopLoading() {
  if (loadingInterval) {
    clearInterval(loadingInterval);
    loadingInterval = null;
  }
}

// Confetti burst for high scores (>= 80)
export function triggerConfetti() {
  if (typeof window !== 'undefined' && typeof window.confetti === 'function') {
    window.confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#ff4a1f', '#eff0f1', '#d9ccb7', '#ff7b59', '#9c9ea3'],
      ticks: 200,
      disableForReducedMotion: true
    });
  }
}

// Gold confetti for Legendary Cards
export function triggerGoldConfetti() {
  if (typeof window !== 'undefined' && typeof window.confetti === 'function') {
    window.confetti({
      particleCount: 120,
      spread: 85,
      origin: { y: 0.6 },
      colors: ['#F59E0B', '#FBBF24', '#FCD34D', '#FDE68A', '#FFFBEB'],
      ticks: 250,
      disableForReducedMotion: true
    });
  }
}

// Render Smooth SVG Score Ring
export function renderScoreRing(score) {
  const circleEl = getEl('score-ring-circle');
  const scoreNumEl = getEl('score-number');
  const circumference = 263.89; // 2 * PI * 42

  if (scoreNumEl) {
    animateCountUp(scoreNumEl, score, 650, false);
  }

  if (circleEl) {
    circleEl.style.strokeDashoffset = circumference;
    const offset = circumference * (1 - Math.min(100, Math.max(0, score)) / 100);
    requestAnimationFrame(() => {
      circleEl.style.strokeDashoffset = offset;
    });
  }
}

// Render Top 4 Languages Bar & Legend
export function renderLanguageBar(languages) {
  const barEl = getEl('language-bar');
  const legendEl = getEl('language-legend');
  if (!barEl || !legendEl) return;

  barEl.innerHTML = '';
  legendEl.innerHTML = '';

  if (!languages || languages.length === 0) {
    legendEl.innerHTML = '<span class="legend-item" style="color:var(--muted-text);">no public code languages detected</span>';
    return;
  }

  languages.forEach((lang, idx) => {
    const color = getLanguageColor(lang.name, idx);

    // Bar segment
    const segment = document.createElement('div');
    segment.className = 'lang-segment';
    segment.style.width = `${lang.percent}%`;
    segment.style.backgroundColor = color;
    segment.title = `${lang.name}: ${lang.percent}%`;
    barEl.appendChild(segment);

    // Legend item (safe DOM construction prevents XSS on language strings)
    const item = document.createElement('div');
    item.className = 'legend-item';

    const dot = document.createElement('span');
    dot.className = 'lang-dot';
    dot.style.backgroundColor = color;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'lang-name';
    nameSpan.textContent = lang.name;

    const pctSpan = document.createElement('span');
    pctSpan.className = 'lang-pct';
    pctSpan.textContent = `${lang.percent}%`;

    item.append(dot, nameSpan, pctSpan);
    legendEl.appendChild(item);
  });
}

// Render Mini Contribution Heatmap (SVG)
export function renderHeatmap(calendar) {
  const chartEl = getEl('heatmap-chart');
  if (!chartEl) return;

  chartEl.innerHTML = '';

  if (!calendar || calendar.length === 0) {
    chartEl.innerHTML = '<p class="heatmap-empty-msg">contribution graph loads when a github token is configured</p>';
    return;
  }

  const weeks = [];
  let currentWeek = [];

  calendar.forEach((day, index) => {
    currentWeek.push(day);
    if (currentWeek.length === 7 || index === calendar.length - 1) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  });

  const cellSize = 8;
  const cellGap = 3;
  const colWidth = cellSize + cellGap;
  const totalWidth = weeks.length * colWidth;
  const totalHeight = 7 * colWidth;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${totalWidth} ${totalHeight}`);
  svg.setAttribute('width', `${totalWidth}`);
  svg.setAttribute('height', `${totalHeight}`);

  weeks.forEach((week, wIdx) => {
    week.forEach((day, dIdx) => {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', `${wIdx * colWidth}`);
      rect.setAttribute('y', `${dIdx * colWidth}`);
      rect.setAttribute('width', `${cellSize}`);
      rect.setAttribute('height', `${cellSize}`);
      rect.setAttribute('rx', '2');

      const count = day.count || 0;
      let fill = 'color-mix(in oklab, var(--ink) 8%, transparent)';
      if (count >= 8) fill = '#ff4a1f';
      else if (count >= 4) fill = 'rgba(255, 74, 31, 0.65)';
      else if (count >= 1) fill = 'rgba(255, 74, 31, 0.35)';

      rect.setAttribute('fill', fill);

      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `${day.date}: ${count} contribution${count === 1 ? '' : 's'}`;
      rect.appendChild(title);

      svg.appendChild(rect);
    });
  });

  chartEl.appendChild(svg);
}

// Render Top 2 Repos
export function renderTopRepos(repos) {
  const listEl = getEl('repos-list');
  if (!listEl) return;

  listEl.innerHTML = '';

  if (!repos || repos.length === 0) {
    listEl.innerHTML = '<p class="heatmap-empty-msg">no public repos. mysterious. we respect it.</p>';
    return;
  }

  repos.forEach((repo, idx) => {
    const color = getLanguageColor(repo.language || 'Plain Text', idx);
    const item = document.createElement('div');
    item.className = 'repo-item';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'repo-title';
    titleSpan.title = repo.name || '';
    titleSpan.textContent = repo.name || '';

    const metaDiv = document.createElement('div');
    metaDiv.className = 'repo-meta';

    const langStat = document.createElement('span');
    langStat.className = 'repo-stat';
    const dot = document.createElement('span');
    dot.className = 'lang-dot';
    dot.style.backgroundColor = color;
    langStat.append(dot, document.createTextNode(repo.language || 'Code'));

    const starsStat = document.createElement('span');
    starsStat.className = 'repo-stat';
    starsStat.textContent = `${formatNumber(repo.stars || 0)} stars`;

    metaDiv.append(langStat, starsStat);
    item.append(titleSpan, metaDiv);
    listEl.appendChild(item);
  });
}

// --- 5. TYPING EFFECT WITH SKIP ---
export function stopTypingEffect() {
  if (typingTimeoutId) {
    clearTimeout(typingTimeoutId);
    typingTimeoutId = null;
  }
  currentTypingState.isTyping = false;
}

export function skipTypingInstantly() {
  if (!currentTypingState.isTyping) return;
  stopTypingEffect();
  const typingBubble = getEl('typing-bubble');
  const reactionLinesEl = getEl('reaction-lines');
  if (typingBubble) typingBubble.hidden = true;
  if (reactionLinesEl) {
    reactionLinesEl.innerHTML = '';
    currentTypingState.fullText.forEach(line => {
      const p = document.createElement('p');
      p.className = 'reaction-line';
      p.textContent = line;
      reactionLinesEl.appendChild(p);
    });
  }
}

export function renderTypingReaction(lines) {
  stopTypingEffect();
  currentTypingState = { isTyping: true, fullText: lines };

  const typingBubble = getEl('typing-bubble');
  const reactionLinesEl = getEl('reaction-lines');
  if (!reactionLinesEl) return;

  reactionLinesEl.innerHTML = '';

  const prefersReducedMotion = typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReducedMotion) {
    if (typingBubble) typingBubble.hidden = true;
    currentTypingState.isTyping = false;
    lines.forEach(line => {
      const p = document.createElement('p');
      p.className = 'reaction-line';
      p.textContent = line;
      reactionLinesEl.appendChild(p);
    });
    return;
  }

  // Show typing bubble for 700ms first
  if (typingBubble) typingBubble.hidden = false;

  typingTimeoutId = setTimeout(() => {
    if (typingBubble) typingBubble.hidden = true;

    let lineIndex = 0;
    let charIndex = 0;
    let currentParagraph = null;

    function typeChar() {
      if (!currentTypingState.isTyping) return;

      if (lineIndex >= lines.length) {
        currentTypingState.isTyping = false;
        return;
      }

      if (charIndex === 0) {
        currentParagraph = document.createElement('p');
        currentParagraph.className = 'reaction-line';
        reactionLinesEl.appendChild(currentParagraph);
      }

      const currentLineText = lines[lineIndex];
      if (charIndex < currentLineText.length) {
        currentParagraph.textContent += currentLineText[charIndex];
        charIndex++;
        typingTimeoutId = setTimeout(typeChar, 25);
      } else {
        lineIndex++;
        charIndex = 0;
        typingTimeoutId = setTimeout(typeChar, 180);
      }
    }

    typeChar();
  }, 700);
}

// Render Profile and Basic Stats with count-up numbers
export function renderBasicResult(data) {
  const { profile = {}, stats = {} } = data || {};

  // 1. Profile Card
  const profileCard = getEl('profile-card');
  if (profileCard) {
    profileCard.hidden = false;
    profileCard.style.display = 'flex';
  }

  const avatarEl = getEl('profile-avatar');
  const avatarFallback = getEl('profile-avatar-fallback');
  const nameEl = getEl('profile-name');
  const handleEl = getEl('profile-handle');
  const bioEl = getEl('profile-bio');

  const displayName = profile.name || profile.login || 'Anonymous Developer';
  const displayHandle = profile.login || 'developer';
  const initial = (displayName || 'V').trim().charAt(0).toUpperCase() || 'V';

  if (avatarFallback) {
    avatarFallback.textContent = initial;
  }

  if (avatarEl) {
    if (profile.avatar) {
      avatarEl.style.display = 'block';
      if (avatarFallback) avatarFallback.style.display = 'none';
      avatarEl.src = profile.avatar;
      avatarEl.alt = `${displayHandle}'s avatar`;
      avatarEl.onerror = () => {
        avatarEl.style.display = 'none';
        if (avatarFallback) avatarFallback.style.display = 'flex';
      };
    } else {
      avatarEl.style.display = 'none';
      if (avatarFallback) avatarFallback.style.display = 'flex';
    }
  }

  if (nameEl) nameEl.textContent = displayName;
  if (handleEl) handleEl.textContent = `@${displayHandle}`;

  if (bioEl) {
    if (profile.bio && profile.bio.trim()) {
      bioEl.textContent = profile.bio.trim();
      bioEl.style.display = '-webkit-box';
    } else {
      bioEl.textContent = '';
      bioEl.style.display = 'none';
    }
  }

  // 4. Stats Row with Count-Up Animations
  const reposEl = getEl('stat-repos');
  const starsEl = getEl('stat-stars');
  const commitsEl = getEl('stat-commits');
  const prsEl = getEl('stat-prs');
  const followersEl = getEl('stat-followers');
  const streakEl = getEl('stat-streak');

  if (reposEl) animateCountUp(reposEl, profile.publicRepos || 0, 600, true);
  if (starsEl) animateCountUp(starsEl, stats.stars || 0, 600, true);
  if (commitsEl) animateCountUp(commitsEl, stats.commits || 0, 600, true);
  if (prsEl) animateCountUp(prsEl, stats.prsMerged || 0, 600, true);
  if (followersEl) animateCountUp(followersEl, profile.followers || 0, 600, true);
  if (streakEl) animateCountUp(streakEl, stats.longestStreak || 0, 600, true);
}

// Render Full Result
export function renderFullResult(data) {
  currentVibeData = data;
  renderBasicResult(data);

  // Keep reaction history bounded so lines stay fresh across repeated checks
  while (reactionHistory.size > 12) {
    const oldest = reactionHistory.values().next().value;
    if (oldest === undefined) break;
    reactionHistory.delete(oldest);
  }

  // Run Reaction Engine
  const analysis = analyzeProfile(data, 'Medium', reactionHistory);
  currentAnalysis = analysis;

  // 1. Rarity Badges & Card Glow
  const resultContainer = getEl('result-container');
  const rarityBadge = getEl('rarity-badge');
  const rarityClasses = ['rarity-common', 'rarity-rare', 'rarity-epic', 'rarity-legendary'];

  if (resultContainer) {
    resultContainer.classList.remove(...rarityClasses);
    resultContainer.classList.add(`rarity-${analysis.rarity.toLowerCase()}`);
  }
  if (rarityBadge) {
    rarityBadge.classList.remove(...rarityClasses);
    rarityBadge.classList.add(`rarity-${analysis.rarity.toLowerCase()}`);
    rarityBadge.textContent = analysis.rarity;
  }

  // 2. Dev Title, Score Ring, Aura & Archetype
  const scoreLabelEl = getEl('score-label');
  const devTitleEl = getEl('dev-title');
  const auraBadge = getEl('aura-points-badge');
  const archetypeLine = getEl('archetype-mix-line');

  if (scoreLabelEl) scoreLabelEl.textContent = analysis.label;
  if (devTitleEl) devTitleEl.textContent = analysis.title;
  if (auraBadge) {
    auraBadge.textContent = `${analysis.formattedAura} aura`;
    auraBadge.classList.toggle('aura-negative', analysis.aura < 0);
  }
  if (archetypeLine) {
    archetypeLine.textContent = analysis.archetypes.summaryLine || analysis.archetypes;
  }
  renderScoreRing(analysis.score);

  // 4. Typing Effect Reactions
  renderTypingReaction(analysis.reactionLines);

  // 5. Language Bar
  renderLanguageBar(data.languages);

  // 6. Contribution Heatmap
  renderHeatmap(data.calendar);

  // 7. Top 2 Repos
  renderTopRepos(data.topRepos);

  // 8. Verdict
  const verdictTextEl = getEl('verdict-text');
  if (verdictTextEl) {
    verdictTextEl.textContent = `"${analysis.verdict}"`;
  }

  // 9. Daily Vibe
  const dailyVibeText = getEl('daily-vibe-text');
  if (dailyVibeText) {
    dailyVibeText.textContent = analysis.dailyVibe;
  }

  // 10. Audio & Confetti by Tier / Secret
  triggerHaptic(40);

  if (analysis.isSecret) {
    playFanfare();
    triggerGoldConfetti();
  } else if (analysis.rarity === 'Legendary') {
    playFanfare();
    triggerGoldConfetti();
  } else if (analysis.rarity === 'Epic') {
    playChime();
    if (analysis.score >= 80) {
      setTimeout(() => triggerConfetti(), 450);
    }
  } else if (analysis.rarity === 'Rare') {
    playChime();
  } else {
    playPop();
  }

  return analysis;
}

// Fetch vibe data from serverless API
export async function handleCheckVibe(rawInput) {
  const username = cleanInputUsername(rawInput);
  lastAttemptedUser = username;

  if (!username) {
    triggerInputShake('type something bestie');
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    showError("you're offline. touch grass, then come back", true);
    triggerInputShake("you're offline. touch grass, then come back");
    return;
  }

  if (activeLookupController) {
    activeLookupController.abort();
  }
  const controller = new AbortController();
  activeLookupController = controller;

  startLoading();

  try {
    const res = await fetch(`/api/vibe?user=${encodeURIComponent(username)}`, { signal: controller.signal });
    const contentType = res.headers.get('content-type') || '';

    // If served via static Live Server (port 5500) where /api/vibe is missing
    if (!contentType.includes('application/json')) {
      stopLoading();
      showScreen('landing');
      showError("backend is not running! Run 'node server.js' in terminal and open http://localhost:3000", false);
      triggerInputShake("run: node server.js");
      return;
    }

    const data = await res.json();
    if (controller.signal.aborted) return;
    stopLoading();

    if (!res.ok || data.error) {
      showScreen('landing');
      if (data.error === 'not_found') {
        triggerInputShake("this id doesn't exist. did you make it up? try again");
        showError("this id doesn't exist. did you make it up? try again", false);
      } else {
        triggerInputShake("github is tired rn, try again in a minute");
        showError("github is tired rn, try again in a minute", true);
      }
      return;
    }

    hideError();
    showScreen('result');
    renderFullResult(data);
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    stopLoading();
    showScreen('landing');

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      triggerInputShake("you're offline. touch grass, then come back");
      showError("you're offline. touch grass, then come back", true);
    } else {
      triggerInputShake("github is tired rn, try again in a minute");
      showError("github is tired rn, try again in a minute", true);
    }
  } finally {
    if (activeLookupController === controller) {
      activeLookupController = null;
    }
  }
}

// --- SHARE CARD DOWNLOAD (1080 x 1350 PNG) ---
export async function downloadShareCard() {
  if (!currentVibeData || !currentAnalysis || isExportingCard) return;
  const shareBtn = getEl('share-btn');
  const canvasNode = getEl('share-card-canvas');
  if (!canvasNode) return;

  isExportingCard = true;
  const originalBtnText = shareBtn ? shareBtn.textContent : '';
  if (shareBtn) {
    shareBtn.disabled = true;
    shareBtn.textContent = 'generating image...';
  }

  try {
    const { profile = {}, stats = {} } = currentVibeData;
    const analysis = currentAnalysis;

  // 1. Populate canvas text fields
  const shareName = getEl('share-name');
  const shareHandle = getEl('share-handle');
  const shareRarityBadge = getEl('share-rarity-badge');
  const shareTitle = getEl('share-title');
  const shareScoreLabel = getEl('share-score-label');
  const shareScoreNumber = getEl('share-score-number');
  const shareAuraBadge = getEl('share-aura-badge');
  const shareArchetype = getEl('share-archetype');
  const shareStatRepos = getEl('share-stat-repos');
  const shareStatStars = getEl('share-stat-stars');
  const shareStatCommits = getEl('share-stat-commits');
  const shareStatPrs = getEl('share-stat-prs');
  const shareStatFollowers = getEl('share-stat-followers');
  const shareStatStreak = getEl('share-stat-streak');
  const shareLangBar = getEl('share-lang-bar');
  const shareLangLegend = getEl('share-lang-legend');
  const shareTopRepoName = getEl('share-top-repo-name');
  const shareTopRepoMeta = getEl('share-top-repo-meta');
  const shareVerdict = getEl('share-verdict');
  const shareFooterUrl = getEl('share-footer-url');
  const shareAvatarImg = getEl('share-avatar-img');
  const shareAvatarFallback = getEl('share-avatar-fallback');

  const displayName = profile.name || profile.login || 'Anonymous Developer';
  const displayHandle = profile.login || 'developer';
  const initial = (displayHandle || displayName || 'V').trim().charAt(0).toUpperCase() || 'V';

  if (shareName) {
    shareName.textContent = displayName;
    // Auto-shrink font size if name is long so it fits completely on one line without any ellipsis
    const len = displayName.length;
    if (len > 30) {
      shareName.style.fontSize = '28px';
    } else if (len > 22) {
      shareName.style.fontSize = '32px';
    } else if (len > 16) {
      shareName.style.fontSize = '36px';
    } else {
      shareName.style.fontSize = '42px';
    }
  }

  if (shareHandle) {
    shareHandle.textContent = `@${displayHandle}`;
  }

  if (shareTitle) {
    const titleText = analysis.title || 'Code Alchemist';
    shareTitle.textContent = titleText;
    // Auto-shrink font size if title is long so it stays on one line centered without any ellipsis
    const tLen = titleText.length;
    if (tLen > 28) {
      shareTitle.style.fontSize = '32px';
    } else if (tLen > 20) {
      shareTitle.style.fontSize = '38px';
    } else if (tLen > 14) {
      shareTitle.style.fontSize = '46px';
    } else {
      shareTitle.style.fontSize = '56px';
    }
  }

  if (shareScoreNumber) shareScoreNumber.textContent = analysis.score ?? 0;
  if (shareScoreLabel) shareScoreLabel.textContent = analysis.label || 'vibing along';

  if (shareAuraBadge) {
    const auraFormatted = analysis.formattedAura || (analysis.aura >= 0 ? `+${(analysis.aura || 0).toLocaleString()}` : (analysis.aura || 0).toLocaleString());
    shareAuraBadge.textContent = `${auraFormatted} aura`;
    shareAuraBadge.classList.toggle('aura-negative', (analysis.aura || 0) < 0);
  }

  if (shareArchetype) {
    shareArchetype.textContent = analysis.archetypes?.summaryLine || analysis.archetypes || '';
  }

  if (shareStatRepos) shareStatRepos.textContent = formatNumber(profile.publicRepos || 0);
  if (shareStatStars) shareStatStars.textContent = formatNumber(stats.stars || 0);
  if (shareStatCommits) shareStatCommits.textContent = formatNumber(stats.commits || 0);
  if (shareStatPrs) shareStatPrs.textContent = formatNumber(stats.prsMerged || 0);
  if (shareStatFollowers) shareStatFollowers.textContent = formatNumber(profile.followers || 0);
  if (shareStatStreak) shareStatStreak.textContent = `${stats.longestStreak || 0}d`;
  if (shareRarityBadge) shareRarityBadge.textContent = analysis.rarity || 'Common';

  if (shareLangBar && shareLangLegend) {
    shareLangBar.innerHTML = '';
    shareLangLegend.innerHTML = '';
    const langs = Array.isArray(currentVibeData.languages) ? currentVibeData.languages : [];
    if (langs.length === 0) {
      shareLangLegend.innerHTML = '<span style="color:#9a9da3;">no public languages</span>';
    } else {
      langs.forEach((lang, idx) => {
        const color = getLanguageColor(lang.name, idx);
        const seg = document.createElement('span');
        seg.style.width = `${lang.percent}%`;
        seg.style.backgroundColor = color;
        shareLangBar.appendChild(seg);

        const item = document.createElement('span');
        item.className = 'share-lang-item';
        const dot = document.createElement('i');
        dot.className = 'share-lang-dot';
        dot.style.background = color;
        const pct = document.createElement('span');
        pct.style.color = '#9a9da3';
        pct.textContent = `${lang.percent}%`;
        item.append(dot, document.createTextNode(`${lang.name} `), pct);
        shareLangLegend.appendChild(item);
      });
    }
  }

  if (shareTopRepoName && shareTopRepoMeta) {
    const topRepo = Array.isArray(currentVibeData.topRepos) && currentVibeData.topRepos[0];
    if (topRepo) {
      shareTopRepoName.textContent = topRepo.name;
      shareTopRepoMeta.textContent = `${formatNumber(topRepo.stars || 0)} stars · ${topRepo.language || 'Code'}`;
    } else {
      shareTopRepoName.textContent = 'No public repos';
      shareTopRepoMeta.textContent = '—';
    }
  }

  if (shareVerdict) {
    shareVerdict.textContent = `"${analysis.verdict || 'shipping code and vibing'}"`;
  }

  if (shareFooterUrl) {
    const host = (typeof window !== 'undefined' && window.location.hostname && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1')
      ? window.location.hostname
      : 'github-vibe-check.vercel.app';
    shareFooterUrl.textContent = `check yours at ${host}`;
  }

  // 2. Set Rarity Tier on the card border
  const rarity = (analysis.rarity || 'common').toLowerCase();
  canvasNode.classList.remove('rarity-common', 'rarity-rare', 'rarity-epic', 'rarity-legendary');
  canvasNode.classList.add(`rarity-${rarity}`);

  // 3. Fallback initial circle first
  if (shareAvatarFallback) {
    shareAvatarFallback.textContent = initial;
  }

  // 4. Wait for fonts to load before exporting
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch (_) {}
  }

    // Attempt to load avatar as local data URL to prevent canvas cross-origin taint
    let avatarLoaded = false;
    if (profile.avatar) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2500);
        const imgRes = await fetch(profile.avatar, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (imgRes.ok) {
          const blob = await imgRes.blob();
          const dataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          });

          if (dataUrl && shareAvatarImg) {
            await new Promise((resolve) => {
              shareAvatarImg.onload = () => {
                avatarLoaded = true;
                resolve();
              };
              shareAvatarImg.onerror = () => resolve();
              shareAvatarImg.src = dataUrl;
            });
          }
        }
      } catch (_) {}
    }

    if (avatarLoaded && shareAvatarImg) {
      shareAvatarImg.style.display = 'block';
      if (shareAvatarFallback) shareAvatarFallback.style.display = 'none';
    } else {
      if (shareAvatarImg) shareAvatarImg.style.display = 'none';
      if (shareAvatarFallback) shareAvatarFallback.style.display = 'flex';
    }

    // Reveal canvasNode off-screen with exact 1080x1350 geometry
    canvasNode.style.display = 'flex';
    canvasNode.style.opacity = '1';
    canvasNode.style.visibility = 'visible';
    canvasNode.style.position = 'fixed';
    canvasNode.style.top = '0';
    canvasNode.style.left = '-10000px';
    canvasNode.style.zIndex = '1';
    canvasNode.style.width = '1080px';
    canvasNode.style.minWidth = '1080px';
    canvasNode.style.maxWidth = '1080px';
    canvasNode.style.height = '1350px';
    canvasNode.style.minHeight = '1350px';
    canvasNode.style.maxHeight = '1350px';

    // Wait 2 animation frames for browser layout and font rendering
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    if (typeof window !== 'undefined' && window.htmlToImage) {
      const dataUrl = await window.htmlToImage.toPng(canvasNode, {
        width: 1080,
        height: 1350,
        canvasWidth: 1080,
        canvasHeight: 1350,
        pixelRatio: 1,
        backgroundColor: '#141517',
        style: {
          position: 'static',
          left: '0',
          top: '0',
          transform: 'none',
          margin: '0'
        }
      });

      const link = document.createElement('a');
      link.download = `github-vibe-${displayHandle}.png`;
      link.href = dataUrl;
      link.click();
      playPop();
    }
  } catch (err) {
    console.error('Failed to generate share image:', err);
  } finally {
    isExportingCard = false;
    canvasNode.style.display = 'none';
    if (shareBtn) {
      shareBtn.disabled = false;
      shareBtn.textContent = originalBtnText;
    }
  }
}

// --- UPGRADED VIBE BATTLE ---
export async function handleCompareSubmit(user1Raw, user2Raw) {
  const user1 = cleanInputUsername(user1Raw);
  const user2 = cleanInputUsername(user2Raw);

  const errorBanner = getEl('compare-error-banner');
  const errorMsg = getEl('compare-error-message');
  const battleBtn = getEl('battle-btn');
  const resultContainer = getEl('compare-result');
  const introOverlay = getEl('battle-intro-overlay');

  const showCompareError = (msg) => {
    if (errorBanner && errorMsg) {
      errorMsg.textContent = msg;
      errorBanner.hidden = false;
    }
    if (resultContainer) resultContainer.hidden = true;
    if (introOverlay) introOverlay.hidden = true;
  };

  const hideCompareError = () => {
    if (errorBanner) errorBanner.hidden = true;
  };

  if (!user1 || !user2) {
    showCompareError('enter two usernames to battle bestie');
    return;
  }

  // Edge Case: Compare with same ID twice
  if (user1.toLowerCase() === user2.toLowerCase()) {
    showCompareError("you vs you? that's just self-love");
    return;
  }

  if (activeBattleController) {
    activeBattleController.abort();
  }
  const controller = new AbortController();
  activeBattleController = controller;

  hideCompareError();
  const originalBattleText = battleBtn ? battleBtn.textContent : '';
  if (battleBtn) battleBtn.textContent = 'battling...';

  // 1.2s "FIGHT" Intro Banner
  if (introOverlay) introOverlay.hidden = false;
  playPop();
  triggerHaptic(50);

  const startTime = Date.now();

  try {
    const [res1, res2] = await Promise.all([
      fetch(`/api/vibe?user=${encodeURIComponent(user1)}`, { signal: controller.signal }),
      fetch(`/api/vibe?user=${encodeURIComponent(user2)}`, { signal: controller.signal })
    ]);

    const contentType1 = res1.headers.get('content-type') || '';
    const contentType2 = res2.headers.get('content-type') || '';
    if (!contentType1.includes('application/json') || !contentType2.includes('application/json')) {
      showCompareError("backend is not running! Run 'node server.js' and open http://localhost:3000");
      return;
    }

    const [data1, data2] = await Promise.all([res1.json(), res2.json()]);
    if (controller.signal.aborted) return;

    if (!res1.ok || data1.error) {
      showCompareError(data1.error === 'not_found'
        ? `@${user1} doesn't exist. did you make it up?`
        : 'github is tired rn, try again in a minute');
      return;
    }
    if (!res2.ok || data2.error) {
      showCompareError(data2.error === 'not_found'
        ? `@${user2} doesn't exist. did you make it up?`
        : 'github is tired rn, try again in a minute');
      return;
    }

    const a1 = analyzeProfile(data1, 'Medium', reactionHistory);
    const a2 = analyzeProfile(data2, 'Medium', reactionHistory);

    // Ensure intro overlay stays visible for at least 1200ms
    const elapsed = Date.now() - startTime;
    if (elapsed < 1200) {
      await new Promise(r => setTimeout(r, 1200 - elapsed));
    }
    if (controller.signal.aborted) return;

    if (introOverlay) introOverlay.hidden = true;
    renderCompareResults(data1, a1, data2, a2);
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    showCompareError('github is tired rn, try again in a minute');
  } finally {
    if (activeBattleController === controller) {
      activeBattleController = null;
    }
    if (introOverlay) introOverlay.hidden = true;
    if (battleBtn) battleBtn.textContent = originalBattleText;
  }
}

export function renderCompareResults(data1, a1, data2, a2) {
  const resultContainer = getEl('compare-result');
  const winnerTitle = getEl('compare-winner-title');
  const winnerLine = getEl('compare-winner-line');
  const marginLineEl = getEl('compare-margin-line');
  const card1 = getEl('compare-card-1');
  const card2 = getEl('compare-card-2');

  if (!resultContainer || !card1 || !card2) return;

  const battle = evaluateBattle(data1, a1, data2, a2);
  const name1 = data1.profile.login;
  const name2 = data2.profile.login;

  let headerTitle = '';
  if (battle.winner === 1) {
    headerTitle = `@${name1} wins`;
  } else if (battle.winner === 2) {
    headerTitle = `@${name2} wins`;
  } else {
    headerTitle = "it's a dead tie";
  }

  if (winnerTitle) winnerTitle.textContent = headerTitle;
  if (winnerLine) winnerLine.textContent = battle.reason;
  if (marginLineEl) marginLineEl.textContent = battle.marginLine;

  const buildUserCard = (data, a, isWinner) => {
    const inner = document.createElement('div');
    inner.className = `compare-user-card-inner ${isWinner ? 'is-winner' : ''}`;

    const avatar = document.createElement('img');
    avatar.className = 'compare-user-avatar';
    avatar.src = data.profile.avatar || '';
    avatar.alt = data.profile.login || '';
    avatar.addEventListener('error', () => { avatar.style.display = 'none'; });

    const nameEl = document.createElement('h4');
    nameEl.className = 'compare-user-name';
    nameEl.textContent = data.profile.name || data.profile.login;

    const handleEl = document.createElement('span');
    handleEl.className = 'compare-user-handle';
    handleEl.textContent = `@${data.profile.login}`;

    const scoreEl = document.createElement('div');
    scoreEl.className = 'compare-user-score';
    scoreEl.textContent = String(a.score);

    const metaEl = document.createElement('div');
    metaEl.className = 'score-label';
    metaEl.style.fontSize = '0.9rem';
    metaEl.textContent = `${a.label} · ${a.formattedAura} aura`;

    const titleEl = document.createElement('div');
    titleEl.className = 'compare-user-title';
    titleEl.textContent = a.title;

    const statsEl = document.createElement('div');
    statsEl.style.fontSize = '0.8rem';
    statsEl.style.color = 'var(--muted)';
    statsEl.style.marginTop = '4px';
    statsEl.textContent = `${formatNumber(data.stats.stars)} stars · ${formatNumber(data.stats.commits)} commits · ${data.stats.longestStreak}d streak`;

    inner.append(avatar, nameEl, handleEl, scoreEl, metaEl, titleEl, statsEl);
    return inner;
  };

  card1.replaceChildren(buildUserCard(data1, a1, battle.winner === 1));
  card2.replaceChildren(buildUserCard(data2, a2, battle.winner === 2));

  card1.classList.toggle('is-winner', battle.winner === 1);
  card2.classList.toggle('is-winner', battle.winner === 2);

  resultContainer.hidden = false;

  // Sound and confetti for winner
  if (battle.winner !== 0) {
    playFanfare();
    triggerHaptic(50);
    if (Math.max(a1.score, a2.score) >= 70) {
      triggerConfetti();
    }
  } else {
    playChime();
  }
}

// Browser Initialization
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const themeToggleBtn = getEl('theme-toggle');
  const soundToggleBtn = getEl('sound-toggle');
  const vibeForm = getEl('vibe-form');
  const usernameInput = getEl('username-input');
  const tryAnotherBtn = getEl('try-another-btn');
  const retryBtn = getEl('retry-btn');
  const shareBtn = getEl('share-btn');
  const compareBtn = getEl('compare-btn');
  const compareForm = getEl('compare-form');
  const compareBackBtn = getEl('compare-back-btn');
  const compareUser1 = getEl('compare-user1');
  const compareUser2 = getEl('compare-user2');
  const reactionCard = getEl('reaction-card');

  // Top Controls
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', toggleTheme);
  }
  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', toggleSound);
  }

  // Skip Typing Effect when tapping reaction card
  if (reactionCard) {
    reactionCard.addEventListener('click', () => {
      skipTypingInstantly();
    });
  }

  // Form Submission
  if (vibeForm) {
    vibeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = usernameInput?.value?.trim();
      handleCheckVibe(value);
    });
  }

  const cancelPendingRequests = () => {
    if (activeLookupController) {
      activeLookupController.abort();
      activeLookupController = null;
      stopLoading();
    }
    if (activeBattleController) {
      activeBattleController.abort();
      activeBattleController = null;
    }
  };

  if (tryAnotherBtn) {
    tryAnotherBtn.addEventListener('click', () => {
      cancelPendingRequests();
      hideError();
      showScreen('landing');
      if (usernameInput) {
        usernameInput.value = '';
        usernameInput.placeholder = 'github id or profile url';
        usernameInput.focus();
      }
    });
  }

  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      if (lastAttemptedUser) {
        handleCheckVibe(lastAttemptedUser);
      }
    });
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', downloadShareCard);
  }

  const openCompareScreen = () => {
    cancelPendingRequests();
    hideError();
    showScreen('compare');
    if (currentVibeData && compareUser1) {
      compareUser1.value = currentVibeData.profile.login;
    }
    if (compareUser2) {
      compareUser2.value = '';
      compareUser2.focus();
    }
  };

  if (compareBtn) {
    compareBtn.addEventListener('click', openCompareScreen);
  }

  const heroCompareBtn = getEl('hero-compare-btn');
  if (heroCompareBtn) {
    heroCompareBtn.addEventListener('click', openCompareScreen);
  }

  const titlesCompareBtn = getEl('titles-compare-btn');
  if (titlesCompareBtn) {
    titlesCompareBtn.addEventListener('click', openCompareScreen);
  }

  document.querySelectorAll('[data-open-compare]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      openCompareScreen();
    });
  });

  const returnToLanding = (e, focusInput = false) => {
    cancelPendingRequests();
    const landingEl = getEl('screen-landing');
    if (landingEl && landingEl.hidden) {
      e.preventDefault();
      showScreen('landing');
    }
    if (focusInput && usernameInput) {
      setTimeout(() => usernameInput.focus(), 40);
    }
  };

  const navBrandLink = getEl('nav-brand-link');
  if (navBrandLink) {
    navBrandLink.addEventListener('click', (e) => returnToLanding(e, false));
  }

  document.querySelectorAll('.quick-handle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const handle = btn.getAttribute('data-handle');
      if (!handle) return;
      if (usernameInput) usernameInput.value = handle;
      handleCheckVibe(handle);
    });
  });

  if (compareForm) {
    compareForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const u1 = compareUser1?.value;
      const u2 = compareUser2?.value;
      handleCompareSubmit(u1, u2);
    });
  }

  if (compareBackBtn) {
    compareBackBtn.addEventListener('click', () => {
      cancelPendingRequests();
      if (currentVibeData) {
        showScreen('result');
      } else {
        showScreen('landing');
      }
    });
  }

  // Prevent browser from restoring scrolled positions on transitions
  if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }

  // Initialize Audio and Theme
  initAudio();
  initTheme();
  showScreen('landing');
}
