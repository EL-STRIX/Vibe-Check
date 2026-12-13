import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import {
  getSecretTitle,
  calculateRarity,
  formatAura,
  evaluateBattle,
  analyzeProfile,
} from '../reactions.js';
import handler, { cleanUsername, clearCache } from '../api/vibe.js';
import {
  cleanInputUsername,
  formatNumber,
  animateCountUp,
  renderLanguageBar,
  renderTopRepos,
  renderCompareResults,
  handleCheckVibe,
} from '../app.js';
import { resolveSafeStaticPath } from '../server.js';

function makeProfileData({
  username = 'test-dev',
  stats = {},
  profile = {},
  languages = [],
  calendar = [],
} = {}) {
  return {
    username,
    profile: {
      login: username,
      username,
      name: username,
      followers: 0,
      following: 0,
      publicRepos: 0,
      monthsActive: 12,
      ...profile,
    },
    stats: {
      commits: 0,
      stars: 0,
      longestStreak: 0,
      prsMerged: 0,
      activeDays: 0,
      ownRepos: 0,
      forkedRepos: 0,
      ...stats,
    },
    languages,
    calendar,
    topRepos: [],
  };
}

test('Reference Profile A (Ghost) matches expected score, title, rarity, and aura', () => {
  const data = makeProfileData({
    username: 'ghost-dev',
    stats: { commits: 0, stars: 0, longestStreak: 0, prsMerged: 0, activeDays: 0, ownRepos: 1 },
    profile: { followers: 2, monthsActive: 12, publicRepos: 1 },
    languages: [],
  });

  const analysis = analyzeProfile(data, 'Medium', new Set());
  assert.ok(Math.abs(analysis.score - 2) <= 1, `expected score ~2, got ${analysis.score}`);
  assert.equal(analysis.label, 'needs a glow-up');
  assert.equal(analysis.title, 'Ghost Contributor');
  assert.equal(analysis.rarity, 'Common');
  assert.equal(analysis.aura, -4798);
  assert.equal(formatAura(analysis.aura), '-4,798');
});

test('Reference Profile B (Grinder) matches expected score, title, rarity, and aura', () => {
  const data = makeProfileData({
    username: 'grinder-dev',
    stats: { commits: 1800, stars: 40, longestStreak: 62, prsMerged: 12, activeDays: 260, ownRepos: 20 },
    profile: { followers: 85, monthsActive: 12, publicRepos: 20 },
    languages: [
      { name: 'TypeScript', pct: 45 },
      { name: 'Go', pct: 25 },
      { name: 'Python', pct: 20 },
      { name: 'Shell', pct: 10 },
    ],
  });

  const analysis = analyzeProfile(data, 'Medium', new Set());
  assert.ok(Math.abs(analysis.score - 79) <= 1, `expected score ~79, got ${analysis.score}`);
  assert.equal(analysis.label, 'certified vibes');
  assert.equal(analysis.title, 'Commit Goblin');
  assert.equal(analysis.rarity, 'Epic');
  assert.equal(analysis.aura, 3025);
  assert.equal(formatAura(analysis.aura), '+3,025');
});

test('Reference Profile C (Star Magnet) matches expected score, title, rarity, and aura', () => {
  const data = makeProfileData({
    username: 'star-dev',
    stats: { commits: 300, stars: 4200, longestStreak: 14, prsMerged: 90, activeDays: 150, ownRepos: 15 },
    profile: { followers: 3000, monthsActive: 12, publicRepos: 15 },
    languages: [
      { name: 'Rust', pct: 40 },
      { name: 'C', pct: 25 },
      { name: 'Python', pct: 15 },
      { name: 'TypeScript', pct: 12 },
      { name: 'WebAssembly', pct: 8 },
    ],
  });

  const analysis = analyzeProfile(data, 'Medium', new Set());
  assert.ok(Math.abs(analysis.score - 78) <= 1, `expected score ~78, got ${analysis.score}`);
  assert.equal(analysis.label, 'certified vibes');
  assert.equal(analysis.title, 'Star Magnet');
  assert.equal(analysis.rarity, 'Epic');
  assert.equal(analysis.aura, 8800);
  assert.equal(formatAura(analysis.aura), '+8,800');
});

