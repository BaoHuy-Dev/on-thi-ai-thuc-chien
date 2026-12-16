'use strict';
/* Ôn thi ĐGNL AI Thực chiến — đề tải trực tiếp từ trang Sổ tay (cộng đồng); tiến độ lưu localStorage. */
const SRC = 'https://buiductuan2884-max.github.io/SoTay-DGNL-VinUni-AI-ThucChien/';
const MOD = { A: 'Toán', B: 'Lập trình', C: 'AI & sản phẩm', D: 'Logic & đạo đức' };
const LEVEL = { 'nhan-biet': 'Nhận biết', 'thong-hieu': 'Thông hiểu', 'van-dung': 'Vận dụng', 'van-dung-cao': 'Vận dụng cao' };
const TYPE = { mcq: 'Trắc nghiệm', numeric: 'Điền số', output: 'Đoán output', code: 'Viết code', essay: 'Tự luận' };
const $ = (s, r = document) => r.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('onthi:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('onthi:' + k, JSON.stringify(v)); } catch { /* đầy bộ nhớ: bỏ qua */ } },
  del(k) { localStorage.removeItem('onthi:' + k); },
};
let MAN = null, SET = null, DATA = null, DET = null, ATT = null, tick = null;
const cache = {};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = x => String(x).replace('.', ',');
const fmtT = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(ss).padStart(2, '0'); };
const pts = x => num(Math.round(x * 100) / 100);

/* ---------- Markdown + công thức ---------- */
function md(src) {
  if (!src) return '';
  const math = [];
  const keep = m => { math.push(m); return '@@M' + (math.length - 1) + '@@'; };
  let s = String(src).replace(/\$\$[\s\S]+?\$\$/g, keep).replace(/\\\[[\s\S]+?\\\]/g, keep).replace(/\\\(.+?\\\)/g, keep)
    .replace(/\$(?=\S)[^$\n]*?\S\$|\$\S\$/g, keep);
  let h = marked.parse(s, { gfm: true });
  h = h.replace(/@@M(\d+)@@/g, (_, i) => esc(math[i]));
  return DOMPurify.sanitize(h, { ADD_ATTR: ['target'] });
}
const mdi = src => md(src).replace(/^\s*<p>([\s\S]*)<\/p>\s*$/, '$1');
let mermaidP = null;
function loadMermaid() {
  return mermaidP ||= new Promise((ok, no) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js';
    sc.onload = () => { mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'default' }); ok(mermaid); };
    sc.onerror = no; document.head.appendChild(sc);
  });
}
function enhance(el) {
  if (window.renderMathInElement) renderMathInElement(el, { throwOnError: false, delimiters: [
    { left: '$$', right: '$$', display: true }, { left: '\\[', right: '\\]', display: true },
    { left: '$', right: '$', display: false }, { left: '\\(', right: '\\)', display: false }] });
  const ms = [...el.querySelectorAll('code.language-mermaid')];
  if (ms.length) {
    const nodes = ms.map(c => { const d = document.createElement('div'); d.className = 'mermaid'; d.textContent = c.textContent; c.parentElement.replaceWith(d); return d; });
    loadMermaid().then(m => m.run({ nodes })).catch(() => nodes.forEach(n => n.outerHTML = '<pre>' + esc(n.textContent) + '</pre>'));
  }
}

/* ---------- Dữ liệu ---------- */
async function getJSON(u) { if (cache[u]) return cache[u]; const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u); return cache[u] = await r.json(); }
const setById = id => MAN.sets.find(s => s.id === id);
const modName = m => (SET && SET.parts && SET.parts[m]) || MOD[m] || m;
const attKey = id => 'att:' + id;

