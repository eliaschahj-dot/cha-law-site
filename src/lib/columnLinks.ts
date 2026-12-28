/* 칼럼 본문 → 관련 칼럼 연결(2026.12.28).
   원고(md)는 건드리지 않고 빌드할 때 HTML 에 붙인다. 그래서 새로 동기화된 글에도 자동으로 들어간다.
   1) 문장 안 링크: 본문에 다른 칼럼의 키워드나 아래 TERMS 의 말이 나오면 그 칼럼으로 잇는다(문단당 1개, 글당 최대 4개).
   2) '이어서 읽기': 소제목 내용과 가장 가까운 칼럼을 그 단락 끝에 한 줄로 붙인다(글당 최대 2개).
   주제(태그)가 다르거나 점수가 낮은 글은 억지로 붙이지 않는다.
   소제목·표·핵심 요약에는 링크를 넣지 않고, 같은 글로 두 번 잇지 않는다. */
import { postPath, variantOfSection, type Post } from '../data/posts';

/** 본문에 나오는 말 → 연결할 칼럼의 keyword. 띄어쓰기는 달라도 된다. */
const TERMS: Record<'in' | 're', [string, string][]> = {
  in: [
    ['유언무효확인의 소', '유언무효확인소송'], ['유언무효확인 소송', '유언무효확인소송'], ['유언장 무효', '유언장 무효'], ['유언장의 효력', '유언장 효력'],
    ['자필증서 유언', '자필유언장 효력'], ['자필 유언장', '자필유언장 효력'], ['유언공증', '유언공증 절차'], ['공정증서 유언', '유언공증 절차'], ['유언대용신탁', '유언대용신탁 장단점'],
    ['의사능력', '유언무효확인소송 사유'], ['법정상속분', '유산 상속 비율'], ['상속 순위', '유산상속 순위 비율'], ['대습상속', '대습상속 요건'],
    ['상속재산분할심판', '상속재산분할심판청구 절차'], ['분할심판', '상속재산분할심판청구 절차'], ['법원의 분할 절차', '상속재산분할심판청구 절차'], ['상속재산분할협의서', '상속재산분할협의서 작성 방법'], ['분할협의서', '상속재산분할협의서 작성 방법'],
    ['특별한정승인', '특별한정승인 신청 절차'], ['한정승인', '상속포기 한정승인 차이'], ['상속포기', '상속포기 기간'],
    ['유류분', '유류분 계산 방법'], ['기여분', '상속 기여분 인정 요건'], ['특별수익', '특별수익 계산'], ['성년후견', '성년후견인 신청'], ['한정후견', '한정후견인 신청'], ['특별대리인', '상속 특별대리인'],
    ['상속회복청구', '상속회복청구권 기간'], ['상속등기', '상속등기 필요서류'], ['상속세', '상속세 신고기한'], ['상속재산 조회', '상속재산조회 방법'], ['사망보험금', '사망보험금 상속재산'],
    ['내용증명', '내용증명 받았을 때'], ['지급명령', '지급명령 이의신청'], ['가압류', '가압류 가처분'], ['처분금지가처분', '처분금지가처분 신청'], ['점유이전금지가처분', '점유이전금지가처분 신청'],
    ['소멸시효', '소멸시효 중단'], ['강제집행', '부동산 강제집행 절차'], ['채권압류', '채권압류 및 추심명령'], ['재산명시', '재산명시신청 절차'],
  ],
  re: [
    ['임차권등기명령', '임차권등기명령 신청'], ['임차권등기', '임차권등기명령'], ['대항력', '대항력 있는 임차인'], ['확정일자', '전입신고 확정일자 효력'], ['배당요구', '경매 배당요구'],
    ['전세보증금 반환소송', '전세보증금반환소송'], ['보증금 반환소송', '전세보증금반환소송'], ['전세사기', '전세사기 예방법'], ['묵시적 갱신', '묵시적 갱신 해지'], ['계약갱신청구권', '계약갱신청구권 거절'], ['근저당', '근저당설정 확인방법'],
    ['가계약금', '가계약금 반환'], ['권리금', '상가 권리금 회수'], ['명도소송', '명도소송 절차'], ['내용증명', '내용증명 보내는법'], ['가압류', '부동산 가압류 신청방법'], ['명의신탁', '부동산 명의신탁 반환'],
    ['분양계약 해제', '분양계약 해지'], ['현금청산', '재개발 현금청산'], ['유치권', '유치권 성립요건'], ['공사대금', '공사대금 청구'],
  ],
};
const MAX_INLINE = 4, MAX_NEXT = 2, MIN_SCORE = 2.6;
const norm = (s: string) => s.replace(/\s+/g, '');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** 띄어쓰기가 달라도 맞는 정규식 재료 */
const loose = (s: string) => s.trim().split(/\s+/).map(esc).join('\\s*');
const grams = (s: string) => { const t = s.replace(/[^가-힣0-9A-Za-z]+/g, ' ').split(' ').filter(Boolean); const g = new Set<string>(); for (const w of t) for (let i = 0; i + 2 <= w.length; i++) g.add(w.slice(i, i + 2)); return g; };

