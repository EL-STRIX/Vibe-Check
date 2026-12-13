// api/vibe.js - GitHub Vibe Check Serverless Function
// Fetches raw GitHub data for a user using REST & GraphQL APIs.
// Computes data fields per Game Features and Logic spec (Section 2).

// Load environment variables if running in local Node environment without Vercel CLI
if (!process.env.GITHUB_TOKEN) {
  try {
    if (typeof process.loadEnvFile === 'function') {
      try { process.loadEnvFile('.env.local'); } catch (_) {
        try { process.loadEnvFile('.env'); } catch (_) {}
      }
    }
  } catch (_) {}
}

const CACHE_HEADER = 's-maxage=600, stale-while-revalidate=300';
const NO_STORE_HEADER = 'no-store';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CACHE_MAX_ENTRIES = 200;
const responseCache = new Map();

export function clearCache() {
  responseCache.clear();
}

function getCached(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCached(key, payload) {
  if (responseCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { payload, expiresAt: Date.now() + CACHE_TTL_MS });
}

function sendJson(res, statusCode, data, cacheControl = statusCode === 200 ? CACHE_HEADER : NO_STORE_HEADER) {
  if (typeof res.setHeader === 'function') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', cacheControl);
  }
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(data);
  }
  if (typeof res.writeHead === 'function') {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json',
      'Cache-Control': cacheControl
    });
    return res.end(JSON.stringify(data));
  }
  return data;
}

export function cleanUsername(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();

  // Handle pasted profile or repo URLs (e.g., https://github.com/octocat/repo -> octocat)
  cleaned = cleaned.split('?')[0].split('#')[0].replace(/\/+$/, '');
  if (/github\.com/i.test(cleaned)) {
    const match = cleaned.match(/github\.com\/([^/]+)/i);
    cleaned = match ? match[1] : '';
  } else if (cleaned.includes('/')) {
    const parts = cleaned.split('/').filter(Boolean);
    cleaned = parts[0] || '';
  }

  // Remove leading @ symbols
  cleaned = cleaned.replace(/^@+/, '').trim();

  // GitHub usernames: 1-39 chars, alphanumeric or single hyphens, not starting/ending with hyphen
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(cleaned)) {
    return null;
  }

  return cleaned;
}

function getAuthHeaders(token) {
  const headers = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'github-vibe-check'
  };
  if (token && token !== 'your_token_here') {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

function isRateLimited(status) {
  return status === 403 || status === 429;
}

async function fetchRepoCommitHours(repo, username, headers) {
  try {
    const commitsRes = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(repo.owner?.login || username)}/${encodeURIComponent(repo.name)}/commits?author=${encodeURIComponent(username)}&per_page=50`,
      { headers }
    );
    if (!commitsRes.ok) return [];
    const list = await commitsRes.json();
    if (!Array.isArray(list)) return [];
    const hours = [];
    for (const c of list) {
      const dateStr = c.commit?.author?.date || c.commit?.committer?.date;
      const match = dateStr && dateStr.match(/T(\d{2}):/);
      if (match) hours.push(parseInt(match[1], 10));
    }
    return hours;
  } catch (_) {
    return [];
  }
}

function calculateStreaks(calendar) {
  let longestStreak = 0;
  let tempStreak = 0;

  for (const day of calendar) {
    if (day.count > 0) {
      tempStreak++;
      if (tempStreak > longestStreak) {
        longestStreak = tempStreak;
      }
    } else {
      tempStreak = 0;
    }
  }

  let currentStreak = 0;
  let idx = calendar.length - 1;

  // If today has 0 contributions so far, check if streak extends to yesterday
  if (idx >= 0 && calendar[idx].count === 0) {
    idx--;
  }

  while (idx >= 0 && calendar[idx].count > 0) {
    currentStreak++;
    idx--;
  }

  return { longestStreak, currentStreak };
}

async function fetchAllPublicRepos(username, headers) {
  const allRepos = [];
  const MAX_PAGES = 3; // Up to 300 public repos to balance completeness vs rate limits
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed&page=${page}`,
      { headers }
    );
    if (isRateLimited(res.status)) {
      return { rateLimited: true, repos: allRepos };
    }
    if (!res.ok) break;
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    allRepos.push(...batch);
    if (batch.length < 100) break;
  }
  return { rateLimited: false, repos: allRepos };
}

