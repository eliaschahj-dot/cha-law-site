/**
 * 칼럼 끝 '이어서 많이 읽으신 글' 순서(2026.12.28). 방문 기록(analytics.js)으로 후보 글의 순서만 정해 돌려준다. 조회수는 밖으로 내보내지 않는다.
 * 1순위: 지금 글을 읽은 방문에서 그 뒤에 이어 읽은 횟수, 2순위: 그 글을 읽은 방문 수. 기록이 없으면 받은 순서(관련도) 그대로.
 */
import { readEvents, buildSessions } from './analytics.js';

const DAYS = 180;
const TTL = 60 * 60 * 1000;
const SLUG = /^[A-Za-z0-9-]{1,120}$/;

/** 방문 목록 → { reads: 글별 방문 수, next: 글별 이어 읽은 글 } */
export function countReads(sessions, redirects = {}) {
  const reads = new Map(), next = new Map();
  for (const s of sessions) {
    const seen = [];
    for (const pg of s.pages) {
      const m = /^\/columns\/([A-Za-z0-9-]+)\/?$/.exec(pg.path);
      if (!m) continue;
      const slug = redirects[m[1]] || m[1];
      if (seen.includes(slug)) continue;
      reads.set(slug, (reads.get(slug) || 0) + 1);
      for (const from of seen) {
        if (!next.has(from)) next.set(from, new Map());
        next.get(from).set(slug, (next.get(from).get(slug) || 0) + 1);
      }
      seen.push(slug);
    }
  }
  return { reads, next };
}

export function rank({ reads, next }, from, candidates) {
  const after = next.get(from) || new Map();
  return candidates
    .map((slug, i) => ({ slug, i, n: after.get(slug) || 0, r: reads.get(slug) || 0 }))
    .sort((a, b) => b.n - a.n || b.r - a.r || a.i - b.i)
    .map((x) => x.slug);
}

let cache = null, at = 0, loading = null;
function load(redirects) {
  if (cache && Date.now() - at < TTL) return Promise.resolve(cache);
  loading ??= readEvents(DAYS)
    .then((ev) => { cache = countReads(buildSessions(ev, DAYS).sessions, redirects); at = Date.now(); return cache; })
    .finally(() => { loading = null; });
  return loading;
}

export const popularRoute = (redirects) => async (req, res) => {
  const from = String(req.query.from || '');
  const list = [...new Set(String(req.query.c || '').split(','))].filter((s) => SLUG.test(s)).slice(0, 20);
  if (!SLUG.test(from) || !list.length) return res.status(400).json({ order: [] });
  try {
    const order = rank(await load(redirects), from, list);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json({ order });
  } catch (e) {
    console.error('[popular]', e?.message || e);
    res.status(500).json({ order: [] });
  }
};