test('Reference Profile D (Student) matches expected score, title, rarity, and aura', () => {
  const data = makeProfileData({
    username: 'student-dev',
    stats: { commits: 220, stars: 3, longestStreak: 9, prsMerged: 1, activeDays: 70, ownRepos: 12 },
    profile: { followers: 14, monthsActive: 12, publicRepos: 12 },
    languages: [
      { name: 'JavaScript', pct: 50 },
      { name: 'HTML', pct: 30 },
      { name: 'CSS', pct: 20 },
    ],
  });

  const analysis = analyzeProfile(data, 'Medium', new Set());
  assert.ok(Math.abs(analysis.score - 36) <= 1, `expected score ~36, got ${analysis.score}`);
  assert.equal(analysis.label, 'mid but loading');
  assert.equal(analysis.title, 'Tutorial Hell Survivor');
  assert.equal(analysis.rarity, 'Common');
  assert.equal(analysis.aura, -1383);
  assert.equal(formatAura(analysis.aura), '-1,383');
});

test('Secret titles trigger correctly and bump rarity by 1 tier', () => {
  const fourAm = getSecretTitle(
    makeProfileData({ stats: { lateNightShare: 0.45, commits: 100 } }),
  );
  assert.equal(fourAm, 'The 4AM Menace');

  const forkCollector = getSecretTitle(
    makeProfileData({ stats: { ownRepos: 2, forkedRepos: 15 } }),
  );
  assert.equal(forkCollector, 'Fork Collector');

  const oneHitWonder = getSecretTitle(
    makeProfileData({ stats: { stars: 500, topRepoStarShare: 0.92, ownRepos: 5 } }),
  );
  assert.equal(oneHitWonder, 'One-Hit Wonder');

  const weekendWarrior = getSecretTitle(
    makeProfileData({
      stats: { weekendShare: 0.65 },
      calendar: [{ date: '2026-01-03', count: 30 }, { date: '2026-01-04', count: 25 }],
    }),
  );
  assert.equal(weekendWarrior, 'Weekend Warrior');

  const comebackKid = getSecretTitle(
    makeProfileData({ stats: { last30: 35, prev90: 2 } }),
  );
  assert.equal(comebackKid, 'Comeback Kid');

  assert.equal(calculateRarity(20, false), 'Common');
  assert.equal(calculateRarity(20, true), 'Rare');
  assert.equal(calculateRarity(95, true), 'Legendary');
});

test('evaluateBattle resolves score winners, aura tiebreakers, and draws', () => {
  const p1 = makeProfileData({ username: 'alpha' });
  const p2 = makeProfileData({ username: 'beta' });

  const scoreWin = evaluateBattle(p1, { score: 80, aura: 100 }, p2, { score: 65, aura: 5000 });
  assert.equal(scoreWin.winner, 1);

  const auraTie = evaluateBattle(p1, { score: 70, aura: 200 }, p2, { score: 70, aura: 900 });
  assert.equal(auraTie.winner, 2);

  const exactDraw = evaluateBattle(p1, { score: 70, aura: 500 }, p2, { score: 70, aura: 500 });
  assert.equal(exactDraw.winner, 0);
});

test('cleanUsername and cleanInputUsername sanitize GitHub handles, profile URLs, and repo URLs', () => {
  for (const fn of [cleanUsername, cleanInputUsername]) {
    assert.equal(fn('EL-STRIX'), 'EL-STRIX');
    assert.equal(fn('@octocat'), 'octocat');
    assert.equal(fn('https://github.com/torvalds/'), 'torvalds');
    assert.equal(fn('https://github.com/torvalds/linux'), 'torvalds');
    assert.equal(fn('github.com/EL-STRIX/project#readme'), 'EL-STRIX');
    assert.equal(fn('http://github.com/gaearon'), 'gaearon');
    assert.equal(fn('github.com/sindresorhus?tab=repositories'), 'sindresorhus');
    assert.equal(fn('torvalds/linux'), 'torvalds');
  }

  assert.equal(cleanUsername('https://github.com/'), null);
  assert.equal(cleanUsername('---'), null);
  assert.equal(cleanUsername(''), null);
  assert.equal(cleanUsername('bad user!'), null);
  assert.equal(cleanInputUsername('https://github.com/'), '');
  assert.equal(cleanInputUsername(''), '');
});