export default async function handler(req, res) {
  let rawUser = req.query?.user;
  if (!rawUser && req.url) {
    try {
      const url = new URL(req.url, 'http://localhost');
      rawUser = url.searchParams.get('user');
    } catch (_) {}
  }

  const username = cleanUsername(rawUser);
  if (!username) {
    return sendJson(res, 404, { error: 'not_found' });
  }

  const cacheKey = username.toLowerCase();
  const cached = getCached(cacheKey);
  if (cached) {
    return sendJson(res, 200, cached);
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  const headers = getAuthHeaders(token);
  const hasToken = Boolean(token && token !== 'your_token_here');

  const oneYearAgo = new Date();
  oneYearAgo.setUTCFullYear(oneYearAgo.getUTCFullYear() - 1);
  const oneYearAgoISO = oneYearAgo.toISOString().split('T')[0];

  const graphqlQuery = {
    query: `
      query($username: String!) {
        user(login: $username) {
          contributionsCollection {
            totalCommitContributions
            restrictedContributionsCount
            totalIssueContributions
            totalPullRequestContributions
            contributionCalendar {
              totalContributions
              weeks {
                contributionDays {
                  contributionCount
                  date
                }
              }
            }
          }
        }
      }
    `,
    variables: { username }
  };

  try {
    // 1. Validate user existence first so 404 typos do not spend repo/search/GraphQL quota
    const userRes = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers });

    if (userRes.status === 404) {
      return sendJson(res, 404, { error: 'not_found' });
    }
    if (isRateLimited(userRes.status)) {
      return sendJson(res, 429, { error: 'rate_limited' });
    }
    if (!userRes.ok) {
      return sendJson(res, 500, { error: 'server_error' });
    }

    // 2. Fetch repos, 12-month merged PRs, and GraphQL contribution calendar concurrently
    const [reposResult, searchRes, gqlRes] = await Promise.all([
      fetchAllPublicRepos(username, headers),
      fetch(
        `https://api.github.com/search/issues?q=author:${encodeURIComponent(username)}+type:pr+is:merged+merged:>=${oneYearAgoISO}`,
        { headers }
      ).catch(() => null),
      hasToken
        ? fetch('https://api.github.com/graphql', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify(graphqlQuery)
          }).catch(() => null)
        : Promise.resolve(null)
    ]);

    if (reposResult.rateLimited || (searchRes && isRateLimited(searchRes.status)) || (gqlRes && isRateLimited(gqlRes.status))) {
      return sendJson(res, 429, { error: 'rate_limited' });
    }

    const userData = await userRes.json();
    const reposData = reposResult.repos;

    // 2. Repo metrics: ownRepos, forkedRepos, stars (own non-fork only), topRepoStarShare
    let ownRepos = 0;
    let forkedRepos = 0;
    let stars = 0;
    let topOwnRepoStars = 0;
    const langCounts = {};
    let totalLangRepos = 0;

    for (const repo of reposData) {
      if (repo.fork) {
        forkedRepos++;
      } else {
        ownRepos++;
        const s = repo.stargazers_count || 0;
        stars += s;
        if (s > topOwnRepoStars) {
          topOwnRepoStars = s;
        }
      }
      if (repo.language) {
        langCounts[repo.language] = (langCounts[repo.language] || 0) + 1;
        totalLangRepos++;
      }
    }

    const topRepoStarShare = stars > 0 ? (topOwnRepoStars / stars) : 0;

    const languages = Object.entries(langCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, count]) => ({
        name,
        percent: totalLangRepos > 0 ? Math.round((count / totalLangRepos) * 100) : 0
      }));

    const sortedRepos = [...reposData].sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0));
    const nonForks = sortedRepos.filter(r => !r.fork);
    const candidateRepos = nonForks.length >= 2 ? nonForks : sortedRepos;
    const topRepos = candidateRepos.slice(0, 2).map(r => ({
      name: r.name,
      stars: r.stargazers_count || 0,
      language: r.language || 'Plain Text'
    }));

    // 3. Fetch commit timestamps from top repo first; only query up to 4 more if under 50 samples
    const reposToCheck = reposData.filter(r => !r.fork).slice(0, 5);
    const commitHours = [];
    if (reposToCheck.length > 0) {
      const firstHours = await fetchRepoCommitHours(reposToCheck[0], username, headers);
      commitHours.push(...firstHours.slice(0, 50));

      if (commitHours.length < 50 && reposToCheck.length > 1) {
        const extraLists = await Promise.all(
          reposToCheck.slice(1).map((repo) => fetchRepoCommitHours(repo, username, headers))
        );
        for (const hours of extraLists) {
          for (const h of hours) {
            if (commitHours.length >= 50) break;
            commitHours.push(h);
          }
          if (commitHours.length >= 50) break;
        }
      }
    }

    let timedCommits = null;
    let nightShare = null;
    let lateNightShare = null;

    if (commitHours.length >= 20) {
      timedCommits = commitHours.length;
      const nightCount = commitHours.filter(h => h >= 22 || h <= 3).length;
      nightShare = nightCount / timedCommits;

      const lateNightCount = commitHours.filter(h => h >= 2 && h <= 4).length;
      lateNightShare = lateNightCount / timedCommits;
    }

    // 4. Merged PRs (12 months)
    let prsMerged = 0;
    const searchOk = Boolean(searchRes && searchRes.ok);
    if (searchOk) {
      try {
        const searchData = await searchRes.json();
        prsMerged = searchData.total_count || 0;
      } catch (_) {}
    }

    // 5. GraphQL contributionsCollection
    let calendar = [];
    let commits = 0;
    let prsOpened = 0;
    let issues = 0;
    let longestStreak = 0;
    let currentStreak = 0;
    let gqlOk = !hasToken;

    if (gqlRes && gqlRes.ok) {
      try {
        const gqlData = await gqlRes.json();
        if (Array.isArray(gqlData.errors) && gqlData.errors.some(e => e.type === 'RATE_LIMITED')) {
          return sendJson(res, 429, { error: 'rate_limited' });
        }
        const collection = gqlData.data?.user?.contributionsCollection;
        if (collection) {
          gqlOk = true;
          commits = (collection.totalCommitContributions || 0) + (collection.restrictedContributionsCount || 0);
          prsOpened = collection.totalPullRequestContributions || 0;
          issues = collection.totalIssueContributions || 0;

          const weeks = collection.contributionCalendar?.weeks || [];
          for (const week of weeks) {
            for (const day of week.contributionDays || []) {
              calendar.push({
                date: day.date,
                count: day.contributionCount || 0
              });
            }
          }

          const streaks = calculateStreaks(calendar);
          longestStreak = streaks.longestStreak;
          currentStreak = streaks.currentStreak;
        }
      } catch (_) {}
    }

    // 6. Calendar metrics: activeDays, weekendShare, last30, prev90
    let activeDays = 0;
    let weekendContributions = 0;
    let totalContributions = 0;

    for (const day of calendar) {
      const cnt = day.count || 0;
      if (cnt > 0) activeDays++;
      totalContributions += cnt;

      if (day.date) {
        const d = new Date(day.date + 'T00:00:00Z').getUTCDay();
        if (d === 0 || d === 6) {
          weekendContributions += cnt;
        }
      }
    }

    const weekendShare = totalContributions > 0 ? (weekendContributions / totalContributions) : 0;
    const last30 = calendar.slice(-30).reduce((sum, d) => sum + (d.count || 0), 0);
    const prev90 = calendar.slice(-120, -30).reduce((sum, d) => sum + (d.count || 0), 0);

    // monthsActive: months since account created, capped at 12
    const createdAtDate = userData.created_at ? userData.created_at.split('T')[0] : '';
    let monthsActive = 12;
    if (userData.created_at) {
      const createdTime = new Date(userData.created_at).getTime();
      const diffMonths = (Date.now() - createdTime) / (1000 * 60 * 60 * 24 * 30.4375);
      monthsActive = Math.min(12, Math.max(0.1, diffMonths));
    }

    const responsePayload = {
      profile: {
        login: userData.login,
        name: userData.name || userData.login,
        avatar: userData.avatar_url || '',
        bio: userData.bio || '',
        followers: userData.followers || 0,
        following: userData.following || 0,
        createdAt: createdAtDate,
        publicRepos: userData.public_repos || 0,
        monthsActive
      },
      stats: {
        stars,
        commits,
        prsOpened,
        prsMerged,
        issues,
        longestStreak,
        currentStreak,
        ownRepos,
        forkedRepos,
        topRepoStarShare,
        activeDays,
        weekendShare,
        last30,
        prev90,
        timedCommits,
        nightShare,
        lateNightShare
      },
      languages,
      topRepos,
      calendar,
      calendarTotal: totalContributions,
      commitHours
    };

    const isComplete = searchOk && gqlOk;
    if (isComplete) {
      setCached(cacheKey, responsePayload);
    }
    return sendJson(res, 200, responsePayload, isComplete ? CACHE_HEADER : NO_STORE_HEADER);
  } catch (err) {
    return sendJson(res, 500, { error: 'server_error' });
  }
}
