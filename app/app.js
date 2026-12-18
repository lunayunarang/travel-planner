import { makeSample } from './sample.js?v=18';
const APP_VERSION = '18 (2026-12-18)';

/* ───────── 기본 유틸 ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
const hasPos = (o) => o && typeof o.lat === 'number' && typeof o.lng === 'number';
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ───────── 날짜 ───────── */
const WD = '일월화수목금토';
const parseD = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const md = (d) => `${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})`;
function tripDays(t) {
  if (!t?.startDate) return [];
  const s = parseD(t.startDate), e = parseD(t.endDate || t.startDate);
  const n = Math.min(60, Math.max(1, Math.round((e - s) / 864e5) + 1));
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(s); d.setDate(s.getDate() + i);
    return { n: i + 1, date: d, ymd: ymd(d), sub: md(d) };
  });
}
function rangeText(t) {
  const days = tripDays(t); if (!days.length) return '날짜 미정';
  const a = days[0].date, b = days.at(-1).date;
  const nights = days.length - 1;
  return `${a.getFullYear()}.${a.getMonth() + 1}.${a.getDate()} (${WD[a.getDay()]}) ~ ${b.getMonth() + 1}.${b.getDate()} (${WD[b.getDay()]}) · ${nights ? `${nights}박 ` : '당일 '}${days.length}일`;
}

/* ───────── 카테고리 ───────── */
const CATS = {
  flight: { label: '항공', icon: '✈️', color: '#2563eb' },
  stay: { label: '숙소', icon: '🏨', color: '#7c3aed' },
  food: { label: '식당', icon: '🍽️', color: '#dc2626' },
  activity: { label: '액티비티', icon: '🎡', color: '#ea580c' },
  cafe: { label: '카페', icon: '☕', color: '#92400e' },
};
const STOP_CATS = { ...CATS, move: { label: '이동', icon: '🚇', color: '#0891b2' }, memo: { label: '메모', icon: '📝', color: '#64748b' } };
const STATUS = ['후보', '확정', '제외'];
const EXTRA = {
  flight: [['route', '구간', 'ICN → NRT'], ['outbound', '가는편', '편명 · 출발 → 도착 시각'], ['inbound', '오는편', '편명 · 출발 → 도착 시각'], ['detail', '조건', '위탁수하물 23kg 포함']],
  stay: [['room', '객실', '스탠다드 트윈룸', 1], ['size', '크기', '28㎡', 0], ['beds', '침대', '싱글침대 2개', 0], ['amenities', '옵션', '세탁기 · 간이주방 · 욕조', 1],
    ['cancel', '취소 조건', '3/2 전 무료 취소', 1], ['checkin', '체크인·아웃', '15:00~22:00 · 아웃 11:00', 1], ['detail', '기타 조건', '조식 불포함 · 청소비 별도', 1]],
  food: [['hours', '영업시간', '11:00~22:00 (월 휴무)'], ['detail', '메뉴·특징', '츠케멘, 예약 필수']],
  activity: [['hours', '운영시간', '10:00~20:00'], ['detail', '예약·티켓', '온라인 예매 · 1인 2,500엔']],
  cafe: [['hours', '영업시간', '08:00~18:00'], ['detail', '특징', '스페셜티 · 모닝세트']],
};
const FACT_LABEL = { route: '구간', outbound: '가는편', inbound: '오는편', detail: '정보', checkin: '체크인', hours: '영업', cancel: '취소' };

/* ───────── 설정 ───────── */
const CFG = window.TRAVEL_CONFIG || {};
function loadSettings() {
  const s = LS.get('tp_settings', {});
  return {
    space: s.space || '',
    syncOff: !!s.syncOff,
    firebase: s.syncOff ? null : s.firebase || CFG.firebase || null,
    mapsKey: s.mapsKey || CFG.googleMapsApiKey || '',
  };
}
let settings = loadSettings();

/* ───────── 저장소: 로컬 / Firebase ───────── */
function localStore() {
  const KEY = 'tp_local_v1';
  let db = LS.get(KEY, { trips: {}, items: {}, stops: {} });
  db.expenses ||= {};
  const subs = new Set();
  const emit = () => { LS.set(KEY, db); subs.forEach((f) => f()); };
  addEventListener('storage', (e) => { if (e.key === KEY) { db = LS.get(KEY, db); subs.forEach((f) => f()); } });
  const sub = (fn) => { subs.add(fn); fn(); return () => subs.delete(fn); };
  return {
    mode: 'local',
    watchTrips: (cb) => sub(() => cb(Object.values(db.trips))),
    watchTrip: (id, cbI, cbS, cbE) => sub(() => { cbI(Object.values(db.items[id] || {})); cbS(Object.values(db.stops[id] || {})); cbE?.(Object.values(db.expenses[id] || {})); }),
    async saveTrip(t) { db.trips[t.id] = t; emit(); },
    async deleteTrip(id) { delete db.trips[id]; delete db.items[id]; delete db.stops[id]; delete db.expenses[id]; emit(); },
    async save(kind, tid, o) { (db[kind][tid] ||= {})[o.id] = o; emit(); },
    async remove(kind, tid, id) { if (db[kind][tid]) delete db[kind][tid][id]; emit(); },
  };
}