test('formatNumber formats thousands and high-rounding millions cleanly', () => {
  assert.equal(formatNumber(950), '950');
  assert.equal(formatNumber(1860), '1.9k');
  assert.equal(formatNumber(2000), '2k');
  assert.equal(formatNumber(999949), '999.9k');
  assert.equal(formatNumber(999950), '1M');
  assert.equal(formatNumber(999999), '1M');
  assert.equal(formatNumber(1500000), '1.5M');
});

test('resolveSafeStaticPath blocks dotfiles and traversal outside root', () => {
  assert.equal(resolveSafeStaticPath('/.env'), null);
  assert.equal(resolveSafeStaticPath('/.env.local'), null);
  assert.equal(resolveSafeStaticPath('/.git/config'), null);
  assert.equal(resolveSafeStaticPath('/%5c.env.local'), null);
  assert.equal(resolveSafeStaticPath('/sub%5c.git%5cconfig'), null);
  assert.equal(resolveSafeStaticPath('/../package.json'), null);
  assert.equal(resolveSafeStaticPath('/sub/../../secret.txt'), null);

  const indexPath = resolveSafeStaticPath('/index.html');
  assert.ok(indexPath && indexPath.endsWith(`${path.sep}index.html`));

  const rootPath = resolveSafeStaticPath('/');
  assert.ok(rootPath && rootPath.endsWith(`${path.sep}index.html`));
});

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return data;
    },
  };
}

function makeJsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('api/vibe handler stops on 404 before spending search/GraphQL quota', async () => {
  clearCache();
  const prevFetch = globalThis.fetch;
  const calledUrls = [];

  globalThis.fetch = async (url) => {
    calledUrls.push(String(url));
    return makeJsonResponse({ message: 'Not Found' }, 404);
  };

  try {
    const res = createMockRes();
    await handler({ query: { user: 'nobody-here-xyz' } }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.deepEqual(res.body, { error: 'not_found' });
    assert.equal(calledUrls.length, 1);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('api/vibe handler propagates GraphQL RATE_LIMITED as 429 no-store', async () => {
  clearCache();
  const prevFetch = globalThis.fetch;
  const prevToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test-token';

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/users/') && !u.includes('/repos')) {
      return makeJsonResponse({ login: 'octo', public_repos: 1, followers: 10, created_at: '2020-01-01T00:00:00Z' });
    }
    if (u.includes('/repos?')) return makeJsonResponse([]);
    if (u.includes('/search/issues')) return makeJsonResponse({ total_count: 5 });
    if (u.includes('/graphql')) {
      return makeJsonResponse({ errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] });
    }
    return makeJsonResponse({});
  };

  try {
    const res = createMockRes();
    await handler({ query: { user: 'octo' } }, res);
    assert.equal(res.statusCode, 429);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.deepEqual(res.body, { error: 'rate_limited' });
  } finally {
    globalThis.fetch = prevFetch;
    if (prevToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = prevToken;
  }
});

test('api/vibe handler skips caching partial 502 GraphQL responses and caches complete responses', async () => {
  clearCache();
  const prevFetch = globalThis.fetch;
  const prevToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test-token';

  let gqlFails = true;
  let fetchCount = 0;

  globalThis.fetch = async (url) => {
    fetchCount++;
    const u = String(url);
    if (u.includes('/users/') && !u.includes('/repos')) {
      return makeJsonResponse({ login: 'cache-user', public_repos: 1, followers: 5, created_at: '2022-01-01T00:00:00Z' });
    }
    if (u.includes('/repos?')) {
      return makeJsonResponse([{ name: 'demo', fork: false, stargazers_count: 10, language: 'JavaScript' }]);
    }
    if (u.includes('/search/issues')) {
      return makeJsonResponse({ total_count: 3 });
    }
    if (u.includes('/graphql')) {
      if (gqlFails) return makeJsonResponse({ message: 'Bad Gateway' }, 502);
      return makeJsonResponse({
        data: {
          user: {
            contributionsCollection: {
              totalCommitContributions: 42,
              restrictedContributionsCount: 0,
              totalPullRequestContributions: 3,
              totalIssueContributions: 1,
              contributionCalendar: {
                weeks: [{ contributionDays: [{ date: '2026-12-13', contributionCount: 4 }] }],
              },
            },
          },
        },
      });
    }
    return makeJsonResponse([]);
  };

  try {
    // 1. Transient 502 on GraphQL -> 200 partial payload, NOT cached (no-store)
    const resPartial = createMockRes();
    await handler({ query: { user: 'cache-user' } }, resPartial);
    assert.equal(resPartial.statusCode, 200);
    assert.equal(resPartial.headers['Cache-Control'], 'no-store');
    assert.equal(resPartial.body.stats.commits, 0);

    // 2. Recover -> next call hits upstream, gets commits=42, and caches it
    gqlFails = false;
    const beforeCompleteFetches = fetchCount;
    const resComplete = createMockRes();
    await handler({ query: { user: 'cache-user' } }, resComplete);
    assert.equal(resComplete.statusCode, 200);
    assert.match(resComplete.headers['Cache-Control'], /s-maxage=600/);
    assert.equal(resComplete.body.stats.commits, 42);
    assert.ok(fetchCount > beforeCompleteFetches);

    // 3. Cached hit -> 0 upstream fetches
    const afterCompleteFetches = fetchCount;
    const resCached = createMockRes();
    await handler({ query: { user: 'cache-user' } }, resCached);
    assert.equal(resCached.statusCode, 200);
    assert.equal(resCached.body.stats.commits, 42);
    assert.equal(fetchCount, afterCompleteFetches);
  } finally {
    clearCache();
    globalThis.fetch = prevFetch;
    if (prevToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = prevToken;
  }
});

test('api/vibe handler stops fetching commit history once repo 1 yields 50 samples', async () => {
  clearCache();
  const prevFetch = globalThis.fetch;
  const prevToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = 'test-token';

  const commitRequests = [];
  const fiftyCommits = Array.from({ length: 50 }, () => ({
    commit: { author: { date: '2026-12-01T14:00:00Z' } },
  }));

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/users/') && !u.includes('/repos')) {
      return makeJsonResponse({ login: 'busy-dev', public_repos: 3, followers: 10, created_at: '2021-01-01T00:00:00Z' });
    }
    if (u.includes('/repos?')) {
      return makeJsonResponse([
        { name: 'repo-1', fork: false, stargazers_count: 10, language: 'JavaScript' },
        { name: 'repo-2', fork: false, stargazers_count: 5, language: 'Python' },
        { name: 'repo-3', fork: false, stargazers_count: 2, language: 'Go' },
      ]);
    }
    if (u.includes('/commits?')) {
      commitRequests.push(u);
      return makeJsonResponse(fiftyCommits);
    }
    if (u.includes('/search/issues')) return makeJsonResponse({ total_count: 2 });
    if (u.includes('/graphql')) {
      return makeJsonResponse({
        data: { user: { contributionsCollection: { totalCommitContributions: 50, restrictedContributionsCount: 0, totalPullRequestContributions: 2, totalIssueContributions: 0, contributionCalendar: { weeks: [] } } } },
      });
    }
    return makeJsonResponse({});
  };

  try {
    const res = createMockRes();
    await handler({ query: { user: 'busy-dev' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.commitHours.length, 50);
    assert.equal(commitRequests.length, 1);
  } finally {
    clearCache();
    globalThis.fetch = prevFetch;
    if (prevToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = prevToken;
  }
});

function createMockDom() {
  const byId = new Map();
  const makeNode = (tagName = 'div') => {
    let _html = '';
    const classes = new Set();
    const node = {
      tagName: tagName.toUpperCase(),
      style: {},
      title: '',
      src: '',
      alt: '',
      hidden: false,
      disabled: false,
      children: [],
      _text: '',
      set textContent(v) {
        this._text = String(v ?? '');
        this.children = [];
      },
      get textContent() {
        if (this.children.length > 0) {
          return this.children.map((c) => c.textContent ?? '').join('');
        }
        return this._text;
      },
      set innerHTML(v) {
        _html = String(v ?? '');
        if (_html === '') {
          this.children = [];
          this._text = '';
        }
      },
      get innerHTML() {
        return _html;
      },
      append(...items) {
        for (const it of items) this.children.push(it);
      },
      appendChild(item) {
        this.children.push(item);
        return item;
      },
      replaceChildren(...items) {
        this.children = [...items];
      },
      addEventListener() {},
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
        contains: (c) => classes.has(c),
      },
    };
    return node;
  };

  return {
    byId,
    ensure(id, tag = 'div') {
      if (!byId.has(id)) byId.set(id, makeNode(tag));
      return byId.get(id);
    },
    doc: {
      activeElement: null,
      getElementById: (id) => byId.get(id) || null,
      createElement: (tag) => makeNode(tag),
      createTextNode: (text) => ({ nodeType: 3, textContent: String(text ?? '') }),
    },
  };
}

test('app.js DOM renderers escape malicious GitHub strings without HTML injection', () => {
  const prevDoc = globalThis.document;
  const mock = createMockDom();
  const langBar = mock.ensure('language-bar');
  const langLegend = mock.ensure('language-legend');
  const reposList = mock.ensure('repos-list');
  const compareResult = mock.ensure('compare-result');
  const winnerTitle = mock.ensure('compare-winner-title');
  const winnerLine = mock.ensure('compare-winner-line');
  const marginLine = mock.ensure('compare-margin-line');
  const card1 = mock.ensure('compare-card-1');
  const card2 = mock.ensure('compare-card-2');
  globalThis.document = mock.doc;

  try {
    const xss = '<img src=x onerror=alert(1)>';
    renderLanguageBar([{ name: xss, percent: 100 }]);
    assert.equal(langBar.children.length, 1);
    assert.equal(langLegend.innerHTML, '');
    assert.match(langLegend.textContent, /<img src=x onerror=alert\(1\)>/);

    renderTopRepos([{ name: xss, stars: 5, language: '<script>evil()</script>' }]);
    assert.equal(reposList.children.length, 1);
    assert.equal(reposList.innerHTML, '');
    assert.match(reposList.textContent, /<img src=x onerror=alert\(1\)>/);
    assert.match(reposList.textContent, /<script>evil\(\)<\/script>/);

    const p1 = { profile: { login: 'a', name: xss, avatar: '' }, stats: { stars: 1, commits: 2, longestStreak: 1 } };
    const p2 = { profile: { login: 'b', name: 'Safe Dev', avatar: '' }, stats: { stars: 0, commits: 1, longestStreak: 0 } };
    renderCompareResults(
      p1,
      { score: 50, aura: 10, formattedAura: '+10', label: 'mid', title: xss },
      p2,
      { score: 30, aura: -5, formattedAura: '-5', label: 'low', title: 'Quiet Builder' },
    );
    assert.equal(compareResult.hidden, false);
    assert.equal(card1.innerHTML, '');
    assert.equal(card2.innerHTML, '');
    assert.match(card1.textContent, /<img src=x onerror=alert\(1\)>/);
    assert.ok(winnerTitle.textContent.length > 0);
    assert.ok(winnerLine.textContent.length > 0);
    assert.ok(marginLine.textContent !== undefined);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('handleCheckVibe aborts previous in-flight request cleanly when called twice', async () => {
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const mock = createMockDom();
  const errorBanner = mock.ensure('error-banner');
  const errorMsg = mock.ensure('error-message');
  errorBanner.hidden = true;
  mock.ensure('screen-landing');
  mock.ensure('screen-loading');
  mock.ensure('screen-result');
  mock.ensure('screen-compare');
  globalThis.document = mock.doc;

  const signals = [];
  let callIndex = 0;
  globalThis.fetch = (_url, opts) => {
    signals.push(opts.signal);
    const idx = callIndex++;
    if (idx === 0) {
      return new Promise((_resolve, reject) => {
        opts.signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }
    return Promise.resolve(makeJsonResponse({ error: 'not_found' }, 404));
  };

  try {
    const p1 = handleCheckVibe('first-user');
    const p2 = handleCheckVibe('second-user');
    assert.equal(signals.length, 2);
    assert.equal(signals[0].aborted, true);
    assert.equal(signals[1].aborted, false);
    await Promise.all([p1, p2]);
    assert.equal(errorBanner.hidden, false);
    assert.match(errorMsg.textContent, /doesn't exist/);
  } finally {
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
  }
});

test('animateCountUp cancels pending frame when superseded by a zero update', () => {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  let nextId = 1;
  const cancelled = [];
  globalThis.requestAnimationFrame = () => nextId++;
  globalThis.cancelAnimationFrame = (id) => cancelled.push(id);

  try {
    const el = { textContent: '' };
    animateCountUp(el, 500, 600, true);
    animateCountUp(el, 0, 600, true);
    assert.deepEqual(cancelled, [1]);
    assert.equal(el.textContent, '0');
  } finally {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
  }
});
