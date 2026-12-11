export const LS = 'udemy-quiz-v1';
export const SESSION_PREFIX = 'udemy-quiz-s:';
export const MAX_SESSIONS = 20;
export const UNTAGGED = { key: '_none', name: 'Chưa phân loại', description: '', color: '#888' };
const LETTERS = 'abcdefghij';

function readStore() {
  let data = {};
  try {
    data = JSON.parse(localStorage.getItem(LS)) || {};
  } catch (e) {}
  if (!data || typeof data !== 'object') data = {};
  data.hist = data.hist && typeof data.hist === 'object' ? data.hist : {};
  data.runs = data.runs && typeof data.runs === 'object' ? data.runs : {};
  data.prefs = data.prefs && typeof data.prefs === 'object' ? data.prefs : {};
  data.cols = data.cols && typeof data.cols === 'object' ? data.cols : {};
  return data;
}

export let store = readStore();

export function reloadStore() {
  store = readStore();
  return store;
}

export function saveStore() {
  try {
    localStorage.setItem(LS, JSON.stringify(store));
  } catch (e) {}
}

export function hist(cert, id) {
  return (store.hist[cert.id] || {})[id];
}

export function record(cert, id, ok, persist = true) {
  const h = store.hist[cert.id] = store.hist[cert.id] || {};
  const r = h[id] = h[id] || { n: 0, ok: 0, c: false };
  r.n++;
  if (ok) r.ok++;
  r.c = ok;
  if (persist) saveStore();
}

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const clean = h => String(h).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/ on\w+="[^"]*"/gi, '');
export const shuffle = a => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.random() * (i + 1) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const L = i => String.fromCharCode(65 + i);
export const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
export const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export const getParam = name => new URLSearchParams(location.search).get(name);
export const certUrl = certId => 'cert.html?cert=' + encodeURIComponent(certId);
export const quizUrl = (certId, sid) => 'quiz.html?cert=' + encodeURIComponent(certId) + '&s=' + encodeURIComponent(sid);
export const resultUrl = (certId, sid) => 'result.html?cert=' + encodeURIComponent(certId) + '&s=' + encodeURIComponent(sid);

export async function getJSON(url, optional = false) {
  const r = await fetch(url);
  if (!r.ok) {
    if (optional) return null;
    throw new Error(url + ' → HTTP ' + r.status);
  }
  return r.json();
}

function toCertMeta(id, c) {
  return {
    id,
    name: c.name || id,
    title: c.title || '',
    description: c.description || '',
    tags: c.tags || [],
    files: c.files || [],
    examNames: c.exams || {},
    exams: null,
    fullLoaded: false
  };
}

export async function loadCertList() {
  const ids = await getJSON('certs.json');
  return Promise.all(ids.map(async id => {
    const c = await getJSON(id + '/config.json');
    return toCertMeta(id, c);
  }));
}

export async function loadCertMeta(certId) {
  if (!certId) return null;
  const ids = await getJSON('certs.json');
  if (!Array.isArray(ids) || !ids.includes(certId)) return null;
  const c = await getJSON(certId + '/config.json');
  return toCertMeta(certId, c);
}

function parseTags(tagmap, keys, qid) {
  let t = tagmap[String(qid)] || [];
  if (typeof t === 'string') t = [t];
  return t.filter(k => keys.has(k));
}

export async function loadCertIndex(cert) {
  if (cert.exams) return;
  const [tagRes, index] = await Promise.all([
    getJSON(cert.id + '/tags.json', true),
    getJSON(cert.id + '/index.json', true)
  ]);
  if (!index) {
    await loadCert(cert);
    return;
  }
  const tagmap = tagRes || {};
  const keys = new Set(cert.tags.map(t => t.key));
  const names = cert.examNames || {};
  cert.exams = cert.files.map(f => {
    const stem = f.replace(/\.[^.]+$/, '');
    const ids = Array.isArray(index[stem]) ? index[stem] : [];
    return {
      id: stem,
      name: names[stem] || 'Đề ' + stem,
      questions: ids.map(id => ({ id, tags: parseTags(tagmap, keys, id) }))
    };
  });
}