/* ---------- Chấm ---------- */
function parseNum(v) {
  if (v == null) return NaN;
  let t = String(v).trim().replace(/[\s%]/g, '');
  if (t === '') return NaN;
  const dots = (t.match(/\./g) || []).length, commas = (t.match(/,/g) || []).length;
  if (dots && commas) t = t.indexOf('.') < t.indexOf(',') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (dots > 1) t = t.replace(/\./g, '');
  else if (commas > 1) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  return Number(t);
}
const normOut = (s, ic) => { let t = String(s ?? '').replace(/\r/g, '').split('\n').map(l => l.replace(/\s+$/, '')).join('\n').trim(); return ic ? t.toLowerCase() : t; };
function objective(q) { return ['mcq', 'numeric', 'output'].includes(q.type); }
function isRight(q, v) {
  if (v == null || v === '') return null;
  if (q.type === 'mcq') return v === q.answer;
  if (q.type === 'numeric') { const x = parseNum(v); if (isNaN(x)) return false; const tol = q.tol ?? Math.max(1e-9, Math.abs(q.answer) * 1e-6); return Math.abs(x - q.answer) <= tol + 1e-12; }
  if (q.type === 'output') { const u = normOut(v, q.ignoreCase); return [q.answer, ...(q.accept || [])].some(a => normOut(a, q.ignoreCase) === u); }
  return null;
}
function rubricItems(q) {
  const r = q.rubric || []; if (!r.length) return [];
  if (typeof r[0] === 'string') return r.map(t => ({ t, p: q.points / r.length }));
  return r.map(o => ({ t: o.criterion, p: o.points }));
}
function scoreOf(i) {
  const q = DATA.questions[i];
  if (objective(q)) return isRight(q, ATT.ans[i]) ? q.points : 0;
  const sel = ATT.self[i] || []; return rubricItems(q).reduce((s, it, k) => s + (sel.includes(k) ? it.p : 0), 0);
}
function state(i) {
  const q = DATA.questions[i], v = ATT.ans[i], shown = ATT.done || ATT.chk[i];
  if (objective(q) && shown && v != null && v !== '') return isRight(q, v) ? 'r' : 'w';
  if (!objective(q) && ATT.self[i] && (ATT.done || ATT.open[i])) return 's';
  if (ATT.done && objective(q) && (v == null || v === '')) return 'b';
  return v != null && v !== '' ? 'ans' : '';
}

/* ---------- Trang chủ ---------- */
function home() {
  stopTick(); SET = DATA = ATT = null; $('#bar').innerHTML = '';
  const q = (LS.get('q', '') || '').toLowerCase();
  const done = MAN.sets.filter(s => (LS.get('hist:' + s.id, [])).length).length;
  let h = `<div class="wrap"><div class="hero"><h1>Luyện đề ĐGNL AI Thực chiến</h1>
<p>${MAN.sets.length} bộ đề · ${MAN.sets.reduce((a, s) => a + s.n, 0).toLocaleString('vi')} câu · đã làm ${done} bộ.
<b>Thi thử</b>: đếm ngược, nộp bài mới hiện đáp án. <b>Luyện tập</b>: bấm giờ, kiểm tra và xem lời giải từng câu.</p></div>
<div class="tools"><input id="search" placeholder="Tìm đề theo tên hoặc mô tả…" value="${esc(q)}"></div>`;
  for (const g of MAN.groups) {
    const list = MAN.sets.filter(s => s.group === g.id && (!q || (s.title + ' ' + s.desc).toLowerCase().includes(q)));
    if (!list.length) continue;
    h += `<section class="group"><h2>${esc(g.name)}</h2><div class="grid">`;
    for (const s of list) {
      const hist = LS.get('hist:' + s.id, []), best = hist.length ? Math.max(...hist.map(x => x.score)) : null, a = LS.get(attKey(s.id), null);
      h += `<div class="set"><h3>${esc(s.title)}</h3>
<div class="meta">${s.n} câu · ${s.minutes} phút · ${pts(s.points)} điểm ${s.detail ? '<span class="tag-detail">Lời giải chi tiết + hình</span>' : ''}</div>
${s.desc ? `<p>${esc(s.desc.length > 150 ? s.desc.slice(0, 150) + '…' : s.desc)}</p>` : ''}
${best != null ? `<div class="best">Cao nhất ${pts(best)}/${pts(s.points)} · ${hist.length} lần</div>` : ''}
${a && !a.done ? `<div class="meta"><span class="pill">Đang làm · ${a.mode === 'thi' ? 'Thi thử' : 'Luyện tập'}</span></div>` : ''}
<div class="act">${a && !a.done ? `<button class="btn solid small" data-go="${s.id}">Tiếp tục</button>` : ''}
<button class="btn small ${a && !a.done ? '' : 'solid'}" data-start="${s.id}" data-mode="thi">Thi thử</button>
<button class="btn small" data-start="${s.id}" data-mode="luyen">Luyện tập</button></div></div>`;
    }
    h += '</div></section>';
  }
  h += `<p class="muted" style="margin-top:28px;font-size:13px"><a href="#" id="wipe">Xoá toàn bộ tiến độ trong trình duyệt này</a></p></div>`;
  $('#app').innerHTML = h;
  const se = $('#search'); se.oninput = () => { LS.set('q', se.value); const p = se.selectionStart; home(); const n = $('#search'); n.focus(); n.setSelectionRange(p, p); };
  $('#app').onclick = e => {
    const t = e.target.closest('[data-start],[data-go]'); if (t) { e.preventDefault(); return t.dataset.go ? (location.hash = '#/de/' + t.dataset.go) : startAsk(t.dataset.start, t.dataset.mode); }
    if (e.target.id === 'wipe') { e.preventDefault(); confirmBox('Xoá toàn bộ tiến độ?', 'Mọi bài đang làm và lịch sử điểm trong trình duyệt này sẽ mất.', 'Xoá', () => { Object.keys(localStorage).filter(k => k.startsWith('onthi:')).forEach(k => localStorage.removeItem(k)); home(); }); }
  };
}

