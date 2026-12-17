import { makeSample } from './sample.js';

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
  stay: [['detail', '객실·조건', '트윈룸 · 3/2까지 무료취소'], ['checkin', '체크인', '15:00~22:00']],
  food: [['hours', '영업시간', '11:00~22:00 (월 휴무)'], ['detail', '메뉴·특징', '츠케멘, 예약 필수']],
  activity: [['hours', '운영시간', '10:00~20:00'], ['detail', '예약·티켓', '온라인 예매 · 1인 2,500엔']],
  cafe: [['hours', '영업시간', '08:00~18:00'], ['detail', '특징', '스페셜티 · 모닝세트']],
};
const FACT_LABEL = { route: '구간', outbound: '가는편', inbound: '오는편', detail: '정보', checkin: '체크인', hours: '영업' };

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
  const subs = new Set();
  const emit = () => { LS.set(KEY, db); subs.forEach((f) => f()); };
  addEventListener('storage', (e) => { if (e.key === KEY) { db = LS.get(KEY, db); subs.forEach((f) => f()); } });
  const sub = (fn) => { subs.add(fn); fn(); return () => subs.delete(fn); };
  return {
    mode: 'local',
    watchTrips: (cb) => sub(() => cb(Object.values(db.trips))),
    watchTrip: (id, cbI, cbS) => sub(() => { cbI(Object.values(db.items[id] || {})); cbS(Object.values(db.stops[id] || {})); }),
    async saveTrip(t) { db.trips[t.id] = t; emit(); },
    async deleteTrip(id) { delete db.trips[id]; delete db.items[id]; delete db.stops[id]; emit(); },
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
    if (e.code === 'permission-denied') { setSync('err', '접근 권한 없음'); showGate('denied'); }
    else setSync('err', '동기화 오류: ' + (e.code || e.message));
  };
  return {
    mode: 'cloud',
    watchTrips: (cb) => F.onSnapshot(col('trips'), (s) => cb(s.docs.map((d) => d.data())), onErr),
    watchTrip(id, cbI, cbS) {
      const a = F.onSnapshot(col('trips', id, 'items'), (s) => cbI(s.docs.map((d) => d.data())), onErr);
      const b = F.onSnapshot(col('trips', id, 'stops'), (s) => cbS(s.docs.map((d) => d.data())), onErr);
      return () => { a(); b(); };
    },
    saveTrip: (t) => F.setDoc(F.doc(col('trips'), t.id), clean(t)),
    async deleteTrip(id) {
      const b = F.writeBatch(fs);
      for (const k of ['items', 'stops']) (await F.getDocs(col('trips', id, k))).forEach((d) => b.delete(d.ref));
      b.delete(F.doc(col('trips'), id));
      await b.commit();
    },
    save: (kind, tid, o) => F.setDoc(F.doc(col('trips', tid, kind), o.id), clean(o)),
    remove: (kind, tid, id) => F.deleteDoc(F.doc(col('trips', tid, kind), id)),
  };
}

let store, unsubTrips, unsubTrip, syncMsg = '';
function setSync(cls, msg) { const el = $('#sync'); el.className = 'sync ' + cls; el.title = msg; syncMsg = msg; renderSettings(); }

async function connect() {
  unsubTrips?.(); unsubTrip?.(); unsubTrip = null;
  store = null;
  if (settings.firebase && settings.space) {
    try {
      const fb = await initFirebase(settings.firebase);
      const user = fb.auth.currentUser;
      if (!user) { setSync('err', '로그인 필요'); showGate('login'); return; }
      hideGate();
      store = cloudStore(fb, settings.space);
      setSync('cloud', `실시간 동기화 중 · ${user.email} · 공유 코드 ${settings.space}`);
    } catch (e) {
      console.error(e);
      toast('동기화 연결 실패 — 이 기기에만 저장돼요');
      store = null; setSync('err', '연결 실패: ' + (e.code || e.message) + ' → 이 기기에만 저장 중');
    }
  }
  if (!store) { store = localStore(); if (!$('#sync').classList.contains('err')) setSync('', '이 기기에만 저장 중 (동기화 꺼짐)'); }
  S.trips = []; S.ready = false;
  unsubTrips = store.watchTrips((trips) => {
    S.ready = true;
    S.trips = trips.sort((a, b) => (a.startDate || '9').localeCompare(b.startDate || '9') || (a.createdAt || 0) - (b.createdAt || 0));
    if (!S.trips.some((t) => t.id === S.tripId)) selectTrip(S.trips[0]?.id || null);
    else { renderHeader(); renderTrips(); renderPlan(); }
  });
}
const put = (kind, o) => store.save(kind, S.tripId, o).catch((e) => toast('저장 실패: ' + e.message));
const del = (kind, id) => store.remove(kind, S.tripId, id).catch((e) => toast('삭제 실패: ' + e.message));