interface Index { posts: { p: Post; k: string; g: Set<string> }[]; idf: Map<string, number>; rules: { re: RegExp; p: Post }[] }
const cache = new Map<string, Index>();
function indexOf(all: Post[], v: 'in' | 're'): Index {
  const hit = cache.get(v); if (hit) return hit;
  // 재작성이 끝나고 전문이 실린 글만 연결 대상으로 쓴다
  const posts = all.filter((p) => variantOfSection(p.section) === v && p.full && p.rewritten && p.keyword).map((p) => ({ p, k: norm(p.keyword!), g: grams(`${p.keyword} ${p.title}`) }));
  const df = new Map<string, number>();
  posts.forEach((x) => x.g.forEach((t) => df.set(t, (df.get(t) ?? 0) + 1)));
  const idf = new Map([...df].map(([t, n]) => [t, Math.log(posts.length / n)]));
  const byKey = new Map<string, Post>(); posts.forEach((x) => { if (!byKey.has(x.k)) byKey.set(x.k, x.p); }); // 최신 글 우선(posts 는 최신순)
  const pairs = new Map<string, { t: string; p: Post }>();
  for (const [t, k] of TERMS[v]) { const p = byKey.get(norm(k)); if (p) pairs.set(norm(t), { t, p }); }
  for (const x of posts) if (x.k.length >= 5 && !pairs.has(x.k)) pairs.set(x.k, { t: x.p.keyword!, p: byKey.get(x.k)! });
  const rules = [...pairs.values()].sort((a, b) => norm(b.t).length - norm(a.t).length).map(({ t, p }) => ({ re: new RegExp(`(?<![가-힣])${loose(t)}`), p }));
  const out = { posts, idf, rules }; cache.set(v, out); return out;
}

export function linkColumn(html: string, self: Post, all: Post[]): { html: string; linked: Set<string> } {
  const { posts, idf, rules } = indexOf(all, variantOfSection(self.section));
  const linked = new Set<string>([self.id]);
  const selfKey = norm(self.keyword ?? '');
  const selfRe = selfKey ? new RegExp(loose(self.keyword!), 'g') : null;
  let inline = 0;
  const parts = html.split(/(?=<h2[\s>])/); // [도입, 소제목1, 소제목2, …]
  const out = parts.map((part) => part.replace(/<p>([\s\S]*?)<\/p>/g, (m, body: string) => {
    if (inline >= MAX_INLINE || /<(a|img|strong)[\s>]/.test(body)) return m;
    // 이 글 자신의 키워드가 나온 자리는 가려서, 그 일부만 링크가 걸리지 않게 한다
    const text = selfRe ? body.replace(selfRe, (x) => '\u0000'.repeat(x.length)) : body;
    for (const { re, p } of rules) {
      if (linked.has(p.id) || norm(p.keyword!) === selfKey) continue;
      const hit = text.match(re);
      if (!hit || hit.index === undefined) continue;
      if (body.slice(0, hit.index).lastIndexOf('<') > body.slice(0, hit.index).lastIndexOf('>')) continue; // 태그 속성 안
      linked.add(p.id); inline++;
      return `<p>${body.slice(0, hit.index)}<a href="${postPath(p)}" title="${escHtml(p.title)}">${hit[0]}</a>${body.slice(hit.index + hit[0].length)}</p>`;
    }
    return m;
  }));
  // 소제목 단락마다 가장 가까운 글을 고르고, 점수가 높은 단락부터 붙인다
  const cand: { i: number; p: Post; s: number }[] = [];
  parts.forEach((part, i) => {
    if (i === 0) return;
    const text = part.replace(/<[^>]+>/g, ' ');
    const head = grams((part.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '').replace(/<[^>]+>/g, ' ')), bodyG = grams(text);
    for (const x of posts) {
      if (linked.has(x.p.id) || x.k === selfKey) continue;
      let s = 0, tot = 0;
      x.g.forEach((t) => { const w = idf.get(t) ?? 0; tot += w; s += head.has(t) ? w * 2 : bodyG.has(t) ? w : 0; });
      if (!x.p.tags.some((t) => self.tags.includes(t))) s *= 0.4; // 주제가 다르면 뒤로
      s /= Math.sqrt(tot || 1);
      if (s >= MIN_SCORE) cand.push({ i, p: x.p, s });
    }
  });
  cand.sort((a, b) => b.s - a.s);
  const used = new Set<number>(); let n = 0;
  for (const c of cand) {
    if (n >= MAX_NEXT) break;
    if (used.has(c.i) || linked.has(c.p.id)) continue;
    used.add(c.i); linked.add(c.p.id); n++;
    out[c.i] += `<a class="readnext" href="${postPath(c.p)}"><span class="rn-t"><small>이 내용이 더 궁금하시다면</small><b>${escHtml(c.p.title)}</b></span><span class="rn-b">이어서 읽기<i aria-hidden="true">→</i></span></a>`;
  }
  linked.delete(self.id);
  return { html: out.join(''), linked };
}