function confirmBox(title, body, okText, onOk) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div><h3>${esc(title)}</h3><div>${body}</div><div class="row"><button class="btn" data-x>Huỷ</button><button class="btn solid" data-ok>${esc(okText)}</button></div></div>`;
  document.body.appendChild(m);
  m.onclick = e => { if (e.target === m || e.target.dataset.x !== undefined) m.remove(); if (e.target.dataset.ok !== undefined) { const r = onOk(m); if (r !== false) m.remove(); } };
}

function startAsk(id, mode) {
  const s = setById(id), a = LS.get(attKey(id), null);
  const body = `<div class="choose">
${a && !a.done ? `<label><input type="radio" name="m" value="tiep" checked> <b>Tiếp tục bài đang làm</b> (${a.mode === 'thi' ? 'Thi thử' : 'Luyện tập'}, đã trả lời ${Object.values(a.ans).filter(v => v !== '' && v != null).length} câu)</label>` : ''}
<label><input type="radio" name="m" value="thi" ${(!a || a.done) && mode === 'thi' ? 'checked' : ''}> <b>Thi thử</b> — đếm ngược ${s.minutes} phút, hết giờ tự nộp, nộp xong mới hiện đáp án và điểm.</label>
<label><input type="radio" name="m" value="luyen" ${(!a || a.done) && mode === 'luyen' ? 'checked' : ''}> <b>Luyện tập</b> — bấm giờ (tạm dừng được), mỗi câu có nút Kiểm tra và Xem đáp án &amp; giải thích.</label></div>
${a && !a.done ? '<p class="muted" style="font-size:13px">Chọn thi thử hoặc luyện tập sẽ bỏ bài đang làm dở.</p>' : ''}`;
  confirmBox(s.title, body, 'Bắt đầu', m => {
    const v = $('input[name=m]:checked', m)?.value; if (!v) return false;
    if (v !== 'tiep') LS.set(attKey(id), newAtt(v, s));
    if (location.hash === '#/de/' + id) route(); else location.hash = '#/de/' + id;
  });
}
const newAtt = (mode, s) => ({ mode, start: Date.now(), endAt: mode === 'thi' ? Date.now() + s.minutes * 60000 : null, elapsed: 0, runSince: mode === 'luyen' ? Date.now() : null,
  ans: {}, flag: {}, open: {}, chk: {}, self: {}, done: false, cur: 0, filter: 'all' });

/* ---------- Làm bài ---------- */
async function openExam(id) {
  SET = setById(id); if (!SET) return home();
  ATT = LS.get(attKey(id), null);
  if (!ATT) { home(); return startAsk(id, 'luyen'); }
  $('#app').innerHTML = '<p class="muted pad">Đang tải đề…</p>';
  try {
    DATA = await getJSON(SRC + SET.path);
    DET = SET.detail ? await getJSON('data/loigiai/' + id + '.json').catch(() => null) : null;
  } catch (e) {
    $('#app').innerHTML = `<div class="wrap"><p>Không tải được đề từ trang nguồn (${esc(e.message)}). Kiểm tra mạng rồi tải lại trang.</p><p><a href="#/">Về danh sách đề</a></p></div>`; return;
  }
  if (ATT.cur >= DATA.questions.length) ATT.cur = 0;
  renderExam(); startTick();
}
const save = () => LS.set(attKey(SET.id), ATT);
function visible() {
  const f = ATT.filter, qs = DATA.questions;
  return qs.map((q, i) => i).filter(i => {
    const st = state(i);
    if (f === 'all') return true; if (f in MOD) return qs[i].module === f;
    if (f === 'flag') return ATT.flag[i]; if (f === 'todo') return !ATT.ans[i] && ATT.ans[i] !== 0;
    if (f === 'w') return st === 'w' || st === 'b'; if (f === 'r') return st === 'r'; if (f === 'self') return !objective(qs[i]);
    return true;
  });
}

function renderBar() {
  const n = DATA.questions.length, a = Object.values(ATT.ans).filter(v => v !== '' && v != null).length;
  $('#bar').innerHTML = `<span class="pill">${ATT.mode === 'thi' ? 'Thi thử' : 'Luyện tập'}</span>