/* ───────── 상태 ───────── */
const S = {
  trips: [], tripId: LS.get('tp_trip', null), items: [], stops: [], ready: false,
  tab: LS.get('tp_tab', 'archive'), cat: LS.get('tp_cat', 'flight'), day: 1, mapCat: 'all', results: [], focusId: null,
};
const trip = () => S.trips.find((t) => t.id === S.tripId) || null;

function defaultDay(t) {
  const today = ymd(new Date());
  return tripDays(t).find((d) => d.ymd === today)?.n || 1;
}
function selectTrip(id) {
  S.tripId = id; LS.set('tp_trip', id);
  unsubTrip?.(); unsubTrip = null;
  S.items = []; S.stops = []; S.results = [];
  S.day = defaultDay(trip());
  renderAll();
  if (id) unsubTrip = store.watchTrip(id, (it) => { S.items = it; renderData(); }, (st) => { S.stops = st; renderData(); });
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

/* ───────── 장소 검색 (Google Places 또는 Photon) ───────── */
function biasCenter() {
  const pts = S.items.filter(hasPos).filter((i) => i.cat !== 'flight');
  if (!pts.length) return null;
  return { lat: pts.reduce((a, p) => a + p.lat, 0) / pts.length, lng: pts.reduce((a, p) => a + p.lng, 0) / pts.length };
}
async function searchPlaces(q) {
  const t = trip();
  const bias = biasCenter();
  if ((await mapLib()) === 'google') {
    const { Place } = await google.maps.importLibrary('places');
    const req = { textQuery: q, fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount', 'googleMapsURI'], language: 'ko', maxResultCount: 10 };
    if (bias) req.locationBias = { center: bias, radius: 30000 };
    else if (t?.destination && !q.includes(t.destination)) req.textQuery = `${q} ${t.destination}`;
    const { places } = await Place.searchByText(req);
    return places.map((p) => ({ name: p.displayName, address: p.formattedAddress, lat: p.location.lat(), lng: p.location.lng(), rating: p.rating ?? null, reviews: p.userRatingCount ?? null, mapsUrl: p.googleMapsURI, placeId: p.id }));
  }
  const u = new URL('https://photon.komoot.io/api/');
  u.searchParams.set('q', bias || !t?.destination ? q : `${q} ${t.destination}`); u.searchParams.set('limit', '10');
  if (bias) { u.searchParams.set('lat', bias.lat); u.searchParams.set('lon', bias.lng); }
  const j = await (await fetch(u)).json();
  return (j.features || []).map((f) => {
    const p = f.properties, [lng, lat] = f.geometry.coordinates;
    return { name: p.name || p.street || q, address: [p.housenumber, p.street, p.district, p.city, p.country].filter(Boolean).join(', '), lat, lng, kind: p.osm_value,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` };
  });
}
const gmapsSearch = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
const itemMapUrl = (o) => safeUrl(o.mapsUrl) || (o.placeId ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.name || '')}&query_place_id=${o.placeId}` : hasPos(o) ? gmapsSearch(`${o.lat},${o.lng}`) : o.address ? gmapsSearch(o.address) : '');

function parseCoords(s) {
  const m = s.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || s.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || s.match(/^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}

/* ───────── 렌더링 ───────── */
function renderAll() { renderTabs(); renderHeader(); renderSearch(); renderData(); renderTrips(); renderSettings(); }
function renderData() { renderCatChips(); renderSaved(); renderMapView(); renderPlan(); renderTrips(); }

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
const noTrip = (where) => `<div class="empty">${S.ready ? '아직 여행이 없어요.' : '불러오는 중…'}<br>${S.ready ? `<button class="btn primary" data-act="trip-new">+ 새 여행 만들기</button> <button class="btn" data-act="sample">예시 여행 둘러보기</button>` : ''}</div>`;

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
  if (S.cat === 'flight') {
    box.innerHTML = `<h3>✈️ 항공권 검색</h3><p class="hint">실시간 가격은 항공권 사이트에서 비교하고, 고른 항공편을 아래에 저장하세요.</p>
      <form id="flightForm" class="grid">
        <label class="fld"><span>출발 (공항코드)</span><input name="from" value="${esc(f.from)}" placeholder="ICN" autocapitalize="characters"></label>
        <label class="fld"><span>도착 (공항코드)</span><input name="to" value="${esc(f.to)}" placeholder="NRT" autocapitalize="characters"></label>
        <label class="fld"><span>가는 날</span><input name="d1" type="date" value="${esc(t.startDate || '')}"></label>
        <label class="fld"><span>오는 날</span><input name="d2" type="date" value="${esc(t.endDate || '')}"></label>
        <label class="fld"><span>인원</span><input name="adults" type="number" min="1" max="9" value="${esc(f.adults)}"></label>
        <label class="fld" style="justify-content:flex-end"><button class="btn dark">검색 링크 만들기</button></label>
      </form><div id="flightLinks" class="links"></div>
      <div class="links"><button class="btn primary" data-act="item-new" data-cat="flight">+ 항공편 직접 저장</button></div>`;
    flightLinks();
    return;
  }
  const ph = { stay: '예) 오쓰카역 호텔, 신주쿠 숙소', food: '예) 이케부쿠로 라멘, 스시 오마카세', activity: '예) 팀랩, 시부야 스카이', cafe: '예) 오쓰카 카페, 스페셜티 커피' }[S.cat];
  box.innerHTML = `<h3>${c.icon} ${c.label} 검색</h3>
    <p class="hint">${settings.mapsKey ? 'Google 장소 검색' : '무료 장소 검색(OpenStreetMap)'} 결과를 눌러 바로 저장해요. ${t.destination ? `‘${esc(t.destination)}’ 주변 위주로 찾아요.` : ''}</p>
    <form id="placeForm" class="row"><input name="q" placeholder="${ph}" value="${esc(S.lastQ?.[S.cat] || '')}" enterkeyhint="search"><button class="btn dark">검색</button></form>
    <div id="extLinks" class="links"></div>
    <div id="results" class="results"></div>
    <div class="links"><button class="btn primary" data-act="item-new" data-cat="${S.cat}">+ 직접 입력해 저장</button></div>`;
  extLinks();
  renderResults();
}
function flightLinks() {
  const fm = $('#flightForm'); if (!fm) return;
  const d = Object.fromEntries(new FormData(fm));
  const from = d.from.trim().toUpperCase(), to = d.to.trim().toUpperCase(), n = Number(d.adults) || 1;
  LS.set('tp_flight', { from, to, adults: n });
  if (!from || !to || !d.d1) { $('#flightLinks').innerHTML = '<span class="hint">출발·도착 공항과 날짜를 입력하면 검색 링크가 만들어져요.</span>'; return; }
  const c8 = (s) => s.replaceAll('-', ''), c6 = (s) => c8(s).slice(2);
  const links = [
    ['Google 항공편', `https://www.google.com/travel/flights?hl=ko&q=${encodeURIComponent(`Flights from ${from} to ${to} on ${d.d1}${d.d2 ? ` through ${d.d2}` : ''} ${n} adults`)}`],
    ['스카이스캐너', `https://www.skyscanner.co.kr/transport/flights/${from.toLowerCase()}/${to.toLowerCase()}/${c6(d.d1)}/${d.d2 ? c6(d.d2) + '/' : ''}?adultsv2=${n}`],
    ['네이버 항공권', `https://flight.naver.com/flights/international/${from}-${to}-${c8(d.d1)}${d.d2 ? `/${to}-${from}-${c8(d.d2)}` : ''}?adult=${n}`],
    ['트립닷컴', `https://kr.trip.com/flights/showfarefirst?dcity=${from.toLowerCase()}&acity=${to.toLowerCase()}&ddate=${d.d1}${d.d2 ? `&rdate=${d.d2}&triptype=rt` : '&triptype=ow'}&quantity=${n}`],
  ];
  $('#flightLinks').innerHTML = links.map(([l, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${l} ↗</a>`).join('');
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
  if (S.searching) { el.innerHTML = '<p class="hint">검색 중…</p>'; return; }
  if (!S.results.length) { el.innerHTML = S.searched ? '<p class="hint">결과가 없어요. 지역명을 함께 넣어 보거나 구글 지도 링크로 찾아보세요.</p>' : ''; return; }
  el.innerHTML = S.results.map((r, i) => {
    const saved = S.items.some((it) => it.cat === S.cat && ((r.placeId && it.placeId === r.placeId) || it.name === r.name));
    return `<div class="res"><div><b>${esc(r.name)}</b><small>${r.rating ? `★ ${r.rating} (${r.reviews ?? 0}) · ` : ''}${esc(r.address)}</small></div>
      <button class="btn sm ${saved ? '' : 'primary'}" data-act="save-result" data-i="${i}" ${saved ? 'disabled' : ''}>${saved ? '저장됨' : '+ 저장'}</button></div>`;
  }).join('');
}
function factRows(o) {
  return ['route', 'outbound', 'inbound', 'checkin', 'hours', 'detail'].filter((k) => o[k]).map((k) => `<li><span>${FACT_LABEL[k]}</span>${esc(o[k])}</li>`).join('');
}
function itemCard(o, { compact = false } = {}) {
  const c = CATS[o.cat] || CATS.activity;
  const mapU = itemMapUrl(o), url = safeUrl(o.url);
  const inPlan = S.stops.filter((s) => s.itemId === o.id).map((s) => (s.day ? `${s.day}일차` : '미정'));
  return `<article class="card ${o.status === '제외' ? 'off' : ''}" style="--c:${c.color}" id="it-${esc(o.id)}">
    <div class="card-top"><div><h4>${c.icon} ${esc(o.name)}</h4>
      <div class="sub">${o.rating ? `★ ${esc(o.rating)}${o.reviews ? ` (${esc(o.reviews)})` : ''} · ` : ''}${esc(o.address || (hasPos(o) ? '' : '위치 미지정'))}</div></div>
      <button class="badge ${esc(o.status)}" data-act="item-status" data-id="${esc(o.id)}" title="눌러서 상태 변경">${esc(o.status || '후보')}</button></div>
    ${o.price ? `<div class="price">${esc(o.price)}</div>` : ''}
    ${compact ? '' : `<ul class="facts">${factRows(o)}</ul>${o.memo ? `<div class="memo">${esc(o.memo)}</div>` : ''}`}
    ${inPlan.length ? `<div class="sub" style="margin-top:6px">📅 일정: ${[...new Set(inPlan)].join(', ')}</div>` : ''}
    <div class="acts">
      ${hasPos(o) ? `<button class="btn sm" data-act="item-map" data-id="${esc(o.id)}">📍 지도</button>` : ''}
      <button class="btn sm" data-act="item-plan" data-id="${esc(o.id)}">📅 일정에 추가</button>
      ${mapU ? `<a class="btn sm" href="${esc(mapU)}" target="_blank" rel="noopener">구글맵 ↗</a>` : ''}
      ${url ? `<a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">링크 ↗</a>` : ''}
      ${compact ? '' : `<button class="btn sm" data-act="item-edit" data-id="${esc(o.id)}">수정</button>
      <button class="btn sm danger" data-act="item-del" data-id="${esc(o.id)}">삭제</button>`}
    </div></article>`;
}
const statusRank = (s) => ({ 확정: 0, 후보: 1, 제외: 2 }[s] ?? 1);
const sortItems = (a) => a.sort((x, y) => statusRank(x.status) - statusRank(y.status) || (x.createdAt || 0) - (y.createdAt || 0));
function renderSaved() {
  const t = trip();
  if (!t) { $('#savedHead').innerHTML = ''; $('#savedList').innerHTML = ''; return; }
  const c = CATS[S.cat];
  const list = sortItems(S.items.filter((i) => i.cat === S.cat));
  $('#savedHead').innerHTML = `<h2>저장한 ${c.label} <small>${list.length}곳 · 확정 ${list.filter((i) => i.status === '확정').length}</small></h2>`;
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
  if (S.day > n) S.day = 1;
  const unassigned = dayStops(0).length;
  $('#dayTabs').innerHTML = days.map((d) => `<button class="chip ${S.day === d.n ? 'on' : ''} ${d.ymd === today ? 'today' : ''}" data-act="day" data-day="${d.n}">${d.n}일차<small>${d.sub} · ${dayStops(d.n).length}</small></button>`).join('')
    + `<button class="chip ${S.day === 0 ? 'on' : ''}" data-act="day" data-day="0">미정<small>날짜 없음 · ${unassigned}</small></button>`;
  const cur = days.find((d) => d.n === S.day);
  const list = dayStops(S.day), pts = list.filter(hasPos);
  $('#dayHead').innerHTML = `<h2>${S.day ? `${S.day}일차<small>${cur.sub}</small>` : '날짜 미정<small>일차를 정하지 않은 일정</small>'}</h2><span class="hint">${list.length}곳${pts.length > 1 ? ` · 직선 약 ${pts.slice(1).reduce((a, p, i) => a + km(pts[i], p), 0).toFixed(1)}km` : ''}</span>`;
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
        ${s.address ? `<div class="sub">📍 ${esc(s.address)}</div>` : ''}</div>
        <div class="row" style="flex-wrap:nowrap"><button class="icon-btn" data-act="stop-move" data-id="${esc(s.id)}" data-dir="-1" aria-label="위로" ${i ? '' : 'disabled'}>▲</button><button class="icon-btn" data-act="stop-move" data-id="${esc(s.id)}" data-dir="1" aria-label="아래로" ${next ? '' : 'disabled'}>▼</button></div></div>
        ${s.memo ? `<div class="memo">${esc(s.memo)}</div>` : ''}
        <div class="acts">${hasPos(s) ? `<button class="btn sm" data-act="stop-focus" data-id="${esc(s.id)}">📍 지도</button>` : ''}
          ${mapU ? `<a class="btn sm" href="${esc(mapU)}" target="_blank" rel="noopener">구글맵 ↗</a>` : ''}
          <button class="btn sm" data-act="stop-edit" data-id="${esc(s.id)}">수정</button><button class="btn sm danger" data-act="stop-del" data-id="${esc(s.id)}">삭제</button></div>
      </article>${leg}</li>`;
  }).join('') : `<div class="empty">${S.day ? `${S.day}일차` : '미정'} 일정이 비어 있어요.<br>‘+ 일정 추가’ 또는 ‘저장한 장소에서’를 눌러 채워 보세요.</div>`;
  if (S.tab !== 'plan') return;
  const m = await getMap('mapDay'); if (!m) return;
  m.set(pts.map((p, i) => ({ lat: p.lat, lng: p.lng, label: i + 1, color: (STOP_CATS[p.cat] || STOP_CATS.memo).color, title: p.title, id: p.id })), { path: true });
}

/* 여행 탭 */
function renderTrips() {
  const box = $('#tripList');
  if (!S.ready) { box.innerHTML = '<div class="empty">불러오는 중…</div>'; return; }
  box.innerHTML = S.trips.length ? S.trips.map((t) => {
    const days = tripDays(t);
    const counts = t.id === S.tripId ? `저장 ${S.items.length} · 일정 ${S.stops.length}` : '';
    const bar = t.id === S.tripId && days.length <= 30 ? `<div class="daysbar">${days.map((d) => `<i class="${dayStops(d.n).length ? 'has' : ''}" title="${d.n}일차"></i>`).join('')}</div>` : '';
    return `<article class="card trip-card ${t.id === S.tripId ? 'on' : ''}" style="--c:var(--brand-2)">
      <h4>${esc(t.title)}</h4><div class="sub">${esc(t.subtitle || '')}${t.destination ? ` · ${esc(t.destination)}` : ''}</div>
      <div class="sub">📅 ${rangeText(t)}${counts ? ` · ${counts}` : ''}</div>${bar}
      <div class="acts">${t.id === S.tripId ? '<span class="badge 확정">보는 중</span>' : `<button class="btn sm dark" data-act="trip-pick" data-id="${esc(t.id)}">이 여행 보기</button>`}
        <button class="btn sm" data-act="trip-edit" data-id="${esc(t.id)}">수정</button>
        <button class="btn sm" data-act="trip-export" data-id="${esc(t.id)}">백업</button>
        <button class="btn sm danger" data-act="trip-del" data-id="${esc(t.id)}">삭제</button></div></article>`;
  }).join('') : noTrip();
}
function renderSettings() {
  const el = $('#settingsBox'); if (!el) return;
  const cloud = store?.mode === 'cloud';
  const invite = settings.space ? `${location.origin}${location.pathname}#join=${settings.space}` : '';
  const localHas = Object.keys(LS.get('tp_local_v1', { trips: {} }).trips || {}).length;
  el.innerHTML = `<details class="panel" style="margin-top:18px" ${settings.firebase ? '' : 'open'}><summary>🔗 친구와 함께 쓰기 (실시간 동기화)</summary>
    <div class="status-line">${esc(syncMsg || '…')}</div>
    ${cloud ? `<div class="row" style="margin-bottom:8px"><span class="hint" style="flex:1;margin:0">로그인: <b>${esc(FB?.auth.currentUser?.email || '')}</b></span><button class="btn sm" data-act="logout">로그아웃</button></div>
      <p class="hint">친구에게 아래 초대 링크를 보내세요. 링크가 다른 사람에게 퍼져도, 보안 규칙에 등록한 Google 계정만 열 수 있어요.</p>
      <div class="row"><input readonly value="${esc(invite)}" id="inviteUrl"><button class="btn dark" data-act="copy-invite">복사</button></div>
      ${localHas ? '<div class="links"><button class="btn" data-act="upload-local">이 기기에만 있던 여행을 공유 공간으로 올리기</button></div>' : ''}` : ''}
    <form id="syncForm" class="grid" style="margin-top:10px">
      <label class="fld full"><span>공유 코드 (친구와 같은 코드를 쓰면 같은 데이터를 봐요)</span>
        <div class="row"><input name="space" value="${esc(settings.space)}" placeholder="영문·숫자 4자 이상" autocapitalize="off" autocomplete="off"><button type="button" class="btn" data-act="new-space">새 코드</button></div></label>
      <label class="fld full"><span>Firebase 설정 (firebaseConfig를 그대로 붙여넣기)</span>
        <textarea name="firebase" rows="4" placeholder='{ apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }'>${settings.firebase ? esc(JSON.stringify(settings.firebase, null, 1)) : ''}</textarea></label>
      <label class="fld full"><span>Google Maps API 키 (선택 · 구글 지도/장소검색)</span><input name="mapsKey" value="${esc(settings.mapsKey)}" placeholder="AIza..." autocomplete="off"></label>
      <div class="fld full"><button class="btn primary">저장하고 연결</button></div>
    </form>
    <p class="hint">설정 방법은 함께 드린 <b>설정가이드.md</b>에 있어요. Firebase 없이도 이 기기에서는 모두 동작해요.</p>${settings.syncOff ? '<p class="hint">⚠️ 동기화를 꺼 둔 상태예요. 저장하고 연결을 누르면 다시 켜져요.</p>' : ''}</details>
    <details class="panel"><summary>📦 데이터 가져오기</summary>
      <p class="hint">‘백업’으로 저장해 둔 여행을 붙여넣어 복원하거나, 사용법을 익힐 수 있는 예시 여행(개인정보 없음)을 불러올 수 있어요.</p>
      <div class="links"><button class="btn" data-act="sample">예시 여행 불러오기</button><button class="btn" data-act="trip-import">백업 붙여넣기</button></div></details>`;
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

function itemForm(cat, item = {}) {
  const c = CATS[cat];
  openSheet(`${c.icon} ${c.label} ${item.id ? '수정' : '저장'}`, `<div class="grid">
    ${fld('name', '이름', item.name, { req: true, full: true, ph: cat === 'flight' ? '왕복 직항' : '' })}
    ${fld('status', '상태', item.status || '후보', { opts: STATUS })}
    ${fld('price', '가격', item.price, { ph: '350,000원' })}
    ${EXTRA[cat].map(([k, l, ph]) => fld(k, l, item[k], { ph, full: true })).join('')}
    ${fld('url', '예약·참고 링크', item.url, { type: 'url', ph: 'https://', full: true })}
    ${fld('memo', '메모', item.memo, { type: 'textarea', full: true, ph: '비교 내용, 예약 번호, 주의사항' })}
    ${locField(item)}</div>`, {
    onSubmit: (d) => {
      if (!d.name.trim()) { toast('이름을 입력해 주세요'); return false; }
      const o = { ...item, ...d, ...posFields(d), name: d.name.trim(), cat, id: item.id || uid(), createdAt: item.createdAt || Date.now(), updatedAt: Date.now() };
      put('items', o); toast(item.id ? '수정했어요' : '저장했어요');
      if (item.id) syncStopsFromItem(o);
    }, onMount: bindLoc,
  });
}
function syncStopsFromItem(o) {
  for (const s of S.stops.filter((s) => s.itemId === o.id)) {
    if (hasPos(o) && (s.lat !== o.lat || s.lng !== o.lng)) put('stops', { ...s, lat: o.lat, lng: o.lng, address: o.address || '', mapsUrl: o.mapsUrl || '', placeId: o.placeId || '' });
  }
}
function dayOpts() { return [...tripDays(trip()).map((d) => [d.n, `${d.n}일차 · ${d.sub}`]), [0, '미정']]; }
function nextOrder(day) { const n = tripDays(trip()).length; return Math.max(0, ...S.stops.filter((s) => dayOf(s, n) === day).map((s) => s.order || 0)) + 1; }
function stopForm(stop = {}) {
  openSheet(stop.id ? '✏️ 일정 수정' : '📍 일정 추가', `<div class="grid">
    ${fld('title', '제목', stop.title, { req: true, full: true, ph: '예) 팀랩 플래닛, 츠케멘 점심' })}
    ${fld('day', '일차', stop.id ? dayOf(stop, tripDays(trip()).length) : S.day, { opts: dayOpts() })}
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
      toast(stop.id ? '수정했어요' : `${day ? day + '일차' : '미정'}에 추가했어요`);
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
    ${fld('people', '인원', t.people || 2, { type: 'number' })}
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
        $('#dayPreview').innerHTML = `📅 ${esc(rangeText(d))} → 일정 탭에 <b>${days.length}개 일차</b>가 만들어져요<br><small>${days.slice(0, 7).map((x) => `${x.n}일차 ${x.sub}`).join(' · ')}${days.length > 7 ? ' …' : ''}</small>${lost ? `<br>⚠️ 줄어든 기간의 일정 ${lost}개는 ‘미정’으로 옮겨져요` : ''}`;
      };
      f.addEventListener('input', upd); upd();
    },
    onSubmit: async (d) => {
      if (!d.title.trim() || !d.startDate) { toast('이름과 날짜를 입력해 주세요'); return false; }
      if (d.endDate < d.startDate) { toast('도착일을 확인해 주세요'); return false; }
      const o = { ...t, ...d, title: d.title.trim(), people: Number(d.people) || 2, id: t.id || uid(), createdAt: t.createdAt || Date.now(), updatedAt: Date.now() };
      await store.saveTrip(o).catch((e) => toast('저장 실패: ' + e.message));
      if (!t.id) { selectTrip(o.id); go('plan'); toast(`${tripDays(o).length}일 일정이 만들어졌어요`); } else toast('수정했어요');
    },
  });
}

/* ───────── 가져오기/백업 ───────── */
async function importTrip(data, { titleSuffix = '' } = {}) {
  const tid = uid();
  const t = { ...data.trip, id: tid, title: (data.trip.title || '가져온 여행') + titleSuffix, createdAt: Date.now() };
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
  selectTrip(tid);
  return t;
}
function exportTrip(id) {
  const t = S.trips.find((x) => x.id === id);
  const run = (items, stops) => {
    const json = JSON.stringify({ app: 'travel-planner', v: 1, trip: t, items, stops }, null, 1);
    openSheet('📦 여행 백업', `<p class="hint">아래 내용을 복사해 메모장 등에 보관하세요. ‘백업 붙여넣기’로 언제든 복원할 수 있어요.</p>
      <textarea rows="10" readonly id="expText">${esc(json)}</textarea>
      <div class="links"><button type="button" class="btn primary" id="expCopy">전체 복사</button><a class="btn" id="expDl" download="${esc(t.title)}_백업.json">파일로 저장</a></div>`, {
      onMount() {
        $('#expDl').href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        $('#expCopy').onclick = async () => { try { await navigator.clipboard.writeText(json); toast('복사했어요'); } catch { $('#expText').select(); toast('길게 눌러 복사하세요'); } };
      },
    });
  };
  if (id === S.tripId) return run(S.items, S.stops);
  const unsub = store.watchTrip(id, (it) => { run._i = it; }, (st) => { run._s = st; });
  setTimeout(() => { unsub(); run(run._i || [], run._s || []); }, 700);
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
          toast(`${day ? day + '일차' : '미정'}에 추가했어요`);
        });
      },
    });
  },
  'save-result'(d) {
    const r = S.results[Number(d.i)]; if (!r) return;
    put('items', { ...r, cat: S.cat, status: '후보', id: uid(), createdAt: Date.now() });
    toast(`‘${r.name}’ 저장했어요`);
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
    openSheet(`⭐ 저장한 장소 → ${S.day ? S.day + '일차' : '미정'}`, `<div class="pick-list">${list.map((o) => `<label><input type="checkbox" name="pick" value="${esc(o.id)}"> <span>${CATS[o.cat]?.icon || ''} ${esc(o.name)} <small class="hint">${esc(o.status || '')}</small></span></label>`).join('')}</div>`, {
      submitLabel: '추가',
      onSubmit(_, f) {
        const ids = $$('input[name=pick]:checked', f).map((x) => x.value);
        if (!ids.length) { toast('장소를 골라 주세요'); return false; }
        ids.forEach((id) => put('stops', stopFromItem(findItem(id), S.day)));
        toast(`${ids.length}곳을 추가했어요`);
      },
    });
  },
  'trip-new': () => tripForm(),
  'trip-edit': (d) => tripForm(S.trips.find((t) => t.id === d.id)),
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
  'new-space'() { const f = $('#syncForm'); f.elements.space.value = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10); },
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
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const fn = ACT[b.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(b.dataset, b, e);
});
document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id === 'flightForm') { e.preventDefault(); flightLinks(); }
  if (f.id === 'placeForm') {
    e.preventDefault();
    const q = f.elements.q.value.trim(); if (!q) return;
    (S.lastQ ||= {})[S.cat] = q;
    S.searching = true; renderResults(); extLinks();
    try { S.results = await searchPlaces(q); } catch (err) { S.results = []; toast('검색 실패: ' + err.message); }
    S.searching = false; S.searched = true; renderResults();
  }
  if (f.id === 'syncForm') {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    let fb = null;
    try { fb = parseLooseObject(d.firebase); } catch (err) { toast('Firebase 설정 형식 오류: ' + err.message); return; }
    if (fb && !fb.projectId) { toast('Firebase 설정에 projectId가 없어요'); return; }
    const space = d.space.trim();
    if (fb && !/^[A-Za-z0-9_-]{4,}$/.test(space)) { toast('공유 코드는 영문·숫자 4자 이상으로 해 주세요'); return; }
    const keyChanged = d.mapsKey.trim() !== settings.mapsKey;
    const fbChanged = JSON.stringify(fb) !== JSON.stringify(settings.firebase) || (FB && space !== settings.space);
    LS.set('tp_settings', { space, firebase: fb, mapsKey: d.mapsKey.trim(), syncOff: false });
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
