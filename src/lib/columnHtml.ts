/* 칼럼 본문 HTML 다듬기(2026.12.28 '옆에 목차' 디자인). 원고(md)는 그대로 두고 빌드할 때 모양만 바꾼다. */
export interface TocItem { id: string; text: string }
const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** 두 칸짜리 표 → 위아래로 읽는 목록. 첫 칸이 1, 2, 3 이면 번호 단계로 바꾼다. 세 칸 이상은 표로 둔다. */
function tableToList(table: string): string {
  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1].trim()));
  if (rows.length < 2 || rows.some((r) => r.length !== 2)) return `<div class="tablebox">${table}</div>`;
  const [head, ...body] = rows;
  if (body.every((r, i) => strip(r[0]).replace(/\D/g, '') === String(i + 1) && strip(r[0]).length <= 4)) return `<ol class="cstep">${body.map((r, i) => `<li><i aria-hidden="true">${i + 1}</i><span>${r[1]}</span></li>`).join('')}</ol>`;
  const h = head.map(strip);
  const li = (r: string[]) => `<li><b>${r[0].replace(/<\/?strong>/g, '')}</b><span>${r[1].replace(/<\/?strong>/g, '')}</span></li>`;
  // 머리줄이 제목이 아니라 내용인 표(첫 줄부터 '분야 | 상속')는 머리줄도 목록에 넣는다
  if (/^(분야|①)/.test(h[0]) || h[1].length > 24) return `<ul class="rows">${rows.map(li).join('')}</ul>`;
  const cap = h.join('') === '항목내용' || h.join('') === '요건내용' ? '' : `<p class="rowcap">${h[0]} · ${h[1]}</p>`;
  return `${cap}<ul class="rows">${body.map(li).join('')}</ul>`;
}

export function shapeColumn(src: string): { html: string; toc: TocItem[] } {
  let html = src.replace(/<table[\s\S]*?<\/table>/g, tableToList);
  // 맨 앞의 '핵심 요약' + 번호 목록을 요약 구역으로 묶는다(목차에는 넣지 않는다)
  html = html.replace(/<blockquote>\s*(<p>\s*<strong>핵심 요약<\/strong>\s*<\/p>)\s*<\/blockquote>/, '$1');
  html = html.replace(/<(p|h[2-4])[^>]*>\s*(?:<strong>)?\s*핵심\s*요약\s*:?\s*(?:<\/strong>)?\s*<\/\1>\s*(<ol[^>]*>[\s\S]*?<\/ol>)/, '<section class="sum"><h2 data-sum>세 줄 요약</h2>$2</section>');
  const toc: TocItem[] = []; let n = 0;
  html = html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/g, (m, attr: string, inner: string) => {
    if (attr.includes('data-sum')) return m;
    const id = `s${++n}`; toc.push({ id, text: strip(inner) });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html, toc };
}