<span class="muted" style="font-size:14px">${esc(SET.title)} · đã làm ${a}/${n}</span>
<span class="timer" id="timer"></span>
${ATT.mode === 'luyen' && !ATT.done ? `<button class="btn small" id="pause">${ATT.runSince ? 'Tạm dừng' : 'Chạy tiếp'}</button>` : ''}
${!ATT.done ? `<button class="btn small solid" id="submit">${ATT.mode === 'thi' ? 'Nộp bài' : 'Kết thúc & chấm'}</button>` : `<button class="btn small" id="again">Làm lại</button>`}
<a class="btn small" href="#/">Danh sách đề</a>`;
  $('#submit') && ($('#submit').onclick = askSubmit);
  $('#again') && ($('#again').onclick = () => startAsk(SET.id, ATT.mode));
  $('#pause') && ($('#pause').onclick = () => { if (ATT.runSince) { ATT.elapsed += Date.now() - ATT.runSince; ATT.runSince = null; } else ATT.runSince = Date.now(); save(); renderBar(); updTimer(); });
  updTimer();
}
function updTimer() {
  const t = $('#timer'); if (!t || !ATT) return;
  if (ATT.done) { t.textContent = 'Thời gian ' + fmtT(ATT.used || 0); t.className = 'timer'; return; }
  if (ATT.mode === 'thi') {
    const left = ATT.endAt - Date.now(); t.textContent = fmtT(left); t.className = 'timer' + (left < 5 * 60000 ? ' low' : '');
    if (left <= 0) submit(true);
  } else t.textContent = fmtT(ATT.elapsed + (ATT.runSince ? Date.now() - ATT.runSince : 0));
}
function startTick() { stopTick(); tick = setInterval(updTimer, 1000); }
function stopTick() { if (tick) clearInterval(tick); tick = null; }

function renderSide() {
  const qs = DATA.questions, vis = new Set(visible());
  const F = [['all', 'Tất cả'], ['todo', 'Chưa làm'], ['flag', 'Đánh dấu'], ...((ATT.done || Object.keys(ATT.chk).length) ? [['w', 'Sai/bỏ trống'], ['r', 'Đúng']] : []), ['self', 'Code & tự luận'],
    ...[...new Set(qs.map(q => q.module))].map(m => [m, 'Phần ' + m])];
  let h = `<div class="filters">${F.map(([k, t]) => `<button data-f="${k}" class="${ATT.filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  let curM = null;
  qs.forEach((q, i) => {
    if (q.module !== curM) { if (curM) h += '</div>'; curM = q.module; h += `<h4>Phần ${q.module} · ${esc(modName(q.module))}</h4><div class="pal">`; }
    if (!vis.has(i)) { h += `<button disabled style="opacity:.25">${i + 1}</button>`; return; }
    h += `<button data-i="${i}" class="${state(i)} ${ATT.flag[i] ? 'f' : ''} ${ATT.cur === i ? 'cur' : ''}" title="Câu ${i + 1}">${i + 1}</button>`;
  });
  h += `</div><div class="legend"><span>Xanh dương: đã trả lời · xanh lá: đúng · đỏ: sai/bỏ trống</span><span>Vàng: tự chấm · chấm cam: đánh dấu</span>
<span class="kbd">Phím: ← → chuyển câu · A–D chọn · F đánh dấu${ATT.mode === 'luyen' ? ' · Enter kiểm tra · X xem đáp án' : ''}</span></div>`;
  const side = $('#side'); side.innerHTML = h;
  side.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.f) { ATT.filter = b.dataset.f; const v = visible(); if (v.length && !v.includes(ATT.cur)) ATT.cur = v[0]; save(); renderSide(); renderQ(); }
    else if (b.dataset.i) go(+b.dataset.i);
  };
}

function renderExam() {
  $('#app').innerHTML = `<div class="wrap"><div id="res"></div><div class="exam"><aside class="side" id="side"></aside><div><div id="qv"></div></div></div></div>`;
  renderBar(); renderSide(); renderQ(); if (ATT.done) renderResult();
}
function go(i) { ATT.cur = i; save(); renderSide(); renderQ(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function step(d) { const v = visible(); if (!v.length) return; const k = v.indexOf(ATT.cur); go(v[Math.min(v.length - 1, Math.max(0, (k < 0 ? 0 : k + d)))]); }

function answerHTML(q) {
  if (q.type === 'mcq') { const o = q.options.find(o => o.key === q.answer); return `${esc(q.answer)} — ${mdi(o ? o.text : '')}`; }
  if (q.type === 'numeric') return `${esc(num(q.answer))}${q.unit ? ' ' + esc(q.unit) : ''}${q.tol ? ` <span class="muted" style="font-weight:400">(chấp nhận sai số ±${esc(num(q.tol))})</span>` : ''}`;
  if (q.type === 'output') return `<pre>${esc(q.answer)}</pre>${q.accept && q.accept.length ? '<span class="muted" style="font-weight:400">Cũng chấp nhận: ' + q.accept.map(a => '<code>' + esc(a) + '</code>').join(', ') + '</span>' : ''}`;
  return '';
}

function renderQ() {
  const i = ATT.cur, q = DATA.questions[i], n = DATA.questions.length, v = ATT.ans[i], done = ATT.done;
  const shown = done || ATT.chk[i] || ATT.open[i], rv = done || ATT.open[i];
  let h = `<article class="q"><div class="qhead"><h2>Câu ${i + 1}<span class="muted" style="font-size:15px;font-weight:400"> / ${n}</span></h2>
<span class="mod m${esc(q.module)}">Phần ${esc(q.module)} · ${esc(modName(q.module))}</span>
<span class="muted" style="font-size:14px">${TYPE[q.type] || q.type}${q.level ? ' · ' + (LEVEL[q.level] || q.level) : ''} · ${pts(q.points)} điểm</span>
<button class="btn small" id="flag" style="margin-left:auto">${ATT.flag[i] ? 'Bỏ đánh dấu' : 'Đánh dấu xem lại'}</button></div>
<div class="prompt" id="prompt">${md(q.prompt)}</div>`;
  if (q.type === 'mcq') {
    h += '<div class="opts">' + q.options.map(o => {
      let c = v === o.key ? 'sel' : '';
      if (shown && v) { if (o.key === q.answer) c = 'right'; else if (v === o.key) c = 'wrong'; }
      else if (rv && o.key === q.answer) c = 'right';
      return `<label class="opt ${c}"><input type="radio" name="o" value="${esc(o.key)}" ${v === o.key ? 'checked' : ''} ${done ? 'disabled' : ''}><span class="k">${esc(o.key)}.</span><span>${mdi(o.text)}</span></label>`;
    }).join('') + '</div>';
  } else if (q.type === 'numeric') {
    h += `<div class="inp"><input id="val" inputmode="decimal" placeholder="Nhập số, ví dụ 0,25" value="${esc(v ?? '')}" ${done ? 'disabled' : ''}>${q.unit ? `<div class="unit">Đơn vị: ${esc(q.unit)}</div>` : ''}</div>`;
  } else if (q.type === 'output') {
    h += `<div class="inp"><textarea id="val" style="min-height:70px" placeholder="Ghi đúng như Python in ra" ${done ? 'disabled' : ''}>${esc(v ?? '')}</textarea></div>`;
  } else {
    h += `<div class="inp"><textarea id="val" placeholder="${q.type === 'code' ? 'Viết code của bạn ở đây (nên viết ra giấy trước)…' : 'Viết dàn ý / bài làm của bạn…'}" ${done ? 'disabled' : ''}>${esc(v ?? '')}</textarea></div>`;
  }
  h += '<div class="qact">';
  if (!done && ATT.mode === 'luyen') {
    if (objective(q)) h += '<button class="btn solid" id="check">Kiểm tra</button>';
    h += `<button class="btn" id="open">${ATT.open[i] ? 'Ẩn đáp án' : (objective(q) ? 'Xem đáp án & giải thích' : 'Xem bài mẫu & rubric')}</button>`;
  }
  if (!done && ATT.mode === 'thi') h += '<span class="muted" style="font-size:14px">Đáp án và lời giải hiện sau khi nộp bài.</span>';
  if (objective(q) && (done || ATT.chk[i])) {
    const r = isRight(q, v);
    h += r == null ? '<span class="verdict w">Chưa trả lời</span>' : `<span class="verdict ${r ? 'r' : 'w'}">${r ? 'Đúng' : 'Sai'} · ${r ? pts(q.points) : 0}/${pts(q.points)} điểm</span>`;
  }
  h += '</div>';
  if (rv) h += revealHTML(q, i);
  const vis = visible(), k = vis.indexOf(i);
  h += `</article><div class="nav"><button class="btn" id="prev" ${k <= 0 ? 'disabled' : ''}>← Câu trước</button><button class="btn solid" id="next" ${k < 0 || k >= vis.length - 1 ? 'disabled' : ''}>Câu sau →</button></div>`;
  const qv = $('#qv'); qv.innerHTML = h; enhance(qv);
  $('#flag').onclick = () => { ATT.flag[i] = !ATT.flag[i]; if (!ATT.flag[i]) delete ATT.flag[i]; save(); renderSide(); renderQ(); };
  $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);
  qv.querySelectorAll('input[name=o]').forEach(r => r.onchange = () => { ATT.ans[i] = r.value; delete ATT.chk[i]; save(); renderBar(); renderSide(); renderQ(); });
  const val = $('#val'); if (val && !done) val.oninput = () => { ATT.ans[i] = val.value; if (ATT.chk[i]) delete ATT.chk[i]; save(); renderBar(); renderSide(); };
  $('#check') && ($('#check').onclick = () => { ATT.chk[i] = true; save(); renderSide(); renderQ(); });
  $('#open') && ($('#open').onclick = () => { ATT.open[i] = !ATT.open[i]; if (!ATT.open[i]) delete ATT.open[i]; save(); renderSide(); renderQ(); });
  qv.querySelectorAll('.rub input').forEach(cb => cb.onchange = () => {
    const sel = new Set(ATT.self[i] || []); cb.checked ? sel.add(+cb.dataset.k) : sel.delete(+cb.dataset.k); ATT.self[i] = [...sel]; save(); renderSide();
    const t = $('#selfsum'); if (t) t.textContent = pts(scoreOf(i)); if (ATT.done) renderResult();
  });
}

function revealHTML(q, i) {
  const v = ATT.ans[i];
  let h = '<div class="reveal">';
  if (objective(q)) h += `<div class="sec">Đáp án</div><div class="ansbox">${answerHTML(q)}</div>`;
  if (q.type === 'numeric' && q.mistakes && v) {
    const x = parseNum(v), tol = q.tol ?? 1e-6, m = q.mistakes.find(m => Math.abs(m.value - x) <= Math.max(tol, Math.abs(m.value) * 1e-3));
    if (m) h += `<div class="box warn"><b>Bạn ra ${esc(num(m.value))}:</b> ${mdi(m.why)}</div>`;
  }
  if (q.trap) h += `<div class="box trap"><b>Bẫy:</b> ${mdi(q.trap)}</div>`;
  if (q.explanation) h += `<div class="sec">Giải thích</div><div>${md(q.explanation)}</div>`;
  if (q.distractors) {
    h += '<div class="sec">Vì sao các phương án khác sai</div><ul class="dis">' + Object.entries(q.distractors).map(([k, t]) =>
      `<li${v === k ? ' style="font-weight:600"' : ''}><b>${esc(k)}</b>${v === k ? ' (bạn chọn)' : ''}: ${mdi(t)}</li>`).join('') + '</ul>';
  }
  if (q.type === 'numeric' && q.mistakes && q.mistakes.length) h += '<div class="sec">Các đáp số sai hay gặp</div><ul class="dis">' + q.mistakes.map(m => `<li><b>${esc(num(m.value))}</b>: ${mdi(m.why)}</li>`).join('') + '</ul>';
  if (q.modelAnswer) {
    h += `<div class="sec">Bài mẫu</div>` + (q.type === 'code' ? `<pre><code>${esc(q.modelAnswer)}</code></pre>` : `<div class="mau">${md(q.modelAnswer)}</div>`);
  }
  const rub = rubricItems(q);
  if (rub.length) {
    const sel = ATT.self[i] || [];
    h += `<div class="sec">Rubric — tự chấm bài của bạn</div><div class="rub">` + rub.map((it, k) =>
      `<label><input type="checkbox" data-k="${k}" ${sel.includes(k) ? 'checked' : ''}><span>${mdi(it.t)} <span class="pts">(${pts(it.p)} đ)</span></span></label>`).join('') +
      `<div class="muted" style="font-size:14px">Điểm tự chấm: <b id="selfsum">${pts(scoreOf(i))}</b>/${pts(q.points)}</div></div>`;
  }
  if (q.long) h += `<div class="sec">Giải thích chi tiết</div><div class="long">${md(q.long)}</div>`;
  const d = DET && DET[i + 1];
  if (d) {
    h += `<div class="detail"><div class="sec">Lời giải chi tiết (bổ sung)</div>${d.canh_bao ? `<div class="box warn"><b>Lưu ý về đáp án gốc:</b> ${d.canh_bao}</div>` : ''}${d.steps}`;
    if (d.fig) h += `<div class="sec">Hình minh hoạ</div><div>${d.fig}</div>`;
    if (d.giang) h += `<div class="sec">Giảng giải</div>${d.giang}`;
    if (d.nen) h += `<div class="sec">Kiến thức nền</div>${d.nen}`;
    h += '</div>';
  }
  return h + '</div>';
}

function askSubmit() {
  const n = DATA.questions.length, a = Object.values(ATT.ans).filter(v => v !== '' && v != null).length;
  confirmBox(ATT.mode === 'thi' ? 'Nộp bài?' : 'Kết thúc và chấm điểm?', `Bạn đã trả lời ${a}/${n} câu.${a < n ? ` Còn ${n - a} câu bỏ trống.` : ''} Câu code và tự luận bạn tự chấm theo rubric sau khi nộp.`, 'Nộp bài', () => submit(false));
}
function submit(auto) {
  if (ATT.done) return;
  const now = Date.now();
  ATT.used = ATT.mode === 'thi' ? Math.min(now, ATT.endAt) - ATT.start : ATT.elapsed + (ATT.runSince ? now - ATT.runSince : 0);
  ATT.runSince = null; ATT.done = true; ATT.doneAt = now; ATT.auto = !!auto; ATT.filter = 'all';
  ATT.cur = 0; save(); pushHist(); renderExam();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function totals() {
  const by = {}; let s = 0, max = 0, r = 0, w = 0, b = 0;
  DATA.questions.forEach((q, i) => {
    const m = by[q.module] ||= { s: 0, max: 0 }; const x = scoreOf(i);
    m.s += x; m.max += q.points; s += x; max += q.points;
    if (objective(q)) { const st = isRight(q, ATT.ans[i]); st == null ? b++ : st ? r++ : w++; }
  });
  return { by, s, max, r, w, b };
}
function pushHist() {
  const t = totals(), k = 'hist:' + SET.id, hist = LS.get(k, []);
  hist.push({ at: ATT.doneAt, mode: ATT.mode, score: Math.round(t.s * 100) / 100, max: t.max, used: ATT.used });
  LS.set(k, hist.slice(-20));
}
function renderResult() {
  const t = totals(), hist = LS.get('hist:' + SET.id, []);
  // cập nhật điểm lần nộp gần nhất khi tự chấm thêm
  if (hist.length && hist[hist.length - 1].at === ATT.doneAt) { hist[hist.length - 1].score = Math.round(t.s * 100) / 100; LS.set('hist:' + SET.id, hist); }
  const self = DATA.questions.filter(q => !objective(q)).length;
  $('#res').innerHTML = `<div class="result"><div class="row" style="align-items:baseline;gap:18px">
<div><div class="big">${pts(t.s)} <span class="muted" style="font-size:20px">/ ${pts(t.max)} điểm</span></div>
<div class="muted">${ATT.auto ? 'Hết giờ, bài được nộp tự động · ' : ''}Thời gian ${fmtT(ATT.used)} · đúng ${t.r} · sai ${t.w} · bỏ trống ${t.b}${self ? ` · ${self} câu code/tự luận tự chấm theo rubric (mở từng câu để chấm)` : ''}</div></div></div>
<div class="mods">${Object.entries(t.by).map(([m, x]) => `<div><b>Phần ${esc(m)}</b> · ${esc(modName(m))}<div>${pts(x.s)}/${pts(x.max)}</div><div class="mbar"><i style="width:${x.max ? Math.round(100 * x.s / x.max) : 0}%"></i></div></div>`).join('')}</div>
${hist.length > 1 ? `<div class="hist">Lịch sử: ${hist.slice(-6).map(x => `${new Date(x.at).toLocaleDateString('vi')} ${x.mode === 'thi' ? 'thi' : 'luyện'} ${pts(x.score)}`).join(' · ')}</div>` : ''}
<div class="qact"><button class="btn small" data-f="w">Xem câu sai & bỏ trống</button><button class="btn small" data-f="self">Chấm câu code & tự luận</button><button class="btn small" data-f="all">Xem tất cả</button></div></div>`;
  $('#res').onclick = e => { const f = e.target.dataset.f; if (!f) return; ATT.filter = f; const v = visible(); if (v.length) ATT.cur = v[0]; save(); renderSide(); renderQ(); };
}

/* ---------- Phím tắt + định tuyến ---------- */
document.addEventListener('keydown', e => {
  if (!DATA || !ATT || document.querySelector('.modal')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'radio') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const q = DATA.questions[ATT.cur], k = e.key.toLowerCase();
  if (k === 'arrowright') step(1); else if (k === 'arrowleft') step(-1);
  else if (k === 'f') $('#flag')?.click();
  else if (k === 'enter' && $('#check')) $('#check').click();
  else if (k === 'x' && $('#open')) $('#open').click();
  else if (q.type === 'mcq' && !ATT.done) {
    const idx = 'abcdefgh'.indexOf(k) >= 0 ? 'abcdefgh'.indexOf(k) : '12345678'.indexOf(k);
    const o = q.options[idx]; if (idx >= 0 && o) { ATT.ans[ATT.cur] = o.key; delete ATT.chk[ATT.cur]; save(); renderBar(); renderSide(); renderQ(); }
  } else return;
  e.preventDefault();
});
function route() {
  const m = location.hash.match(/^#\/de\/(.+)$/);
  if (m) openExam(decodeURIComponent(m[1])); else home();
}
window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', async () => {
  try { MAN = await getJSON('data/manifest.json'); } catch (e) { $('#app').innerHTML = '<p class="pad">Không tải được danh mục đề.</p>'; return; }
  route();
});