export async function loadCert(cert, onlyIds = null) {
  if (cert.fullLoaded) return;
  const needFilter = Array.isArray(onlyIds) && onlyIds.length > 0;
  const [tagRes, index] = await Promise.all([
    getJSON(cert.id + '/tags.json', true),
    needFilter ? getJSON(cert.id + '/index.json', true) : Promise.resolve(null)
  ]);
  const tagmap = tagRes || {};
  const keys = new Set(cert.tags.map(t => t.key));
  const names = cert.examNames || {};
  let files = cert.files;
  if (needFilter && index) {
    const idSet = new Set(onlyIds.map(String));
    const filtered = cert.files.filter(f => {
      const stem = f.replace(/\.[^.]+$/, '');
      const ids = index[stem];
      return Array.isArray(ids) && ids.some(id => idSet.has(String(id)));
    });
    if (filtered.length) files = filtered;
  }
  cert.exams = await Promise.all(files.map(async f => {
    const data = await getJSON(cert.id + '/' + encodeURIComponent(f));
    const stem = f.replace(/\.[^.]+$/, '');
    return {
      id: stem,
      name: names[stem] || 'Đề ' + stem,
      questions: data.results.map(q => ({
        id: q.id,
        type: q.assessment_type === 'multi-select' ? 'multi' : 'single',
        q: q.prompt.question,
        a: q.prompt.answers,
        c: q.correct_response.map(x => LETTERS.indexOf(x)),
        e: q.prompt.explanation || '',
        sec: q.section || '',
        tags: parseTags(tagmap, keys, q.id)
      }))
    };
  }));
  cert.fullLoaded = files.length === cert.files.length;
}

export function tagsOf(cert) {
  const hasNone = cert.exams.some(e => e.questions.some(q => !q.tags.length));
  return hasNone ? [...cert.tags, UNTAGGED] : cert.tags;
}

export function tagOf(cert, key) {
  return tagsOf(cert).find(t => t.key === key) || UNTAGGED;
}

export function qTags(q) {
  return q.tags.length ? q.tags : ['_none'];
}

export function badge(cert, q) {
  return qTags(q).map(k => {
    const t = tagOf(cert, k);
    return `<span class="tagbadge" style="--c:${t.color}">${esc(t.name)}</span>`;
  }).join('');
}

export function isOk(Q, i) {
  return same(Q.ans[i], Q.items[i].c);
}

export function genSessionId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

export function newSession(certId, mode, items) {
  const now = Date.now();
  return {
    sid: genSessionId(),
    cert: certId,
    mode,
    items,
    itemIds: items.map(q => q.id),
    i: 0,
    ans: items.map(() => []),
    checked: items.map(() => false),
    flag: items.map(() => false),
    start: now,
    limit: mode === 'exam' ? Math.round(items.length * 1.5) * 60 : 0,
    paused: false,
    pausedAt: 0,
    pausedMs: 0,
    done: false,
    elapsed: 0,
    ri: 0,
    resFilter: 'all',
    resOpen: true,
    updatedAt: now
  };
}

export function elapsedSec(q) {
  const now = q.paused ? q.pausedAt : Date.now();
  return Math.max(0, Math.floor((now - q.start - q.pausedMs) / 1000));
}

export function serializeSession(Q) {
  const { items, ...rest } = Q;
  return {
    ...rest,
    itemIds: Array.isArray(Q.itemIds) ? Q.itemIds : (Array.isArray(items) ? items.map(q => q.id) : [])
  };
}