/* Firebase: Google 로그인 + 허용된 계정만 접근 (허용 목록은 Firestore 보안 규칙에 있음) */
let FB = null;
async function initFirebase(conf) {
  if (FB) return FB;
  const B = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const [{ initializeApp }, A, F] = await Promise.all([
    import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(conf);
  const auth = A.getAuth(app);
  auth.languageCode = 'ko';
  try { await A.getRedirectResult(auth); } catch (e) { toast('로그인 실패: ' + (e.code || e.message)); }
  await auth.authStateReady();
  let fs;
  try { fs = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { fs = F.getFirestore(app); }
  return (FB = { A, F, auth, fs });
}
function login() {
  const { A, auth } = FB;
  const p = new A.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  A.signInWithPopup(auth, p).then(() => { hideGate(); connect(); }).catch((e) => {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) return A.signInWithRedirect(auth, p);
    if (e.code === 'auth/unauthorized-domain') toast('이 주소가 Firebase 승인된 도메인에 없어요 (설정가이드 1-4 참고)');
    else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') toast('로그인 실패: ' + (e.code || e.message));
  });
}
async function logout() {
  if (!FB) return;
  unsubTrips?.(); unsubTrip?.();
  await FB.A.signOut(FB.auth).catch(() => {});
  try { await FB.F.terminate(FB.fs); await FB.F.clearIndexedDbPersistence(FB.fs); } catch {}
  location.reload();
}
function showGate(kind) {
  const g = $('#gate'), email = FB?.auth.currentUser?.email || '';
  g.innerHTML = kind === 'denied'
    ? `<div class="panel"><h3>🔒 접근 권한이 없는 계정이에요</h3><p class="hint"><b>${esc(email)}</b> 계정은 이 여행에 초대되지 않았어요. 여행을 만든 사람에게 이 이메일을 허용 목록에 추가해 달라고 요청하세요.</p>
        <div class="links"><button class="btn primary" data-act="logout">다른 계정으로 로그인</button><button class="btn" data-act="sync-off">동기화 끄고 이 기기에서만 쓰기</button></div></div>`
    : `<div class="panel"><h3>🔒 로그인이 필요해요</h3><p class="hint">허용된 Google 계정(나와 친구)만 이 여행 데이터를 보고 수정할 수 있어요.</p>
        <div class="links"><button class="btn primary" data-act="login">Google 계정으로 로그인</button><button class="btn" data-act="sync-off">동기화 끄고 이 기기에서만 쓰기</button></div></div>`;
  g.hidden = false; document.body.classList.add('gated');
}
function hideGate() { $('#gate').hidden = true; document.body.classList.remove('gated'); }

function cloudStore({ F, fs }, space) {
  const col = (...p) => F.collection(fs, 'spaces', space, ...p);
  const clean = (o) => JSON.parse(JSON.stringify(o));
  const onErr = (e) => {
    console.error(e);
    if (e.code === 'permission-denied') toast('이 여행을 볼 권한이 없어요 (함께 보는 사람에서 빠졌을 수 있어요)');
    else setSync('err', '동기화 오류: ' + (e.code || e.message));
  };
  return {
    mode: 'cloud',
    // 내가 ‘함께 보는 사람’에 들어 있는 여행만 받아요. 예전 방식(목록 없는) 여행은 보이는 경우에만 함께 보여줘요.
    watchTrips(cb) {
      const me = myEmail();
      let mine = [], legacy = [];
      const emit = () => { const m = new Map(); [...legacy, ...mine].forEach((t) => m.set(t.id, t)); cb([...m.values()]); };
      const a = F.onSnapshot(F.query(col('trips'), F.where('memberEmails', 'array-contains', me)), (s) => { mine = s.docs.map((d) => d.data()); emit(); }, onErr);
      const b = F.onSnapshot(col('trips'), (s) => { legacy = s.docs.map((d) => d.data()).filter((t) => !t.memberEmails?.length); emit(); }, () => { legacy = []; });
      return () => { a(); b(); };
    },
    async loadAccess() {
      const me = myEmail(), ref = F.doc(fs, 'config', 'access');
      try {
        let snap = await F.getDoc(ref);
        if (!snap.exists()) { await F.setDoc(ref, { admins: [me], creators: [] }); snap = await F.getDoc(ref); }
        const d = snap.data() || {};
        let admin = (d.admins || []).includes(me);
        if (!admin) { // 규칙에 관리자로 적힌 두 번째 계정이면 저장이 성공해요
          try { await F.setDoc(ref, { admins: [...(d.admins || []), me] }, { merge: true }); admin = true; } catch {}
        }
        return { known: true, admin, creators: d.creators || [], space: d.space || '' };
      } catch { return { known: false, admin: false, creators: [], space: '' }; }
    },
    saveSpace: (space) => F.setDoc(F.doc(fs, 'config', 'access'), { space }, { merge: true }),
    saveAccess: (creators) => F.setDoc(F.doc(fs, 'config', 'access'), { creators }, { merge: true }),
    async claimLegacy() { // 관리자만: 목록 없는 예전 여행을 내 여행으로 표시
      const me = myEmail(); let n = 0;
      for (const d of (await F.getDocs(col('trips'))).docs) {
        if (d.data().memberEmails?.length) continue;
        await F.setDoc(d.ref, { ownerEmail: me, memberEmails: [me] }, { merge: true }); n++;
      }
      return n;
    },
    watchTrip(id, cbI, cbS, cbE) {
      const a = F.onSnapshot(col('trips', id, 'items'), (s) => cbI(s.docs.map((d) => d.data())), onErr);
      const b = F.onSnapshot(col('trips', id, 'stops'), (s) => cbS(s.docs.map((d) => d.data())), onErr);
      const c = cbE ? F.onSnapshot(col('trips', id, 'expenses'), (s) => cbE(s.docs.map((d) => d.data())), onErr) : () => {};
      return () => { a(); b(); c(); };
    },
    saveTrip(t) {
      const me = myEmail();
      if (!t.ownerEmail) t = { ...t, ownerEmail: me, memberEmails: [...new Set([me, ...(t.memberEmails || [])])] };
      return F.setDoc(F.doc(col('trips'), t.id), clean(t));
    },
    async deleteTrip(id) {
      const b = F.writeBatch(fs);
      for (const k of ['items', 'stops', 'expenses']) (await F.getDocs(col('trips', id, k))).forEach((d) => b.delete(d.ref));
      b.delete(F.doc(col('trips'), id));
      await b.commit();
    },
    save: (kind, tid, o) => F.setDoc(F.doc(col('trips', tid, kind), o.id), clean(o)),
    remove: (kind, tid, id) => F.deleteDoc(F.doc(col('trips', tid, kind), id)),
  };
}

let store, unsubTrips, unsubTrip, watchingId = null, syncMsg = '';
let ACCESS = { known: false, admin: false, creators: [] };
const myEmail = () => (FB?.auth.currentUser?.email || '').toLowerCase();
const isCloud = () => store?.mode === 'cloud';
const canCreate = () => !isCloud() || !ACCESS.known || ACCESS.admin || ACCESS.creators.includes(myEmail());
const isOwner = (t) => !isCloud() || !t?.ownerEmail || t.ownerEmail === myEmail() || ACCESS.admin;
function setSync(cls, msg) { const el = $('#sync'); el.className = 'sync ' + cls; el.title = msg; syncMsg = msg; renderSettings(); }

async function connect() {
  unsubTrips?.(); unsubTrip?.(); unsubTrip = null; watchingId = null;
  store = null;
  if (settings.firebase && (settings.space || CFG.firebase)) {
    try {
      const fb = await initFirebase(settings.firebase);
      const user = fb.auth.currentUser;
      if (!user) { setSync('err', '로그인 필요'); showGate('login'); return; }
      hideGate();
      store = cloudStore(fb, settings.space || '_');
      ACCESS = await store.loadAccess();
      // 초대 링크에 코드를 넣지 않아도 되도록, 공유 공간 코드는 데이터베이스에 저장해 둬요.
      if (!settings.space) {
        let sp = ACCESS.space;
        if (!sp && ACCESS.admin) sp = newCode();
        if (!sp) { store = null; setSync('err', '관리자가 아직 앱을 열지 않았어요'); toast('관리자가 앱을 한 번 연 다음 다시 열어 주세요'); throw Object.assign(new Error('공유 공간 없음'), { code: 'no-space' }); }
        LS.set('tp_settings', { ...LS.get('tp_settings', {}), space: sp }); settings = loadSettings();
        store = cloudStore(fb, settings.space);
      }
      if (ACCESS.admin && !ACCESS.space) store.saveSpace(settings.space).then(() => { ACCESS.space = settings.space; }).catch(console.warn);
      if (ACCESS.admin) store.claimLegacy().then((n) => n && toast(`예전 여행 ${n}개를 내 여행으로 표시했어요`)).catch(console.warn);
      setSync('cloud', `실시간 동기화 중 · ${user.email} · 공유 코드 ${settings.space}`);
    } catch (e) {
      console.error(e);
      if (e.code !== 'no-space') toast('동기화 연결 실패 — 이 기기에만 저장돼요');
      store = null; setSync('err', '연결 실패: ' + (e.code || e.message) + ' → 이 기기에만 저장 중');
    }
  }
  if (!store) { store = localStore(); if (!$('#sync').classList.contains('err')) setSync('', '이 기기에만 저장 중 (동기화 꺼짐)'); }
  S.trips = []; S.ready = false;
  unsubTrips = store.watchTrips((trips) => {
    S.ready = true;
    S.trips = trips.sort((a, b) => (a.startDate || '9').localeCompare(b.startDate || '9') || (a.createdAt || 0) - (b.createdAt || 0));
    if (!S.trips.some((t) => t.id === S.tripId)) selectTrip(S.trips[0]?.id || null);
    else if (watchingId !== S.tripId) selectTrip(S.tripId);
    else { renderHeader(); renderData(); }
  });
}
const put = (kind, o) => store.save(kind, S.tripId, o).catch((e) => toast('저장 실패: ' + e.message));
const del = (kind, id) => store.remove(kind, S.tripId, id).catch((e) => toast('삭제 실패: ' + e.message));

/* ───────── 상태 ───────── */
const S = {
  trips: [], tripId: LS.get('tp_trip', null), items: [], stops: [], expenses: [], ready: false,
  tab: LS.get('tp_tab', 'archive'), cat: LS.get('tp_cat', 'flight'), day: 1, mapCat: 'all', results: [], focusId: null,
};
const trip = () => S.trips.find((t) => t.id === S.tripId) || null;

function defaultDay(t) {
  const today = ymd(new Date());
  return tripDays(t).find((d) => d.ymd === today)?.n || 1;
}
function selectTrip(id) {
  S.tripId = id; LS.set('tp_trip', id);
  unsubTrip?.(); unsubTrip = null; watchingId = id;
  S.items = []; S.stops = []; S.expenses = []; S.results = [];
  S.day = defaultDay(trip());
  renderAll();
  if (id) unsubTrip = store.watchTrip(id, (it) => { S.items = it; renderData(); }, (st) => { S.stops = st; renderData(); }, (ex) => { S.expenses = ex; renderMoney(); });
}

/* ───────── 지도 (Google Maps 또는 OpenStreetMap) ───────── */
let mapLibP = null;
function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => no(new Error('load fail')); document.head.append(s); });
}
function mapLib() {
  return (mapLibP ||= (async () => {
    if (settings.mapsKey) {
      try {
        await new Promise((ok, no) => {
          window.__gmReady = ok;
          window.gm_authFailure = () => { toast('구글 지도 키 오류 — 키 설정/결제/허용 도메인을 확인하세요'); };
          loadScript(`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(settings.mapsKey)}&v=weekly&language=ko&loading=async&callback=__gmReady`).catch(no);
          setTimeout(() => no(new Error('timeout')), 12000);
        });
        return 'google';
      } catch (e) { toast('구글 지도를 불러오지 못해 기본 지도로 보여드려요'); }
    }
    return window.L ? 'leaflet' : 'none';
  })());
}
function gMap(el) {
  const g = google.maps;
  const m = new g.Map(el, { center: { lat: 35.68, lng: 139.76 }, zoom: 11, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: 'greedy' });
  let marks = [], line = null;
  return {
    set(pts, { path = false, onClick } = {}) {
      marks.forEach((x) => x.setMap(null)); marks = []; line?.setMap(null); line = null;
      const b = new g.LatLngBounds();
      for (const p of pts) {
        const pos = { lat: p.lat, lng: p.lng };
        const mk = new g.Marker({ map: m, position: pos, title: p.title, label: { text: String(p.label), color: '#fff', fontSize: '12px', fontWeight: '800' },
          icon: { path: g.SymbolPath.CIRCLE, scale: 13, fillColor: p.color, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
        mk.addListener('click', () => onClick?.(p)); marks.push(mk); b.extend(pos);
      }
      if (path && pts.length > 1) line = new g.Polyline({ map: m, path: pts.map((p) => ({ lat: p.lat, lng: p.lng })), strokeColor: '#ef5a3c', strokeWeight: 4, strokeOpacity: 0.85,
        icons: [{ icon: { path: g.SymbolPath.FORWARD_CLOSED_ARROW, scale: 3 }, offset: '50%', repeat: '110px' }] });
      if (pts.length === 1) { m.setCenter(pts[0]); m.setZoom(15); } else if (pts.length) m.fitBounds(b, 40);
    },
    focus(p) { m.panTo({ lat: p.lat, lng: p.lng }); m.setZoom(16); },
    resize() {},
  };
}
function lMap(el) {
  const m = L.map(el, { zoomControl: true, attributionControl: true }).setView([35.68, 139.76], 11);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  const grp = L.layerGroup().addTo(m);
  return {
    set(pts, { path = false, onClick } = {}) {
      m.invalidateSize(); grp.clearLayers();
      for (const p of pts) {
        L.marker([p.lat, p.lng], { title: p.title, icon: L.divIcon({ className: 'pin', html: `<span style="background:${p.color}">${esc(p.label)}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }) })
          .on('click', () => onClick?.(p)).addTo(grp);
      }
      if (path && pts.length > 1) L.polyline(pts.map((p) => [p.lat, p.lng]), { color: '#ef5a3c', weight: 4, opacity: 0.85, dashArray: '8 8' }).addTo(grp);
      if (pts.length === 1) m.setView([pts[0].lat, pts[0].lng], 15);
      else if (pts.length) m.fitBounds(pts.map((p) => [p.lat, p.lng]), { padding: [32, 32], maxZoom: 16 });
    },
    focus(p) { m.setView([p.lat, p.lng], 16); },
    resize() { m.invalidateSize(); },
  };
}
const maps = {};
async function getMap(id) {
  if (maps[id]) return maps[id];
  const lib = await mapLib();
  const el = $('#' + id);
  if (maps[id]) return maps[id];
  if (lib === 'none') { el.innerHTML = '<div class="nomap">지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</div>'; return null; }
  return (maps[id] = lib === 'google' ? gMap(el) : lMap(el));
}

/* ───────── 장소 검색 (Google Places 또는 OpenStreetMap Nominatim) ───────── */
function biasCenter() {
  const pts = S.items.filter(hasPos).filter((i) => i.cat !== 'flight');
  if (!pts.length) return null;
  return { lat: pts.reduce((a, p) => a + p.lat, 0) / pts.length, lng: pts.reduce((a, p) => a + p.lng, 0) / pts.length };
}
const NOMI = 'https://nominatim.openstreetmap.org/search';
let nomiLast = 0;
async function nomi(params) { // 무료 서비스 이용 규칙(초당 1회)을 지키려고 요청 간격을 둡니다.
  const wait = nomiLast + 1100 - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  nomiLast = Date.now();
  const u = new URL(NOMI);
  for (const [k, v] of Object.entries({ format: 'jsonv2', 'accept-language': 'ko', addressdetails: 1, namedetails: 1, extratags: 1, ...params })) if (v != null) u.searchParams.set(k, v);
  const r = await fetch(u); if (!r.ok) throw new Error(`장소 검색 서버 응답 ${r.status}`);
  return r.json();
}
const distM = (a, b) => { const R = 6371e3, r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r; return Math.round(Math.hypot(x, y) * R); };
const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`);
const boxAround = (c, km) => { const dy = km / 111, dx = km / (111 * Math.cos((c.lat * Math.PI) / 180)); return `${c.lng - dx},${c.lat + dy},${c.lng + dx},${c.lat - dy}`; };
// 종류별: 검색어에서 빼낼 일반 단어, 지역 안에서 찾을 분류, 결과로 인정할 OSM 분류
const CAT_SEARCH = {
  stay: { words: /호텔|숙소|숙박|게스트\s?하우스|호스텔|료칸|모텔|리조트|민박|에어비앤비|레지던스|hotels?|hostels?|guest\s?house|ryokan|motel|resort|ホテル|旅館|宿/gi,
    phrases: ['hotel', 'hostel', 'guest house'], ok: (c, t) => c === 'tourism' && /^(hotel|hostel|guest_house|motel|apartment|chalet)$/.test(t) },
  food: { words: /맛집|식당|음식점|레스토랑|밥집|먹을\s?곳|restaurants?|food|eatery|レストラン|食堂/gi,
    phrases: ['restaurant', 'fast food'], ok: (c, t) => c === 'amenity' && /^(restaurant|fast_food|food_court|pub|bar|biergarten|ice_cream)$/.test(t) },
  cafe: { words: /카페|커피\s?숍|커피|디저트|찻집|cafes?|coffee(?:\s?shop)?|カフェ|喫茶/gi,
    phrases: ['cafe'], ok: (c, t) => (c === 'amenity' && /^(cafe|ice_cream)$/.test(t)) || (c === 'shop' && /^(coffee|tea|pastry|bakery|confectionery)$/.test(t)) },
  activity: { words: /관광지|관광|명소|볼거리|놀거리|가볼\s?만한\s?곳|액티비티|체험|attractions?|sightseeing|things to do|観光/gi,
    phrases: ['attraction', 'museum', 'theme park'],
    ok: (c, t) => (c === 'tourism' && !/^(hotel|hostel|guest_house|motel|apartment|chalet|information|camp_site|caravan_site)$/.test(t)) || (c === 'leisure' && /^(park|garden|water_park|amusement_arcade|stadium|sports_centre|nature_reserve|beach_resort|marina)$/.test(t)) || c === 'historic' || (c === 'amenity' && /^(theatre|cinema|arts_centre|planetarium|place_of_worship|karaoke_box|casino|nightclub)$/.test(t)) || (c === 'natural' && /^(beach|peak|volcano|waterfall|cave_entrance)$/.test(t)) },
};
// 음식 종류 → OSM cuisine 값 (식당 목록을 받아서 이 종류만 남김)
const CUISINE = [[/라멘|ラーメン|ramen/i, 'ramen'], [/스시|초밥|寿司|すし|sushi/i, 'sushi'], [/야키니쿠|焼肉|yakiniku|고기|바베큐|bbq/i, 'yakiniku|barbecue|korean'], [/우동|udon|うどん/i, 'udon'], [/소바|soba|そば|蕎麦/i, 'soba'],
  [/돈카츠|돈가스|とんかつ|tonkatsu/i, 'tonkatsu'], [/이자카야|居酒屋|izakaya/i, 'izakaya|japanese'], [/텐동|덴푸라|튀김|天ぷら|tempura/i, 'tempura'], [/규동|덮밥|丼|gyudon|donburi/i, 'donburi|gyudon|beef_bowl'],
  [/오코노미야키|お好み焼き|okonomiyaki/i, 'okonomiyaki'], [/야키토리|焼き鳥|yakitori/i, 'yakitori'], [/카레|カレー|curry/i, 'curry'], [/쌀국수|pho/i, 'vietnamese'], [/피자|pizza/i, 'pizza'], [/버거|햄버거|burger/i, 'burger'],
  [/빵|베이커리|bakery|パン/i, 'bakery'], [/한식|korean/i, 'korean'], [/중식|중국|chinese/i, 'chinese'], [/태국|thai/i, 'thai'], [/이탈리안|파스타|italian|pasta/i, 'italian']];
const AREA_CAT = /^(place|boundary|railway|public_transport|highway|landuse|aeroway)$/;
function osmToResult(x, center) {
  const n = x.namedetails || {}, a = x.address || {};
  const local = n.name || x.name, ko = n['name:ko'];
  const name = ko && local && ko !== local ? `${ko} (${local})` : ko || x.name || local || '';
  const lat = Number(x.lat), lng = Number(x.lon);
  const dist = center ? distM(center, { lat, lng }) : null;
  const address = [a.road, a.neighbourhood || a.quarter, a.suburb || a.city_district, a.city || a.town || a.village].filter(Boolean).join(', ') || x.display_name?.split(',').slice(1, 4).join(',').trim() || '';
  return { name, address, lat, lng, dist, note: [x.extratags?.cuisine?.replace(/_/g, ' '), dist != null && fmtDist(dist)].filter(Boolean).join(' · '),
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(local || name)}%20${lat},${lng}` };
}
async function tripCenter() {
  const b = biasCenter(); if (b) return b;
  const t = trip(); if (!t?.destination) return null;
  if (S._destC?.q === t.destination) return S._destC.c;
  const [x] = await nomi({ q: t.destination, limit: 1 }).catch(() => []);
  const c = x ? { lat: Number(x.lat), lng: Number(x.lon) } : null;
  S._destC = { q: t.destination, c }; return c;
}
// 검색 탭: 고른 종류(숙소·식당·액티비티·카페)만 보여줌
async function searchCategory(q, cat) {
  const cs = CAT_SEARCH[cat];
  if ((await mapLib()) === 'google') {
    try { return await googleSearch(q, cat); } catch (e) { console.warn(e); toast('구글 장소검색이 안 돼서 무료 검색으로 찾아요'); }
  }
  const cuisine = cat === 'food' ? CUISINE.find(([rx]) => rx.test(q)) : null;
  let rest = q.replace(cs.words, ' ');
  if (cuisine) rest = rest.replace(cuisine[0], ' ');
  rest = rest.replace(/근처|주변|부근|인근|쪽|에서|가까운|추천|near|around/gi, ' ').replace(/\s+/g, ' ').trim();
  const center0 = await tripCenter();
  const view = center0 ? boxAround(center0, 60) : undefined;
  let area = null, named = [], areaMsg = '';
  if (rest) {
    const words = rest.split(' ');
    const tries = [rest, rest.replace(/\s?(역|station|駅)$/i, ''), rest.replace(/([가-힣])역$/, '$1 역'), words.length > 1 && words.slice(0, -1).join(' '), words.length > 1 && words[0]].filter((v, i, a) => v && a.indexOf(v) === i);
    for (const t of tries) {
      const rs = await nomi({ q: t, limit: 10, viewbox: view });
      named = rs.filter((x) => cs.ok(x.category, x.type));
      area = rs.find((x) => AREA_CAT.test(x.category) || (x.place_rank && x.place_rank <= 22)) || (named.length ? null : rs[0]);
      if (named.length || area) break;
    }
    if (!area && !named.length) return { results: [], msg: `‘${rest}’ 위치를 찾지 못했어요. 영어(예: Shibuya)나 일본어로 써 보거나, 역·동네 이름만 넣어 보세요.` };
  }
  const c = area ? { lat: Number(area.lat), lng: Number(area.lon) } : named.length ? null : center0;
  let near = [];
  if (c) {
    const bb = area?.boundingbox?.map(Number);
    const span = bb ? distM({ lat: bb[0], lng: bb[2] }, { lat: bb[1], lng: bb[3] }) / 1000 : 0;
    const km = Math.min(Math.max(span / 2, 1.2), 4);
    const box = boxAround(c, km);
    for (const ph of cuisine ? ['restaurant', 'fast food'] : cs.phrases) {
      const rs = await nomi({ q: ph, limit: 40, viewbox: box, bounded: 1 }).catch(() => []);
      near.push(...rs.filter((x) => cs.ok(x.category, x.type)));
    }
    if (cuisine) near = near.filter((x) => new RegExp(cuisine[1], 'i').test(x.extratags?.cuisine || '') || cuisine[0].test(x.name || ''));
    areaMsg = area ? `‘${area.namedetails?.['name:ko'] || area.name}’ 주변 ${km < 2 ? '' : '약 ' + Math.round(km) + 'km 안의 '}` : '여행지 주변 ';
  } else if (!rest) return { results: [], msg: '찾을 지역을 함께 넣어 주세요. 예) 신주쿠 숙소' };
  const seen = new Set(), out = [];
  for (const x of [...named, ...near]) {
    const k = x.osm_type + x.osm_id; if (seen.has(k) || !(x.namedetails?.name || x.name)) continue; seen.add(k);
    out.push(osmToResult(x, c || center0));
  }
  if (c) out.sort((a, b) => (named.some((n) => n.lat == a.lat) ? -1 : 0) - (named.some((n) => n.lat == b.lat) ? -1 : 0) || a.dist - b.dist);
  const label = cuisine ? q.match(cuisine[0])[0] : CATS[cat].label;
  return { results: out.slice(0, 30), msg: out.length ? `${areaMsg}${label} ${out.length}곳${c ? ' · 가까운 순' : ''}` : `${areaMsg}${label}을(를) 찾지 못했어요. 지역을 바꾸거나 이름으로 검색해 보세요.` };
}
const G_TYPE = { stay: 'lodging', food: 'restaurant', cafe: 'cafe', activity: 'tourist_attraction' };
async function googleSearch(q, cat) {
  const t = trip(), bias = biasCenter();
  const { Place } = await google.maps.importLibrary('places');
  const req = { textQuery: q, fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount', 'googleMapsURI'], language: 'ko', maxResultCount: 20 };
  if (cat) { req.includedType = G_TYPE[cat]; req.useStrictTypeFiltering = true; }
  if (bias) req.locationBias = { center: bias, radius: 30000 };
  else if (t?.destination && !q.includes(t.destination)) req.textQuery = `${q} ${t.destination}`;
  const { places } = await Place.searchByText(req);
  const results = places.map((p) => ({ name: p.displayName, address: p.formattedAddress, lat: p.location.lat(), lng: p.location.lng(), rating: p.rating ?? null, reviews: p.userRatingCount ?? null, mapsUrl: p.googleMapsURI, placeId: p.id }));
  return cat ? { results, msg: results.length ? `${CATS[cat].label} ${results.length}곳` : '' } : results;
}
// 위치 칸: 종류 상관없이 장소 하나 찾기
async function searchPlaces(q) {
  if ((await mapLib()) === 'google') {
    try { return await googleSearch(q); } catch (e) { console.warn(e); toast('구글 장소검색이 안 돼서 무료 검색으로 찾아요'); }
  }
  const c = await tripCenter().catch(() => null);
  const rs = await nomi({ q, limit: 10, viewbox: c ? boxAround(c, 60) : undefined });
  return rs.map((x) => osmToResult(x, c));
}
const gmapsSearch = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
const itemMapUrl = (o) => safeUrl(o.mapsUrl) || (o.placeId ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.name || '')}&query_place_id=${o.placeId}` : hasPos(o) ? gmapsSearch(`${o.lat},${o.lng}`) : o.address ? gmapsSearch(o.address) : '');

function parseCoords(s) {
  const m = s.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || s.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || s.match(/^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}

/* ───────── 렌더링 ───────── */
function renderAll() { renderTabs(); renderHeader(); renderSearch(); renderData(); renderTrips(); renderSettings(); }
function renderData() { renderCatChips(); renderSaved(); renderMapView(); renderPlan(); renderTrips(); renderMoney(); }

function renderTabs() {
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === 'v-' + S.tab));
  $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  if (S.tab === 'map') renderMapView();
  if (S.tab === 'plan') renderPlan();
}
function renderHeader() {
  const t = trip();
  $('#hTitle').textContent = t ? t.title : '여행을 떠나요';
  $('#hSub').textContent = t ? (t.subtitle ? `${t.subtitle} · ` : '') + rangeText(t) : '여행을 만들어 시작해요';
  const dd = $('#dday');
  const days = tripDays(t);
  if (days.length) {
    const today = parseD(ymd(new Date()));
    const diff = Math.round((days[0].date - today) / 864e5);
    const cur = days.find((d) => d.ymd === ymd(today));
    dd.textContent = cur ? `여행 ${cur.n}일차` : diff > 0 ? `D-${diff}` : '다녀옴';
    dd.hidden = false;
  } else dd.hidden = true;
}
const noTrip = (where) => `<div class="empty">${S.ready ? (isCloud() ? `아직 볼 수 있는 여행이 없어요.<br><small>친구 여행에 들어가려면, 여행 주인에게 <b>${esc(myEmail())}</b>을(를) ‘👥 함께 보는 사람’에 추가해 달라고 하세요.</small>` : '아직 여행이 없어요.') : '불러오는 중…'}<br>${S.ready && canCreate() ? `<button class="btn primary" data-act="trip-new">+ 새 여행 만들기</button> <button class="btn" data-act="sample">예시 여행 둘러보기</button>` : ''}</div>`;

/* 검색·저장 탭 */
function renderCatChips() {
  $('#catChips').innerHTML = Object.entries(CATS).map(([k, c]) => {
    const n = S.items.filter((i) => i.cat === k).length;
    return `<button class="chip ${S.cat === k ? 'on' : ''}" data-act="cat" data-cat="${k}">${c.icon} ${c.label}<small>${n}</small></button>`;
  }).join('');
}
function renderSearch() {
  const box = $('#searchBox'), t = trip();
  if (!t) { box.innerHTML = noTrip(); return; }
  const c = CATS[S.cat];
  const f = LS.get('tp_flight', { from: 'ICN', to: '', adults: t.people || 2 });
  if (!f.to && t.destination) f.to = airportCode(t.destination) ? t.destination : '';
  if (S.cat === 'flight') {
    box.innerHTML = `<h3>✈️ 항공권 검색</h3><p class="hint">실시간 가격은 항공권 사이트에서 비교하고, 고른 항공편을 아래에 저장하세요.</p>
      <form id="flightForm" class="grid">
        <label class="fld"><span>출발 (도시·공항)</span><input name="from" value="${esc(f.from)}" placeholder="인천 또는 ICN" list="airportList" autocomplete="off"><small class="code from-code"></small></label>
        <label class="fld"><span>도착 (도시·공항)</span><input name="to" value="${esc(f.to)}" placeholder="도쿄 또는 NRT" list="airportList" autocomplete="off"><small class="code to-code"></small></label>
        <datalist id="airportList">${AIRPORTS.map(([c, n, l]) => `<option value="${esc(l || n)} (${c})"></option>`).join('')}</datalist>
        <label class="fld"><span>가는 날</span><input name="d1" type="date" value="${esc(t.startDate || '')}"></label>
        <label class="fld"><span>오는 날</span><input name="d2" type="date" value="${esc(t.endDate || '')}"></label>
        <label class="fld"><span>인원</span><input name="adults" type="number" min="1" max="9" value="${esc(f.adults)}"></label>
        <div class="fld" style="justify-content:flex-end"><button class="btn dark">검색 링크 만들기</button></div>
      </form><div id="flightLinks" class="links"></div>
      <div class="links"><button class="btn primary" data-act="item-new" data-cat="flight">📸 캡처·직접 입력으로 저장</button></div>`;
    flightLinks();
    return;
  }
  const ph = { stay: '예) 신주쿠 숙소, 이케부쿠로 호텔', food: '예) 이케부쿠로 라멘, 신주쿠 맛집', activity: '예) 시부야 관광지, 팀랩 플래닛', cafe: '예) 신주쿠 카페, 블루보틀' }[S.cat];
  box.innerHTML = `<h3>${c.icon} ${c.label} 검색</h3>
    <p class="hint"><b>지역 + 종류</b>로 검색하면 그 주변 ${c.label}만 가까운 순으로 보여줘요. 이름으로 찾아도 돼요.${settings.mapsKey ? '' : ' (무료 OpenStreetMap 검색)'}</p>
    <form id="placeForm" class="row"><input name="q" placeholder="${ph}" value="${esc(S.lastQ?.[S.cat] || '')}" enterkeyhint="search"><button class="btn dark">검색</button></form>
    <div id="extLinks" class="links"></div>
    <div id="results" class="results"></div>
    <div class="links"><button class="btn primary" data-act="item-new" data-cat="${S.cat}">📸 캡처·직접 입력으로 저장</button></div>`;
  extLinks();
  renderResults();
}
// 도시·공항 이름 → 공항(도시) 코드. 도시 코드(TYO, OSA 등)는 그 도시의 모든 공항을 함께 검색해요.
const AIRPORTS = [
  ['ICN', '인천', '서울 인천'], ['GMP', '김포', '서울 김포'], ['SEL', '서울', '서울(인천+김포)'], ['PUS', '부산', '김해', '부산 김해'], ['CJU', '제주'], ['TAE', '대구'], ['CJJ', '청주'], ['MWX', '무안'],
  ['TYO', '도쿄', '도쿄(나리타+하네다)'], ['NRT', '나리타', '도쿄 나리타'], ['HND', '하네다', '도쿄 하네다'], ['OSA', '오사카', '오사카(간사이+이타미)'], ['KIX', '간사이', '오사카 간사이'], ['ITM', '이타미'],
  ['FUK', '후쿠오카'], ['CTS', '삿포로', '신치토세'], ['OKA', '오키나와', '나하'], ['NGO', '나고야'], ['KOJ', '가고시마'], ['KMJ', '구마모토'], ['OIT', '오이타'], ['MYJ', '마쓰야마'], ['TAK', '다카마쓰'], ['SDJ', '센다이'], ['HIJ', '히로시마'], ['KMQ', '고마쓰'], ['TOY', '도야마'], ['SHI', '시즈오카', '미야코'],
  ['TPE', '타이베이', '타오위안'], ['TSA', '쑹산'], ['KHH', '가오슝'], ['RMQ', '타이중'], ['HKG', '홍콩'], ['MFM', '마카오'], ['SHA', '상하이'], ['PVG', '푸동'], ['BJS', '베이징'], ['TAO', '칭다오'], ['DLC', '다롄'], ['CTU', '청두'],
  ['BKK', '방콕'], ['HKT', '푸껫', '푸켓'], ['CNX', '치앙마이'], ['DAD', '다낭'], ['HAN', '하노이'], ['SGN', '호찌민', '호치민'], ['CXR', '나트랑', '냐짱'], ['PQC', '푸꾸옥'], ['DLI', '달랏'],
  ['CEB', '세부'], ['MNL', '마닐라'], ['KLO', '보라카이', '칼리보'], ['MPH', '보라카이 카티클란'], ['SIN', '싱가포르'], ['KUL', '쿠알라룸푸르'], ['BKI', '코타키나발루'], ['DPS', '발리'], ['CGK', '자카르타'], ['REP', '시엠립', '씨엠립'],
  ['GUM', '괌'], ['SPN', '사이판'], ['HNL', '하와이', '호놀룰루'], ['LAX', 'LA', '로스앤젤레스'], ['SFO', '샌프란시스코'], ['NYC', '뉴욕'], ['SEA', '시애틀'], ['LAS', '라스베이거스'], ['YVR', '밴쿠버'], ['YYZ', '토론토'],
  ['PAR', '파리'], ['LON', '런던'], ['ROM', '로마'], ['MIL', '밀라노'], ['BCN', '바르셀로나'], ['MAD', '마드리드'], ['FRA', '프랑크푸르트'], ['MUC', '뮌헨'], ['PRG', '프라하'], ['VIE', '빈', '비엔나'], ['ZRH', '취리히'], ['IST', '이스탄불'], ['AMS', '암스테르담'], ['LIS', '리스본'], ['BUD', '부다페스트'],
  ['SYD', '시드니'], ['MEL', '멜버른'], ['BNE', '브리즈번'], ['AKL', '오클랜드'], ['DXB', '두바이'], ['ULN', '울란바토르'], ['TAS', '타슈켄트'], ['DEL', '델리'], ['KTM', '카트만두'],
];
function airportCode(v) {
  const t = String(v || '').trim(); if (!t) return '';
  const m = t.match(/\b([A-Za-z]{3})\b/); // "도쿄 (TYO)"처럼 코드가 들어 있으면 그대로
  if (m && /^[A-Za-z]{3}$/.test(t)) return t.toUpperCase();
  const k = t.replace(/\s|\(.*\)|공항|국제|airport/gi, '');
  const hit = AIRPORTS.find(([c, ...ns]) => ns.some((n) => n.replace(/\s|\(.*\)/g, '') === k)) || AIRPORTS.find(([c, ...ns]) => ns.some((n) => k.length >= 2 && (n.includes(k) || k.includes(n.replace(/\s|\(.*\)/g, '')))));
  return hit ? hit[0] : m ? m[1].toUpperCase() : '';
}
const airportName = (code) => AIRPORTS.find(([c]) => c === code)?.[1] || '';
function flightLinks() {
  const fm = $('#flightForm'); if (!fm) return;
  const d = Object.fromEntries(new FormData(fm));
  const from = airportCode(d.from), to = airportCode(d.to), n = Number(d.adults) || 1;
  LS.set('tp_flight', { from: d.from.trim(), to: d.to.trim(), adults: n });
  const show = (el, v, code) => { el.textContent = !v.trim() ? '' : code ? `→ ${code}${airportName(code) && !v.includes(airportName(code)) ? ' ' + airportName(code) : ''}` : '❓ 모르는 공항이에요. 공항 코드(3글자)로 넣어 주세요'; el.classList.toggle('bad', !!v.trim() && !code); };
  show($('.from-code', fm), d.from, from); show($('.to-code', fm), d.to, to);
  const miss = [!from && '출발', !to && '도착', !d.d1 && '가는 날'].filter(Boolean);
  if (miss.length) { $('#flightLinks').innerHTML = `<span class="hint">${miss.join('·')}을(를) 입력하면 검색 링크가 바로 만들어져요.</span>`; return; }
  if (d.d2 && d.d2 < d.d1) { $('#flightLinks').innerHTML = '<span class="hint">오는 날이 가는 날보다 빨라요.</span>'; return; }
  const c8 = (s) => s.replaceAll('-', ''), c6 = (s) => c8(s).slice(2);
  const links = [
    ['Google 항공편', `https://www.google.com/travel/flights?hl=ko&q=${encodeURIComponent(`Flights from ${from} to ${to} on ${d.d1}${d.d2 ? ` through ${d.d2}` : ''} ${n} adults`)}`],
    ['스카이스캐너', `https://www.skyscanner.co.kr/transport/flights/${from.toLowerCase()}/${to.toLowerCase()}/${c6(d.d1)}/${d.d2 ? c6(d.d2) + '/' : ''}?adultsv2=${n}`],
    ['네이버 항공권', `https://flight.naver.com/flights/international/${from}-${to}-${c8(d.d1)}${d.d2 ? `/${to}-${from}-${c8(d.d2)}` : ''}?adult=${n}`],
    ['트립닷컴', `https://kr.trip.com/flights/showfarefirst?dcity=${from.toLowerCase()}&acity=${to.toLowerCase()}&ddate=${d.d1}${d.d2 ? `&rdate=${d.d2}&triptype=rt` : '&triptype=ow'}&quantity=${n}`],
  ];
  $('#flightLinks').innerHTML = `<span class="hint">${from} → ${to} · ${d.d1.slice(5).replace('-', '/')}${d.d2 ? ' ~ ' + d.d2.slice(5).replace('-', '/') : ' 편도'} · ${n}명</span>` + links.map(([l, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${l} ↗</a>`).join('');
}
// 숙소 이름으로 Booking 객실 화면 열기 (여행 날짜·인원 포함)
function bookingUrl(name) {
  const t = trip(), n = t?.people || 2;
  return `https://www.booking.com/searchresults.ko.html?ss=${encodeURIComponent(name)}&checkin=${t?.startDate || ''}&checkout=${t?.endDate || ''}&group_adults=${n}&no_rooms=1`;
}
const sizeNum = (o) => parseFloat(String(o.size || '').replace(',', '.')) || 0;
function nightPrice(o) {
  const p = String(o.price || ''); const m = p.match(/1박\s?([\d,]+)/) || p.match(/([\d][\d,]*)/);
  const v = m ? Number(m[1].replace(/,/g, '')) : 0;
  if (!m || /1박/.test(p) || !v) return v;
  const n = Number(p.match(/(\d+)\s?박/)?.[1]) || tripDays(trip()).length - 1 || 1;
  return Math.round(v / Math.max(n, 1));
}
function extLinks() {
  const el = $('#extLinks'); if (!el) return;
  const t = trip(), q = ($('#placeForm [name=q]')?.value || '').trim();
  const where = [q, q.includes(t?.destination || '§') ? '' : t?.destination].filter(Boolean).join(' ');
  const n = t?.people || 2;
  const L = [];
  if (S.cat === 'stay') {
    const dest = q || t?.destination || '';
    L.push(['Booking.com', `https://www.booking.com/searchresults.ko.html?ss=${encodeURIComponent(dest)}&checkin=${t?.startDate || ''}&checkout=${t?.endDate || ''}&group_adults=${n}&no_rooms=1`]);
    L.push(['아고다', `https://www.agoda.com/ko-kr/search?textToSearch=${encodeURIComponent(dest)}&checkIn=${t?.startDate || ''}&checkOut=${t?.endDate || ''}&adults=${n}&rooms=1`]);
    L.push(['에어비앤비', `https://www.airbnb.co.kr/s/${encodeURIComponent(dest)}/homes?checkin=${t?.startDate || ''}&checkout=${t?.endDate || ''}&adults=${n}`]);
  }
  if (S.cat === 'food') L.push(['타베로그', `https://tabelog.com/kr/rstLst/?sk=${encodeURIComponent(q)}`]);
  if (S.cat === 'activity') L.push(['클룩', `https://www.klook.com/ko/search/result/?query=${encodeURIComponent(where)}`], ['KKday', `https://www.kkday.com/ko/product/productlist?keyword=${encodeURIComponent(where)}`]);
  L.push(['구글 지도에서 보기', gmapsSearch(where || CATS[S.cat].label)]);
  el.innerHTML = L.map(([l, u]) => `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener">${l} ↗</a>`).join('');
}
function renderResults() {
  const el = $('#results'); if (!el) return;
  if (S.searching) { el.innerHTML = `<p class="hint">${CATS[S.cat].label}만 골라서 찾는 중… (몇 초 걸려요)</p>`; return; }
  if (!S.results.length) { el.innerHTML = S.searched ? `<p class="hint">${esc(S.searchMsg || '결과가 없어요.')}</p>` : ''; return; }
  el.innerHTML = (S.searchMsg ? `<p class="hint">${esc(S.searchMsg)}</p>` : '') + S.results.map((r, i) => {
    const saved = S.items.some((it) => it.cat === S.cat && ((r.placeId && it.placeId === r.placeId) || it.name === r.name));
    return `<div class="res"><div><b>${esc(r.name)}</b><small>${r.rating ? `★ ${r.rating} (${r.reviews ?? 0}) · ` : ''}${r.note ? `<b class="near">${esc(r.note)}</b> · ` : ''}${esc(r.address)}</small></div>
      <div class="res-acts">${S.cat === 'stay' ? `<a class="btn sm" href="${esc(bookingUrl(r.name.replace(/\s?\(.*\)$/, '')))}" target="_blank" rel="noopener">🛏 객실·크기 ↗</a>` : ''}
      <button class="btn sm ${saved ? '' : 'primary'}" data-act="save-result" data-i="${i}" ${saved ? 'disabled' : ''}>${saved ? '저장됨' : '+ 저장'}</button></div></div>`;
  }).join('');
}
function stayRows(o) {
  const extra = [o.beds, o.amenities].filter(Boolean).join(' · ');
  const room = [o.room, o.size].filter(Boolean).join(' ') + (extra ? (o.room || o.size ? ` (${extra})` : extra) : '');
  const cc = /불가|non/i.test(o.cancel || '') ? 'no' : /무료|free/i.test(o.cancel || '') ? 'ok' : '';
  return [room && `<li><span>객실</span>${esc(room)}</li>`,
    o.cancel && `<li><span>취소</span><b class="cancel ${cc}">${esc(o.cancel)}</b></li>`,
    o.checkin && `<li><span>체크인</span>${esc(o.checkin)}</li>`,
    o.detail && `<li><span>정보</span>${esc(o.detail)}</li>`].filter(Boolean).join('');
}
function factRows(o) {
  if (o.cat === 'stay') return stayRows(o);
  return ['route', 'outbound', 'inbound', 'checkin', 'hours', 'detail'].filter((k) => o[k]).map((k) => `<li><span>${FACT_LABEL[k]}</span>${esc(o[k])}</li>`).join('');
}
// ⋯ 메뉴: 자주 안 쓰는 버튼을 접어 둬요
const more = (items) => { const h = items.filter(Boolean).join(''); return h ? `<details class="more"><summary class="btn sm" aria-label="더 보기">⋯</summary><div class="menu">${h}</div></details>` : ''; };
const mBtn = (act, id, label, extra = '') => `<button class="mi ${act.endsWith('-del') ? 'danger' : ''}" data-act="${act}" data-id="${esc(id)}" ${extra}>${label}</button>`;
const mLink = (href, label) => href ? `<a class="mi" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>` : '';

function itemCard(o, { compact = false } = {}) {
  const c = CATS[o.cat] || CATS.activity;
  const mapU = itemMapUrl(o), url = safeUrl(o.url);
  const inPlan = S.stops.filter((s) => s.itemId === o.id).map((s) => (s.day ? `${s.day}일차` : '일차 밖'));
  return `<article class="card ${o.status === '제외' ? 'off' : ''}" style="--c:${c.color}" id="it-${esc(o.id)}">
    <div class="card-top"><div><h4>${c.icon} ${esc(o.name)}</h4>
      <div class="sub">${o.rating ? `★ ${esc(o.rating)}${o.reviews ? ` (${esc(o.reviews)})` : ''} · ` : ''}${esc(o.address || (hasPos(o) ? '' : '위치 미지정'))}</div></div>
      <button class="badge ${esc(o.status)}" data-act="item-status" data-id="${esc(o.id)}" title="눌러서 상태 변경">${esc(o.status || '후보')}</button></div>
    ${o.cat === 'stay' ? `<div class="size-row">${o.size ? `<span class="size-chip">📐 ${esc(o.size)}</span>${o.beds ? `<span class="hint">${esc(o.beds)}</span>` : ''}` : `<button class="btn sm" data-act="item-edit" data-id="${esc(o.id)}">📐 방 크기 채우기</button><a class="btn sm" href="${esc(bookingUrl(o.name))}" target="_blank" rel="noopener">🛏 객실 보기 ↗</a>`}</div>` : ''}
    ${o.price ? `<div class="price">${esc(o.price)}${o.priceAt ? `<small class="hint"> · ${esc(o.priceAt.slice(5).replace('-', '/'))} 확인</small>` : ''}</div>` : ''}
    ${compact ? '' : `<ul class="facts">${factRows(o)}</ul>${o.memo ? `<div class="memo">${esc(o.memo)}</div>` : ''}`}
    ${inPlan.length ? `<div class="sub" style="margin-top:6px">📅 일정: ${[...new Set(inPlan)].join(', ')}</div>` : ''}
    <div class="acts">
      ${hasPos(o) ? `<button class="btn sm" data-act="item-map" data-id="${esc(o.id)}">📍 지도</button>` : ''}
      <button class="btn sm" data-act="item-plan" data-id="${esc(o.id)}">📅 일정에 추가</button>
      ${more([mLink(mapU, '🗺️ 구글맵에서 열기'), mLink(url, '🔗 링크 열기'),
        compact ? '' : mBtn('item-edit', o.id, '✏️ 수정'), compact ? '' : mBtn('item-del', o.id, '🗑️ 삭제')])}
    </div></article>`;
}
const statusRank = (s) => ({ 확정: 0, 후보: 1, 제외: 2 }[s] ?? 1);
const sortItems = (a) => a.sort((x, y) => statusRank(x.status) - statusRank(y.status) || (x.createdAt || 0) - (y.createdAt || 0));
function renderSaved() {
  const t = trip();
  if (!t) { $('#savedHead').innerHTML = ''; $('#savedList').innerHTML = ''; return; }
  const c = CATS[S.cat];
  let list = sortItems(S.items.filter((i) => i.cat === S.cat));
  const ss = S.cat === 'stay' ? LS.get('tp_staysort', 'size') : '';
  if (ss === 'size') list = [...list].sort((a, b) => statusRank(a.status) - statusRank(b.status) || sizeNum(b) - sizeNum(a));
  if (ss === 'price') list = [...list].sort((a, b) => statusRank(a.status) - statusRank(b.status) || (nightPrice(a) || 1e12) - (nightPrice(b) || 1e12));
  $('#savedHead').innerHTML = `<h2>저장한 ${c.label} <small>${list.length}곳 · 확정 ${list.filter((i) => i.status === '확정').length}</small></h2>
    ${S.cat === 'stay' && list.length > 1 ? `<div class="chips sort">${[['size', '📐 넓은 순'], ['price', '💰 1박 싼 순'], ['', '저장 순']].map(([k, l]) => `<button class="chip ${ss === k ? 'on' : ''}" data-act="stay-sort" data-k="${k}">${l}</button>`).join('')}</div>` : ''}`;
  $('#savedList').innerHTML = list.length ? list.map((o) => itemCard(o)).join('') : `<div class="empty">아직 저장한 ${c.label}이(가) 없어요. 위에서 검색해 저장해 보세요.</div>`;
  renderResults();
}

/* 지도 탭 */
async function renderMapView() {
  const t = trip();
  $('#mapFilter').innerHTML = [['all', '전체', '🧭'], ...Object.entries(CATS).map(([k, c]) => [k, c.label, c.icon])]
    .map(([k, l, i]) => `<button class="chip ${S.mapCat === k ? 'on' : ''}" data-act="mapcat" data-cat="${k}">${i} ${l}</button>`).join('');
  const list = sortItems(S.items.filter((i) => (S.mapCat === 'all' || i.cat === S.mapCat) && i.status !== '제외'));
  const withPos = list.filter(hasPos);
  $('#mapList').innerHTML = !t ? noTrip() : list.length ? list.map((o, i) => itemCard(o, { compact: true })).join('') : '<div class="empty">표시할 장소가 없어요.</div>';
  if (S.tab !== 'map' || !t) return;
  const m = await getMap('mapAll'); if (!m) return;
  const pts = withPos.map((o) => ({ lat: o.lat, lng: o.lng, color: CATS[o.cat]?.color || '#64748b', label: CATS[o.cat]?.icon || '•', title: o.name, id: o.id }));
  m.set(pts, { onClick: (p) => showMapCard(p.id) });
  if (S.focusId) { const o = S.items.find((i) => i.id === S.focusId); if (hasPos(o)) { m.focus(o); showMapCard(o.id); } S.focusId = null; }
  else $('#mapCard').innerHTML = '';
}
function showMapCard(id) {
  const o = S.items.find((i) => i.id === id);
  $('#mapCard').innerHTML = o ? itemCard(o, { compact: true }) : '';
}

/* 일정 탭 */
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt || 0) - (b.createdAt || 0);
function dayOf(s, n) { const d = Number(s.day) || 0; return d >= 1 && d <= n ? d : 0; }
function km(a, b) {
  const R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const dayStops = (d) => { const n = tripDays(trip()).length; return S.stops.filter((s) => dayOf(s, n) === d).sort(byOrder); };
async function renderPlan() {
  const t = trip();
  if (!t) { $('#dayTabs').innerHTML = ''; $('#dayHead').innerHTML = ''; $('#dayTools').innerHTML = ''; $('#stopList').innerHTML = noTrip(); $('#mapDay').hidden = true; return; }
  $('#mapDay').hidden = false;
  const days = tripDays(t), n = days.length, today = ymd(new Date());
  const unassigned = dayStops(0).length;
  if (S.day > n || (S.day === 0 && !unassigned && n)) S.day = n ? 1 : 0;
  $('#dayTabs').innerHTML = days.map((d) => `<button class="chip ${S.day === d.n ? 'on' : ''} ${d.ymd === today ? 'today' : ''}" data-act="day" data-day="${d.n}">${d.n}일차<small>${d.sub} · ${dayStops(d.n).length}</small></button>`).join('')
    + (unassigned || !n ? `<button class="chip warn ${S.day === 0 ? 'on' : ''}" data-act="day" data-day="0">⚠️ 일차 밖<small>다시 정하기 · ${unassigned}</small></button>` : ''); // 여행 기간을 줄였을 때만 나타남
  const cur = days.find((d) => d.n === S.day);
  const list = dayStops(S.day), pts = list.filter(hasPos);
  $('#dayHead').innerHTML = `<h2>${S.day ? `${S.day}일차<small>${cur.sub}</small>` : '일차 밖 일정<small>여행 기간이 바뀌어 밀려난 일정이에요. 수정에서 일차를 다시 골라 주세요</small>'}</h2><span class="hint">${list.length}곳${pts.length > 1 ? ` · 직선 약 ${pts.slice(1).reduce((a, p, i) => a + km(pts[i], p), 0).toFixed(1)}km` : ''}</span>`;
  const routeUrl = pts.length > 1 ? `https://www.google.com/maps/dir/${pts.map((p) => `${p.lat},${p.lng}`).join('/')}` : '';
  $('#dayTools').innerHTML = `<button class="btn primary" data-act="stop-new">+ 일정 추가</button>
    <button class="btn" data-act="stop-from-items">⭐ 저장한 장소에서</button>
    ${list.length > 1 ? '<button class="btn" data-act="stop-sort">🕒 시간순 정렬</button>' : ''}
    ${routeUrl ? `<a class="btn dark" href="${esc(routeUrl)}" target="_blank" rel="noopener">🗺️ 구글 지도로 루트 보기 ↗</a>` : ''}`;
  $('#stopList').innerHTML = list.length ? list.map((s, i) => {
    const c = STOP_CATS[s.cat] || STOP_CATS.memo, next = list[i + 1];
    const leg = next && hasPos(s) && hasPos(next)
      ? `<div class="leg">약 ${km(s, next).toFixed(1)}km · <a href="https://www.google.com/maps/dir/?api=1&origin=${s.lat},${s.lng}&destination=${next.lat},${next.lng}&travelmode=transit" target="_blank" rel="noopener">🚇 대중교통 길찾기</a> <a href="https://www.google.com/maps/dir/?api=1&origin=${s.lat},${s.lng}&destination=${next.lat},${next.lng}&travelmode=walking" target="_blank" rel="noopener">🚶 도보</a></div>` : next ? '<div class="leg"></div>' : '';
    const mapU = itemMapUrl(s);
    return `<li class="stop" style="--c:${c.color}"><span class="num">${hasPos(s) ? pts.indexOf(s) + 1 : '·'}</span>
      <article class="card" style="--c:${c.color}"><div class="card-top"><div>${s.time ? `<div class="time">${esc(s.time)}</div>` : ''}<h4>${c.icon} ${esc(s.title)}</h4>
        ${s.address ? `<div class="sub">📍 ${esc(s.address)}</div>` : ''}</div></div>
        ${s.memo ? `<div class="memo">${esc(s.memo)}</div>` : ''}
        <div class="acts">${hasPos(s) ? `<button class="btn sm" data-act="stop-focus" data-id="${esc(s.id)}">📍 지도</button>` : ''}
          <button class="btn sm" data-act="stop-edit" data-id="${esc(s.id)}">✏️ 수정</button>
          ${more([i ? mBtn('stop-move', s.id, '⬆️ 위로 올리기', 'data-dir="-1"') : '', next ? mBtn('stop-move', s.id, '⬇️ 아래로 내리기', 'data-dir="1"') : '',
            mLink(mapU, '🗺️ 구글맵에서 열기'), mBtn('stop-del', s.id, '🗑️ 삭제')])}</div>
      </article>${leg}</li>`;
  }).join('') : `<div class="empty">${S.day ? `${S.day}일차` : '일차 밖'} 일정이 비어 있어요.<br>‘+ 일정 추가’ 또는 ‘저장한 장소에서’를 눌러 채워 보세요.</div>`;
  if (S.tab !== 'plan') return;
  const m = await getMap('mapDay'); if (!m) return;
  m.set(pts.map((p, i) => ({ lat: p.lat, lng: p.lng, label: i + 1, color: (STOP_CATS[p.cat] || STOP_CATS.memo).color, title: p.title, id: p.id })), { path: true });
}

/* 여행 탭 */
function renderTrips() {
  const box = $('#tripList');
  const nb = document.querySelector('.list-head [data-act=trip-new]'); if (nb) nb.hidden = !canCreate();
  if (!S.ready) { box.innerHTML = '<div class="empty">불러오는 중…</div>'; return; }
  box.innerHTML = S.trips.length ? S.trips.map((t) => {
    const days = tripDays(t);
    const counts = t.id === S.tripId ? `저장 ${S.items.length} · 일정 ${S.stops.length} · 지출 ${S.expenses.length}` : '';
    const bar = t.id === S.tripId && days.length <= 30 ? `<div class="daysbar">${days.map((d) => `<i class="${dayStops(d.n).length ? 'has' : ''}" title="${d.n}일차"></i>`).join('')}</div>` : '';
    return `<article class="card trip-card ${t.id === S.tripId ? 'on' : ''}" style="--c:var(--brand-2)">
      <h4>${esc(t.title)}</h4><div class="sub">${esc(t.subtitle || '')}${t.destination ? ` · ${esc(t.destination)}` : ''}</div>
      <div class="sub">📅 ${rangeText(t)}${counts ? ` · ${counts}` : ''}</div>${bar}
      <div class="acts">${t.id === S.tripId ? '<span class="badge 확정">보는 중</span>' : `<button class="btn sm dark" data-act="trip-pick" data-id="${esc(t.id)}">이 여행 보기</button>`}
        ${isCloud() ? `<button class="btn sm" data-act="trip-people" data-id="${esc(t.id)}">👥 함께 ${(t.memberEmails || []).length || ''}</button>` : ''}
        ${more([mBtn('trip-edit', t.id, '✏️ 여행 수정'), mBtn('trip-export', t.id, '💾 백업'), isOwner(t) ? mBtn('trip-del', t.id, '🗑️ 삭제') : ''])}</div></article>`;
  }).join('') : noTrip();
}
function renderSettings() {
  const el = $('#settingsBox'); if (!el) return;
  const cloud = store?.mode === 'cloud';
  const invite = appUrl();
  const localHas = Object.keys(LS.get('tp_local_v1', { trips: {} }).trips || {}).length;
  const builtIn = !!CFG.firebase; // 앱에 Firebase 설정이 들어 있으면 입력 칸을 숨김
  const form = `<form id="syncForm" class="grid" style="margin-top:10px">
      <label class="fld full"><span>공유 코드 ${cloud ? '(바꾸면 다른 공유 공간으로 연결돼요)' : '(친구와 같은 코드를 쓰면 같은 여행을 봐요)'}</span>
        <div class="row"><input name="space" value="${esc(settings.space)}" placeholder="영문·숫자 4자 이상" autocapitalize="off" autocomplete="off"><button type="button" class="btn" data-act="new-space">새 코드</button></div></label>
      ${builtIn ? '' : `<label class="fld full"><span>Firebase 설정 (firebaseConfig를 그대로 붙여넣기)</span>
        <textarea name="firebase" rows="4" placeholder='{ apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }'>${settings.firebase ? esc(JSON.stringify(settings.firebase, null, 1)) : ''}</textarea></label>`}
      ${CFG.googleMapsApiKey ? '' : `<label class="fld full"><span>Google Maps API 키 (선택 · 구글 지도/장소검색)</span><input name="mapsKey" value="${esc(settings.mapsKey)}" placeholder="AIza..." autocomplete="off"></label>`}
      <div class="fld full"><button class="btn primary">${cloud ? '저장' : '연결하기'}</button></div>
    </form>`;
  el.innerHTML = `<details class="panel" style="margin-top:18px" ${cloud ? '' : 'open'}><summary>🔗 친구와 함께 쓰기</summary>
    <div class="status-line">${esc(syncMsg || '…')}</div>
    ${cloud ? `<p class="hint">아래 초대 링크를 친구에게 보내세요. 링크가 퍼져도 각 여행의 ‘함께 보는 사람’에 있는 Google 계정만 그 여행을 볼 수 있어요.</p>
      <div class="row"><input readonly value="${esc(invite)}" id="inviteUrl"><button class="btn dark" data-act="copy-invite">복사</button></div>
      ${localHas ? '<div class="links"><button class="btn" data-act="upload-local">이 기기에만 있던 여행을 공유 공간으로 올리기</button></div>' : ''}
      <p class="hint">👥 친구 추가·빼기는 여행 탭의 각 여행 카드에 있는 <b>👥</b> 버튼에서 해요. 여행마다 따로 정할 수 있어요.</p>
      ${ACCESS.admin ? `<details class="sub"><summary>👑 새 여행을 만들 수 있는 사람 (관리자)</summary>
        <p class="hint">나는 항상 만들 수 있어요. 친구도 자기 여행을 만들게 하려면 여기에 추가하세요. 친구 여행은 친구가 추가한 사람끼리만 봐요.</p>
        <ul class="ppl">${ACCESS.creators.map((e) => `<li><span>${esc(e)}</span><button class="icon-btn" data-act="creator-del" data-email="${esc(e)}" aria-label="빼기">✕</button></li>`).join('') || '<li class="hint">아직 없어요</li>'}</ul>
        <div class="row"><input id="creatorInp" type="email" placeholder="친구 Gmail 주소" autocapitalize="off"><button class="btn dark" data-act="creator-add">추가</button></div></details>` : ''}
      <div class="links" style="margin-top:12px"><button class="btn sm" data-act="logout">로그아웃</button></div>
      <details class="sub"><summary>공유 코드 바꾸기</summary>${form}</details>`
    : `<p class="hint">${builtIn ? '‘새 코드’를 눌러 공유 공간을 만들고 연결하세요. 친구는 초대 링크로 들어오면 돼요.' : '설정 방법은 설정가이드.md에 있어요.'} 연결하지 않아도 이 기기에서는 모두 동작해요.</p>${form}`}
    ${settings.syncOff ? '<p class="hint">⚠️ 동기화를 꺼 둔 상태예요. 연결하기를 누르면 다시 켜져요.</p>' : ''}</details>
    <details class="panel"><summary>📦 데이터 가져오기</summary>
      <p class="hint">‘백업’으로 저장해 둔 여행을 붙여넣어 복원하거나, 사용법을 익힐 수 있는 예시 여행(개인정보 없음)을 불러올 수 있어요.</p>
      <div class="links"><button class="btn" data-act="sample">예시 여행 불러오기</button><button class="btn" data-act="trip-import">백업 붙여넣기</button></div></details>
    <p class="hint" style="text-align:center">앱 버전 ${APP_VERSION}</p>`;
}

/* ───────── 시트(폼) ───────── */
function openSheet(title, body, { onSubmit, submitLabel = '저장', onMount } = {}) {
  const el = $('#sheet');
  el.innerHTML = `<div class="sheet-bg" data-act="sheet-close"></div><form class="sheet-box" novalidate>
    <div class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-act="sheet-close" aria-label="닫기">✕</button></div>
    <div class="sheet-body">${body}</div>
    ${onSubmit ? `<div class="sheet-foot"><button type="button" class="btn" data-act="sheet-close">취소</button><button class="btn primary">${esc(submitLabel)}</button></div>` : ''}</form>`;
  el.hidden = false; document.body.classList.add('noscroll');
  const f = $('form', el);
  f.onsubmit = async (e) => { e.preventDefault(); if ((await onSubmit?.(Object.fromEntries(new FormData(f)), f)) !== false) closeSheet(); };
  onMount?.(f);
  setTimeout(() => $('input:not([type=hidden]),textarea', f)?.focus({ preventScroll: true }), 50);
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; document.body.classList.remove('noscroll'); }
const fld = (name, label, val = '', { type = 'text', ph = '', req = false, opts = null, full = false } = {}) =>
  `<label class="fld ${full ? 'full' : ''}"><span>${esc(label)}${req ? ' *' : ''}</span>${opts
    ? `<select name="${name}">${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`
    : type === 'textarea' ? `<textarea name="${name}" rows="3" placeholder="${esc(ph)}">${esc(val)}</textarea>`
    : `<input name="${name}" type="${type}" value="${esc(val)}" placeholder="${esc(ph)}" ${req ? 'required' : ''}>`}</label>`;
const HID = ['lat', 'lng', 'address', 'mapsUrl', 'placeId', 'rating', 'reviews'];
function locField(o = {}) {
  return `<div class="fld full"><span>위치 (지도·루트 표시용)</span>
    <div class="row"><input class="loc-q" placeholder="장소명 검색 · 구글맵 링크/좌표 붙여넣기" enterkeyhint="search"><button type="button" class="btn dark loc-go">찾기</button></div>
    ${HID.map((k) => `<input type="hidden" name="${k}" value="${esc(o[k] ?? '')}">`).join('')}
    <div class="loc-picked"></div><div class="results loc-res"></div></div>`;
}
function bindLoc(f) {
  const q = $('.loc-q', f), res = $('.loc-res', f), picked = $('.loc-picked', f);
  const setV = (k, v) => { f.elements[k].value = v ?? ''; };
  const show = () => {
    const lat = f.elements.lat.value, addr = f.elements.address.value, mu = f.elements.mapsUrl.value;
    picked.innerHTML = lat ? `✅ ${esc(addr || `${(+lat).toFixed(5)}, ${(+f.elements.lng.value).toFixed(5)}`)} <button type="button" class="btn sm loc-clear">지우기</button>`
      : mu ? `🔗 링크만 저장됨 (지도 핀은 표시되지 않아요) <button type="button" class="btn sm loc-clear">지우기</button>` : '<span class="hint">위치를 정하면 지도와 일정 루트에 표시돼요.</span>';
  };
  const pick = (r) => {
    HID.forEach((k) => setV(k, r[k])); res.innerHTML = '';
    if (f.elements.name && !f.elements.name.value) f.elements.name.value = r.name || '';
    if (f.elements.title && !f.elements.title.value) f.elements.title.value = r.name || '';
    show();
  };
  const go = async () => {
    const v = q.value.trim(); if (!v) return;
    const c = parseCoords(v);
    if (c) { pick({ ...c, address: '', mapsUrl: safeUrl(v) }); return; }
    if (/^https?:\/\//.test(v)) { HID.forEach((k) => setV(k, '')); setV('mapsUrl', v); show(); toast('짧은 링크는 좌표를 알 수 없어요. 장소명으로 검색하면 핀이 생겨요'); return; }
    res.innerHTML = '<p class="hint">검색 중…</p>';
    try {
      const rs = await searchPlaces(v);
      res.innerHTML = rs.length ? '' : '<p class="hint">결과가 없어요.</p>';
      rs.forEach((r) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'res'; b.style.textAlign = 'left'; b.style.background = 'none';
        b.innerHTML = `<div><b>${esc(r.name)}</b><small>${esc(r.address)}</small></div>`;
        b.onclick = () => pick(r); res.append(b);
      });
    } catch (e) { res.innerHTML = `<p class="hint">검색 실패: ${esc(e.message)}</p>`; }
  };
  $('.loc-go', f).onclick = go;
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  f.addEventListener('click', (e) => { if (e.target.closest('.loc-clear')) { HID.forEach((k) => setV(k, '')); show(); } });
  show();
}
const posFields = (d) => ({ lat: num(d.lat), lng: num(d.lng), rating: num(d.rating), reviews: num(d.reviews) });

/* ───────── 스크린샷·복사한 글에서 가격 읽기 (서버 없이 폰 안에서 처리) ───────── */
const CUR_WORDS = { KRW: '원', JPY: '엔', USD: '달러', EUR: '유로', CNY: '위안', TWD: '대만달러', HKD: '홍콩달러', THB: '바트', VND: '동', PHP: '페소', SGD: '싱가포르달러', MYR: '링깃', IDR: '루피아', GBP: '파운드', AUD: '호주달러', CAD: '캐나다달러', CHF: '스위스프랑' };
const NUM = '(\\d{1,3}(?:[,.]\\d{3})+|\\d+)(?:\\.(\\d{1,2}))?';
const PRICE_RX = [
  [new RegExp(`(?:₩|￦|KRW)\\s?${NUM}`, 'gi'), 'KRW'],
  [new RegExp(`(?:\\bM?W+|\\\\+)\\s?(\\d{1,3}(?:,\\d{3})+)`, 'g'), 'KRW'], // OCR이 ₩를 W·WW·\\로 읽는 경우
  [new RegExp(`${NUM}\\s?원`, 'g'), 'KRW', true],
  [new RegExp(`(?:¥|￥|JPY)\\s?${NUM}`, 'gi'), 'JPY'],
  [new RegExp(`${NUM}\\s?(?:엔|円)`, 'g'), 'JPY', true],
  [new RegExp(`(?:US\\$|\\$|USD)\\s?${NUM}`, 'gi'), 'USD'],
  [new RegExp(`(?:€|EUR)\\s?${NUM}`, 'gi'), 'EUR'],
  [new RegExp(`(?:£|GBP)\\s?${NUM}`, 'gi'), 'GBP'],
  [new RegExp(`\\b(CNY|RMB|TWD|NT\\$|HKD|HK\\$|THB|VND|PHP|SGD|S\\$|MYR|IDR|AUD|A\\$|CAD|CHF)\\s?${NUM}`, 'g'), null],
  [new RegExp(`${NUM}\\s?(?:바트|위안|동|페소|달러)`, 'g'), 'WORD', true],
];
const CODE_ALIAS = { RMB: 'CNY', 'NT$': 'TWD', 'HK$': 'HKD', 'S$': 'SGD', 'A$': 'AUD' };
const WORD_CODE = { 바트: 'THB', 위안: 'CNY', 동: 'VND', 페소: 'PHP', 달러: 'USD' };
function findPrices(text) {
  const out = [], seen = new Set();
  const lines = String(text).replace(/\r/g, '').split('\n').map((l) => l.replace(/(?<=\d)[Oo]|[Oo](?=\d)/g, '0').replace(/\s+/g, ' ').trim()).filter(Boolean);
  lines.forEach((line, li) => {
    const before = out.length;
    for (const [rx, cur0, numFirst] of [...PRICE_RX, [/(?<![\d,.])(\d{1,3}(?:,\d{3})+)(?![\d,]|\s?(?:개|건|명|reviews?|件))/gi, 'GUESS']]) {
      if (cur0 === 'GUESS' && out.length > before) break;
      rx.lastIndex = 0;
      for (const m of line.matchAll(rx)) {
        let cur = cur0, g = m.slice(1);
        if (cur0 === null) { cur = CODE_ALIAS[g[0]] || g[0]; g = g.slice(1); }
        if (cur0 === 'WORD') cur = WORD_CODE[m[0].replace(/[\d,.\s]/g, '')] || 'USD';
        const guess = cur0 === 'GUESS'; if (guess) cur = 'KRW';
        const whole = g[0].replace(/[,.](?=\d{3}(\D|$))/g, ''), amount = Number(whole + (g[1] ? '.' + g[1] : ''));
        if (!(amount > 0) || (cur === 'KRW' && amount < 100) || (numFirst && amount < 10)) continue;
        const key = cur + amount;
        if (seen.has(key)) continue;
        seen.add(key);
        const ctx = [lines[li - 1], line].filter(Boolean).join(' '), ctx2 = [line, lines[li + 1]].filter(Boolean).join(' ');
        const tag = /1\s?박|박당|per night|\/\s?night|1泊/i.test(ctx) ? '1박' : /1\s?인|인당|per person|1名/i.test(ctx) ? '1인' : /총|합계|total|税込|세금\s?(?:및\s?요금\s?)?포함/i.test(ctx2) || /총|합계|total/i.test(ctx) ? '총액' : '';
        if (guess && amount < 1000) continue;
        out.push({ cur, amount, tag, guess, line: line.slice(0, 60) });
      }
    }
  });
  const sure = new Set(out.filter((p) => !p.guess).map((p) => p.amount));
  return out.filter((p) => !p.guess || !sure.has(p.amount)).slice(0, 12);
}
function findNames(text) {
  const bad = /^(검색|예약|로그인|홈|메뉴|필터|정렬|지도|객실|가격|총|세금|무료|취소|체크|리뷰|평점|후기|사진|공유|저장|더\s?보기|Booking|Agoda|Google|www\.|https?:)/i;
  return [...new Set(String(text).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()))]
    .filter((l) => l.length >= 3 && l.length <= 45 && /[A-Za-z가-힣ぁ-んァ-ン一-龥]{2}/.test(l) && (l.match(/\d/g) || []).length / l.length < 0.25 && !bad.test(l))
    .slice(0, 6);
}
function findFlights(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const fn = line.match(/\b([A-Z][A-Z0-9]|[0-9][A-Z])\s?(\d{2,4})\b/);
    const times = line.match(/\b([01]?\d|2[0-3])[:：]([0-5]\d)\b/g);
    if (fn && /^(KE|OZ|7C|LJ|TW|BX|ZE|RS|JL|NH|MM|GK|BC|CX|SQ|VN|VJ|TG|CI|BR|CA|MU|CZ|UA|DL|AA|AF|LH|EK|QR|[A-Z]{2})$/.test(fn[1])) out.push(`${fn[1]}${fn[2]}${times ? ' · ' + times.slice(0, 2).join(' → ') : ''}`);
  }
  return [...new Set(out)].slice(0, 4);
}
function findLinkInfo(text) {
  const u = String(text).match(/https?:\/\/[^\s"'<>]+/)?.[0];
  if (!u) return null;
  const info = { url: u };
  try {
    const url = new URL(u), q = url.searchParams;
    const slug = url.pathname.match(/\/hotel\/[a-z]{2}\/([^./]+)/)?.[1] || url.pathname.match(/agoda\.com\/(?:ko-kr\/)?([^/]+)\/hotel\//)?.[1];
    if (slug) info.name = decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const place = url.pathname.match(/\/maps\/place\/([^/]+)/)?.[1];
    if (place) info.name = decodeURIComponent(place.replace(/\+/g, ' '));
    const ci = q.get('checkin') || q.get('checkIn') || q.get('check_in'), co = q.get('checkout') || q.get('checkOut') || q.get('check_out');
    if (ci) info.dates = `${ci}${co ? ' ~ ' + co : ''}`;
    const nights = ci && co ? Math.round((parseD(co) - parseD(ci)) / 864e5) : Number(q.get('los') || 0);
    if (nights > 0) info.nights = nights;
    const ad = Number(q.get('group_adults') || q.get('adults') || 0);
    if (ad > 0) info.guests = ad;
  } catch {}
  return info;
}
/* 숙소 화면(객실·취소·체크인 정보) 요약 */
const EN_MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function findDate(str) {
  let m;
  if ((m = str.match(/(?:(\d{4})\s?년\s?)?(\d{1,2})\s?월\s?(\d{1,2})\s?일/))) return `${+m[2]}/${+m[3]}`;
  if ((m = str.match(/(\d{4})\s?[-./]\s?(\d{1,2})\s?[-./]\s?(\d{1,2})/))) return `${+m[2]}/${+m[3]}`;
  if ((m = str.match(/(\d{1,2})\s?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/i))) return `${EN_MON[m[2].toLowerCase()]}/${+m[1]}`;
  if ((m = str.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s?(\d{1,2})\b/i))) return `${EN_MON[m[1].toLowerCase()]}/${+m[2]}`;
  if ((m = str.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/))) return `${+m[1]}/${+m[2]}`;
  return '';
}
const BED_KO = { single: '싱글', double: '더블', queen: '퀸', king: '킹', twin: '트윈', sofa: '소파', bunk: '2층', 'large double': '라지 더블', 'extra-large double': '엑스트라 라지 더블' };
const AMENITIES = [
  ['세탁기', /세탁기|washing machine|washer|洗濯機/i], ['건조기', /건조기|dryer|乾燥機/i],
  ['간이주방', /간이\s?주방|kitchenette|ミニキッチン/i], ['주방', /(?<!간이\s?)주방|(?<!mini\s?)kitchen(?!ette)|キッチン/i],
  ['전자레인지', /전자\s?레인지|microwave|電子レンジ/i], ['냉장고', /냉장고|refrigerator|fridge|冷蔵庫/i],
  ['욕조', /욕조|bathtub|bath tub|バスタブ|浴槽/i], ['전용 욕실', /전용\s?욕실|private bathroom/i], ['공용 욕실', /공용\s?욕실|shared bathroom/i],
  ['조식 포함', /조식\s?(?:포함|제공)|breakfast included|朝食付/i], ['에어컨', /에어컨|냉방|air[- ]?condition/i],
  ['무료 Wi-Fi', /와이파이|wi-?fi|무선\s?인터넷/i], ['발코니', /발코니|balcony|バルコニー/i], ['전망', /(?:시티|도시|바다|산|강)\s?(?:전망|뷰)|city view|sea view|ocean view/i],
  ['금연', /금연|non-?smoking|禁煙/i], ['주차', /주차|parking|駐車/i], ['엘리베이터', /엘리베이터|elevator|lift\b/i],
  ['전기포트', /전기\s?포트|전기\s?주전자|kettle|電気ケトル/i], ['헤어드라이어', /헤어\s?드라이어|hair\s?dryer|ドライヤー/i],
];
function findStayInfo(text) {
  const raw = String(text).replace(/\r/g, '');
  const lines = raw.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const all = lines.join('\n'), info = {};
  // 크기
  let m = all.match(/(\d{1,3}(?:[.,]\d)?)\s?(?:㎡|m²|m2\b|m\^2|㎥|제곱\s?미터|平米|平方メートル|sq\.?\s?m)/i);
  if (m) info.size = `${m[1].replace(',', '.')}㎡`;
  // 침대
  const beds = [];
  for (const b of all.matchAll(/(엑스트라\s?라지\s?더블|라지\s?더블|세미\s?더블|슈퍼\s?킹|싱글|더블|퀸|킹|트윈|소파|2층|이층)\s?(?:사이즈\s?)?(?:침대|베드)(?:\s?(\d)\s?(?:개|게|7[H4|]))?/g)) beds.push(`${b[1].replace(/\s/g, ' ')}침대${b[2] ? ` ${b[2]}개` : ''}`.replace('이층', '2층'));
  for (const b of all.matchAll(/(?:침대|베드)\s?(\d+)\s?개\s?\(?\s?(싱글|더블|퀸|킹)/g)) beds.push(`${b[2]}침대 ${b[1]}개`);
  for (const b of all.matchAll(/(\d+)\s?(?:x\s?)?(extra-large double|large double|single|double|queen|king|twin|sofa|bunk)\s?beds?/gi)) beds.push(`${BED_KO[b[2].toLowerCase()]}침대 ${b[1]}개`);
  const bedSet = [...new Set(beds)];
  if (bedSet.length) info.beds = bedSet.filter((b) => !bedSet.some((o) => o !== b && o.startsWith(b))).slice(0, 3).join(' + ');
  // 객실 이름
  const roomWord = /(룸|객실|스위트|스튜디오|아파트|도미토리|room|suite|studio|apartment|dormitory|ツイン|ダブル|シングル)/i;
  const roomBad = /선택|예약|남음|최저|요금|가격|취소|크기|정보|보기|필터|정렬|이용|시설|서비스|후기|객실\s?\d|\d\s?객실|₩|원\b|\d{2,}[,.]\d{3}/i;
  const rooms = lines.filter((l) => l.length >= 4 && l.length <= 40 && roomWord.test(l) && !roomBad.test(l));
  const goodRoom = rooms.find((l) => /스탠다드|디럭스|슈페리어|이코노미|트윈|더블|싱글|패밀리|트리플|쿼드|이그제큐티브|프리미엄|standard|deluxe|superior|economy|twin|double|single|family|triple|executive|premium/i.test(l)) || rooms[0];
  if (goodRoom) info.room = goodRoom.replace(/\s?[-–·:]\s?$/, '').replace(/\s?\d{1,3}(?:[.,]\d)?\s?(?:㎡|m²|m2)\s?/i, ' ').trim();
  // 옵션
  const am = AMENITIES.filter(([, rx]) => rx.test(all)).map(([k]) => k);
  if (am.includes('간이주방')) am.splice(am.indexOf('주방'), am.includes('주방') ? 1 : 0);
  if (am.length) info.amenities = am.slice(0, 8).join(' · ');
  // 취소 조건
  const nonRef = lines.find((l) => /환불\s?불가|non-?refundable|返金不可|취소\s?불가/i.test(l));
  const freeIdx = lines.findIndex((l) => /무료\s?취소|free cancell?ation|無料キャンセル|취소\s?무료/i.test(l));
  if (freeIdx >= 0) {
    const ctx = lines.slice(freeIdx, freeIdx + 2).join(' ');
    const d = findDate(ctx);
    info.cancel = d ? `${d} 전 무료 취소` : '무료 취소';
  } else if (nonRef) info.cancel = '환불 불가';
  if (/선결제\s?(?:필요\s?)?없|결제\s?없음|no prepayment|pay at the property|현장\s?결제|숙소에서\s?결제/i.test(all)) info.cancel = [info.cancel, '선결제 없음'].filter(Boolean).join(' · ');
  if (freeIdx >= 0 && nonRef && !/무료/.test(nonRef)) info.cancel += ' (환불불가 요금도 있음)';
  // 체크인·아웃
  const T = '(\\d{1,2}[:：]\\d{2})';
  const ci = all.match(new RegExp(`(?:체크인|check-?in|チェックイン)[^\\d\\n]{0,12}${T}(?:[^\\d\\n]{0,6}${T})?`, 'i'));
  const co = all.match(new RegExp(`(?:체크아웃|check-?out|チェックアウト)[^\\d\\n]{0,12}${T}`, 'i'));
  const tt = (x) => x.replace('：', ':').padStart(5, '0');
  if (ci || co) info.checkin = [ci && `${tt(ci[1])}${ci[2] ? '~' + tt(ci[2]) : '~'}`, co && `아웃 ${tt(co[1])}`].filter(Boolean).join(' · ');
  // 평점·박수·인원
  m = all.match(/(?:평점|후기\s?점수|이용\s?후기|review score|rated|scored)\D{0,6}(10(?:[.,]0)?|\d[.,]\d)\b/i) || all.match(/\b(10(?:[.,]0)?|\d[.,]\d)\s?(?:최고|매우\s?훌륭|훌륭|우수|매우\s?좋음|좋음|exceptional|superb|fabulous|wonderful|excellent|very good|good)(?![a-z])/i);
  if (m) info.rating = m[1].replace(',', '.');
  const ns = [...all.matchAll(/(\d{1,2})\s?(?:박(?!\s?당)|nights?\b)/gi)].map((x) => +x[1]).filter((n) => n > 0 && n < 60);
  if (ns.length) info.nights = Math.max(...ns);
  m = all.match(/성인\s?(\d{1,2})\s?명|(\d{1,2})\s?adults?|(\d{1,2})\s?명\s?투숙/i); if (m) info.guests = +(m[1] || m[2] || m[3]);
  return info;
}
const STAY_KEYS = [['room', '객실'], ['size', '크기'], ['beds', '침대'], ['amenities', '옵션'], ['cancel', '취소'], ['checkin', '체크인'], ['rating', '평점']];
const fmtPrice = (p) => `${fmtN(p.amount)}${CUR_WORDS[p.cur] || ' ' + p.cur}${p.tag ? ` (${p.tag})` : ''}`;
const chipPrice = (p) => fmtPrice(p) + (p.guess ? ' ?' : '');

let ocrP = null, ocrProgress = null;
function ocrWorker() {
  return (ocrP ||= (async () => {
    if (!window.Tesseract) await loadScript('vendor/ocr/tesseract.min.js');
    const base = new URL('vendor/ocr/', location.href).href;
    return Tesseract.createWorker(['kor', 'eng'], 1, {
      workerPath: base + 'worker.min.js', corePath: base + 'core/', langPath: base + 'lang/', workerBlobURL: false,
      logger: (m) => ocrProgress?.(m),
    });
  })().catch((e) => { ocrP = null; throw e; }));
}
async function readImage(file, onProg) {
  ocrProgress = onProg;
  const w = await ocrWorker();
  const texts = [(await w.recognize(file)).data.text || ''];
  // 글씨 크기에 따라 잘못 읽는 글자가 달라서, 폭 1000px로 바꾼 사본도 한 번 더 읽어 합칩니다.
  try {
    const bmp = await createImageBitmap(file);
    if (Math.abs(bmp.width - 1000) > 150) {
      const k = 1000 / bmp.width, c = document.createElement('canvas');
      c.width = 1000; c.height = Math.round(bmp.height * k);
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
      texts.push((await w.recognize(c)).data.text || '');
    }
  } catch {}
  return texts.join('\n');
}
function captureBox(kind) {
  return `<div class="fld full capture"><span>${kind === 'expense' ? '영수증·결제 화면에서 금액 읽기' : '검색한 화면에서 가격·이름 가져오기'}</span>
    <div class="row"><label class="btn dark cap-shot">📸 스크린샷 읽기<input type="file" accept="image/*" class="cap-file" multiple hidden></label>
      <button type="button" class="btn cap-paste">📋 복사한 글·링크 붙여넣기</button></div>
    <textarea class="cap-text" rows="3" hidden placeholder="예약 사이트에서 복사한 글이나 링크를 여기에 붙여넣으세요"></textarea>
    ${kind === 'stay' ? '<p class="hint cap-tip">숙소 페이지의 <b>객실 정보·취소 정책·체크인 시간</b> 부분을 2~3장 캡처해서 한 번에 골라 주세요. 여러 번 나눠 올려도 합쳐서 읽어요.</p>' : ''}
    <div class="cap-out"></div></div>`;
}
// 화면에 후보를 보여주고, 누르면 칸을 채움. hooks: { price(p), name(s), flight(s), link(info) }
function bindCapture(f, hooks) {
  const out = $('.cap-out', f), ta = $('.cap-text', f);
  let shots = '';
  // 마지막으로 누른 방법(스크린샷 / 붙여넣기) 버튼만 진하게 표시
  const pick = (btn) => [$('.cap-shot', f), $('.cap-paste', f)].forEach((b) => b.classList.toggle('dark', b === btn));
  $('.cap-shot', f).addEventListener('click', () => pick($('.cap-shot', f)));
  const show = (text, src) => {
    const stay = hooks.stay ? findStayInfo(text) : null, link0 = findLinkInfo(text);
    const ctx = { ...(stay || {}), ...(link0 || {}) }; // 링크의 날짜·인원이 가장 정확
    if (stay) out._stay = hooks.stay(stay);
    const prices = findPrices(text), names = hooks.name ? findNames(text) : [], flights = hooks.flight ? findFlights(text) : [], link = findLinkInfo(text);
    if (link) hooks.link?.(link);
    const chips = (arr, type, label) => (arr.length ? `<div class="cap-group"><b>${label}</b><div class="cap-chips">${arr.map((x, i) => `<button type="button" class="chip" data-cap="${type}" data-i="${i}">${esc(type === 'price' ? chipPrice(x) : x)}</button>`).join('')}</div></div>` : '');
    out.innerHTML = (prices.length || names.length || flights.length || link)
      || out._stay?.length
      ? `${out._stay?.length ? `<div class="cap-group"><b>📋 숙소 정보</b><ul class="facts">${out._stay.map(([l, v]) => `<li><span>${esc(l)}</span>${esc(v)}</li>`).join('')}</ul><p class="hint">빈 칸에 자동으로 채웠어요. 틀린 부분만 고쳐 주세요.</p></div>` : ''}<p class="hint">${src} 눌러서 칸을 채우세요.${prices.some((x) => x.guess) ? ' ‘?’ 표시는 통화 기호를 못 읽은 숫자라 원화로 가정했어요.' : ''}${link?.name ? ` 링크에서 ‘${esc(link.name)}’을(를) 찾았어요.` : ''}${link?.dates ? ` 날짜: ${esc(link.dates)}` : ''}</p>
        ${chips(prices, 'price', '💰 가격')}${chips(names, 'name', hooks.nameLabel || '🏷️ 이름')}${chips(flights, 'flight', '✈️ 편명·시간')}`
      : `<p class="hint">가격을 찾지 못했어요. 가격이 크게 보이게 확대해서 다시 캡처해 보세요.</p>`;
    prices.forEach((p) => { p.ctx = ctx; });
    out._d = { prices, names, flights };
    const sure = prices.filter((p) => !p.guess);
    let auto = prices.length === 1 && !prices[0].guess ? 0 : -1;
    if (auto < 0 && hooks.stay) { auto = prices.findIndex((p) => p.tag === '총액' && !p.guess); if (auto < 0 && sure.length === 1) auto = prices.indexOf(sure[0]); }
    if (auto >= 0) { hooks.price(prices[auto]); out.querySelectorAll('[data-cap=price]')[auto]?.classList.add('on'); }
  };
  out.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cap]'); if (!b) return;
    const v = out._d[b.dataset.cap + 's'][+b.dataset.i];
    hooks[b.dataset.cap](v);
    $$(`[data-cap=${b.dataset.cap}]`, out).forEach((x) => x.classList.toggle('on', x === b));
  });
  $('.cap-file', f).addEventListener('change', async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    out.innerHTML = '<p class="hint">📸 글자를 읽는 중… (처음 한 번은 준비하느라 조금 걸려요)</p>';
    try {
      for (const [i, file] of files.entries()) {
        const n = files.length > 1 ? ` (${i + 1}/${files.length}장)` : '';
        shots += '\n' + await readImage(file, (m) => { if (m.status === 'recognizing text') out.innerHTML = `<p class="hint">📸 글자를 읽는 중…${n} ${Math.round(m.progress * 100)}%</p>`; });
      }
      show([ta.value, shots].join('\n'), '스크린샷에서 찾은 정보예요.');
    } catch (err) { out.innerHTML = `<p class="hint">읽지 못했어요: ${esc(err.message || err)}</p>`; }
    e.target.value = '';
  });
  $('.cap-paste', f).addEventListener('click', async () => {
    pick($('.cap-paste', f));
    try { const t = await navigator.clipboard.readText(); if (t?.trim()) { ta.value = t; ta.hidden = false; show([t, shots].join('\n'), '복사한 글에서 찾은 정보예요.'); return; } } catch {}
    ta.hidden = false; ta.focus();
  });
  ta.addEventListener('input', () => { if (ta.value.trim()) show([ta.value, shots].join('\n'), '붙여넣은 글에서 찾은 정보예요.'); });
}

function itemForm(cat, item = {}) {
  const c = CATS[cat];
  openSheet(`${c.icon} ${c.label} ${item.id ? '수정' : '저장'}`, `<div class="grid">
    ${captureBox(cat === 'stay' ? 'stay' : 'item')}
    ${fld('name', '이름', item.name, { req: true, full: true, ph: cat === 'flight' ? '왕복 직항' : '' })}
    ${fld('status', '상태', item.status || '후보', { opts: STATUS })}
    ${fld('price', '가격', item.price, { ph: '350,000원' })}
    ${EXTRA[cat].map(([k, l, ph, full = 1]) => fld(k, l, item[k], { ph, full: !!full })).join('')}
    ${fld('url', '예약·참고 링크', item.url, { type: 'url', ph: 'https://', full: true })}
    ${fld('memo', '메모', item.memo, { type: 'textarea', full: true, ph: '비교 내용, 예약 번호, 주의사항' })}
    ${locField(item)}</div>`, {
    onSubmit: (d) => {
      if (!d.name.trim()) { toast('이름을 입력해 주세요'); return false; }
      const o = { ...item, ...d, ...posFields(d), name: d.name.trim(), cat, id: item.id || uid(), createdAt: item.createdAt || Date.now(), updatedAt: Date.now() };
      if (o.price !== item.price) o.priceAt = ymd(new Date());
      put('items', o); toast(item.id ? '수정했어요' : '저장했어요');
      if (item.id) syncStopsFromItem(o);
    }, onMount(f) {
      bindLoc(f);
      const E = f.elements;
      bindCapture(f, {
        price: (p) => {
          let v = fmtPrice(p);
          const n = p.ctx?.nights, g = p.ctx?.guests, unit = CUR_WORDS[p.cur] || ' ' + p.cur;
          if (cat === 'stay' && (n || g) && p.tag !== '1박') v = `${fmtN(p.amount)}${unit} (${[n && n + '박', g && g + '인'].filter(Boolean).join('·')})`;
          if (cat === 'stay' && n > 1 && p.tag !== '1박') v += ` · 1박 ${fmtN(Math.round(p.amount / n))}${unit}`;
          E.price.value = v;
        },
        stay: cat === 'stay' ? (info) => {
          const got = [];
          for (const [k, l] of STAY_KEYS) {
            if (!info[k]) continue;
            got.push([l, info[k]]);
            const el = E[k]; if (el && !el.value.trim()) el.value = info[k];
          }
          return got;
        } : null,
        name: (v) => { E.name.value = v; },
        flight: cat === 'flight' ? (v) => { if (!E.outbound.value || E.outbound.value === v) E.outbound.value = v; else E.inbound.value = v; } : null,
        link: (info) => { if (!E.url.value) E.url.value = info.url; if (info.name && !E.name.value) E.name.value = info.name; if (info.dates && !E.memo.value.includes(info.dates)) E.memo.value = [E.memo.value, `날짜: ${info.dates}`].filter(Boolean).join('\n'); },
      });
    },
  });
}
function syncStopsFromItem(o) {
  for (const s of S.stops.filter((s) => s.itemId === o.id)) {
    if (hasPos(o) && (s.lat !== o.lat || s.lng !== o.lng)) put('stops', { ...s, lat: o.lat, lng: o.lng, address: o.address || '', mapsUrl: o.mapsUrl || '', placeId: o.placeId || '' });
  }
}
function dayOpts(withNone = false) { const ds = tripDays(trip()).map((d) => [d.n, `${d.n}일차 · ${d.sub}`]); return withNone || !ds.length ? [...ds, [0, '일차 밖']] : ds; }
function nextOrder(day) { const n = tripDays(trip()).length; return Math.max(0, ...S.stops.filter((s) => dayOf(s, n) === day).map((s) => s.order || 0)) + 1; }
function stopForm(stop = {}) {
  openSheet(stop.id ? '✏️ 일정 수정' : '📍 일정 추가', `<div class="grid">
    ${fld('title', '제목', stop.title, { req: true, full: true, ph: '예) 팀랩 플래닛, 츠케멘 점심' })}
    ${fld('day', '일차', stop.id ? dayOf(stop, tripDays(trip()).length) : S.day || 1, { opts: dayOpts(!!stop.id && !dayOf(stop, tripDays(trip()).length)) })}
    ${fld('time', '시간', stop.time, { type: 'time' })}
    ${fld('cat', '종류', stop.cat || 'activity', { opts: Object.entries(STOP_CATS).map(([k, c]) => [k, `${c.icon} ${c.label}`]), full: true })}
    ${fld('memo', '메모', stop.memo, { type: 'textarea', full: true, ph: '예약번호, 준비물, 지출, 후기' })}
    ${locField(stop)}</div>`, {
    onSubmit: (d) => {
      if (!d.title.trim()) { toast('제목을 입력해 주세요'); return false; }
      const day = Number(d.day) || 0;
      const moved = !stop.id || dayOf(stop, tripDays(trip()).length) !== day;
      put('stops', { ...stop, ...d, ...posFields(d), title: d.title.trim(), day, order: moved ? nextOrder(day) : stop.order, id: stop.id || uid(), createdAt: stop.createdAt || Date.now(), updatedAt: Date.now() });
      if (moved && stop.id) { S.day = day; }
      toast(stop.id ? '수정했어요' : `${day ? day + '일차' : '일차 밖'}에 추가했어요`);
    }, onMount: bindLoc,
  });
}
function stopFromItem(o, day, time = '') {
  return { id: uid(), itemId: o.id, title: o.name, cat: o.cat, day, time, order: nextOrder(day), memo: '', lat: o.lat ?? null, lng: o.lng ?? null,
    address: o.address || '', mapsUrl: o.mapsUrl || '', placeId: o.placeId || '', createdAt: Date.now() };
}
function tripForm(t = {}) {
  const today = ymd(new Date());
  openSheet(t.id ? '✏️ 여행 수정' : '🧳 새 여행 만들기', `<div class="grid">
    ${fld('title', '여행 이름', t.title, { req: true, full: true, ph: '도쿄 여행' })}
    ${fld('subtitle', '테마·부제', t.subtitle, { full: true, ph: '친구와 함께하는 봄 여행' })}
    ${fld('destination', '여행지 (검색 기준 도시)', t.destination, { ph: '도쿄' })}
    ${fld('members', '함께 가는 사람 (쉼표로 구분)', members(t).join(', '), { ph: '나, 친구' })}
    ${fld('startDate', '출발일', t.startDate || today, { type: 'date', req: true })}
    ${fld('endDate', '도착일', t.endDate || today, { type: 'date', req: true })}
    <div class="fld full"><div class="status-line" id="dayPreview"></div></div></div>`, {
    submitLabel: t.id ? '저장' : '만들기',
    onMount(f) {
      const upd = () => {
        const d = Object.fromEntries(new FormData(f));
        if (d.endDate < d.startDate) { $('#dayPreview').textContent = '⚠️ 도착일이 출발일보다 빨라요'; return; }
        const days = tripDays(d), old = t.id ? tripDays(t).length : 0;
        const lost = old > days.length ? S.stops.filter((s) => (Number(s.day) || 0) > days.length).length : 0;
        $('#dayPreview').innerHTML = `📅 ${esc(rangeText(d))} → 일정 탭에 <b>${days.length}개 일차</b>가 만들어져요<br><small>${days.slice(0, 7).map((x) => `${x.n}일차 ${x.sub}`).join(' · ')}${days.length > 7 ? ' …' : ''}</small>${lost ? `<br>⚠️ 줄어든 기간의 일정 ${lost}개는 ‘일차 밖’으로 옮겨져요` : ''}`;
      };
      f.addEventListener('input', upd); upd();
    },
    onSubmit: async (d) => {
      if (!d.title.trim() || !d.startDate) { toast('이름과 날짜를 입력해 주세요'); return false; }
      if (d.endDate < d.startDate) { toast('도착일을 확인해 주세요'); return false; }
      const list = [...new Set(d.members.split(/[,，、]/).map((x) => x.trim()).filter(Boolean))];
      if (!list.length) list.push('나');
      const o = { ...t, ...d, members: list, people: list.length, title: d.title.trim(), id: t.id || uid(), createdAt: t.createdAt || Date.now(), updatedAt: Date.now() };
      if (t.id === S.tripId) renameMembers(members(t), list);
      await store.saveTrip(o).catch((e) => toast(e.code === 'permission-denied' && !t.id ? '새 여행은 관리자가 허용한 사람만 만들 수 있어요' : '저장 실패: ' + e.message));
      if (!t.id) { selectTrip(o.id); go('plan'); toast(`${tripDays(o).length}일 일정이 만들어졌어요`); } else toast('수정했어요');
    },
  });
}

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
const appUrl = () => location.origin + location.pathname;
const inviteText = (t) => [`✈️ ‘${t.title}’에 초대했어요`, t.startDate ? `📅 ${rangeText(t)}` : '', '', '👇 초대받은 Gmail로 로그인하면 바로 보여요', appUrl()].filter((x, i) => x || i === 2).join('\n');

/* ───────── 함께 보는 사람 ───────── */
const normEmail = (v) => { const e = String(v || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ''; };
function peopleSheet(id) {
  const t = S.trips.find((x) => x.id === id); if (!t) return;
  const own = isOwner(t), me = myEmail();
  const emails = t.memberEmails || [];
  const invite = appUrl();
  const draw = () => {
    const cur = S.trips.find((x) => x.id === id) || t, list = cur.memberEmails || [];
    $('#pplList').innerHTML = list.map((e) => `<li><span>${esc(e)}${e === cur.ownerEmail ? ' <small class="badge 확정">주인</small>' : ''}${e === me ? ' <small>(나)</small>' : ''}</span>
      ${own && e !== cur.ownerEmail ? `<button type="button" class="icon-btn ppl-del" data-email="${esc(e)}" aria-label="빼기">✕</button>` : ''}</li>`).join('') || '<li class="hint">아직 아무도 없어요</li>';
  };
  const save = async (list) => {
    const cur = S.trips.find((x) => x.id === id) || t;
    try { await store.saveTrip({ ...cur, memberEmails: list, updatedAt: Date.now() }); Object.assign(cur, { memberEmails: list }); draw(); return true; }
    catch (e) { toast('저장 실패: ' + (e.code === 'permission-denied' ? '여행 주인만 바꿀 수 있어요' : e.code || e.message)); return false; }
  };
  openSheet(`👥 ‘${t.title}’ 함께 보는 사람`, `<p class="hint">여기 있는 Google 계정만 이 여행을 보고 고칠 수 있어요. 다른 여행은 서로 보이지 않아요.</p>
    <ul class="ppl" id="pplList"></ul>
    ${own ? `<div class="row"><input id="pplInp" type="email" inputmode="email" placeholder="친구 Gmail 주소" autocapitalize="off" autocomplete="off"><button type="button" class="btn dark" id="pplAdd">추가</button></div>
      <p class="hint">추가한 다음 초대 메시지를 보내 주세요. 친구는 그 Gmail로 로그인하면 이 여행만 보여요.</p>
      <div class="invite-card" id="pplInvite">${esc(inviteText(t))}</div>
      <div class="invite-acts">${navigator.share ? '<button type="button" class="btn primary" id="pplShare">📤 보내기</button>' : ''}<button type="button" class="btn ${navigator.share ? '' : 'primary'}" id="pplCopy">📋 복사</button></div>`
    : `<p class="hint">사람을 추가하거나 빼는 건 여행 주인(${esc(t.ownerEmail || '')})만 할 수 있어요.</p>`}`, {
    onMount(f) {
      draw();
      if (!own) return;
      const add = async () => {
        const e = normEmail($('#pplInp').value);
        if (!e) return toast('이메일 형식을 확인해 주세요');
        const cur = S.trips.find((x) => x.id === id) || t;
        if ((cur.memberEmails || []).includes(e)) return toast('이미 있어요');
        if (await save([...(cur.memberEmails || []), e])) { $('#pplInp').value = ''; toast(`${e} 추가했어요`); }
      };
      $('#pplAdd').onclick = add;
      $('#pplInp').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); add(); } };
      $('#pplList').onclick = async (ev) => {
        const b = ev.target.closest('.ppl-del'); if (!b) return;
        if (!confirm(`${b.dataset.email} 을(를) 빼면 이 여행이 더 이상 안 보여요. 뺄까요?`)) return;
        const cur = S.trips.find((x) => x.id === id) || t;
        await save((cur.memberEmails || []).filter((x) => x !== b.dataset.email));
      };
      $('#pplCopy').onclick = async () => {
        const msg = inviteText(t);
        try { await navigator.clipboard.writeText(msg); toast('초대 메시지를 복사했어요'); } catch { getSelection().selectAllChildren($('#pplInvite')); toast('길게 눌러 복사하세요'); }
      };
      if ($('#pplShare')) $('#pplShare').onclick = () => {
        const text = inviteText(t).replace('\n' + appUrl(), '');
        navigator.share({ title: '여행을 떠나요', text, url: appUrl() }).catch(() => {});
      };
    },
  });
}

/* ───────── 가져오기/백업 ───────── */
async function importTrip(data, { titleSuffix = '' } = {}) {
  const tid = uid();
  const { ownerEmail, memberEmails, ...base } = data.trip;
  const t = { ...base, id: tid, title: (data.trip.title || '가져온 여행') + titleSuffix, createdAt: Date.now() };
  await store.saveTrip(t);
  const idMap = {};
  for (const it of data.items || []) {
    const id = uid(); idMap[it.id || it.key] = id;
    const { key, ...rest } = it;
    await store.save('items', tid, { ...rest, id, createdAt: Date.now() });
  }
  for (const s of data.stops || []) {
    const { itemKey, ...rest } = s;
    await store.save('stops', tid, { ...rest, id: uid(), itemId: idMap[itemKey || s.itemId] || null, createdAt: Date.now() });
  }
  for (const e of data.expenses || []) await store.save('expenses', tid, { ...e, id: uid(), itemId: idMap[e.itemId] || null });
  selectTrip(tid);
  return t;
}
function exportTrip(id) {
  const t = S.trips.find((x) => x.id === id);
  const run = (items, stops, expenses) => {
    const json = JSON.stringify({ app: 'travel-planner', v: 1, trip: t, items, stops, expenses }, null, 1);
    openSheet('📦 여행 백업', `<p class="hint">아래 내용을 복사해 메모장 등에 보관하세요. ‘백업 붙여넣기’로 언제든 복원할 수 있어요.</p>
      <textarea rows="10" readonly id="expText">${esc(json)}</textarea>
      <div class="links"><button type="button" class="btn primary" id="expCopy">전체 복사</button><a class="btn" id="expDl" download="${esc(t.title)}_백업.json">파일로 저장</a></div>`, {
      onMount() {
        $('#expDl').href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        $('#expCopy').onclick = async () => { try { await navigator.clipboard.writeText(json); toast('복사했어요'); } catch { $('#expText').select(); toast('길게 눌러 복사하세요'); } };
      },
    });
  };
  if (id === S.tripId) return run(S.items, S.stops, S.expenses);
  const unsub = store.watchTrip(id, (it) => { run._i = it; }, (st) => { run._s = st; }, (ex) => { run._e = ex; });
  setTimeout(() => { unsub(); run(run._i || [], run._s || [], run._e || []); }, 700);
}

/* ───────── 정산 ───────── */
const members = (t) => (t?.members?.length ? t.members : Array.from({ length: t?.people || 2 }, (_, i) => (i ? `친구${i > 1 ? i : ''}` : '나')));
function renameMembers(oldL, newL) {
  oldL.forEach((o, i) => {
    const n = newL[i];
    if (!n || n === o || newL.includes(o)) return;
    S.expenses.filter((e) => e.payer === o || e.split === o).forEach((e) => put('expenses', { ...e, payer: e.payer === o ? n : e.payer, split: e.split === o ? n : e.split }));
  });
}
const EXP_CATS = {
  food: ['🍽️', '식비', '#dc2626'], cafe: ['☕', '카페·간식', '#92400e'], move: ['🚇', '교통', '#0891b2'], activity: ['🎡', '관광·체험', '#ea580c'],
  shop: ['🛍️', '쇼핑', '#db2777'], stay: ['🏨', '숙소·항공', '#7c3aed'], etc: ['📌', '기타', '#64748b'],
};
// 자주 쓰는 통화: [코드, 이름, 표시 단위]
const CUR_PRESETS = [['JPY', '엔', 100], ['USD', '달러', 1], ['EUR', '유로', 1], ['CNY', '위안', 1], ['TWD', '대만달러', 1], ['HKD', '홍콩달러', 1], ['THB', '바트', 1],
  ['VND', '동', 1000], ['PHP', '페소', 1], ['SGD', '싱가포르달러', 1], ['MYR', '링깃', 1], ['IDR', '루피아', 1000], ['GBP', '파운드', 1], ['AUD', '호주달러', 1], ['CAD', '캐나다달러', 1], ['CHF', '스위스프랑', 1]];
const won = (n) => `${Math.round(n).toLocaleString('ko-KR')}원`;
const fmtN = (n) => Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
// 여행의 통화 목록 [{code,name,unit,rate}] — rate는 1단위당 원화
function currencies(t) {
  if (t?.currencies?.length) return t.currencies;
  return [{ code: 'JPY', name: '엔', unit: 100, rate: (Number(t?.rate100) || 900) / 100, guess: !t?.rate100 }];
}
const curInfo = (t, code) => (code === 'KRW' ? { code: 'KRW', name: '원', unit: 1, rate: 1 } : currencies(t).find((c) => c.code === code) || currencies(t)[0]);
const expCur = (e, t) => (e.cur === 'LOCAL' || !e.cur ? currencies(t)[0].code : e.cur);
const toKrw = (e, t) => (Number(e.amount) || 0) * curInfo(t, expCur(e, t)).rate;
const curLabel = (c) => `${fmtN(c.unit)}${c.name} = ${won(c.rate * c.unit)}`;

function settle(t) {
  const mem = members(t);
  const names = [...new Set([...mem, ...S.expenses.flatMap((e) => [e.payer, e.split]).filter((x) => x && !x.startsWith('__'))])];
  const paid = Object.fromEntries(names.map((n) => [n, 0])), owe = { ...paid }, byCat = {};
  let total = 0;
  for (const e of S.expenses) {
    const k = toKrw(e, t), sharers = e.split && e.split !== '__all' ? [e.split] : mem;
    total += k; byCat[e.cat || 'etc'] = (byCat[e.cat || 'etc'] || 0) + k;
    sharers.forEach((n) => { owe[n] += k / sharers.length; });
    if (e.payer === '__each' || !e.payer) sharers.forEach((n) => { paid[n] += k / sharers.length; });
    else paid[e.payer] += k;
  }
  const cred = names.map((n) => ({ n, v: paid[n] - owe[n] })).filter((b) => b.v > 0.5).sort((a, b) => b.v - a.v);
  const debt = names.map((n) => ({ n, v: owe[n] - paid[n] })).filter((b) => b.v > 0.5).sort((a, b) => b.v - a.v);
  const tx = [];
  for (let i = 0, j = 0; i < debt.length && j < cred.length;) {
    const x = Math.min(debt[i].v, cred[j].v);
    tx.push({ from: debt[i].n, to: cred[j].n, amt: x });
    debt[i].v -= x; cred[j].v -= x;
    if (debt[i].v < 0.5) i++; if (cred[j].v < 0.5) j++;
  }
  return { mem, names, paid, owe, total, byCat, tx };
}
function settleText(t) {
  const r = settle(t);
  return [`[${t.title} 정산]`, `총 지출 ${won(r.total)} · 1인당 ${won(r.total / r.mem.length)} (${r.mem.length}명)`,
    ...r.names.map((n) => `- ${n}: 낸 돈 ${won(r.paid[n])} / 쓴 몫 ${won(r.owe[n])}`),
    ...(r.tx.length ? ['', '💸 보낼 돈', ...r.tx.map((x) => `${x.from} → ${x.to} ${won(x.amt)}`)] : ['', '정산할 금액이 없어요 ✅']),
    '', `환율: ${currencies(t).map(curLabel).join(', ')}`].join('\n');
}
function renderMoney() {
  const box = $('#money'); if (!box) return;
  const t = trip();
  if (!t) { box.innerHTML = noTrip(); return; }
  const r = settle(t), n = r.mem.length, curs = currencies(t);
  const cats = Object.entries(r.byCat).sort((a, b) => b[1] - a[1]), max = cats[0]?.[1] || 1;
  const days = tripDays(t), groups = [...days.map((d) => [d.n, `${d.n}일차 · ${d.sub}`]), [0, '날짜 없음']];
  const row = (e) => {
    const c = EXP_CATS[e.cat] || EXP_CATS.etc, cu = curInfo(t, expCur(e, t));
    const who = `${e.payer === '__each' ? '각자 냄' : `${esc(e.payer)} 결제`} · ${e.split && e.split !== '__all' ? `${esc(e.split)} 개인` : `${n}명 나눔`}`;
    return `<button class="exp" data-act="exp-edit" data-id="${esc(e.id)}"><span class="ic" style="background:${c[2]}">${c[0]}</span>
      <span class="tx"><b>${esc(e.title)}</b><small>${who}</small></span>
      <span class="am"><b>${won(toKrw(e, t))}</b>${cu.code !== 'KRW' ? `<small>${fmtN(e.amount)}${esc(cu.name)}</small>` : ''}</span></button>`;
  };
  const list = groups.map(([d, label]) => {
    const es = S.expenses.filter((e) => ((Number(e.day) || 0) <= days.length ? Number(e.day) || 0 : 0) === d).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return es.length ? `<h3 class="exp-day">${label}<small>${won(es.reduce((a, e) => a + toKrw(e, t), 0))}</small></h3>${es.map(row).join('')}` : '';
  }).join('');
  box.innerHTML = `<div class="hero">
      <small>총 지출 (원화 환산)</small><strong>${won(r.total)}</strong>
      <div class="hero-row"><span>1인당 <b>${won(r.total / n)}</b></span><span>${n}명 · ${r.mem.map(esc).join(', ')}</span></div>
      <button class="hero-rate" data-act="rate-edit">💱 ${curs.map((c) => esc(curLabel(c))).join(' · ')}${curs.some((c) => c.guess) ? ' <em>환율 확인 필요</em>' : ''} ✏️</button>
    </div>
    <div class="tools"><button class="btn primary" data-act="exp-new">+ 지출 추가</button><button class="btn" data-act="exp-from-items">✈️🏨 항공·숙소 불러오기</button>
      ${S.expenses.length ? '<button class="btn" data-act="settle-copy">📋 정산 결과 복사</button>' : ''}<button class="btn" data-act="trip-edit" data-id="${esc(t.id)}">👥 인원 수정</button></div>
    ${S.expenses.length ? `<div class="panel"><h3>💸 정산 결과</h3>
      ${r.tx.length ? `<div class="tx-list">${r.tx.map((x) => `<div class="tx-row"><b>${esc(x.from)}</b><span>→</span><b>${esc(x.to)}</b><strong>${won(x.amt)}</strong></div>`).join('')}</div>` : '<p class="hint">주고받을 돈이 없어요 ✅</p>'}
      <table class="bal"><thead><tr><th>이름</th><th>낸 돈</th><th>쓴 몫</th><th>차액</th></tr></thead><tbody>
      ${r.names.map((m) => { const v = r.paid[m] - r.owe[m]; return `<tr><td>${esc(m)}</td><td>${won(r.paid[m])}</td><td>${won(r.owe[m])}</td><td class="${v > 0.5 ? 'plus' : v < -0.5 ? 'minus' : ''}">${v > 0.5 ? '+' : ''}${won(v)}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="panel"><h3>📊 분류별 지출</h3>${cats.map(([k, v]) => { const c = EXP_CATS[k] || EXP_CATS.etc; return `<div class="bar"><span>${c[0]} ${c[1]}</span><i><em style="width:${(v / max) * 100}%;background:${c[2]}"></em></i><b>${won(v)}</b></div>`; }).join('')}</div>
    <div class="list-head"><h2>지출 내역 <small>${S.expenses.length}건</small></h2></div><div class="exp-list">${list}</div>`
    : '<div class="empty">아직 지출이 없어요.<br>여행 중에 쓴 돈을 ‘+ 지출 추가’로 바로 적어 두면, 누가 누구에게 얼마를 보내면 되는지 자동으로 계산해요.</div>'}`;
}
function curOpts(t) { return [...currencies(t).map((c) => [c.code, `${c.name} (${c.code})`]), ['KRW', '원 (KRW)']]; }
function expForm(e = {}) {
  const t = trip(), mem = members(t);
  const today = tripDays(t).find((d) => d.ymd === ymd(new Date()))?.n || 0;
  openSheet(e.id ? '✏️ 지출 수정' : '💸 지출 추가', `<div class="grid">
    ${captureBox('expense')}
    ${fld('title', '내용', e.title, { req: true, full: true, ph: '이치란 라멘 저녁' })}
    ${fld('amount', '금액', e.amount, { type: 'number', req: true, ph: '3200' })}
    ${fld('cur', '통화', e.id ? expCur(e, t) : LS.get('tp_lastcur_' + t.id, currencies(t)[0].code), { opts: curOpts(t) })}
    ${fld('cat', '분류', e.cat || 'food', { opts: Object.entries(EXP_CATS).map(([k, [i, l]]) => [k, `${i} ${l}`]) })}
    ${fld('day', '날짜', e.id ? Number(e.day) || 0 : today, { opts: dayOpts() })}
    ${fld('payer', '누가 냈나요', e.payer || mem[0], { opts: [...mem.map((m) => [m, m]), ['__each', '각자 냄 (주고받을 돈 없음)']] })}
    ${fld('split', '누구 몫인가요', e.split || '__all', { opts: [['__all', `모두 나누기 (${mem.length}명)`], ...mem.map((m) => [m, `${m} 개인 지출`])] })}
    ${fld('memo', '메모', e.memo, { type: 'textarea', full: true })}
    <div class="fld full"><div class="status-line" id="expPreview"></div></div>
    ${e.id ? `<div class="fld full"><button type="button" class="btn danger" data-act="exp-del" data-id="${esc(e.id)}">이 지출 삭제</button></div>` : ''}</div>`, {
    onMount(f) {
      const upd = () => { const d = Object.fromEntries(new FormData(f)), k = toKrw(d, t); $('#expPreview').textContent = `≈ ${won(k)}${d.split === '__all' ? ` · 1인 ${won(k / mem.length)}` : ''}`; };
      f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
      bindCapture(f, {
        price: (p) => {
          f.elements.amount.value = p.amount;
          if ([...f.elements.cur.options].some((o) => o.value === p.cur)) f.elements.cur.value = p.cur;
          else toast(`${CUR_WORDS[p.cur] || p.cur} 통화가 없어요. 💱 환율 설정에서 추가해 주세요`);
          upd();
        },
        name: (v) => { f.elements.title.value = v; }, nameLabel: '🏷️ 내용',
      });
    },
    onSubmit(d) {
      const amount = Number(d.amount);
      if (!d.title.trim() || !(amount > 0)) { toast('내용과 금액을 입력해 주세요'); return false; }
      LS.set('tp_lastcur_' + t.id, d.cur);
      put('expenses', { ...e, ...d, title: d.title.trim(), amount, day: Number(d.day) || 0, id: e.id || uid(), createdAt: e.createdAt || Date.now(), updatedAt: Date.now() });
      toast(e.id ? '수정했어요' : '지출을 추가했어요');
    },
  });
}
function parsePrice(s = '', t) {
  const m = String(s).match(/\d[\d,]*(?:\.\d+)?/); if (!m) return null;
  const amount = Number(m[0].replace(/,/g, ''));
  const hit = findPrices(s)[0];
  const cur = hit?.cur || (/엔|¥|円|JPY/i.test(s) ? 'JPY' : Object.entries(CUR_WORDS).find(([k, w]) => k !== 'KRW' && (s.includes(w) || s.includes(k)))?.[0] || 'KRW');
  return { amount, cur: cur === 'KRW' || currencies(t).some((c) => c.code === cur) ? cur : 'KRW', per: /1인|인당/.test(s) };
}
function rateForm() {
  const t = trip();
  const rows = (list) => list.map((c, i) => `<div class="cur-row" data-i="${i}">
      <select name="code${i}" aria-label="통화">${CUR_PRESETS.map(([k, nm]) => `<option value="${k}" ${k === c.code ? 'selected' : ''}>${nm} (${k})</option>`).join('')}${CUR_PRESETS.some(([k]) => k === c.code) ? '' : `<option value="${esc(c.code)}" selected>${esc(c.name)} (${esc(c.code)})</option>`}</select>
      <span class="eq">${fmtN(c.unit)}${esc(c.name)} =</span>
      <input name="rate${i}" type="number" step="any" inputmode="decimal" value="${c.rate ? +(c.rate * c.unit).toFixed(2) : ''}" aria-label="원화 금액"><span>원</span>
      ${list.length > 1 ? `<button type="button" class="icon-btn" data-cur-del="${i}" aria-label="삭제">✕</button>` : ''}</div>`).join('');
  let list = currencies(t).map((c) => ({ ...c }));
  openSheet('💱 통화·환율 설정', `<p class="hint">여행에서 쓰는 통화를 모두 추가하세요. 지출을 적을 때 통화를 고르면 원화로 자동 환산돼요.</p>
    <div id="curRows"></div>
    <div class="links"><button type="button" class="btn" id="curAdd">+ 통화 추가</button><button type="button" class="btn dark" id="curFetch">🔄 최신 환율 불러오기</button></div>
    <p class="hint" id="curNote">환율은 언제든 고칠 수 있어요. 바꾸면 기존 지출도 새 환율로 다시 계산돼요.</p>`, {
    onMount(f) {
      const read = () => { list = list.map((c, i) => { const code = f.elements['code' + i]?.value || c.code, p = CUR_PRESETS.find(([k]) => k === code); const unit = p ? p[2] : c.unit, name = p ? p[1] : c.name; const v = Number(f.elements['rate' + i]?.value); return { code, name, unit, rate: code !== c.code && !c.fetched ? 0 : v > 0 ? v / unit : 0 }; }); };
      const draw = () => { $('#curRows').innerHTML = rows(list); };
      draw();
      f.addEventListener('change', (e) => { if (e.target.name?.startsWith('code')) { read(); draw(); } });
      f.addEventListener('click', (e) => { const b = e.target.closest('[data-cur-del]'); if (b) { read(); list.splice(+b.dataset.curDel, 1); draw(); } });
      $('#curAdd').onclick = () => { read(); const next = CUR_PRESETS.find(([k]) => !list.some((c) => c.code === k)); list.push({ code: next[0], name: next[1], unit: next[2], rate: 0 }); draw(); };
      $('#curFetch').onclick = async () => {
        read(); $('#curNote').textContent = '불러오는 중…';
        try {
          const j = await (await fetch('https://open.er-api.com/v6/latest/KRW')).json();
          if (j.result !== 'success') throw new Error('응답 오류');
          list = list.map((c) => (j.rates[c.code] ? { ...c, rate: 1 / j.rates[c.code], fetched: true } : c)); draw();
          $('#curNote').textContent = `✅ ${new Date(j.time_last_update_unix * 1000).toLocaleDateString('ko-KR')} 기준 환율을 불러왔어요 (ExchangeRate-API). 환전한 실제 환율로 고쳐도 돼요.`;
        } catch (err) { $('#curNote').textContent = '환율을 불러오지 못했어요. 직접 입력해 주세요. (' + err.message + ')'; }
      };
    },
    async onSubmit(_, f) {
      const codes = new Set();
      const out = [];
      for (let i = 0; i < list.length; i++) {
        const code = f.elements['code' + i].value, p = CUR_PRESETS.find(([k]) => k === code) || [code, list[i].name, list[i].unit];
        const v = Number(f.elements['rate' + i].value);
        if (codes.has(code)) { toast(`${p[1]}이(가) 두 번 들어 있어요`); return false; }
        if (!(v > 0)) { toast(`${p[1]} 환율을 입력해 주세요`); return false; }
        codes.add(code); out.push({ code, name: p[1], unit: p[2], rate: v / p[2] });
      }
      await store.saveTrip({ ...t, currencies: out, updatedAt: Date.now() }).catch((e) => toast('저장 실패: ' + e.message));
      toast('환율을 저장했어요');
    },
  });
}

/* ───────── 동작 ───────── */
function go(tab) { S.tab = tab; LS.set('tp_tab', tab); renderTabs(); scrollTo({ top: 0 }); }
const findItem = (id) => S.items.find((i) => i.id === id);
const findStop = (id) => S.stops.find((s) => s.id === id);
const ACT = {
  tab: (d) => go(d.tab),
  'sheet-close': closeSheet,
  cat(d) { S.cat = d.cat; LS.set('tp_cat', d.cat); S.results = []; S.searched = false; renderCatChips(); renderSearch(); renderSaved(); },
  mapcat(d) { S.mapCat = d.cat; renderMapView(); },
  day(d) { S.day = Number(d.day); renderPlan(); },
  'item-new': (d) => itemForm(d.cat),
  'stay-sort'(d) { LS.set('tp_staysort', d.k); renderSaved(); },
  'item-edit': (d) => itemForm(findItem(d.id).cat, findItem(d.id)),
  'item-del'(d) {
    const o = findItem(d.id); if (!confirm(`‘${o.name}’을(를) 삭제할까요?`)) return;
    del('items', o.id);
    S.stops.filter((s) => s.itemId === o.id).forEach((s) => put('stops', { ...s, itemId: null }));
    toast('삭제했어요');
  },
  'item-status'(d) { const o = findItem(d.id); const s = STATUS[(STATUS.indexOf(o.status || '후보') + 1) % STATUS.length]; put('items', { ...o, status: s, updatedAt: Date.now() }); toast(`‘${s}’(으)로 바꿨어요`); },
  'item-map'(d) { S.focusId = d.id; S.mapCat = 'all'; go('map'); },
  'item-plan'(d) {
    const o = findItem(d.id);
    openSheet(`📅 ‘${o.name}’ 일정에 추가`, `<p class="hint">며칠차에 넣을까요?</p><div class="daypick">${dayOpts().map(([n, l]) => `<button type="button" class="chip" data-pickday="${n}">${esc(l)}</button>`).join('')}</div>
      <div class="grid" style="margin-top:12px">${fld('time', '시간 (선택)', '', { type: 'time' })}</div>`, {
      onMount(f) {
        f.addEventListener('click', (e) => {
          const b = e.target.closest('[data-pickday]'); if (!b) return;
          const day = Number(b.dataset.pickday);
          put('stops', stopFromItem(o, day, f.elements.time.value)); closeSheet();
          toast(`${day ? day + '일차' : '일차 밖'}에 추가했어요`);
        });
      },
    });
  },
  'save-result'(d) {
    const r = S.results[Number(d.i)]; if (!r) return;
    const { dist, note, ...keep } = r;
    put('items', { ...keep, cat: S.cat, status: '후보', id: uid(), createdAt: Date.now() });
    toast(S.cat === 'stay' ? `‘${r.name}’ 저장했어요 · 방 크기는 ‘📐 방 크기 채우기’로 넣어요` : `‘${r.name}’ 저장했어요`);
  },
  'stop-new': () => stopForm(),
  'stop-edit': (d) => stopForm(findStop(d.id)),
  'stop-del'(d) { const s = findStop(d.id); if (confirm(`‘${s.title}’ 일정을 삭제할까요?`)) { del('stops', s.id); toast('삭제했어요'); } },
  'stop-focus'(d) { const s = findStop(d.id); maps.mapDay?.focus(s); $('#mapDay').scrollIntoView({ behavior: 'smooth', block: 'center' }); },
  'stop-move'(d) {
    const list = dayStops(S.day), i = list.findIndex((s) => s.id === d.id), j = i + Number(d.dir);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((s, k) => { if (s.order !== k + 1) { s.order = k + 1; put('stops', { ...s, order: k + 1 }); } });
    renderPlan();
  },
  'stop-sort'() {
    const list = dayStops(S.day).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    list.forEach((s, k) => { if (s.order !== k + 1) put('stops', { ...s, order: k + 1 }); });
    toast('시간순으로 정렬했어요');
  },
  'stop-from-items'() {
    if (!S.items.length) { toast('먼저 ‘검색·저장’ 탭에서 장소를 저장해 주세요'); return; }
    const list = sortItems(S.items.filter((i) => i.status !== '제외'));
    openSheet(`⭐ 저장한 장소 → ${S.day ? S.day + '일차' : '일차 밖'}`, `<div class="pick-list">${list.map((o) => `<label><input type="checkbox" name="pick" value="${esc(o.id)}"> <span>${CATS[o.cat]?.icon || ''} ${esc(o.name)} <small class="hint">${esc(o.status || '')}</small></span></label>`).join('')}</div>`, {
      submitLabel: '추가',
      onSubmit(_, f) {
        const ids = $$('input[name=pick]:checked', f).map((x) => x.value);
        if (!ids.length) { toast('장소를 골라 주세요'); return false; }
        ids.forEach((id) => put('stops', stopFromItem(findItem(id), S.day)));
        toast(`${ids.length}곳을 추가했어요`);
      },
    });
  },
  'exp-new': () => expForm(),
  'exp-edit'(d) { const e = S.expenses.find((x) => x.id === d.id); if (e) expForm(e); },
  'exp-del'(d) { if (!confirm('이 지출을 삭제할까요?')) return; del('expenses', d.id); closeSheet(); toast('삭제했어요'); },
  'rate-edit': () => rateForm(),
  async 'settle-copy'() {
    const txt = settleText(trip());
    try { await navigator.clipboard.writeText(txt); toast('정산 결과를 복사했어요. 카톡에 붙여넣어 보세요'); }
    catch { openSheet('📋 정산 결과', `<textarea rows="12" readonly>${esc(txt)}</textarea><p class="hint">길게 눌러 복사하세요.</p>`); }
  },
  'exp-from-items'() {
    const t = trip(), n = members(t).length;
    const list = S.items.filter((i) => (i.cat === 'flight' || i.cat === 'stay') && i.status !== '제외' && parsePrice(i.price, t) && !S.expenses.some((e) => e.itemId === i.id));
    if (!list.length) { toast('불러올 항공·숙소가 없어요 (가격이 적힌 항목만 불러와요)'); return; }
    const calc = (i) => { const p = parsePrice(i.price, t); return { ...p, amount: p.per ? p.amount * n : p.amount }; };
    openSheet('✈️🏨 항공·숙소 비용 불러오기', `<p class="hint">확정된 항목을 골라 주세요. ‘1인’ 가격은 ${n}명분으로 계산해요. 불러온 뒤 금액과 결제한 사람을 확인해 주세요.</p>
      <div class="pick-list">${sortItems(list).map((i) => { const p = calc(i); return `<label><input type="checkbox" name="pick" value="${esc(i.id)}" ${i.status === '확정' ? 'checked' : ''}> <span>${CATS[i.cat].icon} ${esc(i.name)} <small class="hint">${esc(i.status || '')} · ${won(toKrw({ amount: p.amount, cur: p.cur }, t))}</small></span></label>`; }).join('')}</div>`, {
      submitLabel: '추가',
      onSubmit(_, f) {
        const ids = $$('input[name=pick]:checked', f).map((x) => x.value);
        if (!ids.length) { toast('항목을 골라 주세요'); return false; }
        ids.forEach((id) => { const i = findItem(id), p = calc(i); put('expenses', { id: uid(), itemId: i.id, title: i.name, amount: p.amount, cur: p.cur, cat: 'stay', day: 0, payer: members(t)[0], split: '__all', memo: i.price, createdAt: Date.now() }); });
        toast(`${ids.length}건을 추가했어요. 결제한 사람을 확인해 주세요`);
      },
    });
  },
  'trip-new': () => tripForm(),
  'trip-edit': (d) => tripForm(S.trips.find((t) => t.id === d.id)),
  'trip-people': (d) => peopleSheet(d.id),
  async 'creator-add'() {
    const inp = $('#creatorInp'), e = normEmail(inp.value);
    if (!e) return toast('이메일 형식을 확인해 주세요');
    const list = [...new Set([...ACCESS.creators, e])];
    try { await store.saveAccess(list); ACCESS.creators = list; renderSettings(); toast('추가했어요'); } catch (er) { toast('저장 실패: ' + (er.code || er.message)); }
  },
  async 'creator-del'(d) {
    const list = ACCESS.creators.filter((x) => x !== d.email);
    try { await store.saveAccess(list); ACCESS.creators = list; renderSettings(); } catch (er) { toast('저장 실패: ' + (er.code || er.message)); }
  },
  'trip-pick'(d) { selectTrip(d.id); go('plan'); },
  async 'trip-del'(d) {
    const t = S.trips.find((x) => x.id === d.id);
    if (!confirm(`‘${t.title}’ 여행과 저장한 장소·일정을 모두 삭제할까요?\n친구 화면에서도 함께 삭제돼요.`)) return;
    await store.deleteTrip(t.id).catch((e) => toast('삭제 실패: ' + e.message));
    toast('여행을 삭제했어요');
  },
  'trip-export': (d) => exportTrip(d.id),
  'trip-import'() {
    openSheet('📥 백업 붙여넣기', `<textarea name="json" rows="10" placeholder="백업한 JSON 내용을 붙여넣으세요"></textarea>
      <div class="links"><label class="btn">파일 선택<input type="file" accept=".json,application/json" hidden id="impFile"></label></div>`, {
      submitLabel: '새 여행으로 복원',
      onMount(f) { $('#impFile').onchange = async (e) => { f.elements.json.value = await e.target.files[0].text(); }; },
      async onSubmit(d) {
        try { const j = JSON.parse(d.json); if (!j.trip) throw new Error('trip 없음'); await importTrip(j); toast('복원했어요'); go('plan'); }
        catch (e) { toast('형식이 올바르지 않아요: ' + e.message); return false; }
      },
    });
  },
  async sample() { await importTrip(makeSample()); toast('예시 여행을 불러왔어요'); go('plan'); },
  login: () => login(),
  logout: () => { if (confirm('로그아웃할까요? 이 기기에 저장된 여행 사본도 함께 지워져요.')) logout(); },
  'sync-off'() { LS.set('tp_settings', { ...LS.get('tp_settings', {}), syncOff: true }); location.reload(); },
  'new-space'() { $('#syncForm').elements.space.value = newCode(); },
  async 'copy-invite'() { const v = $('#inviteUrl').value; try { await navigator.clipboard.writeText(v); toast('초대 링크를 복사했어요'); } catch { $('#inviteUrl').select(); toast('길게 눌러 복사하세요'); } },
  async 'upload-local'() {
    const db = LS.get('tp_local_v1', { trips: {}, items: {}, stops: {} });
    const trips = Object.values(db.trips);
    if (!confirm(`이 기기에만 있던 여행 ${trips.length}개를 공유 공간으로 올릴까요?`)) return;
    for (const t of trips) await importTrip({ trip: t, items: Object.values(db.items[t.id] || {}), stops: Object.values(db.stops[t.id] || {}) });
    toast('올렸어요');
  },
};

function parseLooseObject(s) {
  s = s.trim(); if (!s) return null;
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('{ } 를 찾지 못했어요');
  s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch {}
  return JSON.parse(s.replace(/\/\/.*$/gm, '').replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}'));
}

document.addEventListener('click', (e) => {
  document.querySelectorAll('details.more[open]').forEach((d) => { if (!d.contains(e.target) || e.target.closest('.mi')) d.open = false; });
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const fn = ACT[b.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(b.dataset, b, e);
});
document.addEventListener('input', (e) => { if (e.target.form?.id === 'flightForm') flightLinks(); });
document.addEventListener('change', (e) => { if (e.target.form?.id === 'flightForm') flightLinks(); });
document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id === 'flightForm') { e.preventDefault(); flightLinks(); }
  if (f.id === 'placeForm') {
    e.preventDefault();
    const q = f.elements.q.value.trim(); if (!q) return;
    (S.lastQ ||= {})[S.cat] = q;
    S.searching = true; renderResults(); extLinks();
    S.searchMsg = '';
    try { const r = await searchCategory(q, S.cat); S.results = r.results; S.searchMsg = r.msg; } catch (err) { S.results = []; S.searchMsg = '검색 실패: ' + err.message; }
    S.searching = false; S.searched = true; renderResults();
  }
  if (f.id === 'syncForm') {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    let fb = LS.get('tp_settings', {}).firebase || null;
    if (d.firebase !== undefined) { try { fb = parseLooseObject(d.firebase); } catch (err) { toast('Firebase 설정 형식 오류: ' + err.message); return; } }
    if (fb && !fb.projectId) { toast('Firebase 설정에 projectId가 없어요'); return; }
    const space = d.space.trim();
    if ((fb || CFG.firebase) && !/^[A-Za-z0-9_-]{4,}$/.test(space)) { toast('공유 코드는 영문·숫자 4자 이상으로 해 주세요'); return; }
    if (FB && space !== settings.space && !confirm('공유 코드를 바꾸면 지금 여행 대신 그 코드의 공유 공간이 열려요. 바꿀까요?')) return;
    const mapsKey = d.mapsKey === undefined ? (LS.get('tp_settings', {}).mapsKey || '') : d.mapsKey.trim();
    const keyChanged = mapsKey !== (LS.get('tp_settings', {}).mapsKey || '');
    const fbChanged = JSON.stringify(fb || CFG.firebase || null) !== JSON.stringify(settings.firebase) || (FB && space !== settings.space);
    LS.set('tp_settings', { space, firebase: fb, mapsKey, syncOff: false });
    settings = loadSettings();
    if (keyChanged || fbChanged) { toast('설정이 바뀌어 새로고침해요'); setTimeout(() => location.reload(), 800); return; }
    $('#sync').className = 'sync';
    await connect(); toast(store.mode === 'cloud' ? '동기화 연결 완료!' : '저장했어요 (이 기기 전용)');
  }
});
document.addEventListener('input', (e) => { if (e.target.closest('#placeForm')) extLinks(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
addEventListener('resize', () => Object.values(maps).forEach((m) => m.resize()));

/* 초대 링크로 들어온 경우 (#join=코드) */
const join = location.hash.match(/join=([A-Za-z0-9_-]{4,})/);
if (join) {
  const s = LS.get('tp_settings', {});
  LS.set('tp_settings', { ...s, space: join[1] });
  settings = loadSettings();
  history.replaceState(null, '', location.pathname);
  if (!settings.firebase) setTimeout(() => toast('공유 코드를 받았어요. Firebase 설정을 입력하면 연결돼요'), 500);
  else setTimeout(() => toast('초대받은 여행에 연결했어요'), 1200);
}

renderAll();
connect();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