export function pruneSessions(keepSid, max = MAX_SESSIONS) {
  try {
    const keepKey = SESSION_PREFIX + keepSid;
    const entries = [];
    for (let idx = 0; idx < localStorage.length; idx++) {
      const k = localStorage.key(idx);
      if (!k || !k.startsWith(SESSION_PREFIX)) continue;
      let updatedAt = 0;
      try {
        const obj = JSON.parse(localStorage.getItem(k));
        if (obj && Number.isFinite(obj.updatedAt)) updatedAt = obj.updatedAt;
      } catch (e) {}
      entries.push({ k, updatedAt });
    }
    if (entries.length <= max) return;
    entries.sort((a, b) => a.updatedAt - b.updatedAt);
    let remaining = entries.length;
    for (const entry of entries) {
      if (remaining <= max) break;
      if (entry.k === keepKey) continue;
      localStorage.removeItem(entry.k);
      remaining--;
    }
  } catch (e) {}
}

export function saveSession(Q) {
  Q.updatedAt = Date.now();
  const key = SESSION_PREFIX + Q.sid;
  const payload = JSON.stringify(serializeSession(Q));
  try {
    localStorage.setItem(key, payload);
    pruneSessions(Q.sid, MAX_SESSIONS);
    return true;
  } catch (e) {
    pruneSessions(Q.sid, 5);
    try {
      localStorage.setItem(key, payload);
      pruneSessions(Q.sid, MAX_SESSIONS);
      return true;
    } catch (e2) {
      pruneSessions(Q.sid, 1);
      try {
        localStorage.setItem(key, payload);
        return true;
      } catch (e3) {
        return false;
      }
    }
  }
}

export function loadRawSession(sid) {
  if (!sid) return null;
  try {
    const obj = JSON.parse(localStorage.getItem(SESSION_PREFIX + sid));
    if (obj && typeof obj === 'object' && Array.isArray(obj.itemIds)) return obj;
  } catch (e) {}
  return null;
}

export function hydrateSession(raw, cert) {
  if (!raw || !cert || !Array.isArray(cert.exams)) return null;
  const byId = new Map();
  for (const exam of cert.exams) {
    for (const q of exam.questions) {
      byId.set(String(q.id), q);
    }
  }
  const items = [];
  const itemIds = [];
  const ans = [];
  const checked = [];
  const flag = [];
  const rawAns = Array.isArray(raw.ans) ? raw.ans : [];
  const rawChecked = Array.isArray(raw.checked) ? raw.checked : [];
  const rawFlag = Array.isArray(raw.flag) ? raw.flag : [];

  raw.itemIds.forEach((id, idx) => {
    const q = byId.get(String(id));
    if (!q) return;
    items.push(q);
    itemIds.push(q.id);
    ans.push(Array.isArray(rawAns[idx]) ? rawAns[idx].slice() : []);
    checked.push(Boolean(rawChecked[idx]));
    flag.push(Boolean(rawFlag[idx]));
  });

  if (!items.length) return null;
  const clampIdx = n => Math.max(0, Math.min(items.length - 1, Number.isFinite(n) ? (n | 0) : 0));

  return {
    sid: raw.sid,
    cert: raw.cert || cert.id,
    mode: raw.mode === 'exam' ? 'exam' : 'practice',
    items,
    itemIds,
    i: clampIdx(raw.i),
    ans,
    checked,
    flag,
    start: Number.isFinite(raw.start) ? raw.start : Date.now(),
    limit: Number.isFinite(raw.limit) ? raw.limit : 0,
    paused: Boolean(raw.paused),
    pausedAt: Number.isFinite(raw.pausedAt) ? raw.pausedAt : 0,
    pausedMs: Number.isFinite(raw.pausedMs) ? raw.pausedMs : 0,
    done: Boolean(raw.done),
    elapsed: Number.isFinite(raw.elapsed) ? raw.elapsed : 0,
    ri: clampIdx(raw.ri),
    resFilter: raw.resFilter || 'all',
    resOpen: raw.resOpen == null ? true : Boolean(raw.resOpen),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now()
  };
}

export function renderError($app, title, bodyHtml = '', actionsHtml = '') {
  document.body.classList.remove('quiz-mode');
  $app.classList.remove('wide');
  $app.innerHTML = `<div class="card"><b>${esc(title)}</b>${bodyHtml}${actionsHtml ? `<div class="row" style="margin-top:12px">${actionsHtml}</div>` : ''}</div>`;
}
