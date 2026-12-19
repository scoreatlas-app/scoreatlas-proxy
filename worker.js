// ScoreAtlas proxy (Cloudflare Worker)
// Secret: API_KEY (jouw API-Football key). Optioneel variabele: ALLOW = "https://scoreatlas.org"
const UP = "https://v3.football.api-sports.io";
// Relais met eigen vast IP (VPS, Hetzner): API-Football beperkt per IP, en Cloudflare-IP's worden gedeeld met andere sites.
// Secrets RELAY (bv. https://relay.scoreatlas.org) + RELAY_TOKEN. Valt het relais uit, dan direct naar API-Football.
let RLYBAD = 0;
async function upF(env, path) {
  const h = { "x-apisports-key": env.API_KEY };
  if (env.RELAY && env.RELAY_TOKEN && Date.now() > RLYBAD) {
    try { const r = await fetch(String(env.RELAY).replace(/\/+$/, "") + path, { headers: { ...h, "x-relay-token": env.RELAY_TOKEN } }); if (r.status < 500 && r.status !== 403 && r.status !== 401) return r; } catch (e) {}
    RLYBAD = Date.now() + 60000; // 1 minuut niet meer via relais proberen
  }
  return fetch(UP + path, { headers: h });
}
const UPF = new Map(); // lopende upstream-verzoeken (per isolate), zodat gelijktijdige identieke verzoeken er één delen
// Hoe lang een antwoord als "vers" geldt (seconden). Langer = minder API-verbruik en sneller.
const dayOff = p => { const m = p.match(/[?&]date=(\d{4}-\d{2}-\d{2})/); if (!m) return null; return Math.round((Date.parse(m[1] + "T00:00:00Z") - Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z")) / 864e5); };
const oldSeason = p => { const m = p.match(/[?&]season=(\d{4})/); return m ? new Date().getUTCFullYear() - +m[1] : -1; };
const ttl = p => {
  // Afgelopen seizoenen veranderen niet meer: 30 dagen (2+ jaar oud) of 1 uur (vorig jaar) bewaren = minder API-verbruik
  if (/^\/(fixtures|standings|players\/top)/.test(p) && !/live=|[?&](last|next|date)=/.test(p)) { const a = oldSeason(p); if (a >= 2) return 2592000; if (a === 1) return 3600; }
  if (p.startsWith("/fixtures")) {
    if (p.includes("live=")) return 15;
    if (p.includes("status=FT") || p.includes("ids=")) return 3600;
    const d = dayOff(p);
    if (d !== null) return d < -1 ? 21600 : d > 1 ? 900 : 60; // gisteren/vandaag/morgen = live, oud = 6 u, verre toekomst = 15 min
    if (/[?&](last|next)=/.test(p)) return 600;
    return 60;
  }
  if (p.startsWith("/standings")) return 600;
  if (p.startsWith("/coachs")) return 86400;
  if (p.startsWith("/players/squads")) return 21600;
  if (p.startsWith("/players/profiles")) return 86400;
  if (p.startsWith("/players")) return 10800;
  if (p.startsWith("/injuries")) return 3600;
  if (p.startsWith("/odds")) return 1800; // oranlar (vooraf): 30 min
  if (/^\/(teams|leagues|venues|countries|trophies|transfers|sidelined)/.test(p)) return 86400;
  return 180;
};


// ---- Maç özetleri: resmi YouTube-kanalen (alleen insluiten via YouTube-speler, niets kopiëren) ----
const BTR = "UCPe9vNjHF1kEExT5kHwc7aw", ESPNNL = "UCXnPiEv1DoUCDAqDUXT9shQ", GOLAZO = ["UCET00YnetHT7tOpu12v8jxg", "UCf8YPuOWXlpTS7RibaJlP4g", "UC4i_9WvfPRTuRWEaWyfKuFw"];
const HLC = { 203: [BTR, "UC0YatYmg5JRYzXJPxIdRd8g"], 204: [BTR], 205: ["UCzzylIZKbeIDhohxAaQFy1Q"], 206: ["UCRiplhSB19YwGQ2unSHQJig", "UCJElRTCNEmLemgirqvsW63Q"], 39: [BTR, "UC_VsQmcsFWUhGn3DTwiO8bg", "UCNAf1k0yIjyGu3k9BwAg3lg", "UCqZQlzSHbVJrwrn5XvzrzcA", "@premierleague"], 140: ["UCTv-XvfzLX3i4IGWAm4sbmA"], 143: ["UCQBxzdEPXjy05MtpfbdtMxQ"], 78: ["UC6UL29enLNe4mqwTfAyeNuw"], 81: ["UC7am34-1rGU_ky1vWYnoOJQ"], 135: ["UCBJeMCIeLQos7wacox4hmLQ"], 61: ["UCQsH5XtIc9hONE1BQjucM0g"], 88: [ESPNNL], 89: [ESPNNL], 90: [ESPNNL], 2: GOLAZO, 3: GOLAZO, 848: GOLAZO };
const HLT = { 611: "UCgqlho3-8a6FmDqQm7Q6gJw", 549: "@Besiktas", 645: "@Galatasaray", 998: "@Trabzonspor" };
const HLBAD = /\b(classic|classics|throwback|retro|on this day|archive|years ago|best of|every goal|all time|compilation|reaction|press conference|preview|efootball|pes|fifa|fc 2[0-9]|gameplay|simulation)\b/;
const HLW = /\b(ozet|ozeti|highlights?|resumen|zusammenfassung|samenvatting|sintesi|resume|resumo|goller|all goals|extended)\b/;
const HLG = new Set("fc cf sk fk as ac sc afc cd ud rc sv vfb vfl tsg fsv club de city united real sporting spor calcio town athletic".split(" "));
const HLA = { "man utd": ["manchester united", "man united", "man utd"], "man united": ["manchester united", "man utd"], "man city": ["manchester city", "man city"], "sheffield utd": ["sheffield united"], "newcastle": ["newcastle united", "newcastle"], "manchester united": ["man utd", "man united"], "manchester city": ["man city"], "wolverhampton wanderers": ["wolves"], "wolves": ["wolves"], "nottingham forest": ["forest"], "nott m forest": ["forest"], "tottenham": ["spurs"], "paris saint germain": ["psg"], "bayern munchen": ["bayern"], "bayern munich": ["bayern"], "borussia monchengladbach": ["gladbach"], "borussia dortmund": ["dortmund", "bvb"], "inter": ["inter"], "ac milan": ["milan"], "as roma": ["roma"], "real madrid": ["real madrid"], "real sociedad": ["real sociedad"], "real betis": ["betis"] };
const hlN = s => String(s || "").toLowerCase().replace(/ı/g, "i").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const hlTeam = (name, t) => { const n = hlN(name), tt = " " + t + " "; if ((HLA[n] || []).some(a => tt.includes(" " + a + " "))) return true; let k = n.split(" ").filter(w => w.length >= 3 && !HLG.has(w)); if (!k.length) k = [n]; k = [...k, ...k.map(w => w.replace(/(spor|sport)$/, "")).filter(w => w.length >= 5)]; const t2 = t.replace(/ /g, ""); return k.some(w => tt.includes(" " + w + " ") || (w.length >= 6 && t2.includes(w))); };
const hlYr = (title, ts) => { if (!ts) return true; const d = new Date(ts), y = d.getUTCFullYear(), mo = d.getUTCMonth(), ss = mo >= 5 ? y : y - 1; let ok = true; const t = String(title).replace(/(20\d\d)\s*[\/-]\s*(\d{2,4})/g, (_, a) => { if (+a !== ss) ok = false; return " "; }); (t.match(/20\d\d/g) || []).forEach(x => { if (+x !== y && !(mo === 11 && +x === y + 1) && !(mo === 0 && +x === y - 1)) ok = false; }); return ok; };
async function hlGet(url, ttlS) {
  const c = caches.default, key = new Request("https://hlcache.scoreatlas/" + encodeURIComponent(url));
  const hit = await c.match(key); if (hit) return hit.text();
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ScoreAtlas)", "Accept-Language": "en", "Cookie": "SOCS=CAI; CONSENT=YES+1" }, redirect: "follow" });
  const t = r.ok ? await r.text() : "";
  await c.put(key, new Response(t, { headers: { "Cache-Control": "public, max-age=" + (t ? ttlS : 300) } }));
  return t;
}
async function hlChan(h) {
  if (/^UC[\w-]{22}$/.test(h)) return h;
  const t = await hlGet("https://www.youtube.com/" + h, 2592000);
  const m = t.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) || t.match(/"externalId":"(UC[\w-]{22})"/) || t.match(/"channelId":"(UC[\w-]{22})"/);
  return m ? m[1] : "";
}
// Reserve als de YouTube-RSS niets teruggeeft (komt geregeld voor): video's van de kanaalpagina zelf lezen
let YRSS_BAD = 0;
function hlAgo(t) { const m = String(t).match(/(\d+)\s*(mo|s|m|h|d|w|y|sec|min|second|minute|hour|day|week|month|year)/i); if (!m) return ""; const u = { s: "second", sec: "second", m: "minute", min: "minute", h: "hour", d: "day", w: "week", mo: "month", y: "year" }[m[2].toLowerCase()] || m[2].toLowerCase(); return m[1] + " " + u; }
function hlNum(t) { const m = String(t || "").replace(/,/g, "").match(/([\d.]+)\s*([KMB])?/i); if (!m) return 0; return Math.round(+m[1] * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] || 1)); }
async function hlChanVids(id) { return hlParseVids(await hlGet("https://www.youtube.com/channel/" + id + "/videos?hl=en&gl=US", 900)); }
function hlParseVids(x, dbg) {
  const i = x.indexOf("ytInitialData = "); if (i < 0) return { c: "", v: [], e: "noinit" };
  const j = x.indexOf(";</script>", i); let d; try { d = JSON.parse(x.slice(i + 16, j)); } catch (e) { return { c: "", v: [], e: "json " + String(e.message).slice(0, 80) }; }
  const c = ((d.metadata || {}).channelMetadataRenderer || {}).title || "", out = [], seen = new Set(), now = Date.now();
  const walk = o => { if (!o || typeof o !== "object") return;
    if (o.videoRenderer && o.videoRenderer.videoId) { const v = o.videoRenderer; if (!seen.has(v.videoId)) { seen.add(v.videoId); const a = hlAge((v.publishedTimeText || {}).simpleText); out.push({ v: v.videoId, t: ((v.title || {}).runs || []).map(r => r.text).join("") || (v.title || {}).simpleText || "", p: a >= 0 ? now - a : 0, w: hlNum((v.viewCountText || {}).simpleText), s: 0 }); } return; }
    if (o.lockupViewModel && o.lockupViewModel.contentId) { const L = o.lockupViewModel, js = JSON.stringify(L); if (!seen.has(L.contentId)) { seen.add(L.contentId); const t = (((L.metadata || {}).lockupMetadataViewModel || {}).title || {}).content || ""; const CT = [...js.matchAll(/"(?:content|text)":"([^"]{1,60})"/g)].map(m => m[1]), ai = CT.findIndex(x => /\d+\s*(?:s|m|h|d|w|mo|y|sec|min|second|minute|hour|day|week|month|year)s?\.?\s+ago/i.test(x)), ag = ai >= 0 ? hlAgo(CT[ai]) : "", vw = (ai > 0 && /^[\d.,]+\s*[KMB]?(\s*views?)?$/i.test(CT[ai - 1].trim()) ? CT[ai - 1] : CT.find(x => /^[\d.,]+\s*[KMB]?\s*views?$/i.test(x.trim()))); const a = hlAge(ag); out.push({ v: L.contentId, t, p: a >= 0 ? now - a : 0, w: hlNum(vw), s: 0 }); } return; }
    for (const k in o) walk(o[k]); };
  walk(d); return { c, v: out.filter(e => e.p).slice(0, 15), raw: dbg ? out.slice(0, 3) : undefined, n: out.length };
}
async function hlFeed(h) {
  const id = await hlChan(h); if (!id) return { h, id: "", v: [] };
  if (Date.now() < YRSS_BAD) { const r = await hlChanVids(id); return { h, id, c: r.c || h, v: r.v }; }
  const x = await hlGet("https://www.youtube.com/feeds/videos.xml?channel_id=" + id, 900);
  if (!/<entry>/.test(x)) { YRSS_BAD = Date.now() + 30 * 60e3; const r = await hlChanVids(id); return { h, id, c: r.c || h, v: r.v }; }
  const an = (x.match(/<author>\s*<name>([^<]*)<\/name>/) || [])[1] || h;
  const v = [...x.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(e => ({ v: (e[1].match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1], t: (e[1].match(/<title>([^<]*)<\/title>/) || [])[1] || "", p: Date.parse((e[1].match(/<published>([^<]*)<\/published>/) || [])[1] || "") || 0, w: +((e[1].match(/<media:statistics views="(\d+)"/) || [])[1] || 0), s: /youtube\.com\/shorts\//.test(e[1]) ? 1 : 0 })).filter(e => e.v).map(e => ({ ...e, t: e.t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">") }));
  return { h, id, c: an.replace(/&amp;/g, "&"), v };
}

const hlAge = t => { const m = String(t || "").match(/(\d+)\s*(second|minute|hour|day|week|month|year)/); if (!m) return -1; return +m[1] * { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000 }[m[2]] * 1000; };
function hlWalk(o, out) { if (!o || typeof o !== "object") return; if (o.videoRenderer && o.videoRenderer.videoId) { const v = o.videoRenderer, ow = ((v.ownerText || v.longBylineText || {}).runs || [])[0] || {}; out.push({ v: v.videoId, t: ((v.title || {}).runs || []).map(r => r.text).join("") || (v.title || {}).simpleText || "", c: ow.text || "", cid: (((ow.navigationEndpoint || {}).browseEndpoint) || {}).browseId || "", age: hlAge((v.publishedTimeText || {}).simpleText), vf: /VERIFIED/.test(JSON.stringify(v.ownerBadges || [])) }); return; } for (const k in o) hlWalk(o[k], out); }
async function hlSearch(qs) {
  const x = await hlGet("https://www.youtube.com/results?hl=en&gl=US&search_query=" + encodeURIComponent(qs), 1800);
  const i = x.indexOf("ytInitialData = "); if (i < 0) return [];
  const j = x.indexOf(";</script>", i); let d; try { d = JSON.parse(x.slice(i + 16, j)); } catch (e) { return []; }
  const out = []; hlWalk(d, out); return out;
}
async function hlFind2(q) {
  const hs = [...(HLC[q.lid] || []), HLT[q.hid], HLT[q.aid]].filter(Boolean), ok = new Map();
  await Promise.all(hs.map(async h => { try { const id = await hlChan(h); if (id) ok.set(id, h); } catch (e) {} })); // parallel = veel sneller
  const out = [], tr = [203, 204, 205, 206].includes(q.lid), old = q.ts && Date.now() - q.ts > 30 * 864e5, mAge = q.ts && !old ? Date.now() - q.ts : 0;
  const LW = { NL: "samenvatting", BE: "samenvatting", DE: "zusammenfassung", AT: "zusammenfassung", CH: "zusammenfassung", ES: "resumen", IT: "sintesi", FR: "résumé", PT: "resumo", TR: "özet" }[q.cc || ""];
  const qs = [q.h + " " + q.a + (tr ? " özet" : " highlights") + (old ? " " + new Date(q.ts).getUTCFullYear() : "")]; if (tr) qs.push(q.h + " " + q.a + " highlights"); else if (LW && LW !== "özet") qs.push(q.h + " " + q.a + " " + LW);
  const RS = await Promise.all(qs.map(s0 => hlSearch(s0).catch(() => []))); // zoekopdrachten tegelijk
  for (const L of RS) {
    for (const e of L) {
      const t = hlN(e.t), cn = hlN(e.c); if (!HLW.test(t) || !hlYr(e.t, q.ts)) continue;
      if (mAge && e.age >= 0 && (e.age > mAge + 86400e3 || e.age < mAge - 5 * 86400e3)) continue;
      if (ok.has(e.cid)) { if (hlTeam(q.h, t) && hlTeam(q.a, t)) out.push({ v: e.v, t: e.t, c: e.c, cid: e.cid }); continue; }
      // Officieel clubkanaal (geverifieerd ✓ en de naam hoort bij een van beide clubs): de andere club moet in de titel staan
      if (!e.vf || /\b(fan|fans|taraftar|news|haber|tv|radio|live|canli)\b/.test(cn)) continue;
      const hC = hlTeam(q.h, cn), aC = hlTeam(q.a, cn);
      if ((hC && !aC && hlTeam(q.a, t)) || (aC && !hC && hlTeam(q.h, t))) out.push({ v: e.v, t: e.t, c: e.c, cid: e.cid, club: 1 });
    }
  }
  return out;
}
async function hlFind(q) {
  const out = [], hs = [...(HLC[q.lid] || []), HLT[q.hid], HLT[q.aid]].filter(Boolean);
  const FS = await Promise.all(hs.map(h => hlFeed(h).catch(() => null))); // alle kanalen tegelijk
  for (const f of FS) {
    if (!f) continue;
    for (const e of f.v) {
      if (q.ts && (e.p < q.ts - 3600e3 || e.p > q.ts + 4 * 86400e3)) continue;
      const t = hlN(e.t); if (!HLW.test(t)) continue;
      if (hlTeam(q.h, t) && hlTeam(q.a, t) && hlYr(e.t, q.ts)) out.push({ v: e.v, t: e.t, c: f.c, cid: f.id, p: e.p });
    }
  }
  return out;
}
// ---- Keşfet: son videolar van officiële kanalen (alleen YouTube-insluiting) ----
const VIDC = { uefa: ["UEFA", "UCyGa1YEx9ST66rYrJTGIKOw"], trt: ["TRT Spor", "@trtspor"], bein: ["beIN SPORTS Türkiye", BTR], tivibu: ["Tivibu Spor", "UCzzylIZKbeIDhohxAaQFy1Q"], tandem: ["Tandem Sports", "UCi5gpuoQNf706qhj02QIcBw"], serhat: ["Serhat Akın", "UCQYPWxOCsligWKDsrwZrF9g"], neo: ["NEO Spor", "UC4zFh-UMghh8zzTiZMOYVRQ"] };
// Süper Lig-clubs: officieel (geverifieerd) YouTube-kanaal automatisch zoeken, 30 dagen bewaren
// Officiële YouTube-kanalen van Turkse clubs uit Wikidata (P2397), 30 dagen bewaard — YouTube-zoeken wordt vaak geblokkeerd
async function wdClubYT() {
  const c = caches.default, key = new Request("https://x.cache/wdyt/v1");
  const h = await c.match(key); if (h) { try { return await h.json(); } catch (e) {} }
  const q = 'SELECT ?l ?e ?yt WHERE { ?i wdt:P31/wdt:P279* wd:Q476028; wdt:P17 wd:Q43; wdt:P2397 ?yt. OPTIONAL { ?i rdfs:label ?l. FILTER(lang(?l)="tr") } OPTIONAL { ?i rdfs:label ?e. FILTER(lang(?e)="en") } }';
  let L = [];
  try { const r = await fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q), { headers: { "User-Agent": "ScoreAtlas/1.0 (https://scoreatlas.org)", Accept: "application/sparql-results+json" } }); if (r.ok) { const j = await r.json(); L = ((j.results || {}).bindings || []).map(b => ({ n: [(b.l || {}).value, (b.e || {}).value].filter(Boolean), yt: (b.yt || {}).value })).filter(x => /^UC[\w-]{22}$/.test(x.yt || "")); } } catch (e) {}
  if (L.length) await c.put(key, new Response(JSON.stringify(L), { headers: { "Cache-Control": "public, max-age=2592000" } }));
  return L;
}
async function vidClubs(env) {
  const c = caches.default, key = new Request("https://x.cache/vidclubs/v3");
  let M = {}; try { const h = await c.match(key); if (h) M = await h.json(); } catch (e) {}
  const now = new Date(), y = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  let T = []; try { T = (await capi(env, "/teams?league=203&season=" + y, 604800)).map(x => x.team).filter(Boolean); } catch (e) {}
  const FIX = { 611: "UCgqlho3-8a6FmDqQm7Q6gJw", 549: "@Besiktas", 645: "@Galatasaray", 998: "@Trabzonspor" };
  let tried = 0, ch = false, WD = null;
  for (const t of T) {
    if (!(M[t.id] && M[t.id].id) && !FIX[t.id]) { if (!WD) WD = await wdClubYT().catch(() => []); const fk = x => hlN(x).replace(/\b(sk|fk|jk|as|a s|spor kulubu|kulubu|futbol)\b/g, " ").replace(/\s+/g, " ").trim(); const w = WD.filter(x => !x.n.some(n => /kadin|women|bayan|basketbol|voleybol|u19|u21|genclik|akademi/.test(hlN(n)))).find(x => x.n.some(n => hlTeam(t.name, hlN(n)) || fk(n) === fk(t.name))); if (w) { M[t.id] = { id: w.yt, n: t.name, t: Date.now(), src: "wd" }; ch = true; continue; } }
    if (M[t.id] && (M[t.id].id || Date.now() - (M[t.id].t || 0) < 2 * 3600e3)) continue;
    if (FIX[t.id] && /^UC/.test(FIX[t.id])) { M[t.id] = { id: FIX[t.id], n: t.name, t: Date.now() }; ch = true; continue; }
    if (FIX[t.id]) { if (tried >= 2) continue; tried++; const hid = await hlChan(FIX[t.id]).catch(() => ""); if (hid) { M[t.id] = { id: hid, n: t.name, t: Date.now() }; ch = true; continue; } }
    if (tried >= 2) continue; tried++;
    let id = "";
    try { const L = await hlSearch(t.name + " resmi youtube kanalı"); const hit = L.find(e => e.vf && e.cid && hlTeam(t.name, hlN(e.c)) && !/\b(fan|fans|taraftar|haber|news|radyo|radio|tv|gazete)\b/.test(hlN(e.c))); if (hit) id = hit.cid; } catch (e) {}
    M[t.id] = { id, n: t.name, t: Date.now() }; ch = true;
  }
  if (ch) { try { await c.put(key, new Response(JSON.stringify(M), { headers: { "Cache-Control": "public, max-age=2592000" } })); } catch (e) {} }
  return Object.entries(M).filter(([k, v]) => v.id && T.some(t => String(t.id) === k)).map(([k, v]) => ({ ti: +k, id: v.id, n: v.n }));
}
async function vidList(env) {
  const c = caches.default, key = new Request("https://x.cache/vid/v4");
  const hit = await c.match(key); if (hit) return hit.text();
  const FS = await Promise.all(Object.entries(VIDC).map(async ([k, [n, h]]) => { try { const f = await hlFeed(h); return f.v.map(e => ({ v: e.v, t: e.t, p: e.p, w: e.w || 0, s: e.s || 0, k, c: n })); } catch (e) { return []; } }));
  let CL = []; try { CL = await vidClubs(env); } catch (e) {}
  // clubvideo's: per aanroep max. 3 clubkanalen verversen (Cloudflare-limiet op subverzoeken), de rest uit de bewaarde lijst
  const ak = new Request("https://x.cache/vidclubv/v1"); let A = {}; try { const h2 = await c.match(ak); if (h2) A = await h2.json(); } catch (e) {}
  const todo = CL.filter(x => !A[x.ti] || Date.now() - A[x.ti].t > 30 * 60e3).sort((a, b) => ((A[a.ti] || {}).t || 0) - ((A[b.ti] || {}).t || 0)).slice(0, 2);
  await Promise.all(todo.map(async x => { try { const f = await hlFeed(x.id); A[x.ti] = { t: Date.now(), v: f.v.slice(0, 6).map(e => ({ v: e.v, t: e.t, p: e.p, w: e.w || 0, s: e.s || 0, k: "club", ti: x.ti, c: x.n })) }; } catch (e) {} }));
  if (todo.length) { try { await c.put(ak, new Response(JSON.stringify(A), { headers: { "Cache-Control": "public, max-age=604800" } })); } catch (e) {} }
  FS.push(...CL.map(x => (A[x.ti] || {}).v || []));
  const now = Date.now(), L = FS.flat().filter(e => e.v && now - e.p < 14 * 864e5).sort((a, b) => b.p - a.p).slice(0, 260);
  const out = JSON.stringify({ t: now, ch: [...Object.entries(VIDC).map(([k, [n]]) => ({ k, n })), ...(CL.length ? [{ k: "club", n: "Süper Lig kulüpleri" }] : [])], cl: CL.map(x => ({ ti: x.ti, n: x.n })), v: L });
  if (L.length) { try { await c.put(key, new Response(out, { headers: { "Cache-Control": "public, max-age=" + (todo.length || CL.length < 18 ? 300 : 900) } })); } catch (e) {} }
  return out;
}
// Speelt de video echt in de regio van de bezoeker? De Worker draait in een Cloudflare-locatie vlak bij de bezoeker,
// dus YouTube beoordeelt het verzoek vanuit (ongeveer) hetzelfde land.
async function hlAvail(v, cc) {
  let x = ""; try { x = await hlGet("https://www.youtube.com/watch?v=" + v + "&hl=en&_r=" + (cc || "x"), 21600); } catch (e) { return { ok: true, emb: true, d: 0 }; }
  if (!x) return { ok: true, emb: true, d: 0 };
  const st = (x.match(/"playabilityStatus":\{"status":"([A-Z_]+)"/) || [])[1] || "", rs = (x.match(/"playabilityStatus":\{[^{}]{0,300}?"reason":"([^"]{0,200})"/) || [])[1] || "";
  const m = x.match(/"availableCountries":\[([^\]]*)\]/), list = m ? (m[1].match(/[A-Z]{2}/g) || []) : null, emb = !/"playableInEmbed":false/.test(x);
  const d = Date.parse((x.match(/"(?:publishDate|uploadDate)":"([^"]+)"/) || [])[1] || "") || 0;
  // Alleen afwijzen als YouTube echt zegt "niet in jouw land" (een robotcontrole of inlogpagina is géén blokkade)
  const geo = /country|countries|region|land\b/i.test(rs) || (list && cc && !list.includes(cc));
  return { ok: !geo, emb, d, st, rs: rs.slice(0, 80) };
}



// ---- ScoreAtlas Fantezi puanı: eigen fantasy-punten uit API-Football-seizoensstatistieken (Süper Lig) ----
// Cron: 2 API-verzoeken per stap; ca. elke 6 uur een volledige ronde (≈ 20 + 35 verzoeken).
const FFL = 203;
// Puanlar (TFF Fantezi Lig-tabel): 1-59 dk 1, 60+ dk 2; gol K10 D6 O5 F4; asist 3; gol yememe (60+ dk) K/D 4, O 1;
// her 3 kurtarış +1; K/D her 2 yenilen gol -1; penaltı kurtarma +5, kaçırma -2; sarı -1, kırmızı -3; kendi kalesine -2; bonus 3/2/1 (maç reytingi).
// Per wedstrijd berekend uit /fixtures?id= (spelersstats + gebeurtenissen); cron verwerkt 3 nieuwe wedstrijden per stap.
const ffDO = env => env.CHAT.get(env.CHAT.idFromName("__coach"));
// Wedstrijdlijsten per dag centraal (DO) bewaren: elk datacenter heeft ze direct, ook als de lokale cache leeg is
async function blGet(env, k) { try { const r = await ffDO(env).fetch("https://chat/bl-get?k=" + encodeURIComponent(k)); if (!r.ok) return null; return { t: +r.headers.get("x-ts") || 0, txt: await r.text() }; } catch (e) { return null; } }
async function blPut(env, k, txt, t) { try { await ffDO(env).fetch("https://chat/bl-put?k=" + encodeURIComponent(k) + "&t=" + (t || Date.now()), { method: "POST", body: txt }); } catch (e) {} }
const dPath = off => "/fixtures?date=" + new Date(Date.now() + off * 864e5).toISOString().slice(0, 10);
// Gol/asist/kart krallığı centraal bewaren en vooraf verversen (elke ~3 u) voor de belangrijkste competities
const TOPRX = /^\/players\/top(scorers|assists|yellowcards|redcards)\?league=\d+&season=\d{4}$/;
const TOPL = [203, 204, 205, 206, 39, 140, 135, 78, 61, 88, 94, 2, 3, 848, 40, 144];
async function topWarm(env) { const now = new Date(), S = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1, EP = ["topscorers", "topassists", "topyellowcards", "topredcards"], i0 = Math.floor(Date.now() / 12e4) * 2;
  for (let j = 0; j < 2; j++) { const n = (i0 + j) % (TOPL.length * EP.length), path = "/players/" + EP[n % 4] + "?league=" + TOPL[Math.floor(n / 4)] + "&season=" + S; const h = await blGet(env, path); if (h && Date.now() - h.t < 3 * 36e5) continue;
    try { const up = await upF(env, path), txt = await up.text(); rlNote(up, txt); if (!up.ok || /"errors":\s*(\{[^}]|\[[^\]])/.test(txt) || txt.length < 200) continue; const t = Date.now(); await blPut(env, path, txt, t); await caches.default.put(new Request(UP + path), new Response(txt, { headers: { "content-type": "application/json", "Cache-Control": "public, max-age=21600", "x-ts": String(t) } })); } catch (e) {} } }
async function dayWarm(env) { // elke minuut 2 dagen controleren (-2..+10, niet vandaag); ververs als ouder dan de TTL
  const offs = [1, -1, 2, 3, -2, 4, 5, 6, 7, 8, 9, 10], i0 = Math.floor(Date.now() / 6e4) * 2;
  for (let j = 0; j < 3; j++) { const off = offs[(i0 + j) % offs.length], path = dPath(off), h = await blGet(env, path);
    const tt = (off < 0 ? 1800 : off === 1 ? 300 : 900) * 1000; if (h && Date.now() - h.t < tt) continue;
    try { const up = await upF(env, path), txt = await up.text(); rlNote(up, txt); if (!up.ok || /"errors":\s*(\{[^}]|\[[^\]])/.test(txt) || /rateLimit|Too many requests/i.test(txt) || txt.length < 50) continue;
      const now = Date.now(); await blPut(env, path, txt, now);
      await caches.default.put(new Request(UP + path), new Response(txt, { headers: { "content-type": "application/json", "Cache-Control": "public, max-age=21600", "x-ts": String(now) } }));
    } catch (e) {} }
}
async function ffKv(env, k, v) { const st = ffDO(env); if (v === undefined) return (await st.fetch("https://chat/ff-get?k=" + encodeURIComponent(k))).json(); await st.fetch("https://chat/ff-put", { method: "POST", body: JSON.stringify({ k, v }) }); }
function ffMatch(fx) {
  const n = v => +v || 0, ev = fx.events || [], T = (fx.players || []).map(t => t.team && t.team.id);
  const mt = Math.max(90, ...ev.map(e => n(e.time && e.time.elapsed) + n(e.time && e.time.extra)));
  // doelpunten: [minuut, team dat scoorde]; eigen doelpunt: twee lezingen proberen, die met de eindstand klopt wint
  const GL = ev.filter(e => e.type === "Goal" && e.detail !== "Missed Penalty").map(e => ({ t: n(e.time && e.time.elapsed) + n(e.time && e.time.extra) / 100, tm: e.team && e.team.id, og: e.detail === "Own Goal" }));
  const fin = { [fx.teams && fx.teams.home && fx.teams.home.id]: n(fx.goals && fx.goals.home), [fx.teams && fx.teams.away && fx.teams.away.id]: n(fx.goals && fx.goals.away) };
  const other = id => T.find(x => x !== id);
  const tryR = flip => GL.map(g => ({ t: g.t, sc: g.og && flip ? other(g.tm) : g.tm }));
  let G = tryR(true); const ok = L => T.every(id => L.filter(g => g.sc === id).length === fin[id]);
  if (!ok(G)) { const G2 = tryR(false); G = ok(G2) ? G2 : null; }
  // in/uit-minuut per speler uit wissels (player = eruit, assist = erin)
  const on = {}, off = {};
  for (const e of ev) if (e.type === "subst") { const t = n(e.time && e.time.elapsed); if (e.player && e.player.id) off[e.player.id] = t; if (e.assist && e.assist.id) on[e.assist.id] = t; }
  for (const e of ev) if (e.type === "Card" && /Red/.test(e.detail || "") && e.player && e.player.id) off[e.player.id] = Math.min(off[e.player.id] || 999, n(e.time && e.time.elapsed));
  const og = {}; for (const e of ev) if (e.type === "Goal" && e.detail === "Own Goal" && e.player && e.player.id) og[e.player.id] = (og[e.player.id] || 0) + 1;
  const rows = [];
  for (const tb of fx.players || []) {
    const tid = tb.team && tb.team.id, opp = other(tid);
    for (const pp of tb.players || []) {
      const P = pp.player || {}, z = (pp.statistics || [])[0] || {}, gm = z.games || {}, go = z.goals || {}, ca = z.cards || {}, pe = z.penalty || {};
      const mi = n(gm.minutes); if (!mi) continue;
      const pos = gm.position || "M", st = gm.substitute ? (on[P.id] != null ? on[P.id] : mt - mi) : 0, en = off[P.id] != null ? off[P.id] : mt;
      const gc = pos === "G" && go.conceded != null ? n(go.conceded) : G ? G.filter(g => g.sc === opp && g.t > st && g.t <= en + 0.99).length : n(fin[opp]);
      const r = { id: P.id, n: P.name || "", ph: P.photo || "", tid, tn: tb.team.name || "", tl: tb.team.logo || "", p: pos, mi, g: n(go.total), a: n(go.assists), sv: n(go.saves), gc, ps: n(pe.saved), pm: n(pe.missed), y: n(ca.yellow), rc: n(ca.red), og: og[P.id] || 0, rt: parseFloat(gm.rating) || 0 };
      r.cs = mi >= 60 && gc === 0 ? 1 : 0;
      r.pt = (mi >= 60 ? 2 : 1) + r.g * ({ G: 10, D: 6, M: 5, F: 4 }[pos] || 4) + r.a * 3 + r.cs * ({ G: 4, D: 4, M: 1 }[pos] || 0)
        + Math.floor(r.sv / 3) + (pos === "G" || pos === "D" ? -Math.floor(gc / 2) : 0) + r.ps * 5 - r.pm * 2 + (r.rc ? -3 : r.y ? -1 : 0) - r.og * 2;
      rows.push(r);
    }
  }
  rows.slice().sort((a, b) => b.rt - a.rt).slice(0, 3).forEach((r, i) => { if (r.rt) { r.b = 3 - i; r.pt += r.b; } });
  return rows.map(r => [r.id, r.n, r.ph, r.tid, r.tn, r.tl, r.p, r.mi, r.g, r.a, r.sv, r.cs, r.b || 0, r.pt]);
}
async function ffAgg(env, st) {
  const A = {};
  for (const fid of st.done) {
    const L = await ffKv(env, "x" + fid); if (!Array.isArray(L)) continue;
    for (const [id, n, ph, tid, tn, tl, p, mi, g, a, sv, cs, b, pt] of L) {
      const o = A[id] || (A[id] = { n, ph, c: tn, lg: tl, P: {}, t: 0, ap: 0, mi: 0, g: 0, a: 0, sv: 0, cs: 0, bn: 0, lt: 0 });
      if (fid >= o.lt) { o.c = tn; o.lg = tl; o.ph = ph || o.ph; o.lt = fid; }
      o.P[p] = (o.P[p] || 0) + 1; o.t += pt; o.ap++; o.mi += mi; o.g += g; o.a += a; o.sv += sv; o.cs += cs; o.bn += b;
    }
  }
  const out = Object.values(A).map(o => { const p = Object.keys(o.P).sort((x, y) => o.P[y] - o.P[x])[0]; const { P, lt, ...r } = o; return { ...r, p }; }).sort((a, b) => b.t - a.t || a.mi - b.mi);
  await ffKv(env, "res", { u: Date.now(), S: st.S, m: st.done.length, n: out.length, pl: out.filter(x => x.p !== "G").slice(0, 100), gk: out.filter(x => x.p === "G").slice(0, 40) });
}
async function ffStep(env) {
  if (!env.CHAT || !env.API_KEY || !bgOk()) return;
  const mi = new Date().getUTCMinutes(); if (mi % 3 !== 2 || mi % 20 < 3) return; // niet tegelijk met prewarm/trainers
  const d = new Date(), y = d.getUTCFullYear(), S = d.getUTCMonth() >= 6 ? y : y - 1;
  let st = (await ffKv(env, "st2")) || { S, done: [], list: [], lt: 0 };
  if (st.S !== S) st = { S, done: [], list: [], lt: 0 };
  try {
    if (Date.now() - st.lt > 2 * 36e5) { // lijst afgelopen wedstrijden verversen
      const r = await apiJ("/fixtures?league=" + FFL + "&season=" + S + "&status=FT-AET-PEN", env);
      st.list = r.map(f => f.fixture && f.fixture.id).filter(Boolean).sort((a, b) => a - b); st.lt = Date.now();
    } else {
      const dn = new Set(st.done), todo = st.list.filter(id => !dn.has(id)).slice(0, 2);
      if (!todo.length) return;
      for (const id of todo) { const r = await apiJ("/fixtures?id=" + id, env); if (!r[0]) continue; await ffKv(env, "x" + id, ffMatch(r[0])); st.done.push(id); }
      await ffAgg(env, st);
    }
  } catch (e) { st.e = (st.e || 0) + 1; st.em = String(e && (e.stack || e.message) || e).slice(0, 300); }
  await ffKv(env, "st2", st);
}
// ---- Trainer tegen trainer (zoals SofaScore): onderlinge resultaten van twee trainers over hun hele loopbaan ----
async function capi(env, path, ttl) {
  const k = new Request("https://capi.scoreatlas" + path), h = await caches.default.match(k);
  if (h) { try { return await h.json(); } catch (e) {} }
  let r, i = 0;
  for (;;) { try { r = await apiJ(path, env); break; } catch (e) { if (++i > 3 || !/rateLimit|Too many/i.test(String(e && e.message))) throw e; await new Promise(z => setTimeout(z, 4000 * i)); } } // minuutlimiet: rustig opnieuw
  await caches.default.put(k, new Response(JSON.stringify(r), { headers: { "Cache-Control": "public, max-age=" + ttl } }));
  return r;
}
// Huidige trainer volgens de opstelling van de laatste gespeelde wedstrijd (betrouwbaarder dan /coachs, dat loopt soms achter)
// Trainerwissels die de databron nog niet kent (handmatig): club -> datum, vertrokken trainers, (interim)trainer
const CDEP = { 209: { d: "2026-12-15", out: [3102, 28817], cur: 10342 } }; // Feyenoord: Van Bronckhorst weg, Hulshoff interim
async function luCoach(env, tid) {
  try {
    const L = await capi(env, "/fixtures?team=" + tid + "&last=1", 10800); const f = L[0]; if (!f || !f.fixture) return 0;
    { const X = CDEP[tid]; if (X && (f.fixture.timestamp || 0) * 1000 < Date.parse(X.d)) { LUT[tid] = Date.parse(X.d); return X.cur; } }
    const U = await capi(env, "/fixtures/lineups?fixture=" + f.fixture.id, 86400); const u = (U || []).find(x => x.team && x.team.id === tid);
    { const X = CDEP[tid]; if (X && u && u.coach && X.out.includes(u.coach.id) && Date.now() - Date.parse(X.d) < 45 * 864e5) { LUT[tid] = Date.parse(X.d); return X.cur; } } // opstelling noemt nog de vertrokken trainer
    if (u && u.coach && u.coach.id) { LUT[tid] = (f.fixture.timestamp || 0) * 1000; return u.coach.id; } return 0;
  } catch (e) { return 0; }
}
const LUT = {};
// /coachs loopt soms achter: staat de huidige club nog niet open in de loopbaan, dan voegen we die toe (vanaf einde vorige club)
function coFix(c, tid) {
  if (!c || !c.career || c.career.some(k => k.team && k.team.id === tid && !k.end)) return c;
  { const X = CDEP[tid]; if (X && X.cur === c.id) return { ...c, career: [{ team: { id: tid }, start: X.d, end: null }, ...c.career.map(k => k.end ? k : { ...k, end: X.d })] }; }
  const ts = c.career.flatMap(k => [k.start ? Date.parse(k.start) : 0, k.end ? Date.parse(k.end) : 0]).filter(x => x > 0), st = ts.length ? Math.max(...ts) + 864e5 : (LUT[tid] || Date.now()) - 864e5 * 30;
  const d = new Date(st).toISOString().slice(0, 10); // andere "open" clubs sluiten op die datum
  return { ...c, career: [{ team: { id: tid }, start: d, end: null }, ...c.career.map(k => k.end ? k : { ...k, end: d })] };
}
async function cvCoach(env, tid, cid) {
  if (!cid) cid = await luCoach(env, tid);
  if (cid) { const L = await capi(env, "/coachs?id=" + cid, 86400); if (L[0]) return coFix(L[0], tid); }
  const cs = await capi(env, "/coachs?team=" + tid, 43200); let best = null, bs = "";
  for (const c of cs) for (const k of c.career || []) if (k.team && k.team.id === tid && !k.end && (k.start || "") > bs) { best = c; bs = k.start || ""; }
  if (!best) for (const c of cs) for (const k of c.career || []) if (k.team && k.team.id === tid && (k.start || "") > bs) { best = c; bs = k.start || ""; }
  return best;
}
const cvCar = c => { const now = Date.now(); return (c.career || []).filter(k => k.team && k.team.id && k.start).map(k => ({ id: k.team.id, s: Date.parse(k.start), e: k.end ? Date.parse(k.end) + 864e5 : now + 864e5 })).filter(k => !isNaN(k.s)); };
async function coachH2H(env, h, a, ch, ca) {
  const [A, B] = await Promise.all([cvCoach(env, h, ch), cvCoach(env, a, ca)]);
  if (!A || !B || A.id === B.id) return { none: 1 };
  const P = new Map(); // teampaar -> tijdvensters waarin A bij ta en B bij tb trainer was
  for (const x of cvCar(A)) for (const y of cvCar(B)) {
    if (x.id === y.id) continue; const s = Math.max(x.s, y.s), e = Math.min(x.e, y.e); if (s >= e) continue;
    const k = x.id + "-" + y.id; if (!P.has(k)) P.set(k, { ta: x.id, tb: y.id, w: [], last: 0 }); const o = P.get(k); o.w.push([s, e]); o.last = Math.max(o.last, e);
  }
  const prs = [...P.values()].sort((p, q) => q.last - p.last).slice(0, 14), M = [], seen = new Set();
  for (let i = 0; i < prs.length; i += 2) {
    const R = await Promise.all(prs.slice(i, i + 2).map(p => capi(env, "/fixtures/headtohead?h2h=" + p.ta + "-" + p.tb, 21600).then(L => ({ p, L }))));
    for (const { p, L } of R) for (const f of L) {
      const fx = f.fixture || {}, st = fx.status && fx.status.short, t = (fx.timestamp || 0) * 1000;
      if (!/^(FT|AET|PEN)$/.test(st) || seen.has(fx.id) || !p.w.some(([s, e]) => t >= s && t < e)) continue;
      seen.add(fx.id); const hm = f.teams.home.id === p.ta, wA = hm ? f.teams.home.winner : f.teams.away.winner;
      M.push({ id: fx.id, t, ht: f.teams.home.name, at: f.teams.away.name, hl: f.teams.home.logo, al: f.teams.away.logo, hs: f.goals.home, as: f.goals.away, lg: (f.league || {}).name || "", r: wA === true ? "w" : wA === false ? "l" : "d" });
    }
  }
  M.sort((x, y) => y.t - x.t);
  // Loopbaandata van API-Football klopt vaak niet (open einddatums, verkeerde start): controleer met de echte trainers uit de opstelling
  { const V = M.slice(0, 12), bad = new Set();
    for (let i = 0; i < V.length; i += 4) await Promise.all(V.slice(i, i + 4).map(async x => { try { const U = await capi(env, "/fixtures/lineups?fixture=" + x.id, 2592000); const cs = (U || []).map(z => z.coach && z.coach.id).filter(Boolean); if (cs.length === 2 && !(cs.includes(A.id) && cs.includes(B.id))) bad.add(x.id); } catch (e) {} }));
    for (let i = M.length - 1; i >= 0; i--) if (bad.has(M[i].id) || i >= 12) M.splice(i, 1); }
  const pick = c => ({ id: c.id, n: c.name || "", ph: c.photo || "" });
  return { a: pick(A), b: pick(B), w: M.filter(x => x.r === "w").length, d: M.filter(x => x.r === "d").length, l: M.filter(x => x.r === "l").length, m: M.slice(0, 30) };
}

// ---- X (Twitter) koppeling via OAuth 2.0 (PKCE). Secrets: X_CLIENT_ID, X_CLIENT_SECRET, X_BOT_KEY (beheersleutel).
// Tokens staan in de DO (__coach, sleutel f:xtok); access token wordt automatisch ververst.
const XCB = "https://api.scoreatlas.org/x/callback";
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const xBasic = env => "Basic " + btoa(env.X_CLIENT_ID + ":" + env.X_CLIENT_SECRET);
async function xTokReq(env, body) {
  const r = await fetch("https://api.x.com/2/oauth2/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", authorization: xBasic(env) }, body: new URLSearchParams({ client_id: env.X_CLIENT_ID, ...body }).toString() });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw new Error("token " + r.status + " " + JSON.stringify(j).slice(0, 160));
  return { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (+j.expires_in || 7200) * 1000 - 120000 };
}
async function xToken(env) {
  let t = await ffKv(env, "xtok"); if (!t || !t.rt) throw new Error("not linked");
  if (Date.now() < t.exp) return t.at;
  const n = await xTokReq(env, { grant_type: "refresh_token", refresh_token: t.rt }); if (!n.rt) n.rt = t.rt;
  await ffKv(env, "xtok", n); return n.at;
}
async function xMedia(env, url) {
  const at = await xToken(env), im = await fetch(url, { cf: { cacheTtl: 60 } }); if (!im.ok) throw new Error("img " + im.status);
  const ty = im.headers.get("content-type") || "image/jpeg", buf = await im.arrayBuffer(), fd = new FormData();
  fd.append("media", new Blob([buf], { type: ty }), "img." + (/png/.test(ty) ? "png" : "jpg")); fd.append("media_category", "tweet_image"); fd.append("media_type", ty);
  const r = await fetch("https://api.x.com/2/media/upload", { method: "POST", headers: { authorization: "Bearer " + at }, body: fd });
  const j = await r.json().catch(() => ({})); const id = (j.data && j.data.id) || j.media_id_string; if (!r.ok || !id) throw new Error("media " + r.status + " " + JSON.stringify(j).slice(0, 200)); return String(id);
}
// GOL-afbeelding bij goaltweets: één upload per taal, media-id ca. 20 uur hergebruiken (X-tegoed sparen)
async function xGolMedia(env, l) {
  const M = (await ffKv(env, "xgolmid")) || {}, c = M[l]; if (c && c.id && Date.now() - c.t < 20 * 36e5) return c.id;
  const id = await xMedia(env, "https://scoreatlas.org/img/gol/gol-" + l + ".jpg"); M[l] = { id, t: Date.now() }; await ffKv(env, "xgolmid", M); return id;
}
// Geplande tweets met afbeelding (op verzoek van de eigenaar). at = UTC-tijd.
const XSCHED = [
  { k: "amgoz1812", at: Date.UTC(2026, 11, 18, 12, 0), img: "https://scoreatlas.org/img/news/amed-goztepe-1812.jpg", text: "🎯 Maç Analizi | Süper Lig\nAmed – Göztepe · 20:00\n\n👉 Favori: Amed (%46)\n📌 Skor tahmini: Amed 2-1 Göztepe\n\n🏠 Amed evinde 8 maçta 1 yenilgi\n✈️ Göztepe deplasmanda 4G 3B 1M\n🚑 Göztepe'de 4 sakat oyuncu\n\n💹 Amed 2.15 | Beraberlik 3.40 | Göztepe 3.00\n\n#AMEDvGOZ #SüperLig", fb: "🎯 Maç Analizi | Süper Lig\nAmed – Göztepe · 20:00\n\n👉 Favori: Amed (%46)\n📌 Skor tahmini: Amed 2-1 Göztepe\n\n🏠 Amed evinde 8 maçta 1 yenilgi\n✈️ Göztepe deplasmanda 4G 3B 1M\n🚑 Göztepe'de 4 sakat oyuncu\n\n💹 Amed 2.15 | Beraberlik 3.40 | Göztepe 3.00\n\n#AMEDvGOZ #SüperLig" },
  { k: "corumby1612", at: Date.UTC(2026, 11, 16, 12, 0), img: "https://scoreatlas.org/img/news/corum-burak-1612.jpg", text: "📌 Çorum FK'de Burak Yılmaz dönemi sona erdi\n\nKulüp, teknik direktör Burak Yılmaz ile yollarını ayırdığını resmen açıkladı.\n\n📊 Ligde 9 maç: 3 galibiyet, 6 mağlubiyet\n📉 Takım 16 puanla 11. sırada, son 5 maçı kaybetti\n\n#ÇorumFK #SüperLig @corumfk\nscoreatlas.org/?k=x", fb: "📌 Çorum FK'de Burak Yılmaz dönemi sona erdi\n\nKulüp, teknik direktör Burak Yılmaz ile yollarını ayırdığını resmen açıkladı.\n\n📊 Ligde 9 maç: 3 galibiyet, 6 mağlubiyet\n📉 Takım 16 puanla 11. sırada, son 5 maçı kaybetti\n\n#ÇorumFK #SüperLig @corumfk\nscoreatlas.org/?k=x" },
  { k: "ozaterz1612", at: Date.UTC(2026, 11, 16, 10, 36), text: "🔴⚫ 24 Erzincanspor'da Ümit Özat dönemi\n\nKulüp, Ümit Özat ile büyük ölçüde anlaştı. İmzanın bugün atılması bekleniyor.\n\nİlk sınav: 22 Aralık, Kadıköy'de Fenerbahçe 🏆\n\nErzincanspor'u canlı takip için bizi takip edin 👉 scoreatlas.org/?k=x\n\n#24Erzincanspor @erzincansporklb" },
  { k: "tskadro1612", at: Date.UTC(2026, 11, 16, 9, 24), img: "https://scoreatlas.org/img/news/ts-kadro-1216.jpg", text: "📋 Trabzonspor'un Kızılyıldız maçı kamp kadrosu açıklandı.\n\nSalah ve Fabinho listede yer almazken Franculino Dju kadroya dahil edildi.\n\n🏆 Konferans Ligi · 6. hafta\n🗓️ 17 Aralık Perşembe · 23.00\n📍 Belgrad\n\n#Trabzonspor #KZvTS #UECL\nscoreatlas.org/?k=x", fb: "📋 Trabzonspor'un Kızılyıldız maçı kamp kadrosu açıklandı.\n\nSalah ve Fabinho listede yer almazken Franculino Dju kadroya dahil edildi.\n\n🏆 Konferans Ligi · 6. hafta\n🗓️ 17 Aralık Perşembe · 23.00\n📍 Belgrad\n\n#Trabzonspor #KZvTS #UECL\nscoreatlas.org/?k=x" },
  { k: "reisjab1012", at: Date.UTC(2026, 11, 10, 22, 10), img: "https://scoreatlas.org/img/reis-jablonec.jpg", text: "🎙️ Thomas Reis, Jablonec galibiyeti sonrası konuştu:\n\n\"Takımımı tebrik etmek istiyorum. Daha fazla gol atabilirdik. Gol yememek bizim için önemli. 12 puana ulaştık, çok mutluyuz.\"\n\nSalah: \"Kasığında ağrı hissetti, ikinci yarıda dinlendirme kararı aldık.\"\n\n#Trabzonspor #UECL", fb: "🎙️ Thomas Reis, Jablonec galibiyeti sonrası konuştu:\n\n\"Takımımı tebrik etmek istiyorum. Daha fazla gol atabilirdik. Gol yememek bizim için önemli. 12 puana ulaştık, çok mutluyuz.\"\n\nSalah: \"Kasığında ağrı hissetti, ikinci yarıda dinlendirme kararı aldık.\"\n\n#Trabzonspor #UECL" },
  { k: "emreqt0912b", at: Date.UTC(2026, 11, 9, 23, 32), text: "🎙️ Emre Belözoğlu'nun LASK sonrası öne çıkan diğer sözleri:\n\n\"Bugün kazanmayı hak eden bizdik. Olmadığı için üzgünüm.\"\n\n\"Son dakika golün gelmesi bizi düşürmemeli, düşmeyeceğiz.\"\n\n\"Şampiyonlar Ligi'nde kötü bir noktada değiliz. Fenerbahçe bu süreçlerden çıkacaktır.\"" },
  { k: "emreqt0912", at: Date.UTC(2026, 11, 9, 23, 31), text: "🎙️ Fenerbahçe Teknik Direktörü Emre Belözoğlu, LASK maçının ardından:\n\n\"Oyuncularım adına gerçekten çok üzgünüm. Ellerinden gelen her şeyi yaptı oyuncular.\"\n\n\"İçeride buna müsaade etmem. İnandığım için söylüyorum, ümidim var.\"\n\n\"10 puanla kesin tur atlarız.\"" },
  { k: "trenk1012", at: Date.UTC(2026, 11, 9, 23, 30), img: "https://scoreatlas.org/img/takim-renkleri.jpg", text: "2. ve 3. Lig taraftarları, bu sizin için! 🎨\n\nScoreAtlas'ı artık kendi takımınızın renklerine boyayabilirsiniz. Eskişehirspor, Altay, Karşıyaka… Süper Lig'den 3. Lig'e bütün kulüpler listede.\n\nMenü → Takım renkleri 👉 scoreatlas.org", fb: "2. ve 3. Lig taraftarları, bu sizin için! 🎨\n\nScoreAtlas'ı artık kendi takımınızın renklerine boyayabilirsiniz. Eskişehirspor, Altay, Karşıyaka… Süper Lig'den 3. Lig'e bütün kulüpler listede.\n\nMenü → Takım renkleri 👉 scoreatlas.org" },
  { k: "slsonuc0912", at: Date.UTC(2026, 11, 9, 22, 40), img: "https://scoreatlas.org/img/sl-sonuc-9-aralik.jpg", text: "Şampiyonlar Ligi'nde 6. hafta tamamlandı! ⭐\n\nFenerbahçe, Linz deplasmanında 2-2 berabere kaldı. Real Madrid, Arsenal'i deplasmanda 4-2 yendi. Porto da Anfield'dan 2-1 galibiyetle döndü.\n\nTüm sonuçlar görselde 👇\nGoller ve istatistikler: scoreatlas.org\n\n#ŞampiyonlarLigi", fb: "Şampiyonlar Ligi'nde 6. hafta tamamlandı! ⭐\n\nFenerbahçe, Linz deplasmanında 2-2 berabere kaldı. Real Madrid, Arsenal'i deplasmanda 4-2 yendi. Porto da Anfield'dan 2-1 galibiyetle döndü.\n\nGoller ve istatistikler: scoreatlas.org\n\n#ŞampiyonlarLigi" },
  { k: "bulimg0912", at: Date.UTC(2026, 11, 9, 11, 50), img: "https://scoreatlas.org/img/auto/b-2026-12-09.jpg", text: "Şampiyonlar Ligi'nde 6. haftanın ikinci gecesi bu akşam! ⭐\n\n20:45'te 2, 23:00'te 7 maç var. Fenerbahçe, Avusturya'da Lask Linz deplasmanında. 💛💙 Gecenin dev randevusu ise Arsenal – Real Madrid.\n\nTüm maçlar görselde 👇\nCanlı takip: scoreatlas.org\n\n#ŞampiyonlarLigi", fb: "Şampiyonlar Ligi'nde 6. haftanın ikinci gecesi bu akşam! ⭐\n\n20:45'te 2, 23:00'te 7 maç var. Fenerbahçe, Avusturya'da Lask Linz deplasmanında. 💛💙 Gecenin dev randevusu ise Arsenal – Real Madrid.\n\nCanlı takip: scoreatlas.org\n\n#ŞampiyonlarLigi" },
  { k: "okanqt", at: Date.UTC(2026, 11, 8, 23, 16), text: "🎙️ Okan Buruk, AEK maçının ardından yayıncı kuruluşa konuştu:\n\n\"Şampiyonlar Ligi'nde miyiz, köy liginde miyiz belli değil. Yukarıda saldırıyorlar, aşağıda saldırıyorlar. Ne var arkasında?\n\nVAR çizgisi çok komik. Teknoloji yok. Sahaya 50 kişi girdi. Umarım cezaları vereceklerdir.\"\n\n#AEKGalatasaray #ŞampiyonlarLigi" },
  { k: "okanatina", at: Date.UTC(2026, 11, 8, 23, 5), img: "https://scoreatlas.org/img/okan-buruk-atina.jpg", text: "Hafif temas, ağır düşüş. 🎬\n\nAtina'da 90+5'te taç atmaya hazırlanan Rota, Okan Buruk'u itti; Buruk yere indi, ortalık karıştı. Rota ve Barış Alper kırmızı gördü.\n\nMourinho'nun burun sıkmasından sonra ikinci perde. Karar tribünlerin. 🍿\n\n#AEKGalatasaray #ŞampiyonlarLigi", fb: "Hafif temas, ağır düşüş. 🎬\n\nAtina'da 90+5'te taç atmaya hazırlanan Rota, Okan Buruk'u itti; Buruk yere indi, ortalık karıştı. Rota ve Barış Alper kırmızı gördü.\n\nMourinho'nun burun sıkmasından sonra ikinci perde. Karar tribünlerin. 🍿\n\n#AEKGalatasaray #ŞampiyonlarLigi" },
  { k: "slsonuc0812", at: Date.UTC(2026, 11, 8, 22, 30), img: "https://scoreatlas.org/img/sl-sonuc-8-aralik.jpg", text: "Şampiyonlar Ligi'nde 6. haftanın ilk gecesi bitti! ⭐\n\nGecenin sürprizi Münih'ten: Slavia Prag, Bayern'i 5-3 yendi. 😮 Barcelona, Man City'yi 2-1 geçti. AEK ile Galatasaray 3-3 berabere kaldı.\n\nTüm sonuçlar görselde 👇\nGoller ve istatistikler: scoreatlas.org\n\n#ŞampiyonlarLigi", fb: "Şampiyonlar Ligi'nde 6. haftanın ilk gecesi bitti! ⭐\n\nGecenin sürprizi Münih'ten: Slavia Prag, Bayern'i 5-3 yendi. 😮 Barcelona, Man City'yi 2-1 geçti. AEK ile Galatasaray 3-3 berabere kaldı.\n\nGoller ve istatistikler: scoreatlas.org\n\n#ŞampiyonlarLigi" },
  { k: "fixgs1", at: Date.UTC(2026, 11, 8, 22, 5), text: "⚽ Galatasaray tekrar üstünlüğü aldı.\n\n49. dakikada Barış Alper Yılmaz topu filelere gönderdi.\n\nAEK Athens FC 1-2 Galatasaray\n#ŞampiyonlarLigi #AEKAthensFC #Galatasaray" },
  { k: "fixgs2", at: Date.UTC(2026, 11, 8, 22, 6), text: "⚽ AEK Athens FC beraberlik golünü buldu.\n\n90+2. dakikada Zini topu filelere gönderdi.\n\nAEK Athens FC 3-3 Galatasaray\n#ŞampiyonlarLigi #AEKAthensFC #Galatasaray" },
  { k: "salt1", at: Date.UTC(2026, 11, 8, 10, 15), img: "https://scoreatlas.org/img/alt-ligler.jpg", text: "ScoreAtlas'ta artık alt ligler de var! 🇹🇷\n\nSüper Lig'den 3. Lig'e kadar bütün Türk liglerinin canlı skorları, golleri, maç özetleri, puan durumu ve kadroları tek yerde. Reklamsız ve ücretsiz.\n\n👉 scoreatlas.org", fb: "ScoreAtlas'ta artık alt ligler de var! 🇹🇷\n\nSüper Lig'den 3. Lig'e kadar bütün Türk liglerinin canlı skorları, golleri, maç özetleri, puan durumu ve kadroları tek yerde. Reklamsız ve ücretsiz.\n\n👉 scoreatlas.org" },
  { k: "slb0812", at: Date.UTC(2026, 11, 8, 14, 0), img: "https://scoreatlas.org/img/sl-bulten-8-aralik.jpg", text: "Şampiyonlar Ligi'nde 6. hafta bu akşam başlıyor! ⭐\n\n20:45'te 2 maç, 23:00'te 7 maç var. Gecenin öne çıkanları Barcelona – Man City ve Aston Villa – PSG. Galatasaray da Atina'da AEK deplasmanında. 🇹🇷\n\nBütün maçları canlı takip et: scoreatlas.org", fb: "Şampiyonlar Ligi'nde 6. hafta bu akşam başlıyor! ⭐\n\n20:45'te 2 maç, 23:00'te 7 maç var. Gecenin öne çıkanları Barcelona – Man City ve Aston Villa – PSG. Galatasaray da Atina'da AEK deplasmanında. 🇹🇷\n\nBütün maçları canlı takip et: scoreatlas.org" },
  { k: "saekgs", at: Date.UTC(2026, 11, 8, 15, 0), img: "https://scoreatlas.org/img/aek-gs-mac-gunu.jpg", text: "Bu akşam Atina'da Galatasaray sahnede! 🇹🇷\n\nAEK – Galatasaray\n⏰ 23:00 TSİ\n⭐ Şampiyonlar Ligi, 6. hafta\n\nİki takım ilk kez karşılaşıyor. Galatasaray kazanırsa 6 maçta 12 puanla kulüp rekoru kıracak.", fb: "Bu akşam Atina'da Galatasaray sahnede! 🇹🇷\n\nAEK – Galatasaray\n⏰ 23:00 TSİ\n⭐ Şampiyonlar Ligi, 6. hafta\n\nİki takım ilk kez karşılaşıyor. Galatasaray kazanırsa 6 maçta 12 puanla kulüp rekoru kıracak." },
  { k: "s3lig16", at: Date.UTC(2026, 11, 8, 10, 30), img: "https://scoreatlas.org/img/3lig-16hafta.jpg", text: "Bu hafta sonu 3. Lig'de 12 maç ekranda. 📺\n\nEskişehirspor, Altay, Karşıyaka, Orduspor ve Adanaspor da yayında olanlar arasında. Hangi maç saat kaçta, hangi kanalda, hepsi görselde.\n\nCanlı skor ve goller için: scoreatlas.org\n\n#3Lig", fb: "Bu hafta sonu 3. Lig'de 12 maç ekranda. 📺\n\nEskişehirspor, Altay, Karşıyaka, Orduspor ve Adanaspor'un maçları da yayında olanlar arasında.\n\nSaatler, kanallar ve canlı skorlar: scoreatlas.org\n\n#3Lig" }];
async function xAutoImg(env, name) { try { const r = await fetch("https://scoreatlas.org/img/auto/" + name + ".jpg?v=" + Date.now(), { method: "HEAD" }); if (!r.ok || !/image/.test(r.headers.get("content-type") || "")) return null; return await xMedia(env, "https://scoreatlas.org/img/auto/" + name + ".jpg?v=" + Date.now()); } catch (e) { return null; } }
async function xSched(env) {
  if (!env.X_CLIENT_ID) return; const now = Date.now(), due = XSCHED.filter(x => now >= x.at && now - x.at < 3 * 36e5); if (!due.length) return;
  const D = (await ffKv(env, "xsd")) || {};
  for (const x of due) { const st = D[x.k] || { n: 0 }; if (st.ok || st.n >= 5) continue; st.n++; D[x.k] = st; await ffKv(env, "xsd", D);
    if (st.n >= 4 && x.fb) { try { const r = await xPost(env, x.fb); st.ok = (r && r.id) || 1; st.fb = 1; } catch (e) { st.e = String(e.message).slice(0, 300); } D[x.k] = st; await ffKv(env, "xsd", D); continue; } // görsel 3x mislukt: zonder görsel plaatsen
    try { const mid = x.img ? await xMedia(env, x.img) : null, r = await xPost(env, x.text, null, mid ? [mid] : null); st.ok = (r && r.id) || 1; } catch (e) { st.e = String(e.message).slice(0, 300); await ffKv(env, "xerr", { t: now, e: "sched " + st.e }); }
    D[x.k] = st; await ffKv(env, "xsd", D); }
}
// Dagteller voor tweets uit de lagere Turkse liga's (X-tegoed bewaken): max XLOCAP per dag (TSİ)
const XLOCAP = 100;
async function xLoOk(env) { const d = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10), c = (await ffKv(env, "xlocnt")) || {}; return c.d !== d || (c.n || 0) < XLOCAP; }
async function xLoInc(env) { const d = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10), c = (await ffKv(env, "xlocnt")) || {}; await ffKv(env, "xlocnt", c.d === d ? { d, n: (c.n || 0) + 1 } : { d, n: 1 }); }
// Zuinig met X-tegoed: maximaal XMAXP berichten en XMAXR zoekopdrachten per dag (Turkse tijd)
const XMAXP = 100, XMAXR = 40; // 60 → 100 (18-12-2026): Eredivisie live erbij
async function xBudget(env, kind, max) { const d = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10), k = "xb:" + kind + ":" + d, n = ((await ffKv(env, k)) || {}).n || 0; if (n >= max) return false; await ffKv(env, k, { n: n + 1 }); return true; }
async function xPost(env, text, reply, media) {
  if (!(await xBudget(env, "p", XMAXP))) throw new Error("dagbudget X-berichten bereikt");
  const at = await xToken(env), body = { text: String(text).slice(0, 4000) }; if (reply) body.reply = { in_reply_to_tweet_id: String(reply) }; if (media && media.length) body.media = { media_ids: media.map(String) };
  const r = await fetch("https://api.x.com/2/tweets", { method: "POST", headers: { authorization: "Bearer " + at, "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error("post " + r.status + " " + JSON.stringify(j).slice(0, 200)); return j.data || j;
}
async function xRoute(u, env) {
  const H = { "content-type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, key = u.searchParams.get("k") || "";
  const ok = env.X_BOT_KEY && key === env.X_BOT_KEY;
  if (u.pathname === "/x/ss") { const D = Object.assign({}, (await ffKv(env, "xsd")) || {}, (await ffKv(env, "xlu")) || {}), o = {}; for (const [k, v] of Object.entries(D)) o[k] = { ok: !!v.ok, fb: !!v.fb, n: v.n, e: v.ok ? "" : String(v.e || "").replace(/[A-Za-z0-9_-]{30,}/g, "…").slice(0, 160) }; { const xe = await ffKv(env, "xerr"); if (xe) o._err = { t: xe.t ? new Date(xe.t).toISOString() : "", e: String(xe.e || "").replace(/[A-Za-z0-9_-]{30,}/g, "…").slice(0, 200) }; } return new Response(JSON.stringify(o), { headers: H }); }
  if (!env.X_CLIENT_ID || !env.X_CLIENT_SECRET) return new Response(JSON.stringify({ err: "X_CLIENT_ID/X_CLIENT_SECRET ontbreken" }), { headers: H });
  if (u.pathname === "/x/login") {
    if (!ok) return new Response("forbidden", { status: 403 });
    const ver = b64u(crypto.getRandomValues(new Uint8Array(48))), st = b64u(crypto.getRandomValues(new Uint8Array(16)));
    const ch = b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ver)));
    await ffKv(env, "xpk", { st, ver, t: Date.now() });
    const q = new URLSearchParams({ response_type: "code", client_id: env.X_CLIENT_ID, redirect_uri: XCB, scope: "tweet.read tweet.write users.read offline.access media.write", state: st, code_challenge: ch, code_challenge_method: "S256" });
    return Response.redirect("https://x.com/i/oauth2/authorize?" + q.toString(), 302);
  }
  if (u.pathname === "/x/callback") {
    const pk = await ffKv(env, "xpk"), code = u.searchParams.get("code"), st = u.searchParams.get("state");
    const page = (t, c) => new Response('<!doctype html><meta name="viewport" content="width=device-width"><body style="font:18px system-ui;background:#0b1220;color:#fff;display:flex;align-items:center;justify-content:center;height:90vh;text-align:center;padding:20px"><div><div style="font-size:54px">' + c + '</div>' + t + '</div>', { headers: { "content-type": "text/html; charset=utf-8" } });
    if (!pk || !code || st !== pk.st || Date.now() - pk.t > 15 * 60000) return page("Bağlantı geçersiz veya süresi doldu. Yeniden deneyin.", "⚠️");
    try { await ffKv(env, "xtok", await xTokReq(env, { grant_type: "authorization_code", code, redirect_uri: XCB, code_verifier: pk.ver })); await ffKv(env, "xpk", { st: "-", t: 0 }); }
    catch (e) { return page("Hata: " + String(e.message).slice(0, 160), "❌"); }
    return page("X hesabı ScoreAtlas'a bağlandı ✅<br>Bu sayfayı kapatabilirsiniz.", "🎉");
  }
  if (!ok) return new Response("forbidden", { status: 403 });
  if (u.pathname === "/x/res") { // uitslagen van een dag (alleen-lezen, beveiligd): ?d=YYYY-MM-DD&l=203-204-135
    const d = u.searchParams.get("d") || xDay(), ls = String(u.searchParams.get("l") || "").split("-").map(Number).filter(Boolean);
    let L = []; try { L = await apiJ("/fixtures?date=" + d + "&timezone=Europe/Istanbul", env); } catch (e) { return new Response('{"error":"api"}', { status: 502 }); }
    const out = (L || []).filter(f => !ls.length || ls.includes(f.league.id)).map(f => ({ id: f.fixture.id, lg: f.league.name, lid: f.league.id, c: f.league.country, t: new Date(f.fixture.timestamp * 1000 + 3 * 36e5).toISOString().slice(11, 16), st: f.fixture.status.short, mn: f.fixture.status.elapsed, h: f.teams.home.name, a: f.teams.away.name, gh: f.goals.home, ga: f.goals.away, ht: f.score && f.score.halftime }));
    return new Response(JSON.stringify(out), { headers: { "content-type": "application/json" } });
  }
  if (u.pathname === "/x/ref") { const l = +u.searchParams.get("l"), k = RL.indexOf(l); if (k < 0) return new Response('{"error":"l"}', { status: 400 }); await refJob(env, k); return new Response('{"ok":1}', { headers: { "content-type": "application/json" } }); }
  if (u.pathname === "/x/mr") { const d = u.searchParams.get("d") || ""; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Response('{"error":"d"}', { status: 400 }); return new Response(JSON.stringify(await mrStep(env, d)), { headers: { "content-type": "application/json" } }); }
  if (u.pathname === "/x/status") {
    try { const at = await xToken(env); const r = await fetch("https://api.x.com/2/users/me", { headers: { authorization: "Bearer " + at } }); const j = await r.json(); return new Response(JSON.stringify({ linked: true, user: j.data && j.data.username, cfg: await ffKv(env, "xcfg"), err: await ffKv(env, "xerr"), sent: Object.keys((await ffKv(env, "xp")) || {}).length }), { headers: H }); }
    catch (e) { return new Response(JSON.stringify({ linked: false, err: String(e.message).slice(0, 160) }), { headers: H }); }
  }
  if (u.pathname === "/x/dha") { const on = u.searchParams.get("on") !== "0"; await ffKv(env, "xdhaoff", on ? 0 : 1); return new Response(JSON.stringify({ dha: on, st: await ffKv(env, "xdha") }), { headers: H }); }
  if (u.pathname === "/x/auto") { const on = u.searchParams.get("on") !== "0"; await ffKv(env, "xcfg", { off: !on }); return new Response(JSON.stringify({ auto: on }), { headers: H }); }
  if (u.pathname === "/x/preview") { // proef: tekst van een wedstrijd tonen zonder te posten
    const id = +u.searchParams.get("id"); const f = (await apiJ("/fixtures?id=" + id, env))[0]; if (!f) return new Response("{}", { headers: H });
    return new Response(JSON.stringify({ ft: XLG[f.league.id] ? xFT(f) : null }), { headers: H });
  }
  if (u.pathname === "/x/d") { // concept in stukjes (korte URL's): i=0 begint opnieuw
    const i = +u.searchParams.get("i") || 0, d = i ? ((await ffKv(env, "xdraft")) || "") : "", c = u.searchParams.get("c") || u.searchParams.get("t") || ""; await ffKv(env, "xdraft", d + c); return new Response(JSON.stringify({ len: (d + c).length, end: (d + c).slice(-12) }), { headers: H });
  }
  if (u.pathname === "/x/post") {
    const t = u.searchParams.get("d") ? await ffKv(env, "xdraft") : u.searchParams.get("t"); if (!t) return new Response(JSON.stringify({ err: "geen tekst" }), { headers: H });
    try { const d = await xPost(env, t, u.searchParams.get("r")); return new Response(JSON.stringify({ ok: 1, id: d.id }), { headers: H }); }
    catch (e) { return new Response(JSON.stringify({ err: String(e.message).slice(0, 240) }), { headers: H }); }
  }
  return new Response("not found", { status: 404 });
}

// ---- Automatische tweets (Turks): uitslag na elke wedstrijd, opstellingen ~1 uur vooraf (grote wedstrijden), nachtoverzicht.
// alt ligler: alleen goals van clubs met een grote achterban
const XLOFAN = /(Adana 01|Adana FK|Ankaragücü|Ankaragucu|Adana Demir|Altay|Karşıyaka|Karsiyaka|Eskişehirspor|Eskisehirspor|Denizli|Elazığ|Elazig|Malatya|Mersin|Orduspor|Giresun|Manisa|Adanaspor|Hatayspor|Gaziantepspor|Şanlıurfa|Sanliurfa|Diyarbekir|Amedspor|Kahramanmaraş|Kahramanmaras|Kayserispor|Konyaspor|Sivasspor|Bursaspor|Sakaryaspor|Kırşehir|Bucaspor|Zonguldak|Kastamonu|Tokat|Çorum|Corum|Samsunspor|Erzurum|Trabzon|Rizespor|Cizre|Mazıdağ|Mazidag|Batman|Siirt|Bitlis|Muşspor|Musspor|Ağrı|Agri|Iğdır|Igdir|Kars)/i;
const XLO = { 204: ["1. Lig", "#1Lig"], 205: ["2. Lig", "#2Lig"], 552: ["3. Lig", "#3Lig"], 553: ["3. Lig", "#3Lig"], 554: ["3. Lig", "#3Lig"] }; // alt ligler: alleen goals + dagoverzicht
let XLOT = 0; // 3. Lig-groepen automatisch vinden (bv. Grup 4 met Eskişehirspor/Altay/Karşıyaka), 1x per 12 uur
async function xLoFill(env) {
  if (Date.now() - XLOT < 432e5) return; XLOT = Date.now();
  try {
    const key = new Request("https://x.cache/tr3lig/v1"), c = caches.default, hit = await c.match(key); let ids = hit ? await hit.json().catch(() => null) : null;
    if (!Array.isArray(ids)) { ids = (await apiJ("/leagues?country=Turkey&current=true", env)).filter(x => x.league && x.league.type === "League" && /^3\. Lig/i.test(x.league.name || "")).map(x => x.league.id); await c.put(key, new Response(JSON.stringify(ids), { headers: { "Cache-Control": "public, max-age=43200" } })); }
    for (const id of ids) if (!XLO[id]) XLO[id] = ["3. Lig", "#3Lig"];
  } catch (e) { XLOT = Date.now() - 402e5; }
}
const XLG = { 203: ["Süper Lig", "#SüperLig"], 2: ["Şampiyonlar Ligi", "#ŞampiyonlarLigi"], 3: ["Avrupa Ligi", "#AvrupaLigi"], 848: ["Konferans Ligi", "#KonferansLigi"] };
const XSUM = { 203: "🇹🇷 Süper Lig", 2: "🏆 Şampiyonlar Ligi", 3: "🇪🇺 Avrupa Ligi", 848: "🇪🇺 Konferans Ligi", 140: "🇪🇸 La Liga", 135: "🇮🇹 Serie A", 78: "🇩🇪 Bundesliga", 61: "🇫🇷 Ligue 1", 39: "🏴 Premier League" };
const QLG = { 39: ["Premier League", "#PremierLeague"], 140: ["La Liga", "#LaLiga"], 135: ["Serie A", "#SerieA"], 78: ["Bundesliga", "#Bundesliga"], 61: ["Ligue 1", "#Ligue1"] }; // alleen voor rustige dagen
const XGIANT = new Set([541, 529, 530, 50, 42, 40, 33, 49, 47, 157, 165, 168, 505, 489, 496, 492, 85]); // Europese topclubs: CL-duels tussen twee van deze = canlı goltweets
const XBIG = new Set([645, 611, 549, 998]); // GS, FB, BJK, TS
// Alle Turkse clubs: Süper Lig, 1./2./3. Lig + Europese wedstrijden van Turkse clubs (gebruiker: iedereen trekken)
// 2./3. Lig: alleen deze 6 grote clubs live (gebruiker)
const XLOTOP = /^(Bursaspor|Ankaragüc[uü]|MKE Ankaragüc[uü]|Adana Demirspor|Eski[sş]ehirspor|Kar[sş][iı]yaka|Altay|Sakaryaspor|Elaz[iı][gğ]spor|(24 )?Erzincanspor)\b/i;
const XHULL = /^Hull City/i; // Hull City (Turkse eigenaar): elke wedstrijd live tweeten (gebruiker)
const xTRK = f => f.league.id === 203 || [f.teams.home, f.teams.away].some(t => XHULL.test(t.name || "")) || (f.league.id === 39 && [f.teams.home, f.teams.away].some(t => XGIANT.has(t.id))) || (!!XLO[f.league.id] && (XLOTOP.test(f.teams.home.name || "") || XLOTOP.test(f.teams.away.name || ""))) || (!!XLG[f.league.id] && [f.teams.home, f.teams.away].some(t => XBIG.has(t.id) || GTRN.test(t.name || "")));
const xTag = n => "#" + String(n || "").replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9]/g, "").slice(0, 20);
// Wedstrijdhashtag zoals #FBvTS (thuis v uit)
const XCODE = [[/Erzincanspor/i, "ERC"], [/^Fenerbah/i, "FB"], [/^Galatasaray/i, "GS"], [/^Be[sş]ikta[sş]/i, "BJK"], [/^Trabzon/i, "TS"], [/Ba[sş]ak[sş]ehir/i, "IBFK"], [/^Samsun/i, "SAM"], [/^G[oö]ztepe/i, "GOZ"], [/^Kas[iı]mpa[sş]a/i, "KAS"], [/^Konya/i, "KON"], [/Rize/i, "RIZ"], [/^Alanya/i, "ALA"], [/^Antalya/i, "ANT"], [/^Kayseri/i, "KAY"], [/^Gaziantep/i, "GFK"], [/^Kocaeli/i, "KOC"], [/^Gen[cç]lerbirli/i, "GB"], [/^Ey[uü]p/i, "EYP"], [/Karag[uü]mr[uü]k/i, "KGM"], [/^Sivas/i, "SVS"], [/^Hatay/i, "HTY"], [/^Bodrum/i, "BOD"], [/^Amed/i, "AMED"], [/^Bursa/i, "BUR"], [/Ankarag[uü]c/i, "ANK"], [/^Adana Demir/i, "ADS"], [/^Eski[sş]ehir/i, "ES"], [/^Kar[sş][iı]yaka/i, "KSK"], [/^Altay/i, "ALT"], [/^Manisa/i, "MAN"], [/^Erzurum/i, "ERZ"], [/^Pendik/i, "PEN"], [/^[UÜ]mraniye/i, "UMR"], [/^Sakarya/i, "SAK"], [/^Elaz[iı][gğ]/i, "ELZ"]];
const xCode = n => { n = String(n || ""); const m = XCODE.find(z => z[0].test(n)); if (m) return m[1]; const w = n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").replace(/[^A-Za-z0-9 ]/g, "").trim().split(/\s+/).filter(x => !/^(FC|FK|SK|AS|AC|SC|CF|SSC|1\.|KV)$/i.test(x)); return (w[0] || n).slice(0, 3).toUpperCase(); };
// Eredivisie/KKD: officiële stijl zonder "v", zoals #AJAPSV en #FEYTWE (Eredivisie, NOS, clubs)
const XNLC = [[/^Ajax/i, "AJA"], [/^PSV/i, "PSV"], [/^Feyenoord/i, "FEY"], [/^AZ( Alkmaar)?$/i, "AZ"], [/Twente/i, "TWE"], [/Utrecht/i, "UTR"], [/^Go Ahead/i, "GAE"], [/Heerenveen/i, "HEE"], [/^NEC/i, "NEC"], [/^PEC|Zwolle/i, "PEC"], [/^Sparta/i, "SPA"], [/^Fortuna/i, "FOR"], [/^Heracles/i, "HER"], [/Groningen/i, "GRO"], [/^NAC/i, "NAC"], [/^Excelsior/i, "EXC"], [/^Telstar/i, "TEL"], [/Volendam/i, "VOL"], [/^Willem/i, "WIL"], [/^Almere/i, "ALM"], [/Cambuur/i, "CAM"], [/^RKC|Waalwijk/i, "RKC"], [/^Vitesse/i, "VIT"], [/^Roda/i, "ROD"], [/^ADO|Den Haag/i, "ADO"], [/Graafschap/i, "GRA"], [/^Dordrecht/i, "DOR"], [/^VVV|Venlo/i, "VVV"], [/^Den Bosch/i, "DBO"], [/^Emmen/i, "EMM"], [/^Helmond/i, "HEL"], [/^MVV/i, "MVV"], [/^TOP Oss/i, "OSS"], [/^Jong Ajax/i, "JAJ"], [/^Jong PSV/i, "JPS"], [/^Jong AZ/i, "JAZ"], [/^Jong (FC )?Utrecht/i, "JUT"]];
const xNLc = n => { const m = XNLC.find(z => z[0].test(String(n || ""))); return m ? m[1] : null; };
const xMT = (h, a) => { const p = xNLc(h), q = xNLc(a); if (p && q && !/^Jong /i.test(h) || p && q && /^Jong /i.test(a)) return "#" + p + q; return "#" + xCode(h) + "v" + xCode(a); };
const xDay = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10); // Istanbul-datum
// Doğal dil: aynı tip tweet her seferinde aynı kalıpla çıkmasın (seed = maç id vb.)
const pk = (A, seed) => A[Math.abs(Math.floor(seed || 0)) % A.length];
const dk = m => String(m).replace(/'$/, "") + ". dakikada";
function xFit(lines, max = 270) { let out = ""; for (const l of lines) { const n = out ? out + "\n" + l : l; if (n.length > max) break; out = n; } return out; }
function xGoals(f) {
  const G = { [f.teams.home.id]: [], [f.teams.away.id]: [] };
  for (const e of f.events || []) {
    if (e.type !== "Goal" || /Missed/i.test(e.detail || "") || /shootout|penalty shootout/i.test(e.comments || "")) continue;
    const m = (e.time && e.time.elapsed) + (e.time && e.time.extra ? "+" + e.time.extra : "") + "'";
    const nm = String((e.player && e.player.name) || "?").replace(/^[A-Z]\.\s*/, "");
    const tag = /Own/i.test(e.detail || "") ? " (k.k.)" : /Penalty/i.test(e.detail || "") ? " (p)" : "";
    if (G[e.team && e.team.id]) G[e.team.id].push({ t: e.team.id, mm: (e.time.elapsed || 0) + (e.time.extra || 0) / 100, og: !!tag.includes("k.k."), s: nm + " " + m + tag });
  }
  // eigen doelpunt: hoort bij de ploeg die ervan profiteert; klopt de telling niet met de eindstand, dan omdraaien
  const hid = f.teams.home.id, aid = f.teams.away.id, all = [...G[hid], ...G[aid]].sort((p, q) => p.mm - q.mm);
  const cnt = flip => { let x = 0, y = 0; for (const g of all) { const t = g.og && flip ? (g.t === hid ? aid : hid) : g.t; t === hid ? x++ : y++; } return x === f.goals.home && y === f.goals.away; };
  const flip = !cnt(false) && cnt(true), R = { [hid]: [], [aid]: [] };
  for (const g of all) R[g.og && flip ? (g.t === hid ? aid : hid) : g.t].push(g.s);
  return R;
}
// officiële X-accounts van de grote lagere-ligaclubs (gecontroleerd, blauw vinkje): genoemd in de eindstandtweet zodat de club/fans het zien
const XAT = [[/^Eski[sş]ehir/i, "@Eskisehirspor"], [/^Kar[sş][iı]yaka/i, "@KarsiyakaSK"], [/^Altay/i, "@AltaySporKulubu"], [/^Sakarya/i, "@Sakaryaspor"], [/Ankarag[uü]c[uü]/i, "@Ankaragucu"], [/^Bursaspor/i, "@BursasporSk"], [/Erzincanspor/i, "@erzincansporklb"], [/^Amed/i, "@amedskofficial"], [/^Gen[cç]lerbirli[gğ]i/i, "@kirmizikara"], [/^Elaz[iı][gğ]spor/i, "@elazigspororgtr"],
  [/^Fenerbah/i, "@Fenerbahce"], [/^Galatasaray/i, "@GalatasaraySK"], [/^Be[sş]ikta[sş]/i, "@Besiktas"], [/^Trabzonspor/i, "@Trabzonspor"], [/^Samsunspor/i, "@Samsunspor"], [/^G[oö]ztepe/i, "@Goztepe"], [/^Kas[iı]mpa[sş]a/i, "@kasimpasa"], [/^Kocaelispor/i, "@Kocaelispor"], [/Ba[sş]ak[sş]ehir/i, "@ibfk2014"], [/(^|\s)Rizespor/i, "@CRizesporAS"], [/Alanyaspor/i, "@Alanyaspor"], [/^Antalyaspor/i, "@Antalyaspor"], [/Konyaspor/i, "@konyaspor"], [/^Gaziantep/i, "@GaziantepFK"], [/^[CÇ]orum/i, "@corumfk"], [/Erzurumspor/i, "@Erzurumspor"], [/^Ey[uü]pspor/i, "@eyupsporkulubu"]];
const xAt = (...n) => { const r = []; n.forEach(x => { const z = XAT.find(q => q[0].test(x || "")); if (z && !r.includes(z[1])) r.push(z[1]); }); return r.length ? " " + r.join(" ") : ""; };
function xFT(f) {
  const L = XLG[f.league.id] || XLO[f.league.id] || QLG[f.league.id] || [f.league.name, "#" + String(f.league.name || "").replace(/\W/g, "")], h = f.teams.home.name, a = f.teams.away.name, G = xGoals(f), ht = f.score && f.score.halftime;
  const pen = f.score && f.score.penalty && f.score.penalty.home != null ? " (pen. " + f.score.penalty.home + "-" + f.score.penalty.away + ")" : "";
  const gh = f.goals.home | 0, ga = f.goals.away | 0, sd = f.fixture.id, w = gh > ga ? f.teams.home : ga > gh ? f.teams.away : null, ls = w ? (w === f.teams.home ? a : h) : "", eu = [2, 3, 848].includes(f.league.id);
  const trw = w && (w.id === 611 || w.id === 549 || w.id === 998 || /^(Fenerbah[çc]e|Be[şs]ikta[şs]|Trabzonspor)/i.test(w.name || "")); // alleen eigen favorieten uitbundig
  const lead = "🏁 Maç sona erdi";
  const lines = [lead, h + " " + gh + "-" + ga + " " + a + pen + (ht && ht.home != null ? "  (İY " + ht.home + "-" + ht.away + ")" : "")];
  lines.push("");
  if (G[f.teams.home.id].length) lines.push("⚽ " + h + ": " + G[f.teams.home.id].join(", "));
  if (G[f.teams.away.id].length) lines.push("⚽ " + a + ": " + G[f.teams.away.id].join(", "));
  const tags = xMT(h, a) + " " + L[1] + " " + xTag(h) + " " + xTag(a) + xAt(h, a);
  const big = [f.teams.home, f.teams.away].some(t => XBIG.has(t.id) || /^Amed/i.test(t.name || ""));
  if (big || true) { // elke wedstrijd: link naar de wedstrijdpagina (X telt een link als 23 tekens)
    const ln = pk(["📊 Maçın tüm detayları: ", "İstatistikler ve kadrolar 👉 ", "Maç sayfası: "], sd) + "https://scoreatlas.org/?m=" + f.fixture.id + "&k=x";
    const body2 = xFit(lines, 270 - tags.length - 40);
    return body2 + "\n\n" + ln + "\n" + tags;
  }
  const body = xFit(lines, 270 - tags.length - 4);
  return body + "\n\n" + tags;
}
// Link per taal: niet-Turkse tweets krijgen een eigen landingspagina met een linkplaatje in die taal (anders toont X het Turkse og-v3.jpg)
const XLNK = { nl: "nl-wedstrijd.html", es: "es-partido.html", pt: "pt-jogo.html" };
const xU = (id, l) => XLNK[l] ? "https://scoreatlas.org/" + XLNK[l] + "?m=" + id : "https://scoreatlas.org/?m=" + id + "&k=x";
function xHT(f, nl) {
  const h = f.teams.home.name, a = f.teams.away.name, gh = f.goals.home | 0, ga = f.goals.away | 0, G = xGoals(f);
  const L2 = XLG[f.league.id] || XLO[f.league.id] || (SALG[f.league.id] ? [SALG[f.league.id][1], SALG[f.league.id][2]] : ["", ""]);
  const fix = x => nl ? x.replace(/ \(k\.k\.\)/g, " (e.d.)") : x;
  const lines = [nl ? "⏸️ Rust" : "⏸️ İlk yarı sona erdi", h + " " + gh + "-" + ga + " " + a];
  if (G[f.teams.home.id].length || G[f.teams.away.id].length) lines.push("");
  if (G[f.teams.home.id].length) lines.push("⚽ " + h + ": " + fix(G[f.teams.home.id].join(", ")));
  if (G[f.teams.away.id].length) lines.push("⚽ " + a + ": " + fix(G[f.teams.away.id].join(", ")));
  const tags = [xMT(h, a), L2[1], xTag(h), xTag(a)].filter(Boolean).join(" ");
  const big = nl || [f.teams.home, f.teams.away].some(t => XBIG.has(t.id)) || [2, 3, 848].includes(f.league.id);
  const ln = "\n\n" + xU(f.fixture.id, nl ? "nl" : ""); // altijd: link naar de wedstrijdpagina
  return xFit(lines, 270 - tags.length - ln.length - 4) + ln + "\n\n" + tags;
}
function xLU(f, lu) {
  const L = XLG[f.league.id], tk = new Date(f.fixture.timestamp * 1000 + 3 * 36e5).toISOString().slice(11, 16);
  const one = t => t ? (t.team.name + " (" + (t.formation || "") + "): " + (t.startXI || []).map(x => String(x.player.name || "").replace(/^[A-Z]\.\s*/, "")).join(", ")) : "";
  const H = lu.find(x => x.team.id === f.teams.home.id), A = lu.find(x => x.team.id === f.teams.away.id);
  const head = pk([f.teams.home.name + " - " + f.teams.away.name + " maçında ilk 11'ler belli oldu 📋 Başlama " + tk + ".", "📋 İlk 11'ler geldi: " + f.teams.home.name + " - " + f.teams.away.name + " (" + tk + ")", f.teams.home.name + " - " + f.teams.away.name + " için kadrolar açıklandı 👀 Maç " + tk + "'de."], f.fixture.id);
  const big = [f.teams.home, f.teams.away].some(t => XBIG.has(t.id)) || [2, 3, 848].includes(f.league.id), ln = "\n\nMaçı canlı takip et 👉 https://scoreatlas.org/?m=" + f.fixture.id + "&k=x";
  const mt = " " + xMT(f.teams.home.name, f.teams.away.name);
  return [head + mt + "\n\n" + one(H).slice(0, 270 - head.length - mt.length - 4), one(A).slice(0, 270 - 70) + ln];
}
// ---- Automatische maçraporen in het haberpaneel (Süper Lig + Turkse topclubs in Europa) ----
function mrText(f) {
  const h = f.teams.home.name, a = f.teams.away.name, gh = f.goals.home, ga = f.goals.away, L = XLG[f.league.id] || [f.league.name], ht = f.score && f.score.halftime;
  const pen = f.score && f.score.penalty && f.score.penalty.home != null ? f.score.penalty : null;
  const rnd = String(f.league.round || "").match(/(\d+)\s*$/), wk = f.league.id === 203 && rnd ? rnd[1] + ". hafta" : String(f.league.round || "").replace(/Regular Season - /, "");
  const title = h + " " + gh + "-" + ga + " " + a + " | Maç Raporu";
  const P = [];
  let lead = "**" + L[0] + "**" + (wk ? " " + wk : "") + " karşılaşmasında " + h + " ile " + a + " karşı karşıya geldi. Mücadele " + gh + "-" + ga + " sona erdi";
  if (pen) lead += " ve seri penaltılarda " + pen.home + "-" + pen.away + " sonuç alındı";
  lead += ". " + (pen ? (pen.home > pen.away ? h : a) + " turu geçen taraf oldu." : gh > ga ? "Sahadan galibiyetle ayrılan taraf " + h + " oldu." : ga > gh ? "Sahadan galibiyetle ayrılan taraf " + a + " oldu." : "Takımlar puanları paylaştı.");
  if (ht && ht.home != null) lead += " İlk yarı " + ht.home + "-" + ht.away + " tamamlandı.";
  P.push(lead);
  const mm = e => e.time.elapsed + (e.time.extra ? "+" + e.time.extra : "") + "'", pn = e => String((e.player && e.player.name) || "?").replace(/^[A-Z]\.\s*/, "");
  const G = xGoals(f), gl = [];
  for (const [tid, tn] of [[f.teams.home.id, h], [f.teams.away.id, a]]) for (const g of G[tid]) { const q = g.match(/ (\d+)(?:\+(\d+))?'/) || [0, 0, 0]; gl.push({ m: +q[1] + (+q[2] || 0) / 100, s: "**" + g.replace(/^(.*) (\d+(?:\+\d+)?')(.*)$/, "$2 $1$3") + "** (" + tn + ")" }); }
  gl.sort((x, y) => x.m - y.m);
  if (gl.length) P.push("## ⚽ Goller", gl.map(x => "- " + x.s).join("\n"));
  const RC = (f.events || []).filter(e => e.type === "Card" && /Red|Second Yellow/i.test(e.detail || ""));
  if (RC.length) P.push("## 🟥 Kırmızı kartlar", RC.map(e => "- " + mm(e) + " " + pn(e) + " (" + ((e.team && e.team.name) || "") + ")" + (/Second/i.test(e.detail || "") ? " – ikinci sarı" : "")).join("\n"));
  const MP = (f.events || []).filter(e => e.type === "Goal" && /Missed/i.test(e.detail || "") && !/shootout/i.test(e.comments || ""));
  if (MP.length) P.push("## ❌ Kaçan penaltılar", MP.map(e => "- " + mm(e) + " " + pn(e) + " (" + ((e.team && e.team.name) || "") + ")").join("\n"));
  const S = f.statistics || [], sv = (i, ty) => { const x = ((S[i] || {}).statistics || []).find(z => z.type === ty); return x && x.value != null ? x.value : null; };
  if (S.length === 2) {
    const rows = [["Topla oynama", "Ball Possession"], ["Toplam şut", "Total Shots"], ["İsabetli şut", "Shots on Goal"], ["Gol beklentisi (xG)", "expected_goals"], ["Korner", "Corner Kicks"], ["Faul", "Fouls"], ["Sarı kart", "Yellow Cards"], ["Kurtarış", "Goalkeeper Saves"]]
      .map(([n, t]) => { const x = sv(0, t), y = sv(1, t); return x == null && y == null ? "" : "- " + n + ": **" + (x == null ? 0 : x) + " – " + (y == null ? 0 : y) + "**"; }).filter(Boolean);
    if (rows.length) P.push("## 📊 İstatistikler (" + h + " – " + a + ")", rows.join("\n"));
  }
  let best = null;
  for (const t of f.players || []) for (const p of t.players || []) { const g = ((p.statistics || [])[0] || {}).games || {}, r = parseFloat(g.rating); if (r && (!best || r > best.r)) best = { r, n: p.player.name, t: t.team.name }; }
  if (best) P.push("## ⭐ Maçın oyuncusu", "**" + best.n + "** (" + best.t + ") – reyting **" + best.r.toFixed(1) + "**");
  const v = f.fixture.venue || {}, inf = [];
  if (v.name) inf.push("- Stadyum: " + v.name + (v.city ? ", " + v.city : ""));
  if (f.fixture.referee) inf.push("- Hakem: " + String(f.fixture.referee).replace(/,.*$/, ""));
  if (inf.length) P.push("## ℹ️ Maç bilgileri", inf.join("\n"));
  P.push("Kadrolar, canlı anlatım ve tüm detaylar ScoreAtlas maç sayfasında.");
  return { t: title.slice(0, 160), b: P.join("\n\n").slice(0, 6000) };
}
const mrWant = f => f.league.id === 203 || ([2, 3, 848].includes(f.league.id) && [f.teams.home, f.teams.away].some(t => XBIG.has(t.id) || /^Amed/i.test(t.name || "")));
async function mrPublish(env, f) {
  const o = mrText(f), ts = f.fixture.timestamp * 1000 + 115 * 60000;
  const r = await env.CHAT.get(env.CHAT.idFromName("__news")).fetch("https://chat/nw-op", { method: "POST", body: JSON.stringify({ a: "new", t: o.t, b: o.b, lg: f.league.id === 203 ? "sl" : "eu", l: "tr", au: 1, ts: Math.min(ts, Date.now()) }) });
  return r.ok;
}
async function mrStep(env, date) {
  if (!env.CHAT || !env.API_KEY) return { n: 0 };
  if (!date) { const mi = new Date().getUTCMinutes(); if (mi % 5 !== 1 || !bgOk()) return { n: 0 }; }
  const D = (await ffKv(env, "mr")) || {}, now = Date.now(); let n = 0, ch = false;
  for (const k of Object.keys(D)) if (now - D[k] > 10 * 864e5) { delete D[k]; ch = true; }
  const days = date ? [date] : [xDay(), new Date(now - 21 * 36e5).toISOString().slice(0, 10)].filter((x, i, A) => A.indexOf(x) === i);
  for (const day of days) {
    let L = []; try { L = await apiJ("/fixtures?date=" + day + "&timezone=Europe/Istanbul", env); } catch (e) { continue; }
    for (const f of L || []) {
      if (n >= (date ? 12 : 2)) break;
      const id = f.fixture.id; if (D[id] || !mrWant(f) || !/^(FT|AET|PEN)$/.test(f.fixture.status.short)) continue;
      if (!date && now - f.fixture.timestamp * 1000 > 30 * 36e5) continue;
      if (now - f.fixture.timestamp * 1000 < 118 * 60000) continue; // statistieken even laten bijwerken
      let d = f; try { d = (await apiJ("/fixtures?id=" + id, env))[0] || f; } catch (e) {}
      if (await mrPublish(env, d)) { D[id] = now; ch = true; n++; }
    }
  }
  if (ch) await ffKv(env, "mr", D);
  return { n };
}
// ---- Zuid-Amerika: uitslagtweets in het Spaans/Portugees voor grote clubs (avond daar = nacht bij ons) ----
const SALG = { 88: ["nl", "Eredivisie", "#Eredivisie"], 90: ["nl", "KNVB Beker", "#KNVBbeker"], 128: ["es", "Liga Profesional", "#LigaProfesional"], 13: ["es", "Copa Libertadores", "#Libertadores"], 11: ["es", "Copa Sudamericana", "#Sudamericana"], 71: ["pt", "Brasileirão", "#Brasileirão"], 73: ["pt", "Copa do Brasil", "#CopaDoBrasil"] };
const NLBIG = /^(Ajax|PSV|Feyenoord|AZ Alkmaar|AZ$|FC Twente|Twente|FC Utrecht|Utrecht)/i;
const SABIG = /^(Boca Juniors|River Plate|Racing Club|Independiente|San Lorenzo|Estudiantes|V[eé]lez|Rosario Central|Newell|Flamengo|Palmeiras|Corinthians|S[aã]o Paulo|Santos|Fluminense|Gr[eê]mio|Internacional|Atletico[- ]MG|Atl[eé]tico Mineiro|Botafogo|Vasco|Cruzeiro|Bahia)/i;
function xFTsa(f) {
  const [lang, ln, ht0] = SALG[f.league.id], h = f.teams.home.name, a = f.teams.away.name, G = xGoals(f), ht = f.score && f.score.halftime, es = lang === "es", nl = lang === "nl";
  const fix = x => x.replace(/ \(k\.k\.\)/g, nl ? " (e.d.)" : es ? " (e.c.)" : " (contra)");
  const pen = f.score && f.score.penalty && f.score.penalty.home != null ? " (pen. " + f.score.penalty.home + "-" + f.score.penalty.away + ")" : "";
  const gh = f.goals.home | 0, ga = f.goals.away | 0, sd = f.fixture.id, W = gh > ga ? h : ga > gh ? a : "", Lo = W === h ? a : h;
  const lead = nl ? "🏁 Afgelopen" : es ? "🏁 Final del partido" : "🏁 Fim de jogo";
  const lines = [lead, h + " " + gh + "-" + ga + " " + a + pen];
  if (ht && ht.home != null) lines.push((nl ? "Rust: " : es ? "Entretiempo: " : "Intervalo: ") + ht.home + "-" + ht.away);
  lines.push("");
  if (G[f.teams.home.id].length) lines.push("⚽ " + h + ": " + fix(G[f.teams.home.id].join(", ")));
  if (G[f.teams.away.id].length) lines.push("⚽ " + a + ": " + fix(G[f.teams.away.id].join(", ")));
  const tags = xMT(h, a) + " " + ht0 + " " + xTag(h) + " " + xTag(a);
  return xFit(lines, 270 - tags.length - 4) + "\n\n" + tags;
}
async function xNL(env, P, note, sent) {
  const day = new Date(Date.now() + 1 * 36e5).toISOString().slice(0, 10);
  let L = []; try { L = await apiJ("/fixtures?date=" + day + "&timezone=Europe/Amsterdam", env); } catch (e) { return sent; }
  for (const f of L || []) {
    if (sent >= 2) break;
    if (![88, 90].includes(f.league.id)) continue;
    if (f.league.id === 90 && !NLBIG.test(f.teams.home.name || "") && !NLBIG.test(f.teams.away.name || "")) continue; // Eredivisie: alle clubs; beker: alleen de grote
    if (f.fixture.status.short === "HT" && !P["nlht" + f.fixture.id] && Date.now() - f.fixture.timestamp * 1000 < 90 * 60e3) { let d = f; try { d = (await apiJ("/fixtures?id=" + f.fixture.id, env))[0] || f; } catch (e) {} if (d.fixture.status.short === "HT") { try { await xPost(env, xHT(d, true)); sent++; } catch (e) {} } await note("nlht" + f.fixture.id); continue; }
    if (!/^(FT|AET|PEN)$/.test(f.fixture.status.short)) continue;
    const id = f.fixture.id; if (P["nl" + id]) continue;
    if (Date.now() - f.fixture.timestamp * 1000 > 5 * 36e5) { await note("nl" + id); continue; }
    let d = f; try { d = (await apiJ("/fixtures?id=" + id, env))[0] || f; } catch (e) {}
    try { await xPost(env, xFTsa(d)); sent++; } catch (e) { await ffKv(env, "xerr", { t: Date.now(), e: "nl " + String(e.message).slice(0, 200) }); }
    await note("nl" + id);
  }
  return sent;
}
async function xSA(env, P, note, sent) {
  const uh = new Date().getUTCHours(); if (!(uh >= 20 || uh < 7)) return sent; // alleen tijdens hun middag/avond
  const day = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); // Buenos Aires / São Paulo-datum
  let L = []; try { L = await apiJ("/fixtures?date=" + day + "&timezone=America/Sao_Paulo", env); } catch (e) { return sent; }
  for (const f of L || []) {
    if (sent >= 2) break;
    if (!SALG[f.league.id] || !/^(FT|AET|PEN)$/.test(f.fixture.status.short)) continue;
    if (!SABIG.test(f.teams.home.name || "") && !SABIG.test(f.teams.away.name || "")) continue;
    const id = f.fixture.id; if (P["sa" + id]) continue;
    if (Date.now() - f.fixture.timestamp * 1000 > 5 * 36e5) { await note("sa" + id); continue; }
    let d = f; try { d = (await apiJ("/fixtures?id=" + id, env))[0] || f; } catch (e) {}
    try { await xPost(env, xFTsa(d)); sent++; } catch (e) { await ffKv(env, "xerr", { t: Date.now(), e: "sa " + String(e.message).slice(0, 200) }); }
    await note("sa" + id);
  }
  return sent;
}
async function xAuto(env) {
  if (!env.X_CLIENT_ID || !env.CHAT || !env.API_KEY) return;
  await xLoFill(env);
  const mi = new Date().getUTCMinutes(); if (mi % 3 !== 0 || mi % 20 < 3) return;
  const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const tok = await ffKv(env, "xtok"); if (!tok || !tok.rt) return;
  const P = (await ffKv(env, "xp")) || {}, now = Date.now(); let sent = 0, ch = false;
  for (const k of Object.keys(P)) if (now - P[k] > 4 * 864e5) { delete P[k]; ch = true; }
  const note = async (k) => { P[k] = now; ch = true; };
  try {
    const day = xDay(), L = await apiJ("/fixtures?date=" + day + "&timezone=Europe/Istanbul", env);
    // alle Turkse clubs (Süper Lig, 1./2./3. Lig) + Europese wedstrijden van Turkse clubs
    const mine = L.filter(xTRK);
    // 1) uitslagen (max 2 per stap; alleen recent afgelopen). Na middernacht TSİ ook de wedstrijden van gisteren (23:00-aftrap eindigt na 00:00), grote Turkse clubs eerst
    let mineY = []; if (new Date(now + 3 * 36e5).getUTCHours() < 6) { try { const yd = new Date(now + 3 * 36e5 - 864e5).toISOString().slice(0, 10); mineY = ((await apiJ("/fixtures?date=" + yd + "&timezone=Europe/Istanbul", env)) || []).filter(xTRK).sort((a, b) => ([a.teams.home, a.teams.away].some(t => XBIG.has(t.id)) ? 0 : 1) - ([b.teams.home, b.teams.away].some(t => XBIG.has(t.id)) ? 0 : 1)); } catch (e) {} }
    for (const f of [...mineY, ...mine]) {
      if (sent >= 2) break;
      const id = f.fixture.id; if (P["ft" + id] || !/^(FT|AET|PEN)$/.test(f.fixture.status.short)) continue;
      if (now - f.fixture.timestamp * 1000 > 6 * 36e5) { await note("ft" + id); continue; } // te oud (bv. eerste keer aanzetten)
      if (XLO[f.league.id] && !(await xLoOk(env))) { await note("ft" + id); continue; }
      const d = (await apiJ("/fixtures?id=" + id, env))[0] || f;
      try { await xPost(env, xFT(d)); await note("ft" + id); sent++; if (XLO[f.league.id]) await xLoInc(env); } catch (e) { await ffKv(env, "xerr", { t: now, e: "ft " + String(e.message).slice(0, 200) }); }
    }
    // 1b) devre arası: Süper Lig + Turkse clubs in Europa (max 2 per stap)
    for (const f of mine) {
      if (sent >= 2) break;
      const id = f.fixture.id; if (P["ht" + id] || f.fixture.status.short !== "HT") continue;
      if (now - f.fixture.timestamp * 1000 > 90 * 60000) { await note("ht" + id); continue; }
      if (XLO[f.league.id] && !(await xLoOk(env))) { await note("ht" + id); continue; }
      const d = (await apiJ("/fixtures?id=" + id, env))[0] || f; if (d.fixture.status.short !== "HT") continue;
      try { await xPost(env, xHT(d)); await note("ht" + id); sent++; if (XLO[f.league.id]) await xLoInc(env); } catch (e) { await note("ht" + id); await ffKv(env, "xerr", { t: now, e: "ht " + String(e.message).slice(0, 200) }); }
    }
    // 2) opstellingen ~1 uur vooraf: Turkse clubs EERST (FB, GS, BJK, TS, dan andere Turkse clubs), daarna overige CL-duels
    const TRC = /Fenerbah|Galatasaray|Be[sş]ikta[sş]|Trabzon|Ba[sş]ak[sş]ehir|Samsunspor|G[oö]ztepe|Kas[ıi]mpa[sş]a|Rizespor|Konyaspor|Alanyaspor|Antalyaspor|Kayserispor|Sivasspor|Eyüpspor|Gaziantep|Kocaelispor|Gen[cç]lerbirli[gğ]i/i;
    const prio = f => [f.teams.home, f.teams.away].some(t => t.id === 611) ? 0 : [f.teams.home, f.teams.away].some(t => XBIG.has(t.id)) ? 1 : [f.teams.home, f.teams.away].some(t => TRC.test(t.name || "")) ? 2 : 3;
    const SD = (await ffKv(env, "xlu")) || {}; let sdc = false;
    const loBig = L.filter(f => XLO[f.league.id] && (XLOTOP.test(f.teams.home.name || "") || XLOTOP.test(f.teams.away.name || ""))); // lagere liga's: alleen de 6 grote clubs
    for (const f of mine.concat(loBig).sort((a, b) => prio(a) - prio(b) || a.fixture.timestamp - b.fixture.timestamp)) {
      if (sent >= 2) break;
      const id = f.fixture.id, t = f.fixture.timestamp * 1000; if (P["lu" + id] || !["NS", "1H"].includes(f.fixture.status.short) || t - now > 80 * 60000 || now - t > 12 * 60000) continue;
      const tr = prio(f) < 3, big = prio(f) < 2 || (f.league.id === 203 && [f.teams.home, f.teams.away].some(t => /^Amed/i.test(t.name || "")));
      if (XLO[f.league.id] && !XLOFAN.test(f.teams.home.name || "") && !XLOFAN.test(f.teams.away.name || "")) continue; // lagere liga's: opstellingen alleen grote traditieclubs
      if (f.league.id !== 203 && !tr && f.league.id !== 2 && !XLO[f.league.id]) continue;
      let lu = null, le = ""; try { lu = await apiJ("/fixtures/lineups?fixture=" + id, env); } catch (e) { le = String(e.message).slice(0, 120); }
      const sk = "lu" + id, st = SD[sk] || { n: 0 };
      if (!lu || lu.length < 2 || !(lu[0].startXI || []).length || !(lu[1].startXI || []).length) { const m = new Date(now + 3 * 36e5).toISOString().slice(11, 16) + " " + (le || "kadro henüz yok (" + (lu ? lu.length : 0) + ")"); if (st.e !== m) { st.e = m; SD[sk] = st; sdc = true; } continue; }
      try { const [t1, t2] = xLU(f, lu); const r = await xPost(env, t1); if (r && r.id) { try { await xPost(env, t2, r.id); } catch (e) {} } st.ok = (r && r.id) || 1; st.e = ""; await note("lu" + id); sent++; }
      catch (e) { st.n++; st.e = String(e.message).slice(0, 200); await ffKv(env, "xerr", { t: now, e: "lu " + f.teams.home.name + "-" + f.teams.away.name + " " + st.e }); if (st.n >= 6) await note("lu" + id); }
      SD[sk] = st; sdc = true;
    }
    if (sdc) { for (const k of Object.keys(SD)) if (!mine.concat(loBig).some(f => "lu" + f.fixture.id === k)) delete SD[k]; await ffKv(env, "xlu", SD); }
    // 1b) Zuid-Amerika (Spaans/Portugees)
    try { sent = await xSA(env, P, note, sent); } catch (e) {}
    try { sent = await xNL(env, P, note, sent); } catch (e) {}
    // Eredivisie (alle clubs) + KNVB Beker (grote clubs): rust en eindstand in het Nederlands (gebruiker 18-12-2026)
    // 2-) maçbülteni om ~11:00 TSİ op dagen met Süper Lig / Europese / bekerduels (1 tweet, zo nodig 1 antwoord)
    { const hr = new Date(now + 3 * 36e5).getUTCHours(), kb = (day === "2026-12-17" ? "bulR3" : "bul") + day; // 17-12: bülten opnieuw (eerste poging mislukte door subrequest-limiet)
      if (sent < 2 && !P[kb] && hr >= 11 && hr < 14) {
        const BL = { 203: "🇹🇷 Süper Lig", 2: "🏆 Şampiyonlar Ligi", 3: "🇪🇺 Avrupa Ligi", 848: "🇪🇺 Konferans Ligi", 206: "🏆 Türkiye Kupası" };
        const TOPB = new Set([541, 529, 530, 50, 42, 40, 33, 49, 47, 505, 489, 496, 492, 497, 85, 81, 80, 91]);
        Object.assign(BL, { 39: "🏴 Premier League", 140: "🇪🇸 La Liga", 135: "🇮🇹 Serie A", 61: "🇫🇷 Ligue 1" });
        const hasLo = L.some(f => XLO[f.league.id] && f.fixture.status.short === "NS");
        const ms = L.filter(f => BL[f.league.id] && f.fixture.status.short === "NS" && ([203, 206, 2, 3, 848].includes(f.league.id) || TOPB.has(f.teams.home.id) || TOPB.has(f.teams.away.id))).sort((a, b) => a.fixture.timestamp - b.fixture.timestamp);
        if (ms.length || hasLo) {
          const OD = {}; { const M = (await ffKv(env, "od:" + new Date(now + 3 * 36e5).toISOString().slice(0, 10))) || {}; for (const f of ms) if (M[f.fixture.id]) OD[f.fixture.id] = M[f.fixture.id]; }
          const lines = []; let lastL = null;
          const tk = f => new Date(f.fixture.timestamp * 1000 + 3 * 36e5).toISOString().slice(11, 16);
          for (const lid of [203, 206, 2, 3, 848, 39, 140, 135, 61]) { const g = ms.filter(f => f.league.id === lid); if (!g.length) continue; lines.push("", BL[lid]); for (const f of g) { const od = OD[f.fixture.id]; lines.push(tk(f) + " " + f.teams.home.name + " - " + f.teams.away.name + (od ? " | " + od.join(" · ") : "")); } }
          const dl = new Date(now + 3 * 36e5), AY = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
          if (!ms.length) lines.push("", "Bugün alt liglerde maçlar var 👇");
          const dg = dl.getUTCDate() + " " + AY[dl.getUTCMonth()], head = pk(["Günaydın! ☀️ Bugün sahada neler var, " + dg + ":", "📅 Bugünün maç programı (" + dg + "):", dg + " · Bugün izlenecek maçlar 👇", "Bugün kimler sahada? ⚽ " + dg + " programı:"], dl.getUTCDate()) + (Object.keys(OD).length ? "\n💹 Oranlar: ev sahibi · beraberlik · deplasman" : ""), tags = "";
          const t1 = xFit([head, ...lines], 280 - tags.length - 2) ; const used = t1.split("\n").length - 1, rest = lines.slice(used).filter((x, i, A) => !(x === "" && i === 0));
          try { const bim = await xAutoImg(env, "b-" + day); const r = await xPost(env, t1 + tags, null, bim ? [bim] : null); sent++; let last = r && r.id; if (rest.length && last) { try { const r2 = await xPost(env, "Devamı:\n" + xFit(rest, 265), last); if (r2 && r2.id) last = r2.id; } catch (e) {} }
            const lo = []; // alt ligler krijgen nu een eigen tweet met görsel (2-b)
            if (lo.length && last) { const ll = []; for (const nm of ["2. Lig", "3. Lig"]) { const g = lo.filter(f => XLO[f.league.id][0] === nm); if (!g.length) continue; ll.push("", "🇹🇷 " + nm); for (const f of g) ll.push(tk(f) + " " + f.teams.home.name + " - " + f.teams.away.name); }
              let rem = ll, n = 0; while (rem.length && n < 3) { const hd = n ? "Alt ligler, devamı:" : pk(["Alt liglerde de bugün maç var 👇", "2. ve 3. Lig'de bugünün programı:", "Alt ligleri takip edenler için bugünün maçları:"], dl.getUTCDate()); const t = xFit([hd, ...rem], 270); const used = t.split("\n").length - 1; if (used <= 0) break; rem = rem.slice(used); while (rem.length && rem[0] === "") rem = rem.slice(1); try { const rr = await xPost(env, t, last); if (rr && rr.id) last = rr.id; } catch (e) { break; } n++; } }
          } catch (e) { await ffKv(env, "xerr", { t: now, e: "bul " + String(e.message).slice(0, 200) }); }
        }
        await note(kb);
      } }
    // 2-b) alt ligler: programma met görsel (l = 1.+2. Lig, k = 3. Lig), ~11:00-14:00 TSİ, link naar de competitiepagina
    { const hr = new Date(now + 3 * 36e5).getUTCHours(), tk = f => new Date(f.fixture.timestamp * 1000 + 3 * 36e5).toISOString().slice(11, 16);
      for (const [ty, ids, url, tg] of [["l", [204, 205], "tr-1-lig.html", "#1Lig #2Lig"], ["k", [552, 553, 554, 555], "tr-3-lig.html", "#3Lig"]]) {
        const kk = ty + "bul" + day; if (true) continue; // uit: gebruiker wil voor de lagere liga's alleen uitslagen + stand
        const g = L.filter(f => ids.includes(f.league.id) && f.fixture.status.short === "NS").sort((a, b) => a.fixture.timestamp - b.fixture.timestamp);
        if (!g.length) { await note(kk); continue; }
        const im = await xAutoImg(env, ty + "-" + day); if (!im && hr < 12) continue; // görsel nog niet klaar: even wachten
        const n1 = g.filter(f => f.league.id === 204).length, n2 = g.filter(f => f.league.id === 205).length, fav = g.filter(f => XLOFAN.test(f.teams.home.name || "") || XLOFAN.test(f.teams.away.name || "")).slice(0, 3);
        const L1 = ty === "l" ? ["📅 Alt liglerde bugün", "", ...(n1 ? ["Trendyol 1. Lig: " + n1 + " maç"] : []), ...(n2 ? ["Nesine 2. Lig: " + n2 + " maç"] : []), "", "İlk düdük " + tk(g[0]) + "'te (TSİ)."]
          : ["⚽ Nesine 3. Lig'de bugün " + g.length + " maç var", ...(fav.length ? ["", ...fav.map(f => tk(f) + " · " + f.teams.home.name + " - " + f.teams.away.name)] : ["", "İlk düdük " + tk(g[0]) + "'te (TSİ)."])];
        const txt = xFit(L1, 200) + "\n\nTüm maçlar ve canlı skor 👇\nhttps://scoreatlas.org/" + url + "\n\n" + tg;
        try { await xPost(env, txt, null, im ? [im] : null); sent++; } catch (e) { await ffKv(env, "xerr", { t: now, e: "lobul " + String(e.message).slice(0, 200) }); }
        await note(kk);
      } }
    // 2d) alt ligler: uitslagen + puan durumu als görsels (1 tweet per competitie, zodra alle wedstrijden klaar zijn)
    { const hr = new Date(now + 3 * 36e5).getUTCHours(), mi = new Date(now + 3 * 36e5).getUTCMinutes();
      { // zodra alle wedstrijden van die competitie vandaag klaar zijn en de görsel er is
        for (const [ty, ids, nm, url, tg, sts] of [["r0", [203], "Trendyol Süper Lig", "tr-super-lig.html", "#SüperLig", ["st-203"]], ["r1", [204], "Trendyol 1. Lig", "tr-1-lig.html", "#1Lig", ["st-204"]], ["r2", [205], "Nesine 2. Lig", "tr-2-lig.html", "#2Lig", ["st-205"]], ["r3", [552, 553, 554, 555], "Nesine 3. Lig", "tr-3-lig.html", "#3Lig", ["st-3a", "st-3b"]]]) {
          const kk = ty + "res" + day; if (P[kk] || sent >= 3) continue;
          const fin = L.filter(f => ids.includes(f.league.id) && /^(FT|AET|PEN)$/.test(f.fixture.status.short)), open = L.some(f => ids.includes(f.league.id) && !/^(FT|AET|PEN|PST|CANC|ABD|AWD|WO)$/.test(f.fixture.status.short));
          if (!fin.length) { if (hr >= 23) await note(kk); continue; } if (open) continue;
          const im = await xAutoImg(env, ty + "-" + day); if (!im) { if (hr === 23 && mi >= 40) await note(kk); continue; }
          const M = [im]; for (const sn of sts) { const x = await xAutoImg(env, sn + "-" + day); if (x) M.push(x); }
          let txt = "🏁 " + nm + "'de günün sonuçları ve güncel puan durumu 👇\n\nTüm maçlar: https://scoreatlas.org/" + url + "\n\n" + tg;
          if (ty === "r0") { const fs0 = fin.slice().sort((a, b) => a.fixture.timestamp - b.fixture.timestamp), ln = fs0.map(f => f.teams.home.name + " " + f.goals.home + "-" + f.goals.away + " " + f.teams.away.name), ht = fs0.map(f => xMT(f.teams.home.name, f.teams.away.name));
            const mk = (k, j) => "🏁 Trendyol Süper Lig'de günün sonuçları\n\n" + ln.slice(0, k).join("\n") + (k < ln.length ? "\n…" : "") + "\n\nGüncel puan durumu ve maç detayları 👇\nhttps://scoreatlas.org/" + url + "\n\n" + [tg, ...ht.slice(0, j)].join(" ");
            let k = ln.length, j = ht.length; txt = mk(k, j); while (txt.length > 275 && j > 0) txt = mk(k, --j); while (txt.length > 275 && k > 1) txt = mk(--k, 0); }
          try { await xPost(env, txt, null, M.slice(0, 4)); sent++; } catch (e) { await ffKv(env, "xerr", { t: now, e: "res " + String(e.message).slice(0, 200) }); }
          await note(kk);
        } } }
    // 2c) alt ligler: uitslagen van de dag (1x, ~21:00 TSİ, als draad)
    { const hr = new Date(now + 3 * 36e5).getUTCHours(), kl = "alt" + day;
      if (false && sent < 2 && !P[kl] && hr >= 21) { // vervangen door 2d (görsels)
        const fin = L.filter(f => XLO[f.league.id] && /^(FT|AET|PEN)$/.test(f.fixture.status.short)), open = L.some(f => XLO[f.league.id] && !/^(FT|AET|PEN|PST|CANC|ABD|AWD|WO)$/.test(f.fixture.status.short));
        if (fin.length && !open) {
          const ll = []; for (const nm of ["2. Lig", "3. Lig"]) { const g = fin.filter(f => XLO[f.league.id][0] === nm); if (!g.length) continue; ll.push("", "🇹🇷 " + nm); for (const f of g) ll.push(f.teams.home.name + " " + f.goals.home + "-" + f.goals.away + " " + f.teams.away.name); }
          const dl = new Date(now + 3 * 36e5), AY = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
          let rem = ll, last = null, n = 0;
          while (rem.length && n < 6) { const hd = n ? "Devamı:" : pk(["Alt liglerde günün sonuçları (" + dl.getUTCDate() + " " + AY[dl.getUTCMonth()] + "):", "2. ve 3. Lig'de bugün maçlar böyle bitti 🏁", "Alt liglerde gün tamamlandı, işte sonuçlar 👇"], dl.getUTCDate()); const t = xFit([hd, ...rem], n ? 270 : 255) + (n ? "" : ""); const used = t.split("\n").length - 1; if (used <= 0) break; rem = rem.slice(used); while (rem.length && rem[0] === "") rem = rem.slice(1);
            try { const rr = await xPost(env, n ? t : t + (rem.length ? "" : "\n\n#2Lig #3Lig"), last || undefined); if (rr && rr.id) last = rr.id; if (!n) sent++; } catch (e) { await ffKv(env, "xerr", { t: now, e: "alt " + String(e.message).slice(0, 200) }); break; } n++; }
          await note(kl);
        } else if (hr >= 23) await note(kl);
      } }
    // 2a) rustige dag (geen Süper Lig/Europees duel): max 2 uitslagtweets uit de top-5 competities, zonder link (goedkoop)
    if (sent < 2 && !mine.length) {
      const hr = new Date(now + 3 * 36e5).getUTCHours(), slot = hr >= 22 ? 2 : hr >= 18 ? 1 : 0; // ~18:00 en ~22:00 TSİ
      for (let q = 1; q <= slot && sent < 2; q++) {
        const kq = "qd" + day + "-" + q; if (P[kq]) continue;
        const TOPC = new Set([541, 529, 530, 50, 42, 40, 33, 49, 47, 157, 165, 168, 505, 489, 496, 492, 497, 85, 81]);
        const C = L.filter(f => QLG[f.league.id] && /^(FT|AET|PEN)$/.test(f.fixture.status.short) && !P["qf" + f.fixture.id])
          .map(f => ({ f, s: (TOPC.has(f.teams.home.id) ? 5 : 0) + (TOPC.has(f.teams.away.id) ? 5 : 0) + (f.goals.home | 0) + (f.goals.away | 0) + (now - f.fixture.timestamp * 1000 < 4 * 36e5 ? 2 : 0) }))
          .sort((x, y) => y.s - x.s);
        if (!C.length) break;
        const f0 = C[0].f; let d = f0; try { d = (await apiJ("/fixtures?id=" + f0.fixture.id, env))[0] || f0; } catch (e) {}
        try { await xPost(env, xFT(d)); sent++; } catch (e) { await ffKv(env, "xerr", { t: now, e: "quiet " + String(e.message).slice(0, 200) }); }
        await note(kq); await note("qf" + f0.fixture.id);
      }
    }
    // 2b) nieuw bericht uit het haberpaneel: titel + begin als tweet (max 1 per stap)
    if (sent < 2 && (await ffKv(env, "xnews")) === 1) { // uit: nieuws alleen tweeten als de eigenaar het vraagt (/x/post)
      let N = []; try { N = await (await env.CHAT.get(env.CHAT.idFromName("__news")).fetch("https://chat/nw-list")).json(); } catch (e) {}
      for (const x of (Array.isArray(N) ? N : [])) {
        const k = "nw" + (x.id || x.ts); if (P[k]) continue; if (x.au) { await note(k); continue; }
        if (!x.ts || now - x.ts > 2 * 36e5) { await note(k); continue; } // oude berichten niet alsnog tweeten
        const ti = String(x.t || "").replace(/^\s*Başlık\s*:\s*/i, "").trim(), body = String(x.b || "").replace(/^\s*(Metin)\s*:\s*/i, "").replace(/\*\*/g, "").replace(/\n+/g, " ").trim();
        let tx = "📰 " + ti + "\n\n", rest = 280 - tx.length - 16; let sn2 = body.slice(0, Math.max(0, rest)); if (body.length > sn2.length) sn2 = sn2.replace(/\s+\S*$/, "") + "…";
        tx += sn2 + "\n\n#ScoreAtlas";
        try { await xPost(env, tx.slice(0, 280)); sent++; } catch (e) { await ffKv(env, "xerr", { t: now, e: "news " + String(e.message).slice(0, 200) }); }
        await note(k); break;
      }
    }
    // 3) nachtoverzicht om ca. 00:05 TSİ voor de vorige dag
    const ist = new Date(now + 3 * 36e5), hh = ist.getUTCHours(), yday = new Date(now + 3 * 36e5 - 864e5).toISOString().slice(0, 10);
    if (((hh === 1 && ist.getUTCMinutes() >= 30) || (hh >= 2 && hh < 6)) && !P["sum" + yday] && sent < 2) {
      const Y = await apiJ("/fixtures?date=" + yday + "&timezone=Europe/Istanbul", env), lines = [];
      for (const lg of Object.keys(XSUM)) { const F = Y.filter(f => f.league.id === +lg && /^(FT|AET|PEN)$/.test(f.fixture.status.short)); if (!F.length) continue; lines.push("", XSUM[lg]); F.forEach(f => lines.push(f.teams.home.name + " " + f.goals.home + "-" + f.goals.away + " " + f.teams.away.name)); }
      if (lines.length) {
        const head = pk(["⚽ Bugün oynanan maçlar böyle bitti 👇", "🏁 Günün sonuçları (" + yday.split("-").reverse().join(".") + ") 👇"], +yday.slice(8)); // eigenaar: "bugün", niet "gece/dün"
        const parts = []; let cur = head;
        for (const l of lines) { if ((cur + "\n" + l).length > 270) { parts.push(cur); cur = l || "…"; } else cur += "\n" + l; }
        parts.push(cur + "\n\n#ScoreAtlas");
        const rim = await xAutoImg(env, "r-" + yday); let prev = null, k0 = 0; for (const pt of parts.slice(0, 6)) { const r = await xPost(env, pt, prev, !k0++ && rim ? [rim] : null); prev = r && r.id; if (!prev) break; }
      }
      await note("sum" + yday);
    }
  } catch (e) { await ffKv(env, "xerr", { t: now, e: String(e && e.message || e).slice(0, 300) }); }
  if (ch) await ffKv(env, "xp", P);
}

// ---- Snelle goaltweets voor grote wedstrijden (FB, GS, BJK, TS): elke minuut live-standen vergelijken
// ---- Maç sonu teknik direktör açıklamaları: AA spor-RSS, alleen koppen "X Teknik Direktörü Y: ..." over FB/GS/BJK/TS, na de wedstrijd ----
const XQT = /(Fenerbah[çc]e|Galatasaray|Be[şs]ikta[şs]|Trabzonspor)/i;
const XQPOST = /(maç[ıi]n ardından|maç sonrası|maçtan sonra|karşılaşmanın ardından|mücadelenin ardından|berabere|yendi|mağlup|kaybetti|galibiyet|yenildi)/i;
const xqDec = t => String(t || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]+>/g, "").trim();
// Persconferenties na wedstrijden van FB/GS/BJK/TS: citaten uit tweets van grote sportkanalen (X recent search),
// zodra de wedstrijd ~10 min afgelopen is. Eigen opbouw (wie, welke wedstrijd, uitslag, citaat), groene citaatkaart (img/auto/q-ID.jpg), geen bronvermelding.
const XQSRC = ["beINSPORTS_TR", "trtspor", "aspor", "ntvspor", "fanatikcomtr", "sporx", "tivibuspor"];
const XQCL = [[611, "Fenerbahçe", "Fenerbah[çc]e", "#Fenerbahçe"], [645, "Galatasaray", "Galatasaray", "#Galatasaray"], [549, "Beşiktaş", "Be[şs]ikta[şs]", "#Beşiktaş"], [998, "Trabzonspor", "Trabzonspor", "#Trabzonspor"]];
const XQROLE = "(Teknik Direktörü|teknik direktörü|Yardımcı Antrenörü|yardımcı antrenörü|Yardımcı Antrenör|Başkanı|başkanı)";
function xqParse(tx, cre, coach) {
  tx = String(tx || "").normalize("NFC").replace(/https?:\/\/\S+/g, "").replace(/[#@]\S+/g, "").replace(/\s+\n/g, "\n").trim();
  const nm = "([A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+){0,2})";
  let who = "", role = ""; const m = new RegExp("(?:" + cre + ")(?:['’](?:n[iı]n|un|ün|in|ın|de|da|te|ta))?\\s+" + XQROLE + "\\s+" + nm).exec(tx);
  if (m) { role = /Yardımcı/i.test(m[1]) ? "Yardımcı Antrenör" : /Başkan/i.test(m[1]) ? "Başkan" : "Teknik Direktör"; who = m[2]; }
  else if (coach) { // 18-12-2026: hoofdletters/accenten maakten dat trainersuitspraken (bv. "EMRE BELÖZOĞLU") gemist werden
    const sn = coach.normalize("NFC").split(/\s+/).pop(); const c = new RegExp("([A-ZÇĞİÖŞÜa-zçğıöşü]+\\s+)?" + sn.replace(/[.*+?^${}()|[\]\\]/g, "") + "(?![a-zçğıöşü])", "iu").exec(tx);
    if (c && sn.length > 2) { const tc = w => w.charAt(0).toLocaleUpperCase("tr") + w.slice(1).toLocaleLowerCase("tr"); let ws = c[0].trim().split(/\s+/); if (ws.length > 1 && !/^[A-ZÇĞİÖŞÜ]/.test(ws[0])) ws = ws.slice(1); who = ws.map(w => w === w.toLocaleUpperCase("tr") || w === w.toLocaleLowerCase("tr") ? tc(w) : w).join(" "); role = "Teknik Direktör"; } }
  if (!who) return null;
  let qs = [...tx.matchAll(/[“"]([^“”"]{30,500})[”"]/g)].map(x => x[1].trim());
  if (!qs.length) { const c = new RegExp(who.split(/\s+/).pop() + "[^:\\n]{0,40}:\\s*([\\s\\S]{40,500})").exec(tx); if (c) qs = [c[1].trim()]; }
  if (!qs.length) return null; qs.sort((a, b) => b.length - a.length);
  let q = qs[0]; if (qs[1] && q.length + qs[1].length < 420) q += " " + qs[1];
  q = q.replace(/\s+/g, " ").replace(/^[-–:\s]+/, "").trim(); if (q.length < 40) return null;
  return { who, role, q };
}
// Weekoverzicht / losse grafiektweets: manifest https://scoreatlas.org/img/auto/wk.json = [{ id, txt, imgs: [naam zonder .jpg] }]
// (geschreven door de gfx-workflow of handmatig); elk id wordt één keer getweet met max. 4 afbeeldingen
// Eigen bezoeken van de eigenaar niet meetellen: adres (gehasht) van wie het paneel gebruikt, 3 dagen geldig
async function meH(ip) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("sa-me:" + ip)); return [...new Uint8Array(d)].slice(0, 8).map(x => x.toString(16).padStart(2, "0")).join(""); }
async function meMark(env, ip) { if (!ip) return; const h = await meH(ip), M = (await ffKv(env, "meip")) || {}, now = Date.now(); if (M[h] && now - M[h] < 36e5) return; for (const k in M) if (now - M[k] > 3 * 864e5) delete M[k]; M[h] = now; await ffKv(env, "meip", M); }
async function meIs(env, ip) { if (!ip) return false; const M = (await ffKv(env, "meip")) || {}, t = M[await meH(ip)]; return !!t && Date.now() - t < 3 * 864e5; }
const TBP = ["/teams?id=", "/players/squads?team=", "/teams/seasons?team=", "/leagues?team="];
async function tbBuild(env, tid) { const p = {}; await Promise.all(TBP.map(async k => { try { p[k + tid] = await apiJ(k + tid, env); } catch (e) {} }));
  if (Object.keys(p).length < TBP.length) { const O = await ffKv(env, "tb:" + tid).catch(() => null); for (const k of TBP) if (!p[k + tid] && O && O.v && O.v.p && O.v.p[k + tid]) p[k + tid] = O.v.p[k + tid]; }
  const v = { p }; if (Object.keys(p).length >= 2) await ffKv(env, "tb:" + tid, { t: Date.now(), v }); return v; }
// ---- Maç önü-bundel: alles voor het tabblad in één antwoord, centraal bewaard (DO) = snel in elk datacenter ----
function f10calc(tid,fin,D){const o={n:fin.length,h1f:0,h1a:0,h2f:0,h2a:0,pf:0,pfs:0,pa:0,pas:0,cf:0,ca:0,cn:0};
fin.forEach(f=>{const hm=f.teams.home.id==tid,H=f.score.halftime,T=f.score.fulltime,a1=hm?H.home:H.away,b1=hm?H.away:H.home;o.h1f+=a1;o.h1a+=b1;o.h2f+=(hm?T.home:T.away)-a1;o.h2a+=(hm?T.away:T.home)-b1});
if(fin.length){
D.forEach(f=>{(f.events||[]).forEach(e=>{if(e.type!="Goal"||(e.time&&e.time.elapsed>120)||/shootout/i.test(e.comments||""))return;const my=e.team&&e.team.id==tid,sc=/^Penalty$/i.test(e.detail||""),ms=/missed penalty/i.test(e.detail||"");if(!sc&&!ms)return;if(my){o.pf++;if(sc)o.pfs++}else{o.pa++;if(sc)o.pas++}});
let a=null,b=null;(f.statistics||[]).forEach(z=>{const v=(z.statistics||[]).find(q=>q.type=="Corner Kicks");if(v&&v.value!=null){if(z.team&&z.team.id==tid)a=+v.value;else b=+v.value}});if(a!=null&&b!=null){o.cf+=a;o.ca+=b;o.cn++}});o.lu=[];D.slice().sort((x,y)=>y.fixture.timestamp-x.fixture.timestamp).forEach(f=>{if(o.lu.length>=3)return;const L=(f.lineups||[]).find(z=>z.team&&z.team.id==tid);if(L&&(L.startXI||[]).length>=9&&L.startXI.every(x=>x.player&&x.player.grid))o.lu.push({f:L.formation||"",x:L.startXI.map(x=>({id:x.player.id,name:x.player.name,number:x.player.number,pos:x.player.pos,grid:x.player.grid}))})})}
return o}
const PREF = ["FT", "AET", "PEN"];
// onvolledige bundel (API-limiet tijdens het klaarzetten): niet als "vers" tellen en nooit over een volledige heen schrijven
const preInc = C => Object.keys((C && C.s) || {}).filter(k => k.startsWith("f10b:")).length < 2;
async function preBuild(env, fid) {
  const F = ((await capi(env, "/fixtures?id=" + fid, 600)) || [])[0]; if (!F || !F.teams) return null;
  const h = F.teams.home.id, a = F.teams.away.id, L = F.league.id, S = F.league.season, p = {}, s = {}, R = {}, DL = {};
  const P = [["/injuries?fixture=" + fid, 3600], ["/fixtures/headtohead?h2h=" + h + "-" + a + "&last=5", 21600], ["/standings?league=" + L + "&season=" + S, 600], ["/standings?team=" + h + "&season=" + S, 1800], ["/standings?team=" + a + "&season=" + S, 1800]];
  await Promise.all([...P.map(async ([k, t]) => { try { p[k] = await capi(env, k, t); } catch (e) {} }), ...[h, a].map(async t => { try {
    const L10 = (await capi(env, "/fixtures?team=" + t + "&last=10", 1800)) || [];
    const f5 = L10.filter(f => PREF.includes(f.fixture.status.short) && f.goals && f.goals.home != null).sort((x, y) => (x.fixture.timestamp || 0) - (y.fixture.timestamp || 0)).slice(-5).map(f => { const hm = f.teams.home.id == t, g = hm ? f.goals.home : f.goals.away, q = hm ? f.goals.away : f.goals.home; return g > q ? "W" : g < q ? "L" : "D"; });
    if (f5.length) s["f5:" + t] = f5;
    const fin = L10.filter(f => PREF.includes(f.fixture.status.short) && f.score && f.score.halftime && f.score.fulltime && f.score.halftime.home != null && f.score.fulltime.home != null);
    let D = []; if (fin.length) { try { D = (await capi(env, "/fixtures?ids=" + fin.map(f => f.fixture.id).join("-"), 21600)) || []; } catch (e) {} }
    s["f10b:" + t] = f10calc(t, fin, D);
    p["/fixtures?team=" + t + "&last=10"] = L10.map(f => ({ fixture: { id: f.fixture.id, date: f.fixture.date, timestamp: f.fixture.timestamp, status: { short: f.fixture.status.short } }, league: { id: f.league.id, name: f.league.name }, teams: { home: { id: f.teams.home.id, name: f.teams.home.name, logo: f.teams.home.logo }, away: { id: f.teams.away.id, name: f.teams.away.name, logo: f.teams.away.logo } }, goals: f.goals, score: { halftime: f.score && f.score.halftime } }));
    { const C = {}; for (const f of L10) { const lg = f.league || {}; if ([1, 2, 3, 4, 5, 6, 9, 10, 15, 531, 848].includes(lg.id) || /cup|kupa|copa|coupe|pokal|beker|ta[cç]a|trophy|shield|friendl|super ?cup|play-?off/i.test(lg.name || "")) continue; const k = lg.id; C[k] = C[k] || [0, lg.id, lg.name, lg.country]; C[k][0]++; } const b = Object.values(C).sort((x, y) => y[0] - x[0])[0]; DL[t] = b ? [b[1], b[2], b[3]] : null; }
    R[t] = L10.filter(f => PREF.includes(f.fixture.status.short) && f.goals && f.goals.home != null).sort((x, y) => (y.fixture.timestamp || 0) - (x.fixture.timestamp || 0)).slice(0, 10).map(f => { const hm = f.teams.home.id == t, ht = (f.score && f.score.halftime) || {}; return [hm ? f.goals.home : f.goals.away, hm ? f.goals.away : f.goals.home, ht.home == null ? -1 : (hm ? ht.home : ht.away), ht.away == null ? -1 : (hm ? ht.away : ht.home), hm ? 1 : 0]; });
  } catch (e) {} })]);
  const v = { t: Date.now(), p, s, v2: 1, v3: 1, v4: 1 };
  if (JSON.stringify(v).length > 120000) { delete p["/standings?team=" + h + "&season=" + S]; delete p["/standings?team=" + a + "&season=" + S]; }
  if (JSON.stringify(v).length > 120000) delete p["/standings?league=" + L + "&season=" + S];
  try { const O = preInc(v) ? await ffKv(env, "pre:" + fid) : null; if (O && O.p && !preInc(O) && v.t - O.t < 2 * 864e5) return O; await ffKv(env, "pre:" + fid, v); } catch (e) {}
  if (F.fixture.status.short === "NS" && R[h] && R[a]) { try { const A = await anlGet(env);
    A[fid] = { ts: (F.fixture.timestamp || 0) * 1000, lg: [L, F.league.name, F.league.country, F.league.logo], h: [h, F.teams.home.name, F.teams.home.logo, R[h], DL[h]], a: [a, F.teams.away.name, F.teams.away.logo, R[a], DL[a]] };
    await anlPut(env, A); } catch (e) {} }
  return v;
}
// Analiz-opslag: in stukken (meer dan 120 kB mogelijk), met terugval op de oude sleutel
async function anlGet(env) { try { const b = await blGet(env, "anlx"); if (b && b.txt) return JSON.parse(b.txt); } catch (e) {} return (await ffKv(env, "anl").catch(() => null)) || {}; }
async function anlPut(env, A) { const now = Date.now(); for (const k in A) if (!A[k] || A[k].ts < now - 3 * 36e5) delete A[k]; await blPut(env, "anlx", JSON.stringify(A)); }
function anlRowsW(L10, t) { const C = {}; for (const f of L10) { const lg = f.league || {}; if ([1, 2, 3, 4, 5, 6, 9, 10, 15, 531, 848].includes(lg.id) || /cup|kupa|copa|coupe|pokal|beker|ta[cç]a|trophy|shield|friendl|super ?cup|play-?off/i.test(lg.name || "")) continue; const k = lg.id; C[k] = C[k] || [0, lg.id, lg.name, lg.country]; C[k][0]++; } const b = Object.values(C).sort((x, y) => y[0] - x[0])[0];
  const R = L10.filter(f => PREF.includes(f.fixture.status.short) && f.goals && f.goals.home != null).sort((x, y) => (y.fixture.timestamp || 0) - (x.fixture.timestamp || 0)).slice(0, 10).map(f => { const hm = f.teams.home.id == t, ht = (f.score && f.score.halftime) || {}; return [hm ? f.goals.home : f.goals.away, hm ? f.goals.away : f.goals.home, ht.home == null ? -1 : (hm ? ht.home : ht.away), ht.away == null ? -1 : (hm ? ht.away : ht.home), hm ? 1 : 0]; });
  return { R, DL: b ? [b[1], b[2], b[3]] : null }; }
// Bülten-dekking: alle competities met odds-bülten (breder dan PREL), 2 wedstrijden per ronde, alleen 2 lichte API-verzoeken per wedstrijd
// Geen enkele gok-/oddsinhoud in tweets (wens eigenaar, 18-12-2026): geen oranlar, geen analyses/voorspellingen
const XNOBET = false; // 18-12-2026 avond: analyses en oranlar weer aan op verzoek, niet meer uitzetten
async function anlWarm(env) {
  const st = (await ffKv(env, "anlw")) || { q: [], t: 0 }, now = Date.now();
  if (!st.q.length && now - st.t > 30 * 6e4) { st.t = now; const A = await anlGet(env), ids = [];
    for (const off of [0, 1, 2]) { const d = new Date(now + 3 * 36e5 + off * 864e5).toISOString().slice(0, 10); let L = []; try { L = (await capi(env, "/fixtures?date=" + d + "&timezone=Europe/Istanbul", 900)) || []; } catch (e) {}
      for (const f of L) { const ts = (f.fixture.timestamp || 0) * 1000; if (A[f.fixture.id] || f.fixture.status.short !== "NS" || ts < now + 10 * 6e4 || ts - now > 50 * 36e5) continue; if (!ANLX.has(f.league.id)) continue;
        ids.push([ts, f.fixture.id, f.league.id, f.league.name, f.league.country, f.league.logo, f.teams.home.id, f.teams.home.name, f.teams.home.logo, f.teams.away.id, f.teams.away.name, f.teams.away.logo]); } }
    st.q = ids.sort((x, y) => x[0] - y[0]).slice(0, 400); }
  if (!st.q.length) { await ffKv(env, "anlw", st); return; }
  const A = await anlGet(env); let n = 0, ch = false;
  while (st.q.length && n < 4) { const q = st.q.shift(); if (A[q[1]]) continue; n++;
    try { const [Lh, La] = await Promise.all([q[6], q[9]].map(t => capi(env, "/fixtures?team=" + t + "&last=10", 21600).catch(() => null)));
      if (!Lh || !La) continue; const H = anlRowsW(Lh, q[6]), Aw = anlRowsW(La, q[9]); if (H.R.length < 3 || Aw.R.length < 3) continue;
      A[q[1]] = { ts: q[0], lg: [q[2], q[3], q[4], q[5]], h: [q[6], q[7], q[8], H.R, H.DL], a: [q[9], q[10], q[11], Aw.R, Aw.DL] }; ch = true; } catch (e) {} }
  if (ch) await anlPut(env, A); await ffKv(env, "anlw", st);
}
// komende wedstrijden (30 u) van gevolgde competities vooraf klaarzetten: 2 per minuut, ververst na 4 u
const PREL = new Set([203, 204, 205, 206, 2, 3, 848, 39, 140, 135, 78, 61, 88, 94]);
const ANLX = new Set([...PREL, 552, 553, 207, 218, 197, 119, 113, 103, 106, 345, 210, 286, 333, 235, 307, 253, 71, 128, 262, 40, 141, 136, 79, 62, 89, 95, 41, 42, 43, 80, 120, 137, 172, 271, 283, 318, 332, 373, 383, 188, 98, 292, 169, 90, 144, 179, 1, 4, 5, 9, 10, 15]);
async function preWarm(env) {
  const st = (await ffKv(env, "prew")) || { q: [], t: 0 }, now = Date.now();
  if (!st.q.length && now - st.t > 30 * 6e4) { st.t = now; const ids = [];
    for (const off of [0, 1, 2]) { const d = new Date(now + off * 864e5).toISOString().slice(0, 10); let L = []; try { L = (await capi(env, "/fixtures?date=" + d, 900)) || []; } catch (e) {}
      for (const f of L) { const ts = (f.fixture.timestamp || 0) * 1000; if ((PREL.has(f.league.id) || (f.league.id > 550 && f.league.id < 600 && f.league.country === "Turkey")) && f.fixture.status.short === "NS" && ts > now && ts - now < 48 * 36e5) ids.push([ts, f.fixture.id]); } }
    st.q = ids.sort((x, y) => x[0] - y[0]).map(x => x[1]).slice(0, 160); }
  let n = 0; while (st.q.length && n < 3) { const fid = st.q.shift(); const C = await ffKv(env, "pre:" + fid); if (C && C.v4 && !preInc(C) && now - C.t < 4 * 36e5) continue; n++; try { await preBuild(env, fid); } catch (e) {} }
  await ffKv(env, "prew", st); return n;
}
// populaire teams vooraf klaarzetten (1 per minuut, alleen als verouderd)
const TBWARM = [611, 645, 549, 998, 564, 541, 529, 530, 50, 33, 40, 42, 49, 47, 157, 165, 85, 496, 505, 489, 492, 194, 211, 212];
async function tbWarm(env) { const i = Math.floor(Date.now() / 6e4) % TBWARM.length, tid = TBWARM[i]; const C = await ffKv(env, "tb:" + tid); if (C && Date.now() - C.t < 10 * 36e5) return; await tbBuild(env, tid); }
// Peiling "Maçın adamı kim?" na wedstrijden van FB/GS/BJK/TS: 4 best beoordeelde spelers, 24 uur open
// Hakem tweet: zodra de scheidsrechter van een wedstrijd van FB/GS/BJK/TS bekend is (API), één tweet (elk uur gecontroleerd)
const XREFTR = { Portugal: "Portekiz", Spain: "İspanya", Germany: "Almanya", England: "İngiltere", Italy: "İtalya", France: "Fransa", Netherlands: "Hollanda", Poland: "Polonya", Romania: "Romanya", Slovenia: "Slovenya", Croatia: "Hırvatistan", Serbia: "Sırbistan", Sweden: "İsveç", Norway: "Norveç", Denmark: "Danimarka", Scotland: "İskoçya", Belgium: "Belçika", Switzerland: "İsviçre", Austria: "Avusturya", Greece: "Yunanistan", Israel: "İsrail", Ukraine: "Ukrayna", Hungary: "Macaristan", "Czech Republic": "Çekya", Slovakia: "Slovakya", Lithuania: "Litvanya", Georgia: "Gürcistan", Cyprus: "Kıbrıs", Turkey: "Türkiye", "Türkiye": "Türkiye", Estonia: "Estonya", Finland: "Finlandiya", Bulgaria: "Bulgaristan", Russia: "Rusya", Ireland: "İrlanda", Wales: "Galler", Kazakhstan: "Kazakistan" };
const XLGN = { 203: "Trendyol Süper Lig", 2: "UEFA Şampiyonlar Ligi", 3: "UEFA Avrupa Ligi", 848: "UEFA Konferans Ligi", 206: "Türkiye Kupası" };
async function xRef(env) {
  if (!env.X_CLIENT_ID || !env.API_KEY) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(), S = (await ffKv(env, "xref")) || { t: 0, d: {} }; if (now - (S.t || 0) < 55 * 6e4) return; S.t = now;
  for (const k of Object.keys(S.d)) if (now - S.d[k] > 10 * 864e5) delete S.d[k]; for (const k of Object.keys(S.nr || {})) if (now - S.nr[k] > 10 * 864e5) delete S.nr[k];
  if (!S.seed) { S.seed = 1; S.d[1636398] = now; } // Kızılyıldız-Trabzonspor (Godinho): handmatig getweet
  const seen = new Set(), days = ["", "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"], wd = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
  for (const tid of [611, 645, 549, 998]) { let F = []; try { F = (await apiJ("/fixtures?team=" + tid + "&next=2", env)) || []; } catch (e) { continue; }
    for (const f of F) { const id = f.fixture.id; if (seen.has(id) || S.d[id]) continue; seen.add(id); const r = String(f.fixture.referee || "").trim(); S.nr = S.nr || {}; if (!r) { S.nr[id] = now; continue; }
      // 19-12-2026: alleen tweeten als we de wedstrijd eerder zónder scheidsrechter zagen (dus net aangewezen), anders is het oud nieuws
      if (!S.nr[id] || now - S.nr[id] > 3 * 36e5) { S.d[id] = now; continue; }
      if ((f.fixture.timestamp * 1000) - now > 6 * 864e5 || (f.fixture.timestamp * 1000) < now) continue;
      const [nm, ct] = r.split(/\s*,\s*/), ulke = XREFTR[ct] || ct || ""; const H = f.teams.home.name, A = f.teams.away.name, tk = new Date(f.fixture.timestamp * 1000 + 3 * 36e5);
      const ds = tk.getUTCDate() + " " + days[tk.getUTCMonth() + 1] + " " + wd[tk.getUTCDay()] + ", " + tk.toISOString().slice(11, 16);
      const clubs = [f.teams.home, f.teams.away].filter(t => XBIG.has(t.id)).map(t => xTag(t.name)).join(" ");
      const txt = "👨‍⚖️ Maçın hakemi belli oldu\n\n" + H + " - " + A + "\n🗓 " + ds + "\n🏆 " + (XLGN[f.league.id] || f.league.name) + "\n\nHakem: " + nm + (ulke ? " (" + ulke + ")" : "") + "\n\n" + [xMT(H, A), clubs].filter(Boolean).join(" ");
      S.d[id] = now; try { await xPost(env, txt.slice(0, 280)); } catch (e) { await ffKv(env, "xerr", { t: now, e: "ref " + String(e.message).slice(0, 160) }); } break; } }
  await ffKv(env, "xref", S);
}
// Maç önü: ±2 uur voor de aftrap een feitelijke tweet (sıralama, form, onderlinge duels) voor gevolgde wedstrijden
// 1X2-oranlar (Maç sonucu) voor tweets: Bet365 indien beschikbaar, anders de eerste bookmaker; zonder naam/link van een bookmaker
async function xOdds(env, fid) { try { const r = ((await capi(env, "/odds?fixture=" + fid + "&bet=1", 1800)) || [])[0]; const B = (r && r.bookmakers) || []; const bk = B.find(b => b.id === 8) || B[0]; const v = bk && ((bk.bets || []).find(b => b.id === 1) || {}).values; if (!v) return null;
  const g = k => (v.find(x => x.value === k) || {}).odd; const o = [g("Home"), g("Draw"), g("Away")]; return o.every(Boolean) ? o : null; } catch (e) { return null; } }
// Oranlar vooraf ophalen in de opwarm-ronde (eigen verzoek-limiet), zodat tweets maar één opslag-lezing nodig hebben
const ODL = new Set([203, 204, 206, 2, 3, 848, 39, 140, 135, 61, 78]);
async function oddsWarm(env) { if (XNOBET) return; for (const off of [0, 1]) { const d = new Date(Date.now() + 3 * 36e5 + off * 864e5).toISOString().slice(0, 10), k = "od:" + d, M = (await ffKv(env, k)) || {};
  let L = []; try { L = (await capi(env, "/fixtures?date=" + d + "&timezone=Europe/Istanbul", 900)) || []; } catch (e) { continue; }
  const todo = L.filter(f => ODL.has(f.league.id) && f.fixture.status.short === "NS" && !(f.fixture.id in M)).slice(0, 4); if (!todo.length) continue;
  for (const f of todo) { M[f.fixture.id] = (await xOdds(env, f.fixture.id)) || 0; }
  await ffKv(env, k, M); return; } }
async function oddsGet(env, fid, ts) { const d = new Date((ts || Date.now() / 1000) * 1000 + 3 * 36e5).toISOString().slice(0, 10), M = (await ffKv(env, "od:" + d)) || {}; return M[fid] || null; }
// ScoreAtlas Analiz op X: elke dag tot 3 analyses van interessante wedstrijden (zelfde model als de Analiz-tab), de volgende ochtend eerlijk resultaat (✅/❌)
const ANLSW = { 39: 1, 140: .97, 135: .95, 78: .94, 61: .9, 94: .82, 88: .8, 203: .79, 144: .76, 179: .7, 207: .72, 218: .72, 197: .72, 119: .7, 113: .66, 103: .66, 106: .68, 345: .7, 210: .68, 286: .66, 333: .68, 235: .72, 307: .7, 253: .7, 71: .8, 128: .76, 262: .72, 40: .78, 141: .74, 136: .72, 79: .74, 62: .68, 89: .6, 95: .6, 204: .62, 205: .5, 206: .46, 41: .66, 42: .6, 43: .52, 80: .6, 120: .62, 137: .6, 172: .62, 271: .62, 283: .62, 318: .6, 332: .6, 373: .6, 383: .66, 188: .62, 98: .68, 292: .66, 169: .66, 90: .52 };
function anlLgSW(d) { if (!d) return .6; if (ANLSW[d[0]] != null) return ANLSW[d[0]]; const n = (d[1] || "") + " " + (d[2] || ""); if (/women|kad[ıi]n|\(w\)|feminin|frauen|vrouwen/i.test(n)) return .45; if (/u1[789]|u2[0-3]|youth|reserve|primavera|junior|professional development|jong /i.test(n)) return .42; if (/3\. ?lig|tercera|third|regional|amateur|tweede divisie|derde divisie|oberliga|regionalliga|national 2|serie d/i.test(n)) return .42; if (/2\.|second|segunda|serie [bc]\b|\bii\b|liga 2|eerste divisie|national\b|3\. liga/i.test(n)) return .55; return .6; }
function anlPredW(x) { const poi = (l, k) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return Math.exp(-l) * Math.pow(l, k) / f; };
  const H = x.h[3] || [], A = x.a[3] || [], B = 1.35, wv = (R, i) => { let s = 0, w = 0; R.forEach((r, k) => { const q = 1 - .04 * k; s += r[i] * q; w += q; }); return w ? s / w : B; }, rg = v => .75 * v + .25 * B;
  const aH = rg(wv(H, 0)), dH = rg(wv(H, 1)), aA = rg(wv(A, 0)), dA = rg(wv(A, 1)), d = anlLgSW(x.h[4]) - anlLgSW(x.a[4]), cl = v => Math.min(5, Math.max(.15, v));
  const lh = cl((aH + dA) / 2 * Math.exp(2.2 * d) * 1.1), la = cl((aA + dH) / 2 * Math.exp(-2.2 * d) * .9); let p1 = 0, px = 0, p2 = 0; const SL = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const p = poi(lh, i) * poi(la, j); if (i > j) p1 += p; else if (i < j) p2 += p; else px += p; SL.push([i + "-" + j, p]); }
  const t = p1 + px + p2; SL.sort((u, v) => v[1] - u[1]); return { p1: p1 / t, px: px / t, p2: p2 / t, top: SL.slice(0, 3).map(z => z[0]), SL, lh, la }; }
// Model + markt: 1X2-oranlar zijn veel beter gekalibreerd dan ons vormmodel, dus voor tweets mengen (35% model, 65% markt) en de scores herwegen
function anlBlendW(P, od) { if (!od) return { ...P, m: 0 }; const q = od.map(v => 1 / +v), s = q[0] + q[1] + q[2]; if (!(s > 0)) return { ...P, m: 0 };
  const b = [.35 * P.p1 + .65 * q[0] / s, .35 * P.px + .65 * q[1] / s, .35 * P.p2 + .65 * q[2] / s], mo = [P.p1, P.px, P.p2];
  const cls = sc => { const [i, j] = sc.split("-").map(Number); return i > j ? 0 : i === j ? 1 : 2; };
  const SL = P.SL.map(([sc, p]) => [sc, p * b[cls(sc)] / (mo[cls(sc)] || 1e-9)]).sort((u, v) => v[1] - u[1]);
  return { ...P, p1: b[0], px: b[1], p2: b[2], top: SL.slice(0, 3).map(z => z[0]), m: 1 }; }
const XANL_TR = /Galatasaray|Fenerbah|Be[sş]ikta[sş]|Trabzonspor|Ba[sş]ak[sş]ehir|G[oö]ztepe|Samsunspor/i;
// ---- Eredivisie-analyse in het Nederlands: max 2 per dag, alleen duidelijke favorieten; de ochtend erna eerlijk de uitslag ----
// ---- Maandag: Nederlanders in het buitenland, weekendoverzicht (goals + assists) in het Nederlands ----
// ---- Elke dag ±12:00 TSİ: tweet voor het spel "Günün Futbolcusu" met de begin-hints (nooit het antwoord) ----
async function xGame(env) {
  if (!env.X_CLIENT_ID) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(), tr = new Date(now + 3 * 36e5), day = tr.toISOString().slice(0, 10), hr = tr.getUTCHours(); if (hr < 12 || hr >= 20) return;
  const st = (await ffKv(env, "xgame")) || {}; if (st.d === day) return; st.d = day; await ffKv(env, "xgame", st);
  const J = await (await fetch("https://scoreatlas.org/oyun.json", { cf: { cacheTtl: 600 } })).json(), PO = (J.pools && J.pools.tr) || J.pool, N = Math.max(1, Math.round((Date.parse(day) - Date.parse(J.start)) / 864e5) + 1), id = PO[(N - 1) % PO.length], p = J.pl.find(a => a[0] === id); if (!p) return;
  const LG = { 203: "Süper Lig", 39: "Premier Lig", 135: "Serie A", 78: "Bundesliga", 61: "Ligue 1", 140: "La Liga", 88: "Eredivisie" }, POS = { G: "Kaleci", D: "Defans", M: "Orta saha", F: "Forvet" };
  const c = String(p[6] || ""), fl = { ENG: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", SCO: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", WLS: "🏴󠁧󠁢󠁷󠁬󠁳󠁿", NIR: "🇬🇧" }[c] || (/^[A-Z]{2}$/.test(c) ? [...c].map(x => String.fromCodePoint(0x1F1E6 + x.charCodeAt(0) - 65)).join("") : "");
  const tx = ["🎮 Günün Futbolcusu #" + N, "", "Bugünün oyuncusu:", "🏆 " + (LG[p[11]] || ""), "🎽 " + (POS[p[5]] || ""), "🌍 " + fl, "📊 Bu sezon " + p[10] + " maç, " + p[9] + " gol", "", "3 hakkın var, her yanlışta yeni ipucu açılır 👇", "scoreatlas.org/oyun.html", "", "#GününFutbolcusu #" + (p[11] === 203 ? "SüperLig" : (LG[p[11]] || "").replace(/\s/g, ""))].join("\n");
  try { await xPost(env, tx); } catch (e) { await ffKv(env, "xerr", { t: now, e: "game " + String(e.message).slice(0, 160) }); }
}
async function xNLB(env) {
  if (!env.X_CLIENT_ID) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(), nlT = new Date(now + 1 * 36e5); if (nlT.getUTCDay() !== 1 || nlT.getUTCHours() < 10 || nlT.getUTCHours() >= 13) return;
  const wk = "nlb" + nlT.toISOString().slice(0, 10), st = (await ffKv(env, "xnlb")) || {}; if (st[wk]) return; st[wk] = 1; await ffKv(env, "xnlb", st);
  const SP = await (await fetch("https://scoreatlas.org/spelers.json", { cf: { cacheTtl: 3600 } })).json(), PL = SP.nlb || [], T = new Set(PL.map(r => r[3]));
  const F = []; for (let i = 1; i <= 3; i++) { const d = new Date(now + 1 * 36e5 - i * 864e5).toISOString().slice(0, 10); try { F.push(...((await capi(env, "/fixtures?date=" + d + "&timezone=Europe/Amsterdam", 3600)) || []).filter(f => /^(FT|AET|PEN)$/.test(f.fixture.status.short) && (T.has(f.teams.home.id) || T.has(f.teams.away.id)))); } catch (e) {} }
  const ids = F.map(f => f.fixture.id), D = []; for (let i = 0; i < ids.length && i < 60; i += 20) { try { D.push(...((await capi(env, "/fixtures?ids=" + ids.slice(i, i + 20).join("-"), 3600)) || [])); } catch (e) {} }
  const by = new Map(PL.map(r => [r[0], { n: String(r[1]).replace(/^[A-Z]\.\s*/, ""), t: r[2], g: 0, a: 0 }]));
  for (const f of D) for (const e of f.events || []) { if (e.type !== "Goal" || /Own|Missed/i.test(e.detail || "") || /shootout/i.test(e.comments || "")) continue; const p = e.player && by.get(e.player.id), q = e.assist && by.get(e.assist.id); if (p) p.g++; if (q) q.a++; }
  const R = [...by.values()].filter(x => x.g || x.a).sort((x, y) => y.g * 3 + y.a * 2 - (x.g * 3 + x.a * 2)); if (!R.length) return;
  const head = "🧡 Nederlanders in het buitenland · het weekend", tail = "\n\nAlles live: scoreatlas.org/nl-nederlanders-in-het-buitenland.html\n#Oranje";
  const lines = R.map(x => (x.g ? "⚽".repeat(Math.min(x.g, 3)) + (x.g > 3 ? "×" + x.g : "") : "") + (x.a ? (x.g ? " " : "") + "🅰️".repeat(Math.min(x.a, 2)) : "") + " " + x.n + " (" + x.t + ")");
  const tx = head + "\n\n" + xFit(lines, 270 - head.length - tail.length + 23 - 60) + tail;
  try { await xPost(env, tx); } catch (e) { await ffKv(env, "xerr", { t: now, e: "nlb " + String(e.message).slice(0, 160) }); }
}
async function xAnlNL(env) {
  if (XNOBET) return; // 18-12-2026: geen voorspellingen/analyses meer tweeten
  if (!env.X_CLIENT_ID) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(), nlT = new Date(now + 1 * 36e5), day = nlT.toISOString().slice(0, 10), hr = nlT.getUTCHours() + nlT.getUTCMinutes() / 60, pc = v => Math.round(v * 100);
  const S = (await ffKv(env, "xanlnl")) || { d: "", n: 0, t: 0, m: [], r: "" }; if (now - (S.t || 0) < 10 * 6e4) return; S.t = now;
  if (hr >= 9 && hr < 20 && S.m && S.m.length && S.d !== day && S.r !== S.d) {
    const L = []; let open = false;
    for (const p of S.m) { let f = null; try { f = ((await capi(env, "/fixtures?id=" + p.id, 600)) || [])[0]; } catch (e) {}
      if (!f) continue; const st = f.fixture.status.short; if (!/^(FT|AET|PEN)$/.test(st)) { if (/^(NS|1H|HT|2H|ET|BT|P|LIVE|SUSP|INT)$/.test(st)) open = true; continue; }
      const gh = f.goals.home, ga = f.goals.away, res = gh > ga ? "1" : gh < ga ? "2" : "X", ok = res === p.f, sk = p.sk === gh + "-" + ga;
      L.push((ok ? "✅ " : "❌ ") + p.h + " " + gh + "-" + ga + " " + p.a + "\nOnze voorspelling: " + (p.f === "X" ? "gelijkspel" : (p.f === "1" ? p.h : p.a) + " wint") + " (" + p.fp + "%)" + (sk ? " · uitslag precies goed 🎯" : "")); }
    if (!open) { S.r = S.d; if (L.length) { const ok = L.filter(x => x.startsWith("✅")).length;
      let out = "📊 Onze Eredivisie-analyses van gisteren: " + ok + " van de " + L.length + " goed\n\n" + L.join("\n\n") + "\n\n#Eredivisie";
      if (out.length > 280) out = "📊 Eredivisie-analyses gisteren: " + ok + "/" + L.length + " goed\n\n" + L.map(x => x.split("\n")[0]).join("\n") + "\n\n#Eredivisie";
      try { await xPost(env, out.slice(0, 280)); } catch (e) { await ffKv(env, "xerr", { t: now, e: "anlnl-r " + String(e.message).slice(0, 160) }); } await ffKv(env, "xanlnl", S); return; } }
  }
  if (S.d !== day) { S.d = day; S.n = 0; S.m = []; S.h = 0; }
  if (hr < 10 || hr >= 21 || S.n >= 2) { await ffKv(env, "xanlnl", S); return; }
  const A = await anlGet(env), done = new Set(S.m.map(x => x.id)), K = [], OM = (await ffKv(env, "od:" + new Date(now + 3 * 36e5).toISOString().slice(0, 10))) || {};
  for (const [k, x] of Object.entries(A)) { const id = +k; if (done.has(id) || !x || !x.h || !x.a || (x.lg || [])[0] !== 88) continue; if (x.ts - now < 60 * 6e4 || x.ts - now > 10 * 36e5) continue;
    if ((x.h[3] || []).length < 5 || (x.a[3] || []).length < 5) continue;
    const od = OM[id] || null, P = anlBlendW(anlPredW(x), od), mx = Math.max(P.p1, P.p2), big = NLBIG.test(x.h[1]) || NLBIG.test(x.a[1]) ? 1 : 0;
    if (mx < .55 || P.px >= mx) { if (!S.h && big) K.push({ id, x, P, od, mx, big, hard: 1 }); continue; }
    K.push({ id, x, P, od, mx, big }); }
  K.sort((u, v) => v.big - u.big || (v.hard ? .5 : v.mx) - (u.hard ? .5 : u.mx)); const c = K[0]; if (!c) { await ffKv(env, "xanlnl", S); return; } if (c.hard) S.h = 1;
  const x = c.x, P = c.P, H = x.h[1], Aw = x.a[1], f = c.hard && P.px > Math.max(P.p1, P.p2) ? "X" : P.p1 >= P.p2 ? "1" : "2", fp = pc(f === "1" ? P.p1 : f === "2" ? P.p2 : P.px), sk = P.top[0], tk = new Date(x.ts + 1 * 36e5).toISOString().slice(11, 16);
  const fm = R => { const z = (R || []).slice(0, 5); let w = 0, d = 0, l = 0; for (const r of z) { if (r[0] > r[1]) w++; else if (r[0] === r[1]) d++; else l++; } return w + "W " + d + "G " + l + "V"; };
  const out = ["🎯 Wedstrijdanalyse | Eredivisie", H + " – " + Aw + " · " + tk, "", "🏆 Wie wint?", H + " " + pc(P.p1) + "% · Gelijk " + pc(P.px) + "% · " + Aw + " " + pc(P.p2) + "%", (c.hard ? (f === "X" ? "⚖️ Spannende wedstrijd · gelijkspel ligt voor de hand" : "⚖️ Spannende wedstrijd · lichte favoriet: " + (f === "1" ? H : Aw)) : "👉 Favoriet: " + (f === "1" ? H : Aw)), "", "📌 Voorspelde uitslag: " + H + " " + sk + " " + Aw, "", "📊 Laatste 5: " + H + " " + fm(x.h[3]) + " · " + Aw + " " + fm(x.a[3]), "", xMT(H, Aw) + " #Eredivisie", xU(c.id, "nl").replace("https://", "")];
  let tx = out.join("\n"); if (tx.length > 280) tx = out.filter((l, i) => i !== 9 && i !== 10).join("\n");
  try { await xPost(env, tx.slice(0, 280)); S.n++; S.m.push({ id: c.id, h: H, a: Aw, f, fp, sk }); } catch (e) { await ffKv(env, "xerr", { t: now, e: "anlnl " + String(e.message).slice(0, 160) }); S.n++; }
  await ffKv(env, "xanlnl", S);
}
async function xAnl(env) {
  if (XNOBET) return; // 18-12-2026: geen voorspellingen/analyses meer tweeten
  if (!env.X_CLIENT_ID) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(), tr = new Date(now + 3 * 36e5), day = tr.toISOString().slice(0, 10), hr = tr.getUTCHours() + tr.getUTCMinutes() / 60;
  const S = (await ffKv(env, "xanl")) || { d: "", n: 0, t: 0, m: [], r: "" }; let FQ = await ffKv(env, "xanlf"); if (day === "2026-12-19" && (!FQ || FQ.d !== day)) { FQ = { d: day, q: [1575259, 1575265, 1557524, 1557523] }; await ffKv(env, "xanlf", FQ); } // 19-12: eenmalig op verzoek 2x Bundesliga + 2x Premier League
  const force = FQ && FQ.d === day && FQ.q && FQ.q.length ? FQ.q : null;
  if (now - (S.t || 0) < (force ? 1.5 : 10) * 6e4) return; S.t = now;
  const pc = v => Math.round(v * 100), xl = t => t.replace(/scoreatlas\.org\/\S+/g, "x".repeat(23)).length; // X telt een link als 23 tekens
  // 1) de ochtend erna: resultaten van gisteren (eerlijk, ook als het niet uitkwam)
  if (!force && hr >= 10 && hr < 20 && S.m && S.m.some(z => !z.skip) && S.d !== day && S.r !== S.d) {
    const L = []; let open = false;
    for (const p of S.m.filter(z => !z.skip)) { let f = null; try { f = ((await capi(env, "/fixtures?id=" + p.id, 600)) || [])[0]; } catch (e) {}
      if (!f) continue; const st = f.fixture.status.short; if (!/^(FT|AET|PEN)$/.test(st)) { if (/^(NS|1H|HT|2H|ET|BT|P|LIVE|SUSP|INT)$/.test(st)) open = true; continue; }
      const gh = f.goals.home, ga = f.goals.away, res = gh > ga ? "1" : gh < ga ? "2" : "X", ok = res === p.f, sk = p.top.includes(gh + "-" + ga);
      const fn = p.f === "1" ? p.h : p.f === "2" ? p.a : "Beraberlik";
      L.push((ok ? "✅ " : "❌ ") + p.h + " " + gh + "-" + ga + " " + p.a + "\nTahminimiz: " + (p.f === "X" ? "Beraberlik" : fn + " kazanır") + " (%" + p.fp + ")" + (sk ? " · skor tam tuttu 🎯" : "")); }
    if (!open) { S.r = S.d; if (L.length) { const ok = L.filter(x => x.startsWith("✅")).length;
      let out = "📊 Dünkü analizlerimiz: " + L.length + " maçta " + ok + " doğru\n\n" + L.join("\n\n") + "\n\nBugünün analizleri: scoreatlas.org";
      if (out.length > 280) out = "📊 Dünkü analizlerimiz: " + L.length + " maçta " + ok + " doğru\n\n" + L.map(x => x.split("\n")[0]).join("\n") + "\n\nscoreatlas.org";
      try { await xPost(env, out); } catch (e) { await ffKv(env, "xerr", { t: now, e: "anlr " + String(e.message).slice(0, 160) }); } await ffKv(env, "xanl", S); return; } }
  }
  if (S.d !== day) { S.d = day; S.n = 0; S.m = []; S.h = 0; }
  // 2) vanaf 11:30 tot 3 analyses, één per ronde, minstens 60 min voor de aftrap
  if (!force && (hr < 11.5 || hr >= 22 || S.n >= 3)) { await ffKv(env, "xanl", S); return; }
  const A = await anlGet(env), done = new Set(S.m.filter(x => !(force && x.skip)).map(x => x.id)), C = [];
  for (const [k, x] of Object.entries(A)) { const id = +k; if (force && !force.includes(id)) continue; if (done.has(id) || !x || !x.h || !x.a || x.ts - now < (force ? 3 : 60) * 6e4) continue;
    if (new Date(x.ts + 3 * 36e5).toISOString().slice(0, 10) !== day) continue; if ((x.h[3] || []).length < 5 || (x.a[3] || []).length < 5) continue;
    const lg = (x.lg || [])[0], nm = x.h[1] + " " + x.a[1]; let pr = 0;
    if (lg === 203) pr = 100; else if (XANL_TR.test(nm) && [2, 3, 848, 206].includes(lg)) pr = 95; else if ([2, 3, 848].includes(lg)) pr = 80; else if ([39, 140, 135, 78, 61].includes(lg)) pr = 70; else if ([204, 205, 206].includes(lg)) pr = 50; else continue;
    if (XANL_TR.test(nm)) pr += 5; C.push({ id, x, pr }); }
  // Alleen duidelijke wedstrijden tweeten: met oranlar, favoriet ≥ 58% (Turkse belangstelling ≥ 52%); toss-ups (zoals 36/26/38) overslaan
  if (force) { const ok = new Set(C.map(z => z.id)); if (force.some(z => !ok.has(z))) { FQ.q = FQ.q.filter(z => ok.has(z)); await ffKv(env, "xanlf", FQ); } }
  const OM = (await ffKv(env, "od:" + day)) || {}, K = [];
  C.sort((u, v) => v.pr - u.pr || u.x.ts - v.x.ts);
  // Ook moeilijke wedstrijden (gebruiker 18-12): max 1 "başa baş" per dag, alleen bij grote belangstelling, eerlijk als spannend gelabeld
  for (const c of C.slice(0, 40)) { const od = OM[c.id] || (force ? await xOdds(env, c.id) : null); if (!od) { if (force) { FQ.q = FQ.q.filter(z => z !== c.id); await ffKv(env, "xanlf", FQ); } continue; } const P = anlBlendW(anlPredW(c.x), od), mx = Math.max(P.p1, P.p2);
    if (force) { K.push({ ...c, P, od, mx, hard: mx < .5 || P.px >= mx ? 1 : 0 }); continue; }
    if (mx < (c.pr >= 95 ? .52 : .58) || P.px >= mx) { if (!S.h && c.pr >= 95) K.push({ ...c, P, od, mx, hard: 1 }); continue; } K.push({ ...c, P, od, mx }); }
  const kv = z => z.hard ? z.pr + 15 : z.pr + 40 * z.mx; K.sort((u, v) => force ? u.x.ts - v.x.ts : kv(v) - kv(u)); const c = K[0]; if (!c) { await ffKv(env, "xanl", S); return; }
  if (c.hard) S.h = 1;
  const x = c.x, P = c.P, H = x.h[1], Aw = x.a[1], f = c.hard && P.px > Math.max(P.p1, P.p2) ? "X" : P.p1 >= P.p2 ? "1" : "2", fp = pc(f === "1" ? P.p1 : f === "2" ? P.p2 : P.px);
  const lgn = (XLG[x.lg[0]] || [x.lg[1], ""]), tk = new Date(x.ts + 3 * 36e5).toISOString().slice(11, 16);
  const od = c.od;
  // Tweet 1: wie wint + skor tahmini + oranlar. Tweet 2 (antwoord): goals, korner, golcü, vorm — duidelijk en apart leesbaar
  const fm = R => { const z = (R || []).slice(0, 5); let w = 0, d = 0, l = 0; for (const r of z) { if (r[0] > r[1]) w++; else if (r[0] === r[1]) d++; else l++; } return w + "G " + d + "B " + l + "M"; };
  const FN = f === "1" ? H : f === "2" ? Aw : "Beraberlik", sk = P.top[0];
  const tail = ["", [xMT(H, Aw), lgn[1]].filter(Boolean).join(" "), "scoreatlas.org/?m=" + c.id + "&k=x"];
  const T1 = ["🎯 Maç Analizi | " + lgn[0], H + " – " + Aw + " · " + tk, "", "🏆 Kim kazanır?", H + " %" + pc(P.p1) + " · Beraberlik %" + pc(P.px) + " · " + Aw + " %" + pc(P.p2), (c.hard ? (f === "X" ? "⚖️ Başa baş maç · beraberliğe yakın" : "⚖️ Başa baş maç · hafif favori: " + FN) : "👉 Favori: " + FN), "", "📌 Skor tahmini: " + H + " " + sk + " " + Aw];
  const T1o = od ? ["", "💹 " + H + " " + od[0] + " | Beraberlik " + od[1] + " | " + Aw + " " + od[2]] : [];
  let out = ""; for (const v of [[T1o], [T1o.map(z => z.replace(H + " ", "1: ").replace("Beraberlik ", "X: ").replace(Aw + " ", "2: "))], []]) { out = T1.concat(...v, tail).join("\n"); if (xl(out) <= 280) break; }
  if (xl(out) > 280) { // lange clubnamen: compacte versie (1/X/2) proberen
    const T1c = T1.map(z => z.startsWith(H + " %") ? "1: %" + pc(P.p1) + " · X: %" + pc(P.px) + " · 2: %" + pc(P.p2) : z.startsWith("📌 Skor tahmini") ? "📌 Skor tahmini: " + sk : z);
    for (const v of [[T1o.map(z => z.replace(H + " ", "1: ").replace("Beraberlik ", "X: ").replace(Aw + " ", "2: "))], []]) { out = T1c.concat(...v, tail).join("\n"); if (xl(out) <= 280) break; } }
  if (xl(out) > 280) { if (force) { FQ.q = FQ.q.filter(z => z !== c.id); await ffKv(env, "xanlf", FQ); } S.m.push({ id: c.id, skip: 1 }); await ffKv(env, "xanl", S); return; }
  // Details uit de markten (1 extra API-verzoek) + model
  let D = []; try { const OA = ((await capi(env, "/odds?fixture=" + c.id, 1800)) || [])[0], BK = (OA && OA.bookmakers) || [];
    const bet = id => { for (const b of [BK.find(z => z.id === 8), ...BK].filter(Boolean)) { const x = (b.bets || []).find(z => z.id === id); if (x && x.values && x.values.length) return x.values; } return null; };
    const pr2 = (V, a, b) => { const x = V && V.find(z => z.value === a), y = V && V.find(z => z.value === b); if (!x || !y) return null; const p = 1 / x.odd, q = 1 / y.odd; return p / (p + q); };
    let kg = 0, o25 = 0; for (const [sc, p] of P.SL) { const [u, v] = sc.split("-").map(Number); if (u > 0 && v > 0) kg += p; if (u + v >= 3) o25 += p; }
    const kgM = pr2(bet(8), "Yes", "No"), o25M = pr2(bet(5), "Over 2.5", "Under 2.5"), kgB = kgM == null ? kg : .4 * kg + .6 * kgM, oB = o25M == null ? o25 : .4 * o25 + .6 * o25M;
    D.push("⚽ İki takım da gol atar: " + (kgB >= .5 ? "Evet (%" + pc(kgB) + ")" : "Hayır (%" + pc(1 - kgB) + ")"));
    D.push("📈 Toplam gol: " + (oB >= .5 ? "3 ve üzeri (%" + pc(oB) + ")" : "2 veya daha az (%" + pc(1 - oB) + ")"));
    const CV = bet(45); if (CV) { let bl = null, bd = 9; for (const z of CV) { const m = /^Over (\d+)\.5$/.exec(z.value); if (!m) continue; const p = pr2(CV, z.value, "Under " + m[1] + ".5"); if (p != null && Math.abs(p - .5) < bd) { bd = Math.abs(p - .5); bl = +m[1]; } } if (bl != null) D.push("🚩 Toplam korner: " + bl + "-" + (bl + 1) + " civarı"); }
    const C3 = bet(55); if (C3) { const g = k => { const z = C3.find(y => y.value === k); return z ? 1 / z.odd : 0; }, a = g("Home"), b = g("Away"), t = a + b + g("Draw"); if (t) { const ch = a >= b ? H : Aw, cp = Math.max(a, b) / t; if (cp >= .55) D.push("🚩 Daha çok korner: " + ch + " (%" + pc(cp) + ")"); } }
    const GS = bet(92); if (GS) { const z = GS.filter(y => +y.odd > 1).sort((u, v) => u.odd - v.odd)[0]; if (z) D.push("🎯 Gol atması en olası: " + z.value); }
  } catch (e) {}
  const T2 = ["📋 Maçın detayları | " + H + " – " + Aw, "", ...D, "", "📊 Son 5 maç", H + ": " + fm(x.h[3]), Aw + ": " + fm(x.a[3])];
  let o2 = T2.join("\n"); if (o2.length > 280) o2 = T2.slice(0, 2 + D.length).join("\n").slice(0, 280);
  if (force) { FQ.q = FQ.q.filter(z => z !== c.id); await ffKv(env, "xanlf", FQ); }
  try { const r1 = await xPost(env, out); S.n++; S.m.push({ id: c.id, h: H, a: Aw, f, fp, top: [sk] });
    if (r1 && r1.id && D.length) { try { await xPost(env, o2, r1.id); } catch (e) { await ffKv(env, "xerr", { t: now, e: "anl2 " + String(e.message).slice(0, 160) }); } }
  } catch (e) { await ffKv(env, "xerr", { t: now, e: "anl " + String(e.message).slice(0, 160) }); S.m.push({ id: c.id, skip: 1, h: H, a: Aw, f, fp, top: [sk] }); }
  await ffKv(env, "xanl", S);
}
// IndexNow: alle pagina's uit de sitemap aanmelden bij Bing/Yandex/Seznam (eerst alles, daarna wekelijks opnieuw)
const INOWK = "dd0a00940444dcbae1804f8212226c2f";
async function indexNow(env) { const S = (await ffKv(env, "inow")) || { t: 0 }; if (Date.now() - S.t < 6 * 36e5) return;
  const x = await (await fetch("https://scoreatlas.org/sitemap.xml", { cf: { cacheTtl: 0 } })).text(), U = [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]); if (U.length < 10) return;
  if (S.n === U.length && Date.now() - S.t < 7 * 864e5) return; // alleen opnieuw als er pagina's bijkwamen, anders wekelijks
  const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: "scoreatlas.org", key: INOWK, keyLocation: "https://scoreatlas.org/" + INOWK + ".txt", urlList: U.slice(0, 10000) }) });
  await ffKv(env, "inow", { t: r.ok ? Date.now() : Date.now() - 6 * 864e5, s: r.status, n: U.length }); }
async function xPre(env) {
  if (!env.X_CLIENT_ID || !env.API_KEY) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(), S = (await ffKv(env, "xpre")) || { t: 0, d: {} }; if (now - (S.t || 0) < 9 * 6e4) return; S.t = now;
  for (const k of Object.keys(S.d)) if (now - S.d[k] > 3 * 864e5) delete S.d[k];
  const day = new Date(now + 3 * 36e5).toISOString().slice(0, 10); let L = [];
  try { L = (await capi(env, "/fixtures?date=" + day + "&timezone=Europe/Istanbul", 300)) || []; } catch (e) { await ffKv(env, "xpre", S); return; }
  const QL = { 39: ["Premier League", "#PremierLeague"], 206: ["Türkiye Kupası", "#TürkiyeKupası"] }, GBM = c => ({ W: "G", D: "B", L: "M" })[c] || "";
  for (const f of L) { const id = f.fixture.id, ko = f.fixture.timestamp * 1000; if (S.d[id] || f.fixture.status.short !== "NS") continue;
    if (ko - now > 135 * 6e4 || ko - now < 60 * 6e4) continue; if (!xTRK(f)) continue;
    S.d[id] = now; const H = f.teams.home, A = f.teams.away, lg = XLG[f.league.id] || QL[f.league.id] || [f.league.name, ""];
    let st = []; try { st = ((((await capi(env, "/standings?league=" + f.league.id + "&season=" + f.league.season, 3600)) || [])[0] || {}).league || {}).standings || []; } catch (e) {}
    const row = tid => { for (const g of st) for (const r of g) if (r.team.id === tid) return r; return null; }, rh = row(H.id), ra = row(A.id);
    let h2h = []; try { h2h = ((await apiJ("/fixtures/headtohead?h2h=" + H.id + "-" + A.id + "&last=5", env)) || []).filter(x => /^(FT|AET|PEN)$/.test(x.fixture.status.short)); } catch (e) {}
    const tk = new Date(ko + 3 * 36e5).toISOString().slice(11, 16), P = ["🔜 Maç önü | " + lg[0], H.name + " - " + A.name, "🕗 " + tk];
    if (!XNOBET) { const od = (await oddsGet(env, id, f.fixture.timestamp)) || (await xOdds(env, id)); if (od) P.push("", "💹 Oranlar", H.name + ": " + od[0] + " | Beraberlik: " + od[1] + " | " + A.name + ": " + od[2]); }
    if (rh && ra) P.push("", "📊 Sıralama", H.name + ": " + rh.rank + ". (" + rh.points + " puan)", A.name + ": " + ra.rank + ". (" + ra.points + " puan)");
    const fm = r => String((r && r.form) || "").slice(-5).split("").map(GBM).join(" ");
    if (rh && ra && rh.form && ra.form) P.push("", "📈 Son 5 maç", H.name + ": " + fm(rh), A.name + ": " + fm(ra));
    if (h2h.length >= 2) { let w1 = 0, w2 = 0, d = 0; h2h.forEach(x => { const hw = x.teams.home.winner, aw = x.teams.away.winner, ih = x.teams.home.id === H.id; if (hw == null && aw == null) d++; else if ((hw && ih) || (aw && !ih)) w1++; else w2++; });
      P.push("", "🤝 Son " + h2h.length + " karşılaşma: " + H.name + " " + w1 + "G, " + d + " beraberlik, " + A.name + " " + w2 + "G"); }
    if (P.length <= 3) continue; // geen data: niets tweeten
    const tail = ["", [xMT(H.name, A.name), lg[1]].filter(Boolean).join(" "), "scoreatlas.org/?m=" + id + "&k=x"];
    let out = P.concat(tail).join("\n"); for (const cut of [["📈 Son 5 maç", 4], ["🤝", 2], ["📊 Sıralama", 4]]) { if (out.length <= 280) break; const i = P.findIndex(x => String(x).startsWith(cut[0])); if (i > 0) P.splice(i - 1, cut[1]); out = P.concat(tail).join("\n"); }
    if (out.length > 280) continue;
    try { await xPost(env, out); } catch (e) { await ffKv(env, "xerr", { t: now, e: "pre " + String(e.message).slice(0, 160) }); }
    break; }
  await ffKv(env, "xpre", S);
}
async function xPoll(env) {
  if (!env.X_CLIENT_ID || !env.API_KEY) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(); const S = (await ffKv(env, "xpoll")) || { t: 0, d: {} }; if (now - (S.t || 0) < 8 * 6e4) return; S.t = now;
  for (const k of Object.keys(S.d)) if (now - S.d[k] > 4 * 864e5) delete S.d[k];
  const day = new Date(now + 3 * 36e5).toISOString().slice(0, 10), yd = new Date(now + 3 * 36e5 - 864e5).toISOString().slice(0, 10); let L = [];
  for (const d of [day, yd]) { try { L = L.concat((await capi(env, "/fixtures?date=" + d + "&timezone=Europe/Istanbul", 300)) || []); } catch (e) {} }
  // eenmalig: peiling Gaziantep-Beşiktaş opnieuw (Oh, 2 goals als invaller, ontbrak)
  if (S.redo !== 1584498 && S.d[1584498]) { S.redo = 1584498; try { const at = await xToken(env), h = { authorization: "Bearer " + at };
      const me = await (await fetch("https://api.x.com/2/users/me", { headers: h })).json(), T = await (await fetch("https://api.x.com/2/users/" + me.data.id + "/tweets?max_results=5", { headers: h })).json();
      const old = (T.data || []).find(t => /Maçın adamı kim/.test(t.text) && /Gaziantep/.test(t.text)); if (old) { await fetch("https://api.x.com/2/tweets/" + old.id, { method: "DELETE", headers: h }); delete S.d[1584498]; S.t = 0; } } catch (e) {} }
  const BIG = new Set(XQCL.map(x => x[0]));
  for (const f of L) { if (!/^(FT|AET|PEN)$/.test(f.fixture.status.short) || S.d[f.fixture.id]) continue; if (!BIG.has(f.teams.home.id) && !BIG.has(f.teams.away.id)) continue;
    const end = (f.fixture.timestamp + (f.fixture.status.short === "FT" ? 112 : 150) * 60) * 1000; if (now < end + 25 * 6e4 || now > end + 5 * 36e5) continue;
    let P = []; try { P = (await capi(env, "/fixtures/players?fixture=" + f.fixture.id, 600)) || []; } catch (e) { continue; }
    const R = []; P.forEach(T => (T.players || []).forEach(x => { const g = ((x.statistics || [])[0] || {}).games || {}; const gl = (((x.statistics || [])[0] || {}).goals || {}); if (+g.rating && ((g.minutes || 0) >= 10 || (gl.total || 0) > 0 || (gl.assists || 0) > 0)) R.push({ n: String(x.player.name || ""), r: +g.rating + (gl.total || 0) * 0.01 }); })); // ook invallers (vanaf 10 min, doelpuntenmakers altijd): beste spelers van de hele selectie
    if (R.length < 8) continue; S.d[f.fixture.id] = now;
    const opts = R.sort((a, b) => b.r - a.r).slice(0, 4).map(x => { let n = x.n.length > 25 ? x.n.replace(/^(\S)\S*\s+/, "$1. ") : x.n; return n.slice(0, 25); });
    const H = f.teams.home.name, A = f.teams.away.name, lg = (XLG[f.league.id] || [])[1] || "";
    const txt = "🗳️ Maçın adamı kim?\n\n" + H + " " + f.goals.home + "-" + f.goals.away + " " + A + "\n\n" + [xMT(H, A), lg].filter(Boolean).join(" ");
    if (!(await xBudget(env, "p", XMAXP))) break;
    try { const at = await xToken(env); const r = await fetch("https://api.x.com/2/tweets", { method: "POST", headers: { authorization: "Bearer " + at, "content-type": "application/json" }, body: JSON.stringify({ text: txt, poll: { options: opts, duration_minutes: 1440 } }) });
      if (!r.ok) await ffKv(env, "xerr", { t: now, e: "poll " + r.status + " " + (await r.text()).slice(0, 160) }); } catch (e) { await ffKv(env, "xerr", { t: now, e: "poll " + String(e.message).slice(0, 160) }); }
    break; }
  await ffKv(env, "xpoll", S);
}
async function xWeek(env) {
  if (!env.X_CLIENT_ID) return; const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(), W = (await ffKv(env, "xwk")) || { t: 0, d: {} }; if (now - (W.t || 0) < 5 * 6e4) return; W.t = now;
  let L = []; try { const r = await fetch("https://scoreatlas.org/img/auto/wk.json?v=" + now); if (r.ok) L = await r.json(); } catch (e) {}
  for (const x of (Array.isArray(L) ? L : []).slice(-5)) { if (!x || !x.id || W.d[x.id] || !x.txt) continue; const M = [];
    for (const n of (x.imgs || []).slice(0, 4)) { const m = await xAutoImg(env, n); if (m) M.push(m); }
    if ((x.imgs || []).length && !M.length) continue; W.d[x.id] = now;
    // geen vragen aan volgers (eigenaar wil dat niet): regels die op een vraag eindigen weghalen
    const tx = String(x.txt).split("\n").filter(l => !/\?\s*(👇\S*)?\s*$/u.test(l.trim()) || /["”»]\s*$/.test(l.trim())).join("\n").replace(/\n{3,}/g, "\n\n").trim();
    try { await xPost(env, tx, null, M); } catch (e) { await ffKv(env, "xerr", { t: now, e: "wk " + String(e.message).slice(0, 200) }); } break; }
  for (const k of Object.keys(W.d)) if (now - W.d[k] > 30 * 864e5) delete W.d[k]; await ffKv(env, "xwk", W);
}
async function xQuote(env) {
  if (!env.X_CLIENT_ID || !env.API_KEY) return;
  const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const now = Date.now(); let Q = (await ffKv(env, "xq2")) || { m: {}, p: [], t: 0 }; let ch = false;
  // 1) klaarstaande citaten plaatsen: met kaart zodra die er is, na 45 min zonder kaart
  for (const p of Q.p) { if (p.ok) continue; const im = await xAutoImg(env, "q-" + p.id); if (!im && now - p.t < 45 * 6e4) continue;
    try { await xPost(env, p.txt, null, im ? [im] : null); p.ok = 1; } catch (e) { try { if (!p.txs) throw e; await xPost(env, p.txs, null, im ? [im] : null); p.ok = 1; } catch (e2) { p.ok = -1; await ffKv(env, "xerr", { t: now, e: "q2 " + String(e2.message).slice(0, 200) }); } } ch = true; }
  Q.p = Q.p.filter(x => now - x.t < 2 * 864e5);
  if (now - (Q.t || 0) < 15 * 6e4) { if (ch) await ffKv(env, "xq2", Q); return; } Q.t = now; ch = true;
  // 2) afgelopen wedstrijden van de grote vier (10 min tot 3 uur na het eindsignaal)
  const day = new Date(now + 3 * 36e5).toISOString().slice(0, 10), yd = new Date(now + 3 * 36e5 - 864e5).toISOString().slice(0, 10);
  let L = []; for (const d of [day, yd]) { try { L = L.concat((await capi(env, "/fixtures?date=" + d + "&timezone=Europe/Istanbul", 300)) || []); } catch (e) {} }
  for (const k of Object.keys(Q.m)) if (now - (Q.m[k].t0 || now) > 864e5) delete Q.m[k];
  for (const f of L) { if (!/^(FT|AET|PEN)$/.test(f.fixture.status.short)) continue; const end = (f.fixture.timestamp + (f.fixture.status.short === "FT" ? 112 : 150) * 60) * 1000; if (now < end + 10 * 6e4 || now > end + (f.fixture.id === 1584507 ? 7 : 4) * 36e5) continue;
    for (const [tid, cn, cre, tag] of XQCL) { if (f.teams.home.id !== tid && f.teams.away.id !== tid) continue;
      const k = f.fixture.id + "-" + tid, s = Q.m[k] = Q.m[k] || { n: 0, t0: now }; if (k === "1584507-611" && !s.r3) { s.r3 = 1; s.n = 0; delete s.since; s.dbg = 1; } // eenmalig: Emre-uitspraken KASvFB alsnog ophalen
      if (s.n >= 12) continue; if (!(await xBudget(env, "r", XMAXR))) continue; s.n++;
      let coach = "", PL = []; try { const U = await capi(env, "/fixtures/lineups?fixture=" + f.fixture.id, 86400); const u = (U || []).find(x => x.team && x.team.id === tid); coach = (u && u.coach && u.coach.name) || "";
        PL = [...((u && u.startXI) || []), ...((u && u.substitutes) || [])].map(x => x.player && x.player.name).filter(Boolean).map(n => ({ n, sn: n.split(/\s+/).pop().replace(/[^A-Za-zÇĞİÖŞÜçğıöşüéèáíóúñ'’-]/g, "") })).filter(x => x.sn.length > 3); } catch (e) {}
      const query = "(" + XQSRC.map(x => "from:" + x).join(" OR ") + ") " + cn + " -is:retweet -is:reply";
      let J = null; try { const at = await xToken(env), P = new URLSearchParams({ query, max_results: "25", "tweet.fields": "created_at,note_tweet", start_time: new Date(end).toISOString() }); if (s.since) { P.set("since_id", s.since); P.delete("start_time"); }
        // 18-12-2026: meerdere pagina's (anders zag de bot alleen de 10 nieuwste tweets en miste hij de trainersuitspraken)
        let ok = true; for (let pg = 0; pg < 3; pg++) { const r = await fetch("https://api.x.com/2/tweets/search/recent?" + P, { headers: { authorization: "Bearer " + at } }); const j = await r.json().catch(() => ({})); if (!r.ok) { await ffKv(env, "xerr", { t: now, e: "q2 search " + r.status + " " + JSON.stringify(j).slice(0, 160) }); ok = false; break; }
          if (!J) J = { data: [], meta: j.meta || {} }; J.data = J.data.concat(j.data || []); const nt = j.meta && j.meta.next_token; if (!nt) break; P.set("next_token", nt); }
        if (!ok && !J) continue; } catch (e) { continue; }
      if (J.meta && J.meta.newest_id) s.since = J.meta.newest_id;
      if (s.dbg === 1) { s.dbg = (J.data || []).map(t => ((t.note_tweet && t.note_tweet.text) || t.text || "").slice(0, 160)); }
      // citaten per spreker verzamelen: "c" = trainer/assistent/voorzitter, "p:Achternaam" = speler van deze club (uit de opstelling)
      s.b = s.b || {}; const nq = t => t.toLocaleLowerCase("tr").replace(/[^a-zçğıöşü0-9]/g, "").slice(0, 40);
      const add = (key, who, role, q) => { const B = s.b[key] = s.b[key] || { who, role, qs: [], f1: now }; if (who.length > B.who.length) B.who = who;
        for (const part of q.split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ"“])/).reduce((a, x) => { if (a.length && (a[a.length - 1] + " " + x).length < 260) a[a.length - 1] += " " + x; else a.push(x); return a; }, [])) {
          const k2 = nq(part); if (part.length < 35 || B.qs.some(z => nq(z) === k2 || nq(z).includes(k2) || k2.includes(nq(z)))) continue; B.qs.push(part.trim()); } };
      for (const tw of J.data || []) { const tx = (tw.note_tweet && tw.note_tweet.text) || tw.text || ""; const r = xqParse(tx, cre, coach); if (r) { const sn = String(r.who || "").split(/\s+/).pop().toLocaleLowerCase("tr"); if (!(sn.length > 3 && r.q.toLocaleLowerCase("tr").includes(sn))) add("c", r.who, r.role, r.q); continue; }
        const clean = tx.replace(/https?:\/\/\S+/g, "").replace(/[#@]\S+/g, ""); const qs = [...clean.matchAll(/[“"]([^“”"]{30,500})[”"]/g)].map(x => x[1]);
        for (const pl of PL) { const esn = pl.sn.replace(/[.*+?^${}()|[\]\\]/g, ""), m = new RegExp("(?:([A-ZÇĞİÖŞÜ][a-zçğıöşü'’]+)\\s+)?" + esn + "(?=[\\s:,'’])").exec(clean); if (!m) continue;
          // 18-12-2026: alleen als de speler zelf de spreker is ("Naam: ..." of "Naam ... konuştu/dedi" vóór het citaat); een citaat óver de speler (bv. van de trainer) nooit aan hem toeschrijven
          const qi = clean.search(/[“"]/), pre = qi >= 0 ? clean.slice(0, qi) : clean, spk = new RegExp(esn + "\\s*[:：]|" + esn + "[^.“\"]{0,80}(konuştu|dedi|ifadelerini|açıklama|sözleri|değerlendirdi|anlattı)", "i").test(pre); if (!spk) continue;
          let q = qs.sort((x, y) => y.length - x.length)[0]; if (!q) { const c = new RegExp(esn + "\\s*:\\s*([\\s\\S]{40,500})").exec(clean); q = c && c[1]; } if (!q || q.toLocaleLowerCase("tr").includes(pl.sn.toLocaleLowerCase("tr"))) continue;
          add("p:" + pl.sn, m[1] ? m[1] + " " + pl.sn : pl.n, "Futbolcu", q); break; } }
      s.pd = s.pd || {}; const H = f.teams.home.name, A = f.teams.away.name, sc = H + " " + f.goals.home + "-" + f.goals.away + " " + A, lg = (XLG[f.league.id] || [])[1] || "", tags = [xMT(H, A), tag, lg].filter(Boolean).join(" "), link = "https://scoreatlas.org/?m=" + f.fixture.id + "&k=x";
      for (const [bk, B] of Object.entries(s.b)) { if (s.pd[bk] || !B.qs.length) continue; const isC = bk === "c", target = 5;
        if (B.qs.length < target && now - B.f1 < 45 * 6e4 && s.n < 12) continue; if (!isC && Object.keys(s.pd).filter(x => x !== "c").length >= 3) { s.pd[bk] = 1; continue; } s.pd[bk] = 1;
        const R2 = { "Teknik Direktör": "Teknik Direktörü", "Yardımcı Antrenör": "Yardımcı Antrenörü", "Başkan": "Başkanı", "Futbolcu": "oyuncusu" }[B.role] || B.role, ic = isC ? "🎙️" : "🗣️";
        const qs = B.qs.slice(0, 5).map(x => x.replace(/^["“]|["”]$/g, ""));
        const mk = n => ic + " " + sc + " maçının ardından\n\n" + cn + " " + R2 + " " + B.who + " konuştu:\n\n" + qs.slice(0, n).map(q => "▪️ \"" + q + "\"").join("\n\n") + "\n\nMaçın tüm detayları 👇\n" + link + "\n\n" + tags;
        const short = (() => { let n = 1, t = mk(1); while (n < qs.length && mk(n + 1).length <= 280) t = mk(++n); return t.length <= 280 ? t : ic + " " + sc + "\n\n" + B.who + ": \"" + qs[0].slice(0, 150).replace(/\s+\S*$/, "") + "…\"\n\n" + link + "\n\n" + tags; })();
        Q.p.push({ id: k + (isC ? "" : "-" + bk.slice(2).toLowerCase().replace(/[^a-z0-9]/g, "")), t: now, txt: mk(qs.length), txs: short, img: { club: cn, who: B.who, role: B.role, match: sc, q: qs[0].length > 300 ? qs[0].slice(0, 297).replace(/\s+\S*$/, "") + "…" : qs[0] } }); } } }
  await ffKv(env, "xq2", Q);
}
// ---- DHA son dakika futbol: dha.com.tr/haberleri/futbol, yeni haber = alleen kop + "Kaynak: DHA" (geen link) (eigenaar 9 dec 2026: elk voetbalnieuws)
// Geen tekst van het artikel overnemen (alleen kop + link). Max 1 per minuut, max 20 per dag; eerste run = alleen zaaien. Uit: /x/dha?on=0
const DHA_U = "https://www.dha.com.tr/haberleri/futbol";
async function xDha(env) {
  return; // eigenaar 13 dec 2026: geen DHA-nieuwstweets meer (ook geen citaten)
  if (!env.X_CLIENT_ID) return;
  const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  if ((await ffKv(env, "xdhaoff")) === 1) return;
  const now = Date.now(); let D = (await ffKv(env, "xdha")) || null; if (D && now - (D.t || 0) < 55000) return;
  let html = ""; try { const r = await fetch(DHA_U, { cf: { cacheTtl: 60 }, headers: { "user-agent": "Mozilla/5.0 (compatible; ScoreAtlasBot/1.0; +https://scoreatlas.org)", "accept-language": "tr-TR,tr;q=0.9" } }); if (!r.ok) { await ffKv(env, "xerr", { t: now, e: "dha http " + r.status }); return; } html = await r.text(); } catch (e) { return; }
  const T = {};
  for (const m of html.matchAll(/<a\b([^>]*?)href=["']((?:https?:\/\/(?:www\.)?dha\.com\.tr)?\/spor\/[a-z0-9-]+-(\d{6,}))\/?["']([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const id = +m[3], at = m[1] + " " + m[4], ta = /\btitle=["']([^"']{8,})["']/i.exec(at);
    let ti = xqDec(ta ? ta[1] : m[5]).replace(/\s+/g, " ").trim();
    if (ti.length < 12 || ti.length > 220) { const al = /<img[^>]*\balt=["']([^"']{12,220})["']/i.exec(m[5]); ti = al ? xqDec(al[1]).trim() : ""; }
    const ln = "https://www.dha.com.tr/spor/" + m[2].split("/spor/")[1].replace(/\/$/, "");
    if (ti && (!T[id] || ti.length > T[id].ti.length)) T[id] = { id, ti, ln };
  }
  const items = Object.values(T).sort((a, b) => a.id - b.id); if (!items.length) { await ffKv(env, "xerr", { t: now, e: "dha parse 0" }); return; }
  const day = new Date(now + 3 * 36e5).toISOString().slice(0, 10), mx = items[items.length - 1].id;
  if (!D) { await ffKv(env, "xdha", { t: now, m: mx, d: day, n: 0 }); return; } // eerste keer: zaaien
  D.t = now; if (D.d !== day) { D.d = day; D.n = 0; }
  const nw = items.filter(x => x.id > D.m); let it = null;
  if (nw.length) { it = nw.length > 4 ? nw[nw.length - 1] : nw[0]; D.m = nw.length > 4 ? mx : it.id; } // achterstand (storing): alleen de nieuwste
  // Gece (01:00-08:59 TSİ) atılmaz: o saatlerde DHA dünkü haberleri/açıklamaları yeniden yayınlıyor. Aynı kişinin açıklaması 20 saat içinde tekrar atılmaz.
  const hTr = new Date(now + 3 * 36e5).getUTCHours(), spk = it && /^([^:]{3,40}):/.exec(it.ti), sk = spk ? spk[1].trim().toLocaleLowerCase("tr") : "";
  D.sp = D.sp || {}; for (const k in D.sp) if (now - D.sp[k] > 72e6) delete D.sp[k];
  if (it && (hTr >= 1 && hTr < 9 || (sk && D.sp[sk]))) it = null;
  // Lege koppen zonder inhoud ("... maçının ardından", "... konuştu") niet tweeten: alleen een echte uitspraak of een volwaardige nieuwszin
  if (it) { const t0 = it.ti.trim(), hasQ = /^[^:]{3,40}:\s*\S.{20,}/.test(t0), vague = /(ardından|açıklama(?:lar)? yaptı|açıklamalarda bulundu|konuştu|değerlendirdi|sözleri|neler söyledi|ne dedi|röportaj)\s*[.!…]?$/i.test(t0); if (!hasQ) it = null; } // alleen echte uitspraken ("Naam: ...") — gewone nieuwskoppen niet meer (gebruiker)
  if (it && D.n < 20) {
    let ti = it.ti.replace(/^([^:]{3,40}):\s*/, "$1: "); if (ti.length > 278) ti = ti.slice(0, 278).replace(/\s+\S*$/, "") + "…";
    try { await xPost(env, ti); D.n++; if (sk) D.sp[sk] = now; } catch (e) { await ffKv(env, "xerr", { t: now, e: "dha " + String(e.message).slice(0, 200) }); }
  }
  await ffKv(env, "xdha", D);
}
// ---- Baskı grafiği: canlı maçlarda her 2 dakikada istatistik anlık görüntüsü (şut, isabetli şut, korner, ceza sahası içi şut, topa sahip olma) ----
const PML = new Set([203, 204, 205, 206, 2, 3, 848, 39, 140, 135, 78, 61, 88, 94, 144, 40, 179, 4, 5, 1, 9, 10, 11, 13]);
async function pmStep(env) {
  if (!env.LIVE || !bgOk()) return;
  let L = null; try { const lr = await env.LIVE.get(env.LIVE.idFromName("live")).fetch("https://live/last"); const lj = await lr.json(); if (lj.t && Date.now() - lj.t < 70000 && lj.txt) L = JSON.parse(lj.txt).response || []; } catch (e) {}
  if (!L) return;
  const mn = Math.floor(Date.now() / 60000);
  const pick = L.filter(f => f.league && (PML.has(f.league.id) || XLO[f.league.id]) && ["1H", "2H", "ET", "HT", "P"].includes(f.fixture.status.short) && (f.fixture.id + mn) % 2 === 0).slice(0, 18);
  for (const f of pick) {
    if (!bgOk()) break;
    const id = f.fixture.id, el = f.fixture.status.elapsed || 0, ht = f.fixture.status.short === "HT";
    let st; try { st = await apiJ("/fixtures/statistics?fixture=" + id, env); } catch (e) { continue; }
    if (!Array.isArray(st) || st.length < 2) continue;
    const side = t => { const o = {}; (t.statistics || []).forEach(x => o[x.type] = x.value); const n = k => parseInt(o[k], 10) || 0; return [n("Total Shots"), n("Shots on Goal"), n("Corner Kicks"), n("Shots insidebox"), parseInt(o["Ball Possession"], 10) || 0]; };
    const hi = st[0].team && st[0].team.id === f.teams.home.id ? 0 : 1, H = side(st[hi]), A = side(st[1 - hi]);
    let P = null; try { P = await ffKv(env, "pm:" + id); } catch (e) {}
    P = P && Array.isArray(P.s) ? P : { s: [] };
    const last = P.s[P.s.length - 1], row = [ht ? 45 : el, ...H, ...A];
    if (last && last.join() === row.join()) continue;
    if (last && row[0] < last[0]) continue;
    P.s.push(row); P.t = Date.now(); await ffKv(env, "pm:" + id, P);
  }
}
// ---- Avrupa gecesi: Türk kulüplerinin UEFA maçı olan günlerde 13:30-14:59 TSİ arası tek tweet (görsel varsa img/auto/e-TARİH.jpg) ----
async function xEuro(env) {
  if (!env.X_CLIENT_ID) return;
  const now = Date.now(), tr = new Date(now + 3 * 36e5), hh = tr.getUTCHours(), mi = tr.getUTCMinutes(), day = tr.toISOString().slice(0, 10);
  if (!(hh === 13 && mi >= 30 || hh === 14)) return;
  const S = (await ffKv(env, "xeu")) || {}; if (S.d === day) return; S.d = day; await ffKv(env, "xeu", S);
  let G; try { G = await gfxData(env, "e", day); } catch (e) { S.d = ""; await ffKv(env, "xeu", S); return; }
  if (!G.n) return;
  const M = []; G.groups.forEach(g => g.m.forEach(m => M.push({ ...m, c: /Şampiyonlar/.test(g.n) ? "Şampiyonlar Ligi" : /Konferans/.test(g.n) ? "Konferans Ligi" : "Avrupa Ligi" })));
  const ours = M.some(m => /(Fenerbah[çc]e|Be[şs]ikta[şs]|Trabzonspor)/i.test(m.h + " " + m.a));
  const head = ours ? pk(M.length > 1 ? ["Bu akşam Avrupa'da " + M.length + " temsilcimiz sahada! 🇹🇷", "Avrupa gecesi geldi 🇹🇷", "Bugün Avrupa'da bizim gece 🇹🇷"] : ["Bu akşam Avrupa'da temsilcimiz sahada! 🇹🇷", "Avrupa gecesi 🇹🇷"], tr.getUTCDate()) : pk(["Bu akşam Avrupa'da Türk takımları sahada.", "Bugün Avrupa kupalarında Türk takımları oynuyor."], tr.getUTCDate());
  const lines = M.map(m => m.t + " · " + m.h + " – " + m.a + " (" + m.c + ")").join("\n");
  const tail = ours ? pk(["Başarılar! 🤞", "Haydi! 💪", "Hepsine başarılar 🤞"], tr.getUTCDate() + 1) : "";
  const txt = (head + "\n\n" + lines + (tail ? "\n\n" + tail : "") + "\n\nCanlı takip: scoreatlas.org").slice(0, 280);
  const mid = await xAutoImg(env, "e-" + day);
  try { await xPost(env, txt, null, mid ? [mid] : null); } catch (e) { await ffKv(env, "xerr", { t: now, e: "euro " + String(e.message).slice(0, 200) }); }
}
async function xGoalStep(env) {
  if (!env.X_CLIENT_ID || !env.CHAT || !env.API_KEY) return;
  await xLoFill(env);
  const cfg = (await ffKv(env, "xcfg")) || {}; if (cfg.off) return;
  const tok = await ffKv(env, "xtok"); if (!tok || !tok.rt) return;
  let L; try { L = await apiJ("/fixtures?live=" + Object.keys(XLG).join("-") + "-" + Object.keys(XLO).join("-") + "-140-143-556-88-90", env); /* 140/143/556: Real Madrid (Arda Güler) */ } catch (e) { return; }
  const S = (await ffKv(env, "xg")) || {}, seen = {}; let ch = false, sent = 0;
  // Arda Güler: elk doelpunt van hem (Real Madrid; La Liga, Copa del Rey, Europa) apart tweeten
  if (L.some(f => f.teams.home.id === 541 || f.teams.away.id === 541)) {
    const A = (await ffKv(env, "xag")) || {}; let ach = false;
    for (const f of L) {
      if (f.teams.home.id !== 541 && f.teams.away.id !== 541) continue;
      const AG = (f.events || []).filter(e => e.type === "Goal" && !/Missed|Own/i.test(e.detail || "") && !/shootout/i.test(e.comments || "") && /G[üu]ler/i.test((e.player && e.player.name) || ""));
      const bk = "b" + f.fixture.id; if (A[bk] == null) { A[bk] = AG.length; A["a" + f.fixture.id] = (f.events || []).filter(e => e.type === "Goal" && /G[üu]ler/i.test((e.assist && e.assist.name) || "")).length; ach = true; continue; } // basislijn bij eerste keer zien
      if (AG.length > A[bk] && sent < 5) {
        const e = AG[AG.length - 1], m = e.time.elapsed + (e.time.extra ? "+" + e.time.extra : "") + "'", ln = XLG[f.league.id] ? XLG[f.league.id][0] : f.league.id === 140 ? "La Liga" : f.league.id === 143 ? "Copa del Rey" : f.league.name;
        const tx = "⚽ GOL | Real Madrid\nArda Güler" + (/Penalty/i.test(e.detail || "") ? " (p)" : "") + " " + m + "\n" + f.teams.home.name + " " + (f.goals.home | 0) + "-" + (f.goals.away | 0) + " " + f.teams.away.name + "\n\n#RealMadrid #ArdaGüler";
        try { await xPost(env, tx.slice(0, 280)); sent++; } catch (x) { await ffKv(env, "xerr", { t: Date.now(), e: "arda " + String(x.message).slice(0, 200) }); }
      }
      if (AG.length !== A[bk]) { A[bk] = AG.length; ach = true; }
      const AS = (f.events || []).filter(e => e.type === "Goal" && !/Missed|Own/i.test(e.detail || "") && !/shootout/i.test(e.comments || "") && /G[üu]ler/i.test((e.assist && e.assist.name) || ""));
      const ak = "a" + f.fixture.id; if (A[ak] == null) { A[ak] = AS.length; ach = true; continue; }
      if (AS.length > A[ak] && sent < 5) {
        const e = AS[AS.length - 1], m = e.time.elapsed + (e.time.extra ? "+" + e.time.extra : "") + "'", ln = XLG[f.league.id] ? XLG[f.league.id][0] : f.league.id === 140 ? "La Liga" : f.league.id === 143 ? "Copa del Rey" : f.league.name;
        const tx = "🅰️ ASİST | Real Madrid\nArda Güler " + m + "\nGol: " + String((e.player && e.player.name) || "") + "\n" + f.teams.home.name + " " + (f.goals.home | 0) + "-" + (f.goals.away | 0) + " " + f.teams.away.name + "\n\n#RealMadrid #ArdaGüler";
        try { await xPost(env, tx.slice(0, 280)); sent++; } catch (x) { await ffKv(env, "xerr", { t: Date.now(), e: "arda-a " + String(x.message).slice(0, 200) }); }
      }
      if (AS.length !== A[ak]) { A[ak] = AS.length; ach = true; }
    }
    for (const k of Object.keys(A)) if (!L.some(f => "b" + f.fixture.id === k || "a" + f.fixture.id === k)) { delete A[k]; ach = true; }
    if (ach) await ffKv(env, "xag", A);
  }
  for (const f of L) {
    const id = f.fixture.id, hg = f.goals.home | 0, ag = f.goals.away | 0, key = hg + "-" + ag; seen[id] = 1;
    const lo = false, nlL = [88, 90].includes(f.league.id), big = xTRK(f) || nlL; // alle Turkse clubs + Eredivisie/KNVB Beker (Nederlands)
    if (!big) continue;
    const EV = f.events || [], RC = EV.filter(e => e.type === "Card" && /Red|Second Yellow/i.test(e.detail || "")), MP = EV.filter(e => e.type === "Goal" && /Missed/i.test(e.detail || ""));
    const pv = S[id], prev = pv == null ? null : typeof pv === "string" ? pv : pv.k;
    if (pv == null) { S[id] = { k: key, r: RC.length, p: MP.length }; ch = true; continue; } // eerste keer: alleen onthouden
    const o = typeof pv === "string" ? { k: pv, r: RC.length, p: MP.length } : pv, L2a = XLG[f.league.id] || XLO[f.league.id] || (SALG[f.league.id] ? [SALG[f.league.id][1], SALG[f.league.id][2]] : ["", ""]), tg = xMT(f.teams.home.name, f.teams.away.name) + " " + L2a[1] + " " + xTag(f.teams.home.name) + " " + xTag(f.teams.away.name), sc0 = f.teams.home.name + " " + hg + "-" + ag + " " + f.teams.away.name;
    const mm = e => e.time.elapsed + (e.time.extra ? "+" + e.time.extra : "") + "'", pn = e => String((e.player && e.player.name) || "").replace(/^[A-Z]\.\s*/, "");
    if (!lo && RC.length > (o.r || 0) && sent < 5) { const e = RC[RC.length - 1]; const tn = (e.team && e.team.name) || ""; try { await xPost(env, ("🟥 " + (nlL ? "RODE KAART" : "KIRMIZI KART") + " | " + tn + "\n" + pn(e) + (/Second/i.test(e.detail || "") ? (nlL ? " (2x geel)" : " (2. sarı)") : "") + " " + mm(e) + "\n" + sc0 + "\n\n" + [xMT(f.teams.home.name, f.teams.away.name), xTag(tn), L2a[1]].filter(Boolean).join(" ")).slice(0, 280)); sent++; } catch (x) {} }
    if (!lo && MP.length > (o.p || 0) && sent < 5) { const e = MP[MP.length - 1]; const tn = (e.team && e.team.name) || ""; try { await xPost(env, ("❌ " + (nlL ? "PENALTY GEMIST" : "PENALTI KAÇTI") + " | " + tn + "\n" + pn(e) + " " + mm(e) + "\n" + sc0 + "\n\n" + [xMT(f.teams.home.name, f.teams.away.name), xTag(tn), L2a[1]].filter(Boolean).join(" ")).slice(0, 280)); sent++; } catch (x) {} }
    o.r = RC.length; o.p = MP.length;
    if (prev === key) { S[id] = o; ch = true; continue; }
    const [ph, pa] = prev.split("-").map(Number);
    if (hg + ag > ph + pa && sent >= 5) { o.k = prev; S[id] = o; ch = true; continue; } // te veel tegelijk: volgende minuut alsnog
    const sc = hg > ph ? f.teams.home : f.teams.away;
    // Juiste doelpuntmaker: alleen het goal-event van de scorende ploeg dat bij deze stand hoort. Nog niet binnen? Tot 4 min wachten (nooit een oudere maker noemen).
    const GL = (f.events || []).filter(e => e.type === "Goal" && !/Missed/i.test(e.detail || ""));
    let G = GL.length >= hg + ag ? GL[hg + ag - 1] : null;
    if (G && !/Own/i.test(G.detail || "") && G.team && G.team.id !== sc.id) G = null;
    if (hg + ag > ph + pa && !G) { o.w = o.w || Date.now(); o.wm = o.wm || f.fixture.status.elapsed || 0; if (Date.now() - o.w < (XLO[f.league.id] ? 900000 : 240000)) { S[id] = o; ch = true; continue; } } // lagere liga's: tot 15 min op de maker wachten
    const wm = o.wm; o.k = key; o.w = 0; o.wm = 0; S[id] = o; ch = true;
    if (hg + ag <= ph + pa) continue; // afgekeurd (VAR)
    const m = G ? (G.time.elapsed + (G.time.extra ? "+" + G.time.extra : "") + "'") : ((wm || f.fixture.status.elapsed || "") + "'");
    const who = G && G.player && G.player.name ? String(G.player.name).replace(/^[A-Z]\.\s*/, "") + (/Own/i.test(G.detail || "") ? " (k.k.)" : /Penalty/i.test(G.detail || "") ? " (p)" : "") : "";
    const L2 = XLG[f.league.id] || XLO[f.league.id];
    const fb = sc.id === 611, eu = [2, 3, 848].includes(f.league.id), trc = sc.id === 549 || sc.id === 998 || /^(Be[şs]ikta[şs]|Trabzonspor)/i.test(sc.name || "");
    const me = sc.id === f.teams.home.id ? hg : ag, ot = sc.id === f.teams.home.id ? ag : hg, sd = id + hg * 7 + ag * 13, nm = sc.name;
    const stt = me === ot ? pk(["Skor eşit! " + nm + " pes etmedi!", nm + " beraberliği buldu, maç yeniden başlıyor!", "Ve eşitlik geldi! " + nm + " geri döndü!"], sd) : me === ot + 1 && me + ot === 1 ? pk(["Kilit açıldı, " + nm + " önde!", "İlk gol geldi, " + nm + " öne geçiyor!", nm + " skoru açtı!"], sd) : me === ot + 1 ? pk(["Bir daha! " + nm + " yeniden önde!", nm + " tekrar öne geçti!"], sd) : me > ot ? pk([nm + " durmuyor! Fark " + (me - ot) + " oldu!", nm + " farkı açıyor!", "Bir gol daha! " + nm + " rahatladı!"], sd) : pk(["Daha bitmedi! " + nm + " farkı azalttı!", nm + " maça ortak oluyor!", nm + " bir tane çıkardı, umut var!"], sd);
    const og = G && /Own/i.test(G.detail || ""), pen = G && /Penalty/i.test(G.detail || ""), wn = G && G.player && G.player.name ? String(G.player.name).replace(/^[A-Z]\.\s*/, "") : "";
    const wl = !wn ? dk(m) + " gol geldi." : og ? dk(m) + " " + wn + " kendi kalesine attı." : pen ? pk([wn + ", " + dk(m) + " penaltıdan affetmedi.", dk(m) + " penaltıyı " + wn + " gole çevirdi."], sd) : pk(["Golü " + dk(m) + " " + wn + " attı.", wn + " " + dk(m) + " ağları havalandırdı!", dk(m) + " " + wn + " topu filelere gönderdi!", wn + " affetmedi! " + dk(m) + " top ağlarda."], sd);
    const hd = ((fb || trc) ? pk(["GOOOOOOL! ⚽🔥", "GOOOOOOOOL! ⚽⚽", "GOOOOL GOOOOL! 🔥⚽", "GOOOOOOL! 🥅🔥"], sd) : pk(["GOOOL! ⚽", "GOOOOL! ⚽🔥", "GOOOOL! 🥅"], sd)) + "\n" + stt + (eu && trc ? " 🇹🇷" : "");
    // Arka arkaya goller (≤5 dk arayla, en fazla 4): UCL-tarzı liste "Ev 0-1 Dep ⏱️ (2')" + 🤯
    let qt = null;
    if (G && GL.length === hg + ag && hg + ag >= 2) {
      const mn = e => (e.time.elapsed | 0) + (e.time.extra | 0), N = hg + ag - 1; let k = N;
      while (k > 0 && N - k < 3 && mn(GL[k]) - mn(GL[k - 1]) <= 5) k--;
      if (k < N) {
        const hs = e => { const home = e.team && e.team.id === f.teams.home.id; return /Own/i.test(e.detail || "") ? !home : home; };
        const ch = GL.slice(k); let h = hg, a = ag; for (const e of ch) hs(e) ? h-- : a--;
        if (h >= 0 && a >= 0) {
          const rows = []; for (const e of ch) { hs(e) ? h++ : a++; rows.push(f.teams.home.name + " " + h + "-" + a + " " + f.teams.away.name + " ⏱️ (" + e.time.elapsed + (e.time.extra ? "+" + e.time.extra : "") + "')"); }
          const span = Math.max(1, mn(ch[ch.length - 1]) - mn(ch[0]));
          qt = hd.split("\n")[0] + "\n\n" + rows.join("\n") + "\n\n" + pk(["🤯", "🤯 " + span + " dakikada " + ch.length + " gol!", "😱 Ne oluyor burada!", "🤯 Nefes almaya vakit yok!"], sd);
        }
      }
    }
    // Alleen de feiten, geen commentaar: zoals de ScoreAtlas-melding (club, maker, minuut, stand)
    const bigL = [f.teams.home, f.teams.away].some(t => XBIG.has(t.id)) || eu || nlL;
    const txt = (nlL ? "⚽ GOAL | " : "⚽ GOL | ") + sc.name + "\n" + (who ? (nlL ? who.replace(" (k.k.)", " (e.d.)") : who) + " " + m : m) + "\n" + f.teams.home.name + " " + hg + "-" + ag + " " + f.teams.away.name
      + "\n\n" + xU(id, nlL ? "nl" : "") + "\n\n" + [xMT(f.teams.home.name, f.teams.away.name), xTag(sc.name), L2a[1]].filter(Boolean).join(" ");
    if (XLO[f.league.id] && !(await xLoOk(env))) { S[id] = o; ch = true; continue; } // lagere liga's (alleen de 6 grote clubs komen hier): maker na 15 min nog onbekend → toch tweeten met minuut
    let gm = null; try { gm = await xGolMedia(env, nlL ? "nl" : "tr"); } catch (e) {}
    try { try { await xPost(env, txt.slice(0, 280), null, gm ? [gm] : null); } catch (e) { if (!gm) throw e; await ffKv(env, "xgolmid", {}); await xPost(env, txt.slice(0, 280)); } sent++; if (XLO[f.league.id]) await xLoInc(env); } catch (e) { await ffKv(env, "xerr", { t: Date.now(), e: "goal " + String(e.message).slice(0, 200) }); }
  }
  for (const k of Object.keys(S)) if (!seen[k]) { delete S[k]; ch = true; } // afgelopen wedstrijden opruimen
  if (ch) await ffKv(env, "xg", S);
}

// ---- ScoreAtlas Haftanın 11'i: beste spelers van een speelronde op basis van API-Football-cijfers ----
async function twGet(env, path, ttlS) {
  const c = caches.default, key = new Request("https://totw.cache.scoreatlas" + path);
  const hit = await c.match(key); if (hit) { try { return await hit.json(); } catch (e) {} }
  let j; for (let t = 0; t < 4; t++) { const r = await upF(env, path); j = await r.json(); if (!/too many|rate/i.test(JSON.stringify(j && j.errors || ""))) break; await new Promise(z => setTimeout(z, 2500 * (t + 1))); }
  if (j && j.errors && Object.keys(j.errors).length) TWERR.e = TWERR.e || JSON.stringify(j.errors).slice(0, 200);
  if (!(j && j.errors && Object.keys(j.errors).length)) await c.put(key, new Response(JSON.stringify(j), { headers: { "Cache-Control": "public, max-age=" + ttlS } }));
  return j;
}
const TWERR = {};
async function totwData(env, lg, season, rnd) {
  const FIN = ["FT", "AET", "PEN"]; TWERR.e = "";
  let rounds = []; if (!rnd) { const j = await twGet(env, "/fixtures/rounds?league=" + lg + "&season=" + season, 21600); rounds = (j.response || []).filter(r => /Regular Season/i.test(r)); const cj = await twGet(env, "/fixtures/rounds?league=" + lg + "&season=" + season + "&current=true", 1800), cur = (cj.response || [])[0], ci = rounds.indexOf(cur); if (ci >= 0) rounds = rounds.slice(0, ci + 1); }
  let R = rnd ? "Regular Season - " + rnd : null, fx = [];
  const load = async r => ((await twGet(env, "/fixtures?league=" + lg + "&season=" + season + "&round=" + encodeURIComponent(r), 1800)).response || []);
  if (!R) { // laatste ronde waarvan (bijna) alle wedstrijden gespeeld zijn
    for (let i = rounds.length - 1; i >= 0; i--) { const L = await load(rounds[i]); const f = L.filter(x => FIN.includes(x.fixture.status.short)).length; if (L.length && f >= L.length * 0.8) { R = rounds[i]; fx = L; break; } if (rounds.length - i > 4) break; }
  } else fx = await load(R);
  fx = fx.filter(x => FIN.includes(x.fixture.status.short));
  const P = [];
  for (const f of fx) {
    const j = await twGet(env, "/fixtures/players?fixture=" + f.fixture.id, 86400);
    for (const t of (j.response || [])) for (const p of (t.players || [])) {
      const s = (p.statistics || [])[0] || {}, g = s.games || {}, rt = parseFloat(g.rating);
      if (!rt || (g.minutes || 0) < 45) continue;
      P.push({ id: p.player.id, n: p.player.name, ph: p.player.photo, pos: g.position || "M", rt, gl: (s.goals || {}).total || 0, as: (s.goals || {}).assists || 0, tid: t.team.id, tn: t.team.name, tl: t.team.logo, fx: f.fixture.id });
    }
  }
  const pick = (pos, n) => P.filter(p => p.pos === pos).sort((a, b) => b.rt - a.rt || (b.gl + b.as) - (a.gl + a.as)).slice(0, n);
  const XI = { F: pick("F", 3), M: pick("M", 3), D: pick("D", 4), G: pick("G", 1) };
  const all = [...XI.F, ...XI.M, ...XI.D, ...XI.G]; const best = all.slice().sort((a, b) => b.rt - a.rt)[0];
  const l0 = (fx[0] || {}).league || {};
  return { league: l0.name || "", logo: l0.logo || "", season, round: (R || "").replace(/\D+/g, " ").trim().split(" ").pop() || "", n: fx.length, best: best ? best.id : 0, XI, ...(TWERR.e ? { e: TWERR.e } : {}) };
}
const TOTW_HTML = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ScoreAtlas · Haftanın 11'i</title>
<style>body{margin:0;background:#0b3d1f;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#fff;text-align:center}canvas{width:100%;max-width:540px;height:auto;display:block;margin:12px auto;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.4)}button{font:inherit;font-weight:800;font-size:17px;padding:13px 22px;border:0;border-radius:999px;background:#fff;color:#0b4d26;margin:6px}p{opacity:.8;font-size:13px;margin:6px 16px 18px}</style></head><body>
<canvas id="c" width="1080" height="1350"></canvas><div><button id="dl">⬇️ PNG indir</button><button id="sh">📤 Paylaş</button></div><p id="m">Yükleniyor…</p>
<script>
const q=new URLSearchParams(location.search);q.set("json","1");
const img=u=>new Promise(r=>{if(!u)return r(null);const i=new Image();i.crossOrigin="anonymous";i.onload=()=>r(i);i.onerror=()=>r(null);i.src="/totw-img?u="+encodeURIComponent(u)});
(async()=>{const d=await (await fetch("/totw?"+q)).json();const c=document.getElementById("c"),x=c.getContext("2d"),W=1080,H=1350;
if(!d.XI||!d.XI.G){document.getElementById("m").textContent="Veri bulunamadı.";return}
const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,"#1fb85a");g.addColorStop(.5,"#0e7a37");g.addColorStop(1,"#073d1e");x.fillStyle=g;x.fillRect(0,0,W,H);
for(let i=0;i<13;i++){x.fillStyle=i%2?"rgba(255,255,255,.03)":"rgba(255,255,255,0)";x.fillRect(70,240+i*79,W-140,79)}
x.strokeStyle="rgba(255,255,255,.35)";x.lineWidth=4;const L=70,T=240,R=W-70,B=1265;x.strokeRect(L,T,R-L,B-T);x.beginPath();x.moveTo(L,(T+B)/2);x.lineTo(R,(T+B)/2);x.stroke();x.beginPath();x.arc(W/2,(T+B)/2,95,0,7);x.stroke();x.strokeRect(W/2-210,B-170,420,170);x.strokeRect(W/2-100,B-70,200,70);x.strokeRect(W/2-210,T,420,170);
const lg=await img(d.logo);
x.fillStyle="#fff";x.beginPath();x.roundRect(60,48,96,96,22);x.fill();if(lg)x.drawImage(lg,70,58,76,76);
x.textAlign="left";x.font="800 30px system-ui";x.fillStyle="#facc15";x.fillText((d.league||"").toUpperCase()+" · "+d.round+". HAFTA",180,82);
x.font="900 62px system-ui";x.fillStyle="#fff";x.fillText("Haftanın 11'i",180,148);
x.textAlign="right";x.font="900 34px system-ui";x.fillText("ScoreAtlas",W-60,92);x.font="600 22px system-ui";x.fillStyle="rgba(255,255,255,.8)";x.fillText("API-Football puanlarına göre",W-60,128);
const rows=[["F",380,[250,540,830]],["M",630,[250,540,830]],["D",880,[160,410,670,920]],["G",1095,[540]]];
for(const [k,y,xs] of rows){const Lp=d.XI[k]||[];for(let i=0;i<Lp.length;i++){const p=Lp[i],cx=xs[i],[ph,tl]=await Promise.all([img(p.ph),img(p.tl)]);
x.save();x.beginPath();x.arc(cx,y,72,0,7);x.fillStyle="#fff";x.fill();x.lineWidth=p.id==d.best?8:5;x.strokeStyle=p.id==d.best?"#facc15":"#fff";x.stroke();x.clip();if(ph)x.drawImage(ph,cx-72,y-72,144,144);x.restore();
if(tl){x.fillStyle="#fff";x.beginPath();x.arc(cx-62,y+52,24,0,7);x.fill();x.drawImage(tl,cx-80,y+34,36,36)}
const nm=p.n.length>16?p.n.slice(0,15)+"…":p.n;x.textAlign="center";x.font="800 27px system-ui";x.fillStyle="#fff";x.shadowColor="rgba(0,0,0,.5)";x.shadowBlur=8;x.fillText(nm,cx,y+108);x.shadowBlur=0;
const r=p.rt.toFixed(1);x.fillStyle=p.id==d.best?"#facc15":"#fff";x.beginPath();x.roundRect(cx-44,y+120,88,42,10);x.fill();x.fillStyle="#0b4d26";x.font="900 29px system-ui";x.fillText((p.id==d.best?"★ ":"")+r,cx,y+151);
const ex=(p.gl?"⚽".repeat(Math.min(p.gl,3)):"")+(p.as?" 🅰️".repeat(Math.min(p.as,2)):"");if(ex){x.font="24px system-ui";x.fillText(ex,cx,y-84)}}}
x.fillStyle="#fff";x.beginPath();x.roundRect(W/2-150,H-62,300,48,24);x.fill();x.fillStyle="#0b4d26";x.font="900 27px system-ui";x.fillText("scoreatlas.org",W/2,H-28);
document.getElementById("m").textContent=d.n+" maç · Puanlar API-Football maç puanlarıdır.";
const blob=()=>new Promise(r=>c.toBlob(r,"image/png"));const fn="scoreatlas-haftanin-11i-"+d.round+".png";
document.getElementById("dl").onclick=async()=>{const b=await blob(),a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=fn;a.click()};
document.getElementById("sh").onclick=async()=>{const b=await blob();const f=new File([b],fn,{type:"image/png"});if(navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f]});else document.getElementById("dl").click()};})();
</script></body></html>`;

// ---- Vooraf ophalen (cron): populaire competities en clubs staan klaar in de cache ----
const WL = [39,140,135,78,61,88,144,94,203,71,128,2,3,848,40,179,207,218,113,103,119,253,307,262];
const WT = [645,611,549,998,40,50,33,42,49,47,541,529,530,157,165,85,496,505,489,194,197,209,211,212];
async function warm(path, env, cache) {
  try {
    const r = await upF(env, path);
    const txt = await r.text();
    const bad = /"errors":\s*(\{[^}]|\[[^\]])/.test(txt) || /rateLimit|Too many requests/i.test(txt);
    if (r.ok && !bad && !/"results":\s*0/.test(txt))
      await cache.put(new Request(UP + path), new Response(txt, { headers: { "content-type": "application/json", "Cache-Control": "public, max-age=21600", "x-ts": String(Date.now()) } }));
  } catch (e) {}
}
async function prewarm(env, withTeams) {
  const cache = caches.default, d = new Date();
  const season = d.getUTCMonth() < 6 ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
  for (const id of WL) { await warm("/standings?league=" + id + "&season=" + season, env, cache); await new Promise(r => setTimeout(r, 400)); }
  if (withTeams) for (const id of WT) {
    await warm("/fixtures?team=" + id + "&last=5", env, cache); await new Promise(r => setTimeout(r, 400));
    await warm("/fixtures?team=" + id + "&next=5", env, cache); await new Promise(r => setTimeout(r, 400));
  }
}

// ---- Scheidsrechters: elke 30 min wordt 1 competitie verwerkt en bewaard (Durable Object "__refs") ----
const RL = [39,140,135,78,61,88,144,94,203,71,128,2,3,848,40,179,207,218,113,103,119,253,307,262,136,79,62,141,1,4,5,13,11,45];
// API-Football minuutlimiet: laatst geziene stand (per isolate). Achtergrondtaken wijken als de bezoekers de ruimte nodig hebben.
const RLS = { rem: -1, lim: -1, t: 0, hit: 0 };
// Teller van verzoeken naar API-Football per bron (diagnose minuutlimiet). Per isolate verzameld, elke ~20 s opgeteld in DO "__cnt".
let UCNT = {}, UFL = Date.now();
// Afkoelen na een minuutlimiet-weigering: 10 s geen nieuwe verzoeken (geweigerde verzoeken tellen mee en houden de limiet vol)
let RLC = 0; const RLCK = new Request("https://rlc.scoreatlas/1");
async function rlCool() { if (Date.now() < RLC) return true; try { const h = await caches.default.match(RLCK); if (h) { RLC = +(await h.text()) || 0; return Date.now() < RLC; } } catch (e) {} return false; }
function rlSet(ctx) { RLC = Date.now() + 10000; RLS.hit = Date.now(); const p = caches.default.put(RLCK, new Response(String(RLC), { headers: { "Cache-Control": "public, max-age=10" } })).catch(() => {}); if (ctx) ctx.waitUntil(p); return p; }
const RLTXT = '{"get":"","parameters":[],"errors":{"rateLimit":"Too many requests (cooldown)"},"results":0,"response":[]}';
const upc = (tag, rl) => { UCNT[tag] = (UCNT[tag] || 0) + 1; if (rl) UCNT["RL:" + tag] = (UCNT["RL:" + tag] || 0) + 1; };
async function cntFlush(env) { if (!env.CHAT || !Object.keys(UCNT).length) return; const c = UCNT; UCNT = {}; UFL = Date.now(); try { await env.CHAT.get(env.CHAT.idFromName("__cnt")).fetch("https://chat/cnt-add", { method: "POST", body: JSON.stringify({ m: Math.floor(Date.now() / 60000), c }) }); } catch (e) {} }
function rlNote(r, txt) { try { const a = +r.headers.get("x-ratelimit-remaining"), b = +r.headers.get("x-ratelimit-limit"); if (isFinite(a) && r.headers.get("x-ratelimit-remaining") != null) { RLS.rem = a; RLS.lim = isFinite(b) ? b : RLS.lim; RLS.t = Date.now(); } if (txt && /rateLimit|Too many requests/i.test(txt)) RLS.hit = Date.now(); } catch (e) {} }
const bgOk = () => Date.now() - RLS.hit > 90000 && !(Date.now() - RLS.t < 60000 && RLS.rem >= 0 && RLS.rem < Math.max(8, RLS.lim * 0.5));
async function apiJ(path, env) {
  if (await rlCool()) throw new Error("api cooldown rateLimit");
  const r = await upF(env, path);
  const j = await r.json(); rlNote(r, j && j.errors ? JSON.stringify(j.errors) : ""); const rlx = /rateLimit|Too many/i.test(JSON.stringify(j.errors || "")); upc("bg" + path.split("?")[0], rlx); if (rlx) await rlSet();
  if (!r.ok || (j.errors && (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors).length))) throw new Error("api " + r.status + " " + JSON.stringify(j.errors || "").slice(0, 120));
  return j.response || [];
}

// ---- Alt ligler (2. Lig, 3. Lig): API-Football geeft daar geen gol/asist/kart-krallığı → zelf berekenen uit wedstrijd-events (per wedstrijd 1x opgehaald, daarna uit cache) ----

// ---- Keeperstabel: server-side verzamelen (alle bezoekers delen één resultaat; pagina's in stapjes) ----
async function apiPg(env, path) {
  if (await rlCool()) throw new Error("api cooldown rateLimit");
  const r = await upF(env, path); const j = await r.json(); rlNote(r, j && j.errors ? JSON.stringify(j.errors) : "");
  if (!r.ok || (j.errors && (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors).length))) throw new Error("api " + r.status);
  return { r: j.response || [], tot: (j.paging && j.paging.total) || 1 };
}
function kpRow(x, lid) {
  const P = x.player || {}; if (!P.id) return null; const SS = x.statistics || [], isG = z => /^(goalkeeper|g|gk)$/i.test(((z || {}).games || {}).position || "");
  const st = SS.find(z => z.league && z.league.id == lid && isG(z)) || SS.find(z => z.league && z.league.id == lid) || SS.find(isG) || SS[0] || {}, gm = st.games || {};
  if (!isG(st)) return null; const a = gm.appearences || gm.appearances || 0; if (a < 3) return null;
  const g = st.goals || {}, sv = g.saves || 0, cg = g.conceded || 0;
  return { id: P.id, n: P.name, t: (st.team || {}).name || "", tl: (st.team || {}).logo || "", a, sv, cg, ps: (st.penalty || {}).saved || 0, rt: +gm.rating || 0, sp: sv + cg ? sv / (sv + cg) * 100 : null, svm: sv / a, cgm: cg / a };
}
async function kpAgg(env, ctx, lid) {
  // "kp:" = laatste complete tabel, "kpw:" = opbouw in uitvoering (Durable Object = wereldwijd één toestand)
  let st = null, w = null; try { st = await ffKv(env, "kp:" + lid); } catch (e) {}
  const fresh = st && st.done && Date.now() - st.t < 6 * 3600e3;
  if (fresh) return { rows: st.rows, done: 1, s: st.s };
  const step = async () => {
    try { w = await ffKv(env, "kpw:" + lid); } catch (e) {}
    if (!w || !w.next || Date.now() - (w.t0 || 0) > 3 * 3600e3) {
      let season = new Date().getUTCFullYear(); try { const L = await capi(env, "/leagues?id=" + lid + "&current=true", 86400); const ss = ((L[0] || {}).seasons || []).find(x => x.current); if (ss) season = ss.year; } catch (e) {}
      w = { s: season, tot: 0, next: 1, rows: {}, t0: Date.now() };
    }
    const B = []; for (let n = w.next; n < w.next + 10 && (!w.tot || n <= Math.min(w.tot, 40)); n++) B.push(n);
    const R = await Promise.all(B.map(n => apiPg(env, "/players?league=" + lid + "&season=" + w.s + "&page=" + n).catch(() => null)));
    let k = 0; for (; k < R.length && R[k]; k++) { const x = R[k]; if (x.tot) w.tot = x.tot; for (const y of x.r) { const q = kpRow(y, lid); if (q && !w.rows[q.id]) w.rows[q.id] = q; } }
    w.next += k;
    const done = w.tot && w.next > Math.min(w.tot, 40);
    if (done) { const out = { done: 1, t: Date.now(), s: w.s, rows: Object.values(w.rows) }; await ffKv(env, "kp:" + lid, out); await ffKv(env, "kpw:" + lid, {}); return out; }
    await ffKv(env, "kpw:" + lid, w); return null;
  };
  if (st && st.done) { ctx.waitUntil(step().catch(() => {})); return { rows: st.rows, done: 1, s: st.s }; } // oud resultaat direct tonen, op de achtergrond verversen
  const out = await step();
  if (out) return { rows: out.rows, done: 1, s: out.s };
  return { rows: Object.values((w && w.rows) || {}), done: 0, p: w && w.tot ? Math.round((w.next - 1) / Math.min(w.tot, 40) * 100) : 5, s: w && w.s };
}

// ---- Trainerskaart (huidige club per trainer, uit de laatste opstellingen): server-side, in stapjes, gedeeld ----
const CMLG = [203, 204, 39, 140, 135, 78, 61, 88, 94, 144, 40, 179, 207, 218, 113, 119, 103, 197, 106, 235, 333, 210, 286, 345, 271, 283, 172, 253, 71, 128, 262, 307];
async function cmAgg(env, ctx) {
  let st = null; try { st = await ffKv(env, "cmap"); } catch (e) {}
  if (st && st.done && Date.now() - st.t < 6 * 3600e3) return st;
  const work = async () => {
    let w = st && !st.done ? st : { i: 0, CM: st && st.done ? st.CM : {}, TC: st && st.done ? st.TC : {} };
    const y = new Date().getUTCFullYear(), m = new Date().getUTCMonth(), S = m >= 6 ? y : y - 1;
    const B = CMLG.slice(w.i, w.i + 5);
    await Promise.all(B.map(async l => {
      try {
        const F = await apiJ("/fixtures?league=" + l + "&season=" + ([71, 128, 253, 262, 113, 103, 307].includes(l) ? S + 1 : S) + "&last=12", env), ids = F.map(f => f.fixture.id);
        for (let i = 0; i < ids.length; i += 20) {
          const X = await apiJ("/fixtures?ids=" + ids.slice(i, i + 20).join("-"), env);
          for (const f of X) { const t = f.fixture.timestamp || 0; for (const u of f.lineups || []) { const co = u.coach || {}, tm = u.team || {}; if (!co.id || !tm.id) continue; if (!w.CM[co.id] || w.CM[co.id].t < t) w.CM[co.id] = { id: tm.id, name: tm.name, t, n: co.name }; if (!w.TC[tm.id] || w.TC[tm.id].t < t) w.TC[tm.id] = { c: co.id, n: co.name, t }; } }
        }
      } catch (e) {}
    }));
    w.i += B.length;
    const out = w.i >= CMLG.length ? { done: 1, t: Date.now(), CM: w.CM, TC: w.TC } : w;
    await ffKv(env, "cmap", out.done ? out : { i: w.i, CM: w.CM, TC: w.TC });
    return out;
  };
  if (st && st.done) { if (!st.ref || Date.now() - st.ref > 600e3) { st.ref = Date.now(); try { await ffKv(env, "cmap", st); } catch (e) {} ctx.waitUntil(work().catch(() => {})); } return st; }
  const w = await work();
  if (w.done) return w;
  return { done: 0, p: Math.round(w.i / CMLG.length * 100), CM: w.CM, TC: w.TC };
}
const LGAGG = new Map();
async function lgAgg(env, ctx, lid, season) {
  const mk = lid + ":" + season, hit0 = LGAGG.get(mk); if (hit0 && Date.now() - hit0.t < 3600e3) return hit0.v;
  const c = caches.default, key = new Request("https://x.cache/lgagg/v1/" + lid + "/" + season);
  let st = null; { const h = await c.match(key); if (h) try { st = await h.json(); } catch (e) {} }
  if (!st || !st.ev) st = { ev: {}, tm: {}, t: 0 };
  if (st.v !== 2) st = { ev: {}, tm: {}, t: 0, v: 2 };
  if (Date.now() - st.t > 6 * 3600e3) {
    const fx = await apiJ("/fixtures?league=" + lid + "&season=" + season, env);
    const done = fx.filter(f => ["FT", "AET", "PEN"].includes(f.fixture.status.short));
    for (const f of done) for (const t of [f.teams.home, f.teams.away]) st.tm[t.id] = [t.name, t.logo || ""];
    const need = done.map(f => f.fixture.id).filter(id => !st.ev[id]);
    for (let i = 0; i < need.length && i < 200; i += 20) {
      let L; try { L = await apiJ("/fixtures?ids=" + need.slice(i, i + 20).join("-"), env); } catch (e) { break; }
      for (const f of L) {
        const E = [];
        for (const e of f.events || []) {
          const pl = e.player || {}, as = e.assist || {}, tid = (e.team || {}).id;
          if (e.type === "Goal" && !/missed/i.test(e.detail || "")) { if (/own/i.test(e.detail || "")) continue; if (pl.id) E.push(["g", pl.id, pl.name || "", tid]); if (as.id) E.push(["a", as.id, as.name || "", tid]); }
          else if (e.type === "Card" && pl.id) E.push([/red/i.test(e.detail || "") ? "r" : "y", pl.id, pl.name || "", tid]);
        }
        for (const lu of f.lineups || []) for (const x of lu.startXI || []) if (x.player && x.player.id) E.push(["p", x.player.id, x.player.name || "", (lu.team || {}).id]);
        for (const e of f.events || []) if (e.type === "subst" && e.assist && e.assist.id) E.push(["p", e.assist.id, e.assist.name || "", (e.team || {}).id]);
        st.ev[f.fixture.id] = E;
      }
    }
    st.t = Date.now();
    ctx.waitUntil(c.put(key, new Response(JSON.stringify(st), { headers: { "Cache-Control": "public, max-age=1209600" } })));
  }
  const P = {};
  for (const E of Object.values(st.ev)) for (const [k, id, nm, tid] of E) { const o = P[id] = P[id] || { id, nm, tid, g: 0, a: 0, y: 0, r: 0, p: 0 }; o[k]++; if (nm && k !== "p") o.nm = nm; else if (!o.nm) o.nm = nm; if (tid) o.tid = tid; }
  const v = { P: Object.values(P), tm: st.tm, n: Object.keys(st.ev).length }; LGAGG.set(mk, { t: Date.now(), v }); return v;
}
function lgTopJson(A, kind, lid, season) {
  const f = { topscorers: "g", topassists: "a", topyellowcards: "y", topredcards: "r" }[kind];
  const L = A.P.filter(o => o[f] > 0).sort((a, b) => b[f] - a[f] || (f === "g" ? b.a - a.a : f === "a" ? b.g - a.g : f === "y" ? b.r - a.r : b.y - a.y) || a.nm.localeCompare(b.nm)).slice(0, 20);
  return { get: "players/" + kind, parameters: { league: String(lid), season: String(season) }, errors: [], results: L.length, paging: { current: 1, total: 1 }, response: L.map(o => { const t = A.tm[o.tid] || ["", ""]; return { player: { id: o.id, name: o.nm, photo: "https://media.api-sports.io/football/players/" + o.id + ".png" }, statistics: [{ team: { id: o.tid, name: t[0], logo: t[1] }, league: { id: lid, season }, games: { appearences: o.p || null }, goals: { total: o.g, assists: o.a }, cards: { yellow: o.y, yellowred: 0, red: o.r } }] }; }) };
}

// ---- Grafiek-data voor automatische görsels (bülten 's ochtends, uitslagen 's nachts). Publiek, alleen openbare wedstrijddata.
const GBL = { 203: "🇹🇷 Süper Lig", 206: "🏆 Türkiye Kupası", 2: "⭐ Şampiyonlar Ligi", 3: "🇪🇺 Avrupa Ligi", 848: "🇪🇺 Konferans Ligi", 39: "🏴 Premier League", 140: "🇪🇸 La Liga", 135: "🇮🇹 Serie A", 78: "🇩🇪 Bundesliga", 61: "🇫🇷 Ligue 1" };
const GTOP = new Set([541, 529, 530, 50, 42, 40, 33, 49, 47, 505, 489, 496, 492, 497, 85, 81, 80, 91, 157, 165, 168]);
const GTRN = /Başakşehir|Basaksehir|Samsunspor|Göztepe|Goztepe|Trabzonspor|Beşiktaş|Besiktas|Fenerbahçe|Fenerbahce|Galatasaray|Konyaspor|Sivasspor|Kasımpaşa|Kasimpasa|Antalyaspor|Alanyaspor|Kayserispor|Rizespor|Gaziantep|Eyüpspor|Kocaelispor/i;
async function gfxData(env, t, d) {
  const L = await apiJ("/fixtures?date=" + d + "&timezone=Europe/Istanbul", env), done = f => /^(FT|AET|PEN)$/.test(f.fixture.status.short);
  const tk = f => new Date(f.fixture.timestamp * 1000 + 3 * 36e5).toISOString().slice(11, 16), trc = f => [f.teams.home, f.teams.away].some(x => XBIG.has(x.id) || GTRN.test(x.name || ""));
  const pick = f => GBL[f.league.id] && ([203, 206, 2, 3, 848].includes(f.league.id) || GTOP.has(f.teams.home.id) || GTOP.has(f.teams.away.id));
  if (t === "l" || t === "k" || /^r[0123]$/.test(t)) { // alt ligler: l = 1.+2. Lig, k = 3. Lig (programma); r1/r2/r3 = uitslagen 1./2./3. Lig
    const RS = /^r[0123]$/.test(t), ids = t === "l" ? [204, 205] : t === "k" || t === "r3" ? [552, 553, 554, 555] : t === "r0" ? [203] : t === "r1" ? [204] : [205], F2 = L.filter(f => ids.includes(f.league.id) && (RS ? done(f) : f.fixture.status.short === "NS")).sort((a, b) => a.fixture.timestamp - b.fixture.timestamp);
    const nmG = f => { const n = f.league.name || ""; const g = (n.match(/(?:Group|Grup)\s*(\d+|[A-Za-zÇŞİÖÜçşıöü]+)/i) || [])[1]; return (f.league.id === 203 ? "Trendyol Süper Lig" : f.league.id === 204 ? "Trendyol 1. Lig" : f.league.id === 205 ? "Nesine 2. Lig" : "Nesine 3. Lig") + (g ? " · " + (/^\d+$/.test(g) ? g + ". Grup" : g + " Grup") : ""); };
    const order = [], by = {}; for (const f of F2) { const k = nmG(f); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(f); }
    const rk = k => /1\. Lig/.test(k) ? 0 : /2\. Lig/.test(k) ? 1 : 2; order.sort((a, b) => rk(a) - rk(b) || a.localeCompare(b, "tr"));
    return { t, d, groups: order.map(k => ({ n: k, m: by[k].map(f => ({ t: tk(f), h: f.teams.home.name, a: f.teams.away.name, gh: RS ? f.goals.home : null, ga: RS ? f.goals.away : null, pen: RS && f.score && f.score.penalty && f.score.penalty.home != null ? f.score.penalty.home + "-" + f.score.penalty.away : "", tr: t !== "r0" && (XLOFAN.test(f.teams.home.name || "") || XLOFAN.test(f.teams.away.name || "")) ? 1 : 0 })) })), n: F2.length, lo: RS ? L.filter(f => ids.includes(f.league.id) && !/^(FT|AET|PEN|PST|CANC|ABD|AWD|WO)$/.test(f.fixture.status.short)).length : 0 };
  }
  const F = L.filter(f => (t === "e" ? [2, 3, 848].includes(f.league.id) && trc(f) : pick(f)) && (t === "r" ? done(f) : f.fixture.status.short === "NS")).sort((a, b) => a.fixture.timestamp - b.fixture.timestamp);
  const groups = []; for (const lid of [203, 206, 2, 3, 848, 39, 140, 135, 78, 61]) { const g = F.filter(f => f.league.id === lid); if (!g.length) continue;
    groups.push({ n: GBL[lid], m: g.map(f => ({ t: tk(f), h: f.teams.home.name, a: f.teams.away.name, gh: f.goals.home, ga: f.goals.away, pen: f.score && f.score.penalty && f.score.penalty.home != null ? f.score.penalty.home + "-" + f.score.penalty.away : "", tr: [2, 3, 848].includes(lid) && trc(f) ? 1 : 0 })) }); }
  const lo = L.filter(f => XLO[f.league.id] && (t === "r" ? done(f) : f.fixture.status.short === "NS")).length;
  return { t, d, groups, n: F.length, lo };
}
// ---- Trainers-ranglijst: punten per wedstrijd over de laatste 50/100 wedstrijden (ook vorige clubs). Cron: 1 club per stap ----
const COL = [[88, "Eredivisie"], [203, "Süper Lig"], [39, "Premier League"]]; // Türkiye + Eredivisie (gebruiker 18-12-2026); andere competities weg = minder API-verbruik
const COV = 10, COCALLS = 24; // v5: gecontroleerde Eredivisie-trainers (CVER) // v4: dubbele trainersprofielen samengevoegd (18-12-2026) // v2: alle seizoenen + vorige clubs (max 16 wedstrijdlijsten per trainer)
// Is dit een echte competitie? (type League, geen jeugd/reserves) — 30 dagen gecachet
async function coLgT(env, id) { try { const r = ((await capi(env, "/leagues?id=" + id, 2592000)) || [])[0]; const L = r && r.league; return !!(L && L.type === "League" && !/Youth|U\d\d|Reserve/i.test(L.name || "")); } catch (e) { return true; } }
async function coFx(env, team, season) {
  const key = new Request("https://coach.cache/fx3/" + team + "/" + season), c = caches.default, hit = await c.match(key);
  if (hit) { try { return await hit.json(); } catch (e) {} }
  const L = (await apiJ("/fixtures?team=" + team + "&season=" + season, env)).filter(f => ["FT", "AET", "PEN"].includes(f.fixture.status.short) && ![667, 10].includes(f.league.id)).map(f => // geen oefenduels
     [f.fixture.id, f.fixture.timestamp, f.teams.home.id, f.teams.away.id, f.goals.home, f.goals.away, f.fixture.status.short === "PEN" ? 1 : 0, f.league.id]);
  const lt = {}; for (const f of L) if (!(f[7] in lt)) lt[f[7]] = await coLgT(env, f[7]);
  for (const f of L) f[7] = lt[f[7]] ? 1 : 0; // 1 = competitie (geen beker/Europa/jeugd)
  const cur = new Date().getUTCFullYear(), old = season < cur - 1;
  await c.put(key, new Response(JSON.stringify(L), { headers: { "Cache-Control": "public, max-age=" + (old ? 2592000 : 43200) } }));
  return L;
}
// API-Football heeft soms dubbele trainersprofielen (bv. "R. Meijer" met NEC-verleden en een nieuw "Rogier Meijer" met alleen Sparta).
// Profielen met dezelfde achternaam + voorletter (en geen tegenstrijdige nationaliteit) samenvoegen tot één loopbaan.
const coNz = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ı/g, "i").trim();
const coKey = n => { const t = coNz(n).replace(/\./g, ". ").split(/\s+/).filter(Boolean); if (t.length < 2) return null; const f = t[0].replace(/\.$/, ""); return { i: f[0], f: f.length > 1 ? f : "", l: t[t.length - 1] }; };
async function coMerge(env, c, tid) {
  const k = coKey(c && c.name); if (!k || k.l.length < 3) return c;
  let L = []; try { L = await capi(env, "/coachs?search=" + encodeURIComponent(k.l), 604800); } catch (e) { return c; }
  if (tid) { try { L = L.concat((await capi(env, "/coachs?team=" + tid, 604800)) || []); } catch (e) {} } // de clublijst kent soms een andere (juiste) startdatum
  const same = x => { const q = coKey(x.name); return q && q.l === k.l && q.i === k.i && (!q.f || !k.f || q.f === k.f) && (!x.nationality || !c.nationality || x.nationality === c.nationality); };
  const O = (L || []).filter(x => same(x) && x !== c); if (!O.length) return c;
  const seen = new Set(), car = [];
  for (const x of [c, ...O]) for (const j of x.career || []) { const kk = (j.team && j.team.id) + "|" + (j.start || ""); if (!seen.has(kk)) { seen.add(kk); car.push(j); } }
  // huidige club: één periode, vanaf de vroegste open startdatum (onzinperiodes met einde vóór start tellen als open)
  if (tid) { const T = car.filter(j => j.team && j.team.id === tid && j.start), op = T.filter(j => !j.end || j.end <= j.start); if (op.length) { const st0 = op.map(j => j.start).sort()[0], keep = { ...op[0], start: st0, end: null }; for (let i = car.length - 1; i >= 0; i--) if (car[i].team && car[i].team.id === tid && (!car[i].end || car[i].end <= car[i].start || car[i].end > st0)) car.splice(i, 1); car.push(keep); } }
  // open periodes afsluiten zodra er later een nieuwe club begint (anders telt bv. NEC na zijn vertrek nog mee)
  car.sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")));
  for (let i = 0; i < car.length; i++) if (!car[i].end) { const nx = car.slice(i + 1).find(j => j.start && j.start > (car[i].start || "") && !(j.team && car[i].team && j.team.id === car[i].team.id) && !/U\d\d|Jong /i.test((j.team && j.team.name) || "")); if (nx) car[i] = { ...car[i], end: nx.start }; }
  return { ...c, career: car, nationality: c.nationality || (O.find(x => x.nationality) || {}).nationality || "", photo: c.photo || (O.find(x => x.photo) || {}).photo || "" };
}
// Handmatig gecontroleerde trainers (Eredivisie, bron: VI/NOS/clubs, 18-12-2026). API-Football loopt hier vaak achter of heeft dubbele profielen.
// ids = alle API-profielen van dezelfde persoon; s = echte startdatum bij de huidige club; o = alleen wedstrijden bij deze club tellen (interim/assistent-verleden)
const CVER = {
  194: { n: "Míchel", ids: [82], s: "2026-07-01", fx: 1 }, // API zet Girona 2021-26 op "Ajax"
  201: { n: "Leeroy Echteld", ids: [18033, 25827], s: "2026-01-01" },
  420: { n: "Johan Plat", ids: [8242, 29085], s: "2026-07-01", x: [[5254, "2025-01-20", "2025-09-17"]] }, // Castellón jan-sep 2025
  410: { n: "Joseph Oosting", ids: [6671, 29160], s: "2026-07-01", fx: 1, e: "2025-09-04" }, // Twente 2023 t/m sep 2025
  426: { n: "Rogier Meijer", ids: [12353, 29111], s: "2026-07-01", x: [[413, "2020-07-01", "2025-07-01"]] }, // NEC tot einde 2024/25
  427: { n: "Henk Brugge", ids: [16324, 29091], s: "2026-07-01" },
  207: { n: "Mark Otten", ids: [25334, 26562], s: "2026-11-23", i: 1 },
  193: { n: "Alex Pastoor", ids: [1924, 30085], s: "2026-11-16" },
  198: { n: "Maurice Steijn", ids: [1156], s: "2026-11-13" },
  195: { n: "Jurgen Streppel", ids: [1147, 30041], s: "2026-10-27" },
  209: { n: "Sipke Hulshoff", ids: [10342], s: "2026-12-15", i: 1, o: 1 },
  210: { n: "Robin Veldman", ids: [17964], s: "2025-03-24" },
  413: { n: "Dick Schreuder", ids: [8258], s: "2025-07-01" }, // API zet NEC al op jan 2025
  415: { n: "John van den Brom", ids: [2003], s: "2025-09-15" },
};
async function coVer(env, tid, V) {
  const P = []; for (const id of V.ids) { try { const r = await capi(env, "/coachs?id=" + id, 86400); if (r && r[0]) P.push(r[0]); } catch (e) {} }
  const seen = new Set(); let car = [];
  for (const x of P) for (const j of x.career || []) { if (!j.team || !j.team.id || !j.start) continue; const kk = j.team.id + "|" + j.start; if (!seen.has(kk)) { seen.add(kk); car.push(j); } }
  // API-fout: vorige club "eindigt" 1 dag na start en de huidige club staat dan al open (bv. Míchel Girona→"Ajax" 2021) → die periode hoort bij de vorige club
  car.sort((a, b) => a.start.localeCompare(b.start));
  car = car.map((j, i) => { if (!V.fx || j.team.id !== tid || j.end || j.start >= V.s) return j; const pv = car.slice(0, i).reverse().find(x => x.team.id !== tid && x.end && Math.abs(Date.parse(x.end) - Date.parse(j.start)) <= 2 * 864e5); return pv ? { ...j, team: pv.team, end: V.e || V.s } : j; });
  car = car.filter(j => !(j.end && Date.parse(j.end) - Date.parse(j.start) <= 2 * 864e5)); // 1-dagsperiodes = ruis
  // huidige club: alles rond/na de echte start weg, één schone periode erin
  car = car.filter(j => !(j.team.id === tid && (!j.end || j.end <= j.start || j.end > V.s)));
  car = car.map(j => (!j.end || j.end > V.s) && j.start < V.s ? { ...j, end: V.s } : j).filter(j => j.start < V.s);
  if (V.o) car = [];
  for (const [xt, xs, xe] of V.x || []) { car = car.filter(j => j.team.id !== xt || j.end && j.end <= xs || j.start >= xe); car.push({ team: { id: xt }, start: xs, end: xe, vf: 1 }); }
  car.push({ team: { id: tid }, start: V.s, end: null });
  car.sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 0; i < car.length; i++) if (!car[i].end) { const nx = car.slice(i + 1).find(j => j.start > car[i].start && j.team.id !== car[i].team.id && !/U\d\d|Jong /i.test(j.team.name || "")); if (nx) car[i] = { ...car[i], end: nx.start }; }
  const f = P[0] || {}; return { id: f.id || 0, name: V.n, photo: (P.find(x => x.photo) || {}).photo || "", nationality: (P.find(x => x.nationality) || {}).nationality || "Netherlands", career: car };
}
async function coTeam(env, tid) {
  const V = CVER[tid];
  const lc = V ? 0 : await luCoach(env, tid); // trainer uit de laatste opstelling gaat voor
  const cs = V ? [] : lc ? await capi(env, "/coachs?id=" + lc, 86400) : await apiJ("/coachs?team=" + tid, env);
  let best = V ? await coVer(env, tid, V) : lc && cs[0] ? coFix(await coMerge(env, cs[0], tid), tid) : null, bs = best ? "9999" : "";
  for (const c of cs) for (const k of c.career || []) if (k.team && k.team.id === tid && !k.end && (k.start || "") > bs) { best = c; bs = k.start || ""; }
  if (!best) for (const c of cs) for (const k of c.career || []) if (k.team && k.team.id === tid && (k.start || "") > bs) { best = c; bs = k.start || ""; }
  if (!best) return null;
  if (bs !== "9999" && !V) best = await coMerge(env, best, tid);
  if (bs === "9999") { bs = ""; for (const k of best.career || []) if (k.team && k.team.id === tid && !k.end && (k.start || "") > bs) bs = k.start || ""; if (!bs) for (const k of best.career || []) if (k.team && k.team.id === tid && (k.start || "") > bs) bs = k.start || ""; } // trainer via opstelling: echte startdatum bij deze club
  // vorige clubs: einddatum corrigeren met de startdatum van de opvolger bij die club (API mist vaak de einddatum)
  { const C2 = []; for (const k of best.career || []) { if (!k.team || !k.team.id || k.team.id === tid || !k.start || k.vf) { C2.push(k); continue; }
      let cut = null; try { const O = await capi(env, "/coachs?team=" + k.team.id, 604800); for (const x of O || []) { if (x.id === best.id || coKey(x.name) && coKey(best.name) && coKey(x.name).l === coKey(best.name).l) continue; for (const j of x.career || []) if (j.team && j.team.id === k.team.id && j.start && j.start > k.start && (!cut || j.start < cut)) cut = j.start; } } catch (e) {}
      C2.push(cut && (!k.end || k.end > cut) ? { ...k, end: cut } : k); }
    best = { ...best, career: C2 }; }
  const now = Date.now() / 1000, car = (best.career || []).filter(k => k.team && k.team.id && k.start).map(k => ({ id: k.team.id, s: Date.parse(k.start) / 1000, e: k.end ? Date.parse(k.end) / 1000 + 86400 : now })).filter(k => !isNaN(k.s)).sort((a, b) => b.s - a.s);
  const curS = bs ? Date.parse(bs) / 1000 : 0, M = [], seen = new Set(); let calls = 0, err = 0, nLg = 0;
  for (const k of car) {
    if ((M.length >= 100 && nLg >= 100) || calls >= COCALLS) break;
    const ye = new Date(k.e * 1000).getUTCFullYear(), ys = new Date(k.s * 1000).getUTCFullYear() - 1;
    const part = [];
    for (let y = ye; y >= ys && calls < COCALLS; y--) {
      calls++; let L = []; try { L = await coFx(env, k.id, y); } catch (e) { err++; if (calls >= COCALLS) break; continue; }
      await new Promise(r => setTimeout(r, 350)); // rustig aan: de site deelt de API-limiet per minuut
      if (!bgOk()) { err++; break; }
      for (const f of L) if (f[1] >= k.s && f[1] <= k.e && !seen.has(f[0])) { seen.add(f[0]); part.push(f); }
      if (M.length + part.length >= 100 && nLg + part.filter(f => f[7]).length >= 100 && y < ye) break;
    }
    part.sort((a, b) => b[1] - a[1]).forEach(f => { const h = f[2] === k.id, gf = h ? f[4] : f[5], ga = h ? f[5] : f[4]; if (f[7]) nLg++; M.push({ t: f[1], lg: !!f[7], p: f[6] || gf === ga ? 1 : gf > ga ? 3 : 0, cur: k.id === tid && (!curS || k.s >= curS - 86400) }); });
  }
  M.sort((a, b) => b.t - a.t);
  if (err && M.length < 50) return null; // onvolledig door API-fout: later opnieuw i.p.v. te weinig wedstrijden tonen
  const ag = a => { const n = a.length, p = a.reduce((s, x) => s + x.p, 0); return { n, p: n ? Math.round(p / n * 100) / 100 : null }; };
  const m50 = M.slice(0, 50), a50 = ag(m50), a100 = ag(M.slice(0, 100)), ac = ag(M.filter(x => x.cur));
  const ML = M.filter(x => x.lg), l50 = ML.slice(0, 50), b50 = ag(l50), b100 = ag(ML.slice(0, 100)), bc = ag(ML.filter(x => x.cur));
  const lg = { n50: b50.n, p50: b50.p, n100: b100.n, p100: b100.p, nc: bc.n, pc: bc.p, w: l50.filter(x => x.p === 3).length, d: l50.filter(x => x.p === 1).length, l: l50.filter(x => x.p === 0).length };
  return { v: COV, c: best.name || "", cid: best.id, ph: best.photo || "", nat: best.nationality || "", st: bs, n50: a50.n, p50: a50.p, n100: a100.n, p100: a100.p, nc: ac.n, pc: ac.p, w: m50.filter(x => x.p === 3).length, d: m50.filter(x => x.p === 1).length, l: m50.filter(x => x.p === 0).length, lg };
}
async function coachStep(env) {
  if (!env.CHAT || !env.API_KEY || !bgOk()) return;
  const mi = new Date().getUTCMinutes();
  if (mi % 20 < 3) return; // niet tegelijk met prewarm (alleen werk als er rijen verouderd zijn, zie 7-dagencheck)
  const st = env.CHAT.get(env.CHAT.idFromName("__coach")), all = await (await st.fetch("https://chat/co-all")).json(), by = {};
  (all || []).forEach(o => by[o.id] = o);
  const d = new Date(), y = d.getUTCFullYear(), S = d.getUTCMonth() >= 6 ? y : y - 1;
  // 1) competitie zonder (verse) clublijst: eerst de clubs ophalen
  for (const [id, n] of COL) {
    const o = by[id];
    if (o && o.teams && o.teams.length && o.s === S && Date.now() - (o.tt || 0) < 7 * 864e5) continue; // ook verversen als de lijst nog van vorig seizoen is
    let rows = []; let s = S;
    let fail = false;
    for (const ss of [S, S - 1]) { try { const r = await apiJ("/standings?league=" + id + "&season=" + ss, env); const g = r[0] && r[0].league && r[0].league.standings; if (g && g.length) { rows = g.flat(); s = ss; break; } } catch (e) { fail = true; break; } } // fout (bv. limiet): NIET terugvallen op vorig seizoen, later opnieuw
    if (!rows.length) continue;
    const seenT = new Set(), teams = rows.filter(r => r.team && !seenT.has(r.team.id) && seenT.add(r.team.id)).map(r => ({ id: r.team.id, n: r.team.name, lg: r.team.logo || "", rk: r.rank }));
    const nw = { id, n, s, tt: Date.now(), teams, rows: (o && o.rows) || {} };
    Object.keys(nw.rows).forEach(k => { if (!teams.some(t => String(t.id) === k)) delete nw.rows[k]; });
    await st.fetch("https://chat/co-put", { method: "POST", body: JSON.stringify(nw) });
    return;
  }
  // 2) de club met de oudste gegevens bijwerken (1x per week; trainers wisselen niet vaak = minder API-verbruik)
  let pick = null, pt = Infinity;
  for (const [id] of COL) { const o = by[id]; if (!o || !o.teams) continue; for (const t of o.teams) { const r = o.rows[t.id], tt = !r ? 0 : r.v === COV || !r.c ? r.t || 0 : 1; /* oude berekening (v1) = zo snel mogelijk opnieuw */ if (tt < pt) { pt = tt; pick = [o, t]; } } }
  if (!pick || Date.now() - pt < 7 * 864e5) return;
  const [o, t] = pick;
  let r = null; try { r = await coTeam(env, t.id); } catch (e) { r = null; }
  o.rows[t.id] = r ? { ...r, t: Date.now() } : { ...(o.rows[t.id] || {}), v: COV, t: Date.now() - 7 * 864e5 + 6e5 }; // mislukt: over ca. 10 min opnieuw
  await st.fetch("https://chat/co-put", { method: "POST", body: JSON.stringify(o) });
}
async function refJob(env, k) {
  const id = RL[k % RL.length], y = new Date().getUTCFullYear();
  let fx = [], season = y;
  for (const s of [y, y - 1]) {
    try { fx = (await apiJ("/fixtures?league=" + id + "&season=" + s + "&status=FT", env)).filter(f => f.fixture.referee); } catch (e) { fx = []; }
    if (fx.length) { season = s; break; }
  }
  if (!fx.length) return;
  fx = fx.slice(-400);
  const o = {}, name = fx[0].league.country + " · " + fx[0].league.name;
  const proc = d => d.forEach(f => {
    const n = f.fixture.referee; if (!n) return;
    const q = o[n] = o[n] || { m: 0, y: 0, r: 0, f: 0, fc: 0, p: 0, g: 0, fi: "9999", la: "0", ml: [] }, dt = f.fixture.date.slice(0, 10);
    q.m++; q.g += (f.goals.home || 0) + (f.goals.away || 0); if (dt < q.fi) q.fi = dt; if (dt > q.la) q.la = dt;
    let my = 0, mr = 0, mp = 0;
    (f.events || []).forEach(e => { const dd = String(e.detail || ""); if (e.type == "Card") { if (/second yellow|red/i.test(dd)) { q.r++; mr++; } else if (/yellow/i.test(dd)) { q.y++; my++; } } else if (e.type == "Goal" && /^penalty/i.test(dd) || /missed penalty/i.test(dd)) { q.p++; mp++; } });
    q.ml.push([f.fixture.id, dt, f.teams.home.name, f.teams.away.name, f.goals.home, f.goals.away, my, mr, mp]); // wedstrijdlijst voor het scheidsrechtersprofiel
    let fl = 0, ok = false; (f.statistics || []).forEach(z => { const v = (z.statistics || []).find(t => t.type == "Fouls"); if (v && v.value != null) { fl += +v.value || 0; ok = true; } });
    if (ok) { q.f += fl; q.fc++; }
  });
  const ch = []; for (let i = 0; i < fx.length; i += 20) ch.push(fx.slice(i, i + 20));
  const work = async () => { while (ch.length) { const c = ch.shift(); try { proc(await apiJ("/fixtures?ids=" + c.map(f => f.fixture.id).join("-"), env)); } catch (e) {} } };
  await Promise.all([work(), work(), work(), work(), work()]);
  if (!Object.keys(o).length) return;
  Object.values(o).forEach(q => { q.ml.sort((a, b) => a[1] < b[1] ? 1 : -1); q.ml = q.ml.slice(0, 60); });
  const stub = env.CHAT.get(env.CHAT.idFromName("__refs"));
  await stub.fetch("https://chat/rput", { method: "POST", body: JSON.stringify({ id, n: name, s: season, t: Date.now(), rows: o }) });
}

export default {
  async scheduled(ev, env, ctx) {
    ctx.waitUntil(new Promise(r => setTimeout(r, 50000)).then(() => cntFlush(env))); // tellers van cron-taken
    if (ev.cron === "* * * * *" || ev.cron === "*/1 * * * *") { ctx.waitUntil(pushJob(env)); ctx.waitUntil(scoutStep(env).catch(() => {})); ctx.waitUntil(coachStep(env).catch(() => {})); ctx.waitUntil(ffStep(env).catch(() => {})); ctx.waitUntil(xAuto(env).catch(() => {})); ctx.waitUntil(xSched(env).catch(() => {})); ctx.waitUntil(xGoalStep(env).catch(() => {})); ctx.waitUntil(xPoll(env).catch(() => {})); ctx.waitUntil(xPre(env).catch(() => {})); ctx.waitUntil(xEuro(env).catch(() => {})); ctx.waitUntil(mrStep(env).catch(() => {})); return; }
    if (ev.cron === "1-59/2 * * * *") { ctx.waitUntil((async () => { const fc = { waitUntil: p => p.catch(() => {}) }; try { await cmAgg(env, fc); } catch (e) {} try { await kpAgg(env, fc, 203); } catch (e) {} })()); ctx.waitUntil(xQuote(env).catch(() => {})); ctx.waitUntil(xAnl(env).catch(() => {})); ctx.waitUntil(xAnlNL(env).catch(() => {})); ctx.waitUntil(xNLB(env).catch(() => {})); ctx.waitUntil(xGame(env).catch(() => {})); ctx.waitUntil(anlWarm(env).catch(() => {})); ctx.waitUntil(xWeek(env).catch(() => {})); ctx.waitUntil(xRef(env).catch(() => {})); ctx.waitUntil(xDha(env).catch(() => {})); ctx.waitUntil(pmStep(env).catch(() => {})); return; } // niet-tweet-taken en zoekopdrachten op oneven minuten: eigen limiet
    if (ev.cron === "*/2 * * * *") { ctx.waitUntil(oddsWarm(env).catch(() => {})); ctx.waitUntil(preWarm(env).catch(() => {})); ctx.waitUntil(dayWarm(env).catch(() => {})); ctx.waitUntil(topWarm(env).catch(() => {})); ctx.waitUntil(tbWarm(env).catch(() => {})); return; } // zware opwarm-taken apart: eigen limiet aan verzoeken, zodat de bot-tweets niet blokkeren
    if (ev.cron === "*/20 * * * *") ctx.waitUntil(indexNow(env).catch(() => {}));
    if (ev.cron === "*/20 * * * *" && env.CHAT) ctx.waitUntil(env.CHAT.get(env.CHAT.idFromName("__src")).fetch("https://chat/src-fix?d=2026-12-17&k=direct&n=25&once=test1217").catch(() => {})); // eenmalig: 25 testbezoeken van 17 dec eraf
    if (ev.cron === "7,37 * * * *") { if (env.CHAT) { const k = Math.floor(ev.scheduledTime / 1800000); ctx.waitUntil(refJob(env, k).catch(() => {})); } return; }
    ctx.waitUntil(prewarm(env, new Date(ev.scheduledTime).getUTCMinutes() < 20));
  },
  async fetch(req, env, ctx) {
    const origin = req.headers.get("Origin") || "";
    const list = (env.ALLOW || "").split(",").map(x => x.trim()).filter(Boolean);
    const ok = !list.length || list.includes(origin);
    const cors = {
      "Access-Control-Allow-Origin": list.length ? (ok ? origin : list[0]) : "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const u = new URL(req.url);
    if (Date.now() - UFL > 20000) ctx.waitUntil(cntFlush(env));
    // _f=1: de site meldt dat de wedstrijd afgelopen is → antwoord 6 uur bewaren (verandert niet meer). Wordt niet naar API-Football gestuurd.
    const FIN = /[?&]_f=1(&|$)/.test(u.search);
    const path = FIN ? (u.pathname + u.search.replace(/([?&])_f=1(&|$)/, (m, a, b) => b ? a : "").replace(/[?&]$/, "")) : u.pathname + u.search;
    if (u.pathname === "/") return new Response("ScoreAtlas proxy OK", { headers: cors });
    { const lm = /^\/logo\/(\d{1,7})\.png$/.exec(u.pathname); if (lm) { const ck = new Request("https://x.cache/logo/" + lm[1]); const cache = caches.default; let hit = await cache.match(ck); if (!hit) { const r = await fetch("https://media.api-sports.io/football/teams/" + lm[1] + ".png", { cf: { cacheTtl: 2592000 } }); if (!r.ok) return new Response("", { status: 404, headers: cors }); hit = new Response(await r.arrayBuffer(), { headers: { "content-type": "image/png", "Cache-Control": "public, max-age=2592000" } }); ctx.waitUntil(cache.put(ck, hit.clone())); } return new Response(hit.body, { headers: { ...cors, "content-type": "image/png", "Cache-Control": "public, max-age=2592000" } }); } }
    if (u.pathname === "/pm") { const id = parseInt(u.searchParams.get("f"), 10); let P = null; if (id) { try { P = await ffKv(env, "pm:" + id); } catch (e) {} } return new Response(JSON.stringify(P && P.s ? { s: P.s } : { s: [] }), { headers: { ...cors, "content-type": "application/json", "Cache-Control": "public, max-age=30" } }); }
    if (u.pathname === "/usage" && u.searchParams.get("rl")) {
      // Diagnose: verzoeken per minuut per bron (laatste 15 min) + limietkoppen van API-Football
      const H = { "content-type": "application/json", "Cache-Control": "no-store", ...cors };
      let cnt = {}; try { cnt = await (await env.CHAT.get(env.CHAT.idFromName("__cnt")).fetch("https://chat/cnt-get")).json(); } catch (e) {}
      const now = Math.floor(Date.now() / 60000), rows = Object.keys(cnt).filter(k => +k > now - 15).sort().map(k => ({ min: new Date(+k * 60000).toISOString().slice(11, 16), tot: Object.entries(cnt[k]).filter(([t]) => !t.startsWith("RL:")).reduce((a, [, n]) => a + n, 0), rl: Object.entries(cnt[k]).filter(([t]) => t.startsWith("RL:")).reduce((a, [, n]) => a + n, 0), top: Object.entries(cnt[k]).sort((a, b) => b[1] - a[1]).slice(0, 8) }));
      let hd = null; try { const r = await upF(env, "/timezone"); hd = { all: [...r.headers.entries()].filter(([k]) => /rate|limit|remain/i.test(k)), lim: r.headers.get("x-ratelimit-limit"), rem: r.headers.get("x-ratelimit-remaining"), dl: r.headers.get("x-ratelimit-requests-limit"), dr: r.headers.get("x-ratelimit-requests-remaining"), b: (await r.text()).slice(0, 160) }; } catch (e) {}
      return new Response(JSON.stringify({ via: env.RELAY && env.RELAY_TOKEN ? (Date.now() > RLYBAD ? "relay" : "direct (relais faalde)") : "direct", hd, rows }), { headers: H });
    }
    if (u.pathname === "/usage") {
      // Toont hoeveel API-aanvragen vandaag gebruikt zijn. /status van API-Football telt zelf niet mee. 60 s in geheugen.
      const ck = new Request("https://usage.cache/v1"); let d = null;
      const hit = await caches.default.match(ck);
      if (hit) d = await hit.json();
      else {
        try {
          const r = await upF(env, "/status");
          const j = await r.json(), q = (j.response || {}).requests || {}, sub = (j.response || {}).subscription || {};
          d = { used: +q.current || 0, limit: +q.limit_day || 0, plan: sub.plan || "", t: Date.now() };
          if (d.limit) await caches.default.put(ck, new Response(JSON.stringify(d), { headers: { "Cache-Control": "public, max-age=60" } }));
        } catch (e) { d = null; }
      }
      const H = { "content-type": "application/json", "Cache-Control": "no-store", ...cors };
      if (!d || !d.limit) return new Response(JSON.stringify({ error: "geen gegevens" }), { status: 502, headers: H });
      const left = Math.max(0, d.limit - d.used), pct = Math.min(100, Math.round(d.used / d.limit * 100));
      if (u.searchParams.get("json") !== null || /application\/json/.test(req.headers.get("accept") || "") && !/text\/html/.test(req.headers.get("accept") || ""))
        return new Response(JSON.stringify({ used: d.used, limit: d.limit, left, pct, plan: d.plan }), { headers: H });
      const col = pct < 60 ? "#16a24a" : pct < 85 ? "#e0a800" : "#d33";
      const f = n => n.toLocaleString("nl-NL");
      const html = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Gebruik</title><body style="font:18px -apple-system,system-ui,sans-serif;margin:0;padding:28px;background:#f3f8f4;color:#0b2b17"><h1 style="font-size:22px;margin:0 0 6px">API-gebruik vandaag</h1><p style="margin:0 0 18px;color:#567">Abonnement: ${d.plan || "onbekend"} · bijgewerkt ${new Date(d.t || Date.now()).toLocaleTimeString("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" })}</p><div style="background:#dfe9e2;border-radius:12px;height:26px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${col}"></div></div><p style="font-size:34px;font-weight:800;margin:14px 0 2px">${f(d.used)} <span style="font-size:18px;font-weight:600;color:#567">van ${f(d.limit)}</span></p><p style="margin:0 0 18px">${pct}% gebruikt · nog <b>${f(left)}</b> over</p><p style="color:#567;font-size:15px">De teller begint elke nacht om 00:00 UTC opnieuw (01:00 in de winter, 02:00 in de zomer). Boven 85% (rood): overweeg een groter abonnement.</p>`;
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (u.pathname === "/online") {
      // Teller "nu online": telt unieke bezoekers van de laatste 90 seconden. IP wordt alleen kort als onherleidbare code in het geheugen gebruikt.
      const H = { ...cors, "content-type": "application/json", "Cache-Control": "no-store" };
      if (!ok || req.method !== "POST" || !env.CHAT) return new Response('{"n":0}', { headers: H });
      try {
        const r = await env.CHAT.get(env.CHAT.idFromName("__online")).fetch("https://chat/online?ip=" + encodeURIComponent(req.headers.get("cf-connecting-ip") || ""), { method: "POST" });
        return new Response(r.body, { status: 200, headers: H });
      } catch (e) { return new Response('{"n":0}', { headers: H }); }
    }
    if (u.pathname === "/live") {
      if (!ok || req.method !== "GET") return new Response("Forbidden", { status: 403, headers: cors });
      if (!env.LIVE) return new Response("Live niet beschikbaar", { status: 501, headers: cors });
      const r = await env.LIVE.get(env.LIVE.idFromName("live")).fetch("https://live/sse");
      const out = new Response(r.body, { status: r.status, headers: r.headers });
      Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
      out.headers.set("Cache-Control", "no-store");
      return out;
    }
    if (u.pathname === "/chat") {
      if (!ok) return new Response("Forbidden", { status: 403, headers: cors });
      if (!env.CHAT) return new Response(JSON.stringify({ error: "Forum niet beschikbaar" }), { status: 501, headers: { ...cors, "content-type": "application/json" } });
      const room = u.searchParams.get("room") || "";
      if (!/^[A-Za-z0-9]{1,16}$/.test(room)) return new Response("Bad room", { status: 400, headers: cors });
      if (req.method !== "GET" && req.method !== "POST") return new Response("Method", { status: 405, headers: cors });
      const body = req.method === "POST" ? await req.text() : null;
      if (body && body.length > 3000) return new Response("Too large", { status: 413, headers: cors });
      const stub = env.CHAT.get(env.CHAT.idFromName(room));
      const r = await stub.fetch("https://chat/x?u=" + encodeURIComponent((u.searchParams.get("u") || "").slice(0, 40)) + "&ip=" + encodeURIComponent(req.headers.get("cf-connecting-ip") || ""), { method: req.method, body });
      const out = new Response(r.body, r);
      Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
      out.headers.set("Cache-Control", "no-store");
      return out;
    }
    if (u.pathname === "/am") {
      // Amateur- en jeugdwedstrijden: alleen voor Nederlandse IP-adressen.
      if (!ok) return new Response("Forbidden", { status: 403, headers: cors });
      const H = { ...cors, "content-type": "application/json", "Cache-Control": "no-store" };
      const nl = ((req.cf && req.cf.country) || req.headers.get("cf-ipcountry") || "") === "NL";
      if (!nl) return new Response(JSON.stringify({ nl: false, list: [] }), { headers: H });
      if (!env.CHAT) return new Response(JSON.stringify({ error: "Niet beschikbaar" }), { status: 501, headers: H });
      if (req.method !== "GET" && req.method !== "POST") return new Response("Method", { status: 405, headers: cors });
      const body = req.method === "POST" ? await req.text() : null;
      if (body && body.length > 1500) return new Response("Too large", { status: 413, headers: cors });
      const r = await env.CHAT.get(env.CHAT.idFromName("__am")).fetch("https://chat/am?ip=" + encodeURIComponent(req.headers.get("cf-connecting-ip") || ""), { method: req.method, body });
      return new Response(r.body, { status: r.status, headers: H });
    }
    if (u.pathname === "/trainers") {
      // Trainers-ranglijst (punten per wedstrijd), per competitie; gegevens bouwt coachStep (cron) op. Leest alleen opgeslagen gegevens (geen API-verbruik)
      if (req.method !== "GET") return new Response("Forbidden", { status: 403, headers: cors });
      if (!env.CHAT) return new Response("[]", { headers: { ...cors, "content-type": "application/json" } });
      const r = await env.CHAT.get(env.CHAT.idFromName("__coach")).fetch("https://chat/co-all");
      let arr = []; try { arr = (await r.json()).filter(o => COL.some(c => c[0] === o.id)); } catch (e) {}
      const out = new Response(JSON.stringify(arr), { headers: { "content-type": "application/json" } });
      Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
      out.headers.set("Cache-Control", "public, max-age=600");
      return out;
    }
    if (u.pathname === "/refs") {
      if (!ok || req.method !== "GET") return new Response("Forbidden", { status: 403, headers: cors });
      if (!env.CHAT) return new Response("[]", { headers: { ...cors, "content-type": "application/json" } });
      const r = await env.CHAT.get(env.CHAT.idFromName("__refs")).fetch("https://chat/rget");
      const out = new Response(r.body, r);
      Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
      out.headers.set("Cache-Control", "no-store");
      return out;
    }
    if (u.pathname === "/feedback") {
      // Feedback van bezoekers (sterren + tekst). Lezen: /feedback?key=JOUW_ADMIN_CODE
      if (!env.CHAT) return new Response("Niet beschikbaar", { status: 501, headers: cors });
      const st = env.CHAT.get(env.CHAT.idFromName("__fb"));
      if (req.method === "POST") {
        if (!ok) return new Response("Forbidden", { status: 403, headers: cors });
        const t = await req.text(); if (t.length > 4000) return new Response("Too large", { status: 413, headers: cors });
        const r = await st.fetch("https://chat/fb-put?ip=" + encodeURIComponent(req.headers.get("cf-connecting-ip") || "") + "&c=" + encodeURIComponent((req.cf && req.cf.country) || ""), { method: "POST", body: t });
        return new Response(r.body, { status: r.status, headers: { ...cors, "content-type": "application/json", "Cache-Control": "no-store" } });
      }
      if (req.method === "GET") {
        if (!env.ADMIN || u.searchParams.get("key") !== env.ADMIN) return new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:18px -apple-system,system-ui,sans-serif;padding:28px;background:#f3f8f4;color:#0b2b17"><h1 style="font-size:22px">🔒 Feedback-pagina</h1><p>${!env.ADMIN ? "Er is nog geen <b>ADMIN</b>-code ingesteld in Cloudflare (Settings → Variables and Secrets)." : u.searchParams.get("key") ? "Deze code klopt niet. Let op hoofdletters en spaties." : "Zet je code achter de link: <b>/feedback?key=JOUWCODE</b>"}</p>`, { status: 403, headers: { "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
        const r = await st.fetch("https://chat/fb-list");
        const L = await r.json();
        const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
        const avg = L.length ? (L.reduce((a, x) => a + x.r, 0) / L.length).toFixed(1) : "–";
        const cnt = [5, 4, 3, 2, 1].map(n => n + "★ " + L.filter(x => x.r === n).length).join(" · ");
        const rows = L.slice().reverse().map(x => `<div style="background:#fff;border-radius:12px;padding:12px 14px;margin:0 0 10px;box-shadow:0 1px 4px #0001"><div style="color:#f5b301;font-size:20px">${"★".repeat(x.r)}<span style="color:#ccd">${"★".repeat(5 - x.r)}</span></div><div style="margin:6px 0;white-space:pre-wrap">${esc(x.txt) || "<i style=color:#999>(yazı yok)</i>"}</div><div style="color:#789;font-size:13px">${new Date(x.t).toLocaleString("tr-TR", { timeZone: "Europe/Amsterdam" })} · ${esc(x.l)} · ${esc(x.c)} · ${esc(x.v)} · ${esc(x.u)}</div></div>`).join("");
        const html = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Geri bildirim</title><body style="font:16px -apple-system,system-ui,sans-serif;margin:0;padding:20px;background:#f3f8f4;color:#0b2b17"><h1 style="font-size:22px;margin:0 0 4px">ScoreAtlas geri bildirimleri</h1><p style="margin:0 0 16px;color:#567">${L.length} yorum · ortalama ${avg}★<br>${cnt}</p>${rows || "<p>Henüz geri bildirim yok.</p>"}`;
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
      }
      return new Response("Method", { status: 405, headers: cors });
    }
    if (u.pathname === "/totw-img") {
      const src = u.searchParams.get("u") || "";
      if (!/^https:\/\/media\.api-sports\.io\//.test(src)) return new Response("", { status: 400 });
      const r = await fetch(src, { cf: { cacheTtl: 604800, cacheEverything: true } });
      return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "image/png", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=604800" } });
    }
    if (u.pathname === "/totw") {
      // Haftanın 11'i: /totw?league=203&round=13 (zonder round = laatste gespeelde ronde); &json=1 geeft de gegevens
      const lg = +u.searchParams.get("league") || 203, now = new Date(), season = +u.searchParams.get("season") || (now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1), rnd = +u.searchParams.get("round") || 0;
      if (!u.searchParams.get("json")) return new Response(TOTW_HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
      const tk = new Request("https://totw.cache.scoreatlas/res/" + lg + "/" + season + "/" + rnd), th = await caches.default.match(tk); let d = null; if (th) { try { d = await th.json(); } catch (e) {} }
      if (!d) { try { d = await totwData(env, lg, season, rnd); } catch (e) { d = { err: String(e && e.message || e) }; } if (d && d.n && !d.e && !d.err) ctx.waitUntil(caches.default.put(tk, new Response(JSON.stringify(d), { headers: { "Cache-Control": "public, max-age=" + (rnd ? 86400 : 3600) } }))); }
      return new Response(JSON.stringify(d), { headers: { ...cors, "content-type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=600" } });
    }
    if (u.pathname === "/hlstat") {
      // Overzicht: hoeveel afgelopen wedstrijden (grote competities) een samenvatting hebben. ?d=JJJJ-MM-DD&cc=NL
      const H = { ...cors, "content-type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
      const d = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("d") || "") ? u.searchParams.get("d") : new Date(Date.now() - 864e5).toISOString().slice(0, 10);
      const cc = (u.searchParams.get("cc") || (req.cf && req.cf.country) || "").toUpperCase();
      const LG = new Set([203, 204, 206, 39, 40, 45, 48, 140, 143, 135, 137, 78, 81, 61, 66, 88, 90, 94, 96, 144, 2, 3, 848]);
      const fp = "/fixtures?date=" + d; let j = null; const hc = await caches.default.match(new Request(UP + fp)); if (hc) { try { j = await hc.json(); } catch (e) {} }
      if (!j) j = await twGet(env, fp, 1800);
      const F = (j.response || []).filter(x => LG.has(x.league.id) && ["FT", "AET", "PEN"].includes(x.fixture.status.short));
      const o0 = +u.searchParams.get("o") || 0, k0 = Math.min(6, +u.searchParams.get("k") || 5), tot = F.length; F.splice(0, o0); F.splice(k0);
      const out = []; let i = 0;
      const one = async x => { const q = { id: x.fixture.id, lid: x.league.id, hid: x.teams.home.id, aid: x.teams.away.id, ts: x.fixture.timestamp, h: x.teams.home.name, a: x.teams.away.name, cc };
        const ck = new Request("https://hlcache.scoreatlas/fx5/" + q.id + "/" + cc), hit = await caches.default.match(ck); let L = null; if (hit) { try { L = await hit.json(); } catch (e) {} }
        if (!Array.isArray(L)) { let A = [], B = []; try { A = await hlFind(q); } catch (e) {} try { B = await hlFind2(q); } catch (e) {} const seen = new Set(); L = [...A, ...B].filter(z => z && z.v && !seen.has(z.v) && seen.add(z.v)).slice(0, 8); ctx.waitUntil(caches.default.put(ck, new Response(JSON.stringify(L), { headers: { "Cache-Control": "public, max-age=" + (L.length ? 10800 : 180) } }))); }
        out.push({ lg: x.league.name, m: q.h + " - " + q.a, ok: L.length > 0, c: (L[0] || {}).c || "" }); };
      const W = async () => { while (i < F.length) { const x = F[i++]; try { await one(x); } catch (e) { out.push({ lg: x.league.name, m: x.teams.home.name + " - " + x.teams.away.name, ok: false, err: String(e && e.message || e).slice(0, 80) }); } } };
      await Promise.all([W(), W()]);
      out.sort((p, q) => p.lg.localeCompare(q.lg));
      return new Response(JSON.stringify({ d, cc, tot, o: o0, n: out.length, met: out.filter(x => x.ok).length, L: out }), { headers: H });
    }
    if (u.pathname.startsWith("/x/")) return xRoute(u, env);
    if (u.pathname === "/coachh2h") {
      // Trainer tegen trainer; resultaat 12 uur in cache per trainerpaar/teampaar
      const H = { ...cors, "content-type": "application/json; charset=utf-8" }, n = k => +u.searchParams.get(k) || 0, h = n("h"), a = n("a"), ch = n("ch"), ca = n("ca");
      if (!h || !a) return new Response("{}", { headers: H });
      const k = new Request("https://cvc.scoreatlas/v3/" + h + "-" + a + "-" + ch + "-" + ca), hit = await caches.default.match(k);
      if (hit) return new Response(await hit.text(), { headers: { ...H, "Cache-Control": "public, max-age=3600" } });
      let d; try { d = await coachH2H(env, h, a, ch, ca); } catch (e) { return new Response(JSON.stringify({ err: 1, em: String(e && e.message || e).slice(0, 160) }), { headers: H }); }
      const body = JSON.stringify(d); ctx.waitUntil(caches.default.put(k, new Response(body, { headers: { "Cache-Control": "public, max-age=43200" } })));
      return new Response(body, { headers: { ...H, "Cache-Control": "public, max-age=3600" } });
    }
    if (u.pathname === "/fantezi") {
      // ScoreAtlas Fantezi puanı (eigen berekening uit API-Football; cron vult elke ~6 uur)
      const H = { ...cors, "content-type": "application/json; charset=utf-8" };
      if (!env.CHAT) return new Response("{}", { headers: H });
      let d = null; try { d = await ffKv(env, "res"); } catch (e) {}
      if (u.searchParams.get("dg")) { let st = null; try { st = await ffKv(env, "st2"); } catch (e) {} let sub = null; if (u.searchParams.get("dg") === "sub") { try { const z = await apiJ("/status", env); const o = Array.isArray(z) ? z[0] : z; sub = { plan: o && o.subscription && o.subscription.plan, req: o && o.requests }; } catch (e) { sub = String(e.message).slice(0, 120); } }
        return new Response(JSON.stringify({ sub, st: st && { S: st.S, list: st.list.length, done: st.done.length, e: st.e, em: st.em }, rl: RLS, m: d && d.m, n: d && d.n, top: d && d.pl.slice(0, 3), gk: d && d.gk.slice(0, 2) }), { headers: H }); }
      return new Response(JSON.stringify(d || { err: "wait" }), { headers: { ...H, "Cache-Control": "public, max-age=" + (d ? 600 : 60) } });
    }
    if (u.pathname === "/hl") {
      // Maç özeti: resmi YouTube-video bij een afgelopen wedstrijd (alleen embedden)
      const H = { ...cors, "content-type": "application/json; charset=utf-8" };
      const dgv = u.searchParams.get("dg") || ""; if (dgv.startsWith("@")) { const f = await hlFeed(dgv); return new Response(JSON.stringify({ id: f.id, c: f.c, v: f.v.map(e => [e.t, new Date(e.p).toISOString().slice(0, 16)]) }), { headers: H }); } if (dgv.startsWith("v:")) { const a = await hlAvail(dgv.slice(2), String((req.cf && req.cf.country) || "")); return new Response(JSON.stringify({ ...a, cc: req.cf && req.cf.country, colo: req.cf && req.cf.colo }), { headers: H }); } if (dgv.startsWith("s:")) { const L = await hlSearch(dgv.slice(2)); return new Response(JSON.stringify(L.slice(0, 12)), { headers: H }); } if (dgv) { const out = []; for (const h of [...new Set([...Object.values(HLC).flat(), ...Object.values(HLT)])]) { try { const f = await hlFeed(h); out.push({ h, id: f.id, c: f.c, n: f.v.length, top: f.v.slice(0, 3).map(e => e.t) }); } catch (e) { out.push({ h, err: String(e) }); } } return new Response(JSON.stringify(out), { headers: H }); }
      const q = { id: +u.searchParams.get("id") || 0, lid: +u.searchParams.get("lid") || 0, hid: +u.searchParams.get("hid") || 0, aid: +u.searchParams.get("aid") || 0, ts: +u.searchParams.get("ts") || 0, h: (u.searchParams.get("h") || "").slice(0, 60), a: (u.searchParams.get("a") || "").slice(0, 60) };
      if (!q.id || !q.h || !q.a) return new Response("{}", { headers: H });
      try { const fx0 = ((await apiJ("/fixtures?id=" + q.id, env)) || [])[0]; if (fx0) { q.ts = fx0.fixture.timestamp * 1000; q.gh = fx0.goals.home; q.ga = fx0.goals.away; } } catch (e) {} // nooit een oude video van hetzelfde duel
      const rk = new Request("https://hlcache.scoreatlas/res2/" + q.id + "/" + String((req.cf && req.cf.country) || u.searchParams.get("cc") || "").toUpperCase());
      if (!u.searchParams.get("dbg")) { const rh = await caches.default.match(rk); if (rh) return new Response(await rh.text(), { headers: { ...H, "Cache-Control": "private, max-age=1800" } }); } // al gevonden: direct antwoord
      const ck = new Request("https://hlcache.scoreatlas/fx5/" + q.id + "/" + String((req.cf && req.cf.country) || u.searchParams.get("cc") || "").toUpperCase()), c = caches.default, hit = await c.match(ck);
      const cc = String((req.cf && req.cf.country) || u.searchParams.get("cc") || "").toUpperCase(); q.cc = cc;
      let L = null; if (hit) { try { L = await hit.json(); } catch (e) {} }
      if (!Array.isArray(L)) {
        const [A, B] = await Promise.all([hlFind(q).catch(() => []), hlFind2(q).catch(() => [])]); // tegelijk
        const seen = new Set(); L = [...A, ...B].filter(x => x && x.v && !seen.has(x.v) && seen.add(x.v)).slice(0, 8);
        ctx.waitUntil(c.put(ck, new Response(JSON.stringify(L), { headers: { "Cache-Control": "public, max-age=" + (L.length ? 10800 : 180) } })));
      }
      // Voorkeur: Turkije → Turkse zender eerst; elders → officiële clubkanalen eerst (die zijn meestal wereldwijd te zien)
      const BTRs = new Set(["UCPe9vNjHF1kEExT5kHwc7aw", "UCzzylIZKbeIDhohxAaQFy1Q", "UCRiplhSB19YwGQ2unSHQJig", "UCJElRTCNEmLemgirqvsW63Q"]);
      // Zenders met rechten in één land/regio: alleen daar tonen
      const HOME = { "UCqZQlzSHbVJrwrn5XvzrzcA": "US", "UC0YatYmg5JRYzXJPxIdRd8g": "US CA", "UCET00YnetHT7tOpu12v8jxg": "US", "UC6c1z7bA__85CIWZ_jpCK-Q": "US", "UC4i_9WvfPRTuRWEaWyfKuFw": "GB IE", "UCNAf1k0yIjyGu3k9BwAg3lg": "GB IE", "UC_VsQmcsFWUhGn3DTwiO8bg": "DE AT CH", "UCXnPiEv1DoUCDAqDUXT9shQ": "NL BE" };
      // beIN SPORTS Türkiye heeft voor buitenlandse competities alleen rechten in Turkije (YouTube blokkeert die video's elders)
      const trOnly = x => x.cid === BTR && ![203, 204, 205, 206].includes(q.lid);
      const homeOk = x => (!trOnly(x) || !cc || cc === "TR") && (!HOME[x.cid] || !cc || HOME[x.cid].split(" ").includes(cc));
      const rank = x => (HOME[x.cid] && cc && HOME[x.cid].split(" ").includes(cc)) || (cc === "TR" && BTRs.has(x.cid)) ? 0 : x.club ? 1 : HOME[x.cid] ? 3 : 2;
      const C = L.slice().sort((a, b) => rank(a) - rank(b));
      // Beschikbaarheid van de eerste 4 geschikte kandidaten tegelijk ophalen (hlGet cachet ze; de lus hieronder gebruikt dan de cache)
      await Promise.all(C.filter(x => homeOk(x) && !HLBAD.test(hlN(x.t))).slice(0, 4).map(x => hlAvail(x.v, cc).catch(() => null)));
      let pick = null, alt = null;
      let tries = 0; const LOG = [];
      for (const x of C) {
        if (!homeOk(x)) { LOG.push([x.c, "home"]); continue; }
        if (q.gh != null) { const sm = String(x.t).replace(/\b(19|20)\d\d\s*[\/-]\s*\d{2,4}\b/g, " ").match(/(?:^|[^\d])(\d{1,2})\s*[-–:]\s*(\d{1,2})(?![\d])/); if (sm && !((+sm[1] === q.gh && +sm[2] === q.ga) || (+sm[1] === q.ga && +sm[2] === q.gh))) { LOG.push([x.c, "andere uitslag"]); continue; } } if (HLBAD.test(hlN(x.t))) { LOG.push([x.c, "geen wedstrijdsamenvatting"]); continue; } if (++tries > 4) break;
        let a; try { a = await hlAvail(x.v, cc); } catch (e) { continue; } LOG.push([x.c, x.t.slice(0, 40), a.st, a.rs, a.ok, a.d ? new Date(a.d).toISOString().slice(0, 10) : ""]);
        if (!a.ok) continue;
        // Datum zeker weten (anders kan een oud duel tussen dezelfde clubs verschijnen)
        let d = a.d || x.p || 0;
        if (!d && x.cid) { try { const f = await hlFeed(x.cid); const e = f.v.find(z => z.v === x.v); if (e) d = e.p; } catch (e) {} }
        const ssn = /\b20\d\d\b/.test(x.t); // hlYr heeft een verkeerd jaar al afgewezen
        if (q.ts && !d && !ssn) { LOG.push([x.c, "geen datum"]); continue; }
        const oldM = q.ts && Date.now() - q.ts > 30 * 864e5, scT = q.gh != null && /(?:^|[^\d])(\d{1,2})\s*[-–:]\s*(\d{1,2})(?![\d])/.test(String(x.t).replace(/\b(19|20)\d\d\s*[\/-]\s*\d{2,4}\b/g, " "));
        if (oldM) { if (!scT && !ssn) { LOG.push([x.c, "oud duel zonder uitslag/jaar"]); continue; } if (d && d < q.ts - 2 * 3600e3) { LOG.push([x.c, "voor de wedstrijd"]); continue; } }
        else if (q.ts && d && (d < q.ts - 2 * 3600e3 || d > q.ts + 5 * 86400e3)) { LOG.push([x.c, "oude datum"]); continue; }
        if (a.emb) { pick = x; break; } if (!alt) alt = { ...x, ne: 1 };
      }
      pick = pick || alt;
      const r = pick ? { v: pick.v, t: pick.t, c: pick.c, ...(pick.ne ? { ne: 1 } : {}) } : null;
      if (u.searchParams.get("dbg")) return new Response(JSON.stringify({ cc, colo: req.cf && req.cf.colo, n: L.length, cand: L.map(x => [x.c, x.t.slice(0, 50), x.club ? "club" : ""]), log: LOG, r }, null, 1), { headers: H });
      if (r) ctx.waitUntil(caches.default.put(rk, new Response(JSON.stringify(r), { headers: { "Cache-Control": "public, max-age=3600" } })));
      return new Response(JSON.stringify(r || {}), { headers: { ...H, "Cache-Control": "private, max-age=" + (r ? 1800 : 60) } });
    }
    if (u.pathname === "/oyun/score" || u.pathname === "/oyun/top") {
      // Günün Futbolcusu: dagelijkse ranglijst (naam + aantal pogingen + tijd). Uitslag wordt gecontroleerd met oyun.json.
      const H = { ...cors, "content-type": "application/json" }, today = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10), DO = env.CHAT && env.CHAT.get(env.CHAT.idFromName("__oyun"));
      if (!DO) return new Response("{}", { headers: H });
      if (u.pathname === "/oyun/top") { const d = /^\d{4}-\d\d-\d\d$/.test(u.searchParams.get("d") || "") ? u.searchParams.get("d") : today, me = (u.searchParams.get("me") || "").replace(/[^a-f0-9]/g, "").slice(0, 24);
        const l = /^(nl|en|de|es|it|fr)$/.test(u.searchParams.get("l") || "") ? u.searchParams.get("l") : "tr", r = await DO.fetch("https://chat/oy-top?d=" + d + "&me=" + me + "&l=" + l); return new Response(await r.text(), { headers: { ...H, "Cache-Control": "no-store" } }); }
      if (req.method !== "POST") return new Response("{}", { headers: H });
      let b = {}; try { b = JSON.parse((await req.text()).slice(0, 800)); } catch (e) {}
      const id = String(b.id || "").replace(/[^a-f0-9]/g, "").slice(0, 24), n = String(b.n || "").normalize("NFC").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 18), g = Array.isArray(b.g) ? b.g.map(Number).slice(0, 7) : [], ms = Math.max(0, Math.min(864e5, +b.ms || 0));
      if (b.d !== today || id.length < 12 || n.length < 2 || !g.length || g.length > 3 || new Set(g).size !== g.length) return new Response('{"e":"bad"}', { headers: H });
      if (/(^|\s)(amk|aq|amq|oç|oc)(\s|$)|orospu|siktir|sikerim|sikik|yarrak|yarak|amcık|amcik|ibne|göt|pezevenk|kahpe|piç|pic kurusu/i.test(n)) return new Response('{"e":"name"}', { headers: H });
      const J = await (await fetch("https://scoreatlas.org/oyun.json", { cf: { cacheTtl: 600, cacheEverything: true } })).json(), ids = new Set(J.pl.map(p => p[0]));
      if (!g.every(x => ids.has(x))) return new Response('{"e":"bad"}', { headers: H });
      const lg = /^(nl|en|de|es|it|fr)$/.test(b.l || "") ? b.l : "tr", PO = (J.pools && J.pools[lg]) || J.pool, N = Math.max(1, Math.round((Date.parse(today) - Date.parse(J.start)) / 864e5) + 1), ans = PO[(N - 1) % PO.length], w = g[g.length - 1] === ans && g.indexOf(ans) === g.length - 1;
      if (!w && g.length < 3) return new Response('{"e":"bad"}', { headers: H });
      const r = await DO.fetch("https://chat/oy-add", { method: "POST", body: JSON.stringify({ d: today, l: lg, id, n, s: w ? g.length : 7, ms }) }); return new Response(await r.text(), { headers: H });
    }
    if (u.pathname === "/src") {
      // Ziyaretçi kaynağı: elk apparaat telt 1x per dag (de site stuurt alleen een korte code, geen persoonsgegevens)
      const H = { ...cors, "content-type": "application/json" };
      if (req.method !== "POST" || !env.CHAT) return new Response("{}", { headers: H });
      // test- en botbrowsers niet meetellen
      if (/HeadlessChrome|Playwright|Puppeteer|bot|crawl|spider|Lighthouse|curl|python|node-fetch/i.test(req.headers.get("user-agent") || "")) return new Response("{}", { headers: H });
      let b = {}; try { b = JSON.parse((await req.text()).slice(0, 200)); } catch (e) {}
      const k = String(b.s || "");
      if (!/^(x|ig|fb|tt|yt|wa|tg|rd|li|google|search|push|app|direct|other)$/.test(k)) return new Response("{}", { headers: H });
      // eigenaar telt niet mee via ?me=1 op zijn eigen toestel (site); niet meer op internetadres: dat wordt op mobiel met anderen gedeeld
      ctx.waitUntil(env.CHAT.get(env.CHAT.idFromName("__src")).fetch("https://chat/src-add?s=" + k));
      return new Response('{"ok":1}', { headers: H });
    }
    if (u.pathname === "/nws") {
      // Haber okuma: alleen aantallen per dag (de site stuurt korte codes, geen persoonsgegevens)
      const H = { ...cors, "content-type": "application/json" };
      if (req.method !== "POST" || !env.CHAT) return new Response("{}", { headers: H });
      let b = {}; try { b = JSON.parse((await req.text()).slice(0, 400)); } catch (e) {}
      const L = (Array.isArray(b.k) ? b.k : [b.k]).slice(0, 12).map(String).filter(k => /^(pg|mo|dq|dm|dl|[vr]:[0-9a-f-]{8})$/.test(k));
      if (!L.length) return new Response("{}", { headers: H });
      ctx.waitUntil(env.CHAT.get(env.CHAT.idFromName("__src")).fetch("https://chat/nws-add?k=" + encodeURIComponent(L.join(","))));
      return new Response('{"ok":1}', { headers: H });
    }
    if (u.pathname === "/pps") {
      // Populaire spelers/trainers: zoekresultaat 30 dagen gedeeld bewaren (snel openen)
      const k = u.searchParams.get("k") === "c" ? "c" : "p", q = (u.searchParams.get("q") || "").slice(0, 40); let r = [];
      if (q.length >= 3) { try { r = await capi(env, (k === "c" ? "/coachs?search=" : "/players/profiles?search=") + encodeURIComponent(q), 2592000); } catch (e) {} }
      return new Response(JSON.stringify(r || []), { headers: { ...cors, "content-type": "application/json", "Cache-Control": "public, max-age=86400" } });
    }
    if (u.pathname === "/coachmap") {
      let out = { done: 0, CM: {}, TC: {} }; try { const r = await cmAgg(env, ctx); const CM = {}; for (const k in r.CM || {}) { const x = r.CM[k]; CM[k] = { ...x, logo: x.logo || "https://media.api-sports.io/football/teams/" + x.id + ".png" }; } out = { done: r.done ? 1 : 0, p: r.p, CM, TC: r.TC }; } catch (e) { out.err = 1; }
      return new Response(JSON.stringify(out), { headers: { ...cors, "content-type": "application/json", "Cache-Control": "no-store" } });
    }
    if (u.pathname === "/keep") {
      const lid = +u.searchParams.get("l") || 0; let out = { rows: [], done: 0 };
      if (lid) { try { out = await kpAgg(env, ctx, lid); } catch (e) { out = { rows: [], done: 0, err: 1 }; } }
      return new Response(JSON.stringify(out), { headers: { ...cors, "content-type": "application/json", "Cache-Control": "no-store" } });
    }
    if (u.pathname === "/vid" && u.searchParams.get("dbg") === "1") {
      const id = "UCyGa1YEx9ST66rYrJTGIKOw", o = {};
      try { const r = await fetch("https://www.youtube.com/feeds/videos.xml?channel_id=" + id, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ScoreAtlas)" } }); const t = await r.text(); o.rss = { st: r.status, len: t.length, ent: (t.match(/<entry>/g) || []).length, head: t.slice(0, 120) }; } catch (e) { o.rss = String(e); }
      try { const r = await fetch("https://www.youtube.com/channel/" + id + "/videos?hl=en&gl=US", { headers: { "User-Agent": "Mozilla/5.0 (compatible; ScoreAtlas)", "Accept-Language": "en", "Cookie": "SOCS=CAI; CONSENT=YES+1" } }); const t = await r.text(); o.page = { st: r.status, len: t.length }; const pr = hlParseVids(t, 1); o.direct = { e: pr.e, n: pr.n, ok: pr.v.length, raw: pr.raw }; { const i2 = t.indexOf("ytInitialData = "), j2 = t.indexOf(";</script>", i2); let fl = null; const fw = z => { if (fl || !z || typeof z !== "object") return; if (z.lockupViewModel) { fl = z.lockupViewModel; return; } for (const k in z) fw(z[k]); }; try { fw(JSON.parse(t.slice(i2 + 16, j2))); } catch (e) {} o.ct = fl ? [...JSON.stringify(fl).matchAll(/"(?:content|text|label|simpleText)":"([^"]{1,80})"/g)].map(m => m[1]).slice(0, 30) : null; } const k = t.indexOf("lockupViewModel"); o.snip = t.slice(k, k + 700); } catch (e) { o.page = String(e); }
      try { const r = await hlChanVids(id); o.parsed = r.v.length; o.sample = r.v.slice(0, 2); } catch (e) { o.parsed = String(e); }
      return new Response(JSON.stringify(o), { headers: { ...cors, "content-type": "application/json", "Cache-Control": "no-store" } });
    }
    if (u.pathname === "/vid") {
      let out = '{"v":[]}'; try { out = await vidList(env); } catch (e) { out = JSON.stringify({ v: [], err: String(e && e.message || e).slice(0, 200) }); }
      return new Response(out, { headers: { ...cors, "content-type": "application/json", "Cache-Control": "public, max-age=600" } });
    }
    if (u.pathname === "/scout") {
      // Scout: jonge talenten (max. 21 jaar) uit topcompetities, berekend uit seizoensstatistieken
      if (!env.CHAT) return new Response("[]", { headers: { ...cors, "content-type": "application/json" } });
      if (u.searchParams.get("run") && env.ADMIN && u.searchParams.get("key") === env.ADMIN) { ctx.waitUntil(scoutJob(env, +u.searchParams.get("run") || 0, true)); return new Response('{"ok":1}', { headers: cors }); }
      const r = await env.CHAT.get(env.CHAT.idFromName("__scout")).fetch("https://chat/sc-all");
      return new Response(r.body, { headers: { ...cors, "content-type": "application/json", "Cache-Control": "public, max-age=600" } });
    }
    if (u.pathname.startsWith("/img/")) {
      const id = u.pathname.slice(5).replace(/\.jpg$/, "");
      if (!/^[a-z0-9]{8,20}$/.test(id) || !env.CHAT) return new Response("Not found", { status: 404, headers: cors });
      const r = await env.CHAT.get(env.CHAT.idFromName("__news")).fetch("https://chat/nw-img-get?id=" + id);
      if (!r.ok) return new Response("Not found", { status: 404, headers: cors });
      const { m, d } = await r.json(), bin = Uint8Array.from(atob(d), c => c.charCodeAt(0));
      return new Response(bin, { headers: { ...cors, "content-type": m || "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
    }
    if (u.pathname === "/news") {
      // Openbare lijst met eigen nieuwsberichten (geschreven via /haber-yaz)
      if (!env.CHAT) return new Response("[]", { headers: { ...cors, "content-type": "application/json" } });
      const r = await env.CHAT.get(env.CHAT.idFromName("__news")).fetch("https://chat/nw-list");
      return new Response(r.body, { headers: { ...cors, "content-type": "application/json", "Cache-Control": "public, max-age=30" } });
    }
    if (u.pathname === "/haber-yaz") {
      // Beheerpaneel (nieuws schrijven + feedback lezen). Inloggen met wachtwoord (= ADMIN), niet meer via de link.
      const H = { "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" };
      if (req.method === "GET") return new Response(NEWS_PANEL, { headers: H });
      const JH = { "content-type": "application/json", "Cache-Control": "no-store" };
      if (req.method !== "POST") return new Response("Method", { status: 405 });
      if (!env.CHAT || !env.ADMIN) return new Response('{"error":"ADMIN-code ontbreekt in Cloudflare"}', { status: 501, headers: JH });
      const ip = req.headers.get("cf-connecting-ip") || "";
      const ns = env.CHAT.get(env.CHAT.idFromName("__news"));
      const bad = await (await ns.fetch("https://chat/nw-bad?ip=" + encodeURIComponent(ip))).json();
      if (bad.n >= 8) return new Response('{"error":"Çok fazla hatalı deneme. 1 saat sonra tekrar dene."}', { status: 429, headers: JH });
      if ((req.headers.get("x-key") || "") !== env.ADMIN) {
        await ns.fetch("https://chat/nw-bad?ip=" + encodeURIComponent(ip), { method: "POST" });
        return new Response('{"error":"Şifre yanlış"}', { status: 403, headers: JH });
      }
      const t = await req.text(); if (t.length > 3000000) return new Response('{"error":"Görsel çok büyük"}', { status: 413, headers: JH });
      let b = {}; try { b = JSON.parse(t || "{}"); } catch (e) {}
      if (b.a !== "img" && t.length > 20000) return new Response('{"error":"Te groot"}', { status: 413, headers: JH });
      if (b.a === "login") return new Response('{"ok":1}', { headers: JH });
      if (b.a === "src") { const r = await env.CHAT.get(env.CHAT.idFromName("__src")).fetch("https://chat/src-get?d=" + (+b.d || 1)); return new Response(r.body, { headers: JH }); }
      if (b.a === "oyun") { const r = await env.CHAT.get(env.CHAT.idFromName("__oyun")).fetch("https://chat/oy-stats"); return new Response(r.body, { headers: JH }); }
      if (b.a === "nws") { const r = await env.CHAT.get(env.CHAT.idFromName("__src")).fetch("https://chat/nws-get?d=" + (+b.d || 1)); return new Response(r.body, { headers: JH }); }
      if (b.a === "fb") { const r = await env.CHAT.get(env.CHAT.idFromName("__fb")).fetch("https://chat/fb-list"); return new Response(r.body, { headers: JH }); }
      const r = await ns.fetch("https://chat/nw-op", { method: "POST", body: t });
      return new Response(r.body, { status: r.status, headers: JH });
    }
    if (u.pathname.startsWith("/push/")) {
      const JJ = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "content-type": "application/json", "Cache-Control": "no-store" } });
      if (!ok || req.method !== "POST") return new Response("Forbidden", { status: 403, headers: cors });
      if (!env.CHAT) return JJ({ error: "Opslag niet beschikbaar" }, 501);
      let b; try { const t = await req.text(); if (t.length > 20000) return JJ({ error: "Te groot" }, 413); b = JSON.parse(t); } catch (e) { return JJ({ error: "Bad request" }, 400); }
      const sub = b && b.sub;
      if (!sub || !sub.endpoint || !pushValid(sub)) return JJ({ error: "Ongeldige aanmelding" }, 400);
      const st = env.CHAT.get(env.CHAT.idFromName("__push"));
      if (u.pathname === "/push/sub") {
        const r = await st.fetch("https://chat/push-put", { method: "POST", body: JSON.stringify({ sub, t: b.t, f: b.f, l: b.l, n: b.n }) });
        return JJ(await r.json(), r.status);
      }
      if (u.pathname === "/push/unsub") { await st.fetch("https://chat/push-del", { method: "POST", body: JSON.stringify({ endpoint: sub.endpoint }) }); return JJ({ ok: 1 }); }
      if (u.pathname === "/push/test") {
        const r = await pushSend(sub, { title: "ScoreAtlas", body: "✅ Meldingen werken! Je krijgt voortaan een melding bij elk doelpunt van je ⭐-wedstrijden en -teams.", tag: "test", url: "/" }, env, 300);
        return JJ(r);
      }
      return JJ({ error: "Not found" }, 404);
    }
    { const pm = /^\/pub\/gfx\/(b|r|e|l|k|r0|r1|r2|r3)\/(\d{4}-\d{2}-\d{2})\.(txt|json)$/.exec(u.pathname); if (pm) { u.searchParams.set("t", pm[1]); u.searchParams.set("d", pm[2]); u.searchParams.set("f", pm[3] === "txt" ? "txt" : "j"); } }
    // Hakem istatistikleri (sadece toplu sayılar, okuma): /pub/refs/203.txt → "isim|maç|sarı|kırmızı|penaltı|gol|faul|faulMaç"
    { const rm = /^\/pub\/refs\/(\d{1,5})\.txt$/.exec(u.pathname); if (rm && env.CHAT) { const r = await env.CHAT.get(env.CHAT.idFromName("__refs")).fetch("https://chat/rget"); let a = []; try { a = await r.json(); } catch (e) {} const L = (Array.isArray(a) ? a : []).filter(v => String(v.id) === rm[1]).sort((x, y) => y.s - x.s)[0]; const out = L ? ["L=" + L.n + " S=" + L.s + " T=" + new Date(L.t || 0).toISOString()].concat(Object.entries(L.rows || {}).map(([n, q]) => [n, q.m, q.y, q.r, q.p, q.g, q.f, q.fc].join("|"))) : ["L=none"]; return new Response(out.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=600", "access-control-allow-origin": "*" } }); } }
    // SEO: lig başına puan durumu + takım başına son 5 sonuç / sıradaki 3 maç (statik kulüp sayfaları için, günde 1 kez GitHub Actions okur)
    { const sm = /^\/pub\/seo\/(\d{1,5})\.json$/.exec(u.pathname); if (sm) { const lid = +sm[1], ck = new Request("https://x.cache/seo/v1/" + lid), hit = u.searchParams.get("fresh") ? null : await caches.default.match(ck); if (hit) return new Response(hit.body, { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=3600" } });
      try { const lg = (await apiJ("/leagues?id=" + lid + "&current=true", env))[0]; const cs = lg && (lg.seasons || []).find(x => x.current); if (!cs) return new Response(JSON.stringify({ lid, err: "no season" }), { status: 404, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
        const season = cs.year, st = (await apiJ("/standings?league=" + lid + "&season=" + season, env))[0], G = (st && st.league && st.league.standings) || [];
        const rows = []; G.forEach((g, gi) => g.forEach(t => rows.push({ id: t.team.id, name: t.team.name, logo: t.team.logo, rank: t.rank, grp: G.length > 1 ? (t.group || "") : "", pts: t.points, pl: t.all.played, w: t.all.win, d: t.all.draw, l: t.all.lose, gf: t.all.goals.for, ga: t.all.goals.against, gd: t.goalsDiff, form: t.form || "" })));
        const F = await apiJ("/fixtures?league=" + lid + "&season=" + season, env), fx = {}, now = Date.now(), done = f => /^(FT|AET|PEN)$/.test(f.fixture.status.short);
        const it = f => ({ t: f.fixture.timestamp, h: f.teams.home.name, a: f.teams.away.name, hi: f.teams.home.id, ai: f.teams.away.id, gh: f.goals.home, ga: f.goals.away, s: f.fixture.status.short });
        for (const f of F) for (const tid of [f.teams.home.id, f.teams.away.id]) { const o = fx[tid] = fx[tid] || { last: [], next: [] }; if (done(f)) o.last.push(it(f)); else if (f.fixture.status.short === "NS" && f.fixture.timestamp * 1000 > now) o.next.push(it(f)); }
        for (const k in fx) { fx[k].last = fx[k].last.sort((x, y) => y.t - x.t).slice(0, 5); fx[k].next = fx[k].next.sort((x, y) => x.t - y.t).slice(0, 3); }
        const res = new Response(JSON.stringify({ lid, name: lg.league.name, country: lg.country && lg.country.name, season, rows, fx, at: now }), { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=21600" } }); ctx.waitUntil(caches.default.put(ck, res.clone())); return res;
      } catch (e) { return new Response(JSON.stringify({ lid, err: String(e.message || e) }), { status: 502, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } }); } } }
    if (u.pathname === "/pub/pst") { const fid = +(u.searchParams.get("f") || 0); if (!fid) return new Response("[]", { status: 400 }); try { const X = await capi(env, "/fixtures/players?fixture=" + fid, 600);
        return new Response(JSON.stringify((X || []).map(t => ({ team: t.team && t.team.name, p: (t.players || []).map(x => ({ n: x.player && x.player.name, s: (x.statistics || [])[0] || {} })) }))), { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" } }); } catch (e) { return new Response("[]", { status: 502 }); } }
    // Actuele seizoenscijfers van een speler, opgeteld uit de wedstrijden zelf (de seizoensstatistiek van de API loopt achter)
    // Spelersloopbaan in één keer (alle seizoenen + profiel + clubs), wereldwijd bewaard in de DO: speler opent direct
    // Teampagina-bundel: team, selectie, seizoenen, competities in één antwoord (globaal bewaard) -> tabbladen openen direct
    // Deelbare wedstrijdlink met voorbeeld (WhatsApp/Telegram): titel = uitslag, daarna door naar de wedstrijdpagina
    { const mm = u.pathname.match(/^\/m\/(\d{3,9})$/); if (mm) { const id = mm[1], hl = (u.searchParams.get("hl") || "tr").replace(/[^a-z]/g, "").slice(0, 2) || "tr", go = "https://scoreatlas.org/?m=" + id + "&k=" + (u.searchParams.get("k") || "wa").replace(/[^a-z]/g, "").slice(0, 8) + "&hl=" + hl;
      let t = "ScoreAtlas", d = "Canlı skor, goller, kadrolar ve istatistikler"; const e = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); let ttl = 300;
      try { const f = ((await capi(env, "/fixtures?id=" + id, 60)) || [])[0]; if (f) { const st = f.fixture.status.short, H = f.teams.home.name, A = f.teams.away.name, ns = f.goals.home == null;
        const live = /^(1H|2H|HT|ET|BT|P|LIVE|INT)$/.test(st), fin = /^(FT|AET|PEN)$/.test(st); ttl = live ? 30 : fin ? 3600 : 300;
        t = ns ? H + " – " + A : (live ? "🔴 " : "") + H + " " + f.goals.home + "-" + f.goals.away + " " + A + (fin ? " (MS)" : live ? " (" + (st === "HT" ? "İY" : (f.fixture.status.elapsed || "") + "'") + ")" : "");
        const gl = (f.events || []).filter(x => x.type === "Goal" && x.detail !== "Missed Penalty").map(x => (x.player && x.player.name ? String(x.player.name).replace(/^[A-Z]\.\s*/, "") : "Gol") + " " + ((x.time || {}).elapsed || "") + "'");
        const tk = new Date(f.fixture.timestamp * 1000 + 3 * 36e5), ds = tk.toISOString(); d = (f.league.name || "") + (ns ? " · " + ds.slice(8, 10) + "." + ds.slice(5, 7) + " " + ds.slice(11, 16) + " TSİ" : "") + (gl.length ? " · ⚽ " + gl.join(", ") : "") + " · ScoreAtlas'ta canlı takip et"; } } catch (er) {}
      const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>${e(t)} · ScoreAtlas</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta property="og:type" content="website"><meta property="og:site_name" content="ScoreAtlas"><meta property="og:title" content="${e(t)}"><meta property="og:description" content="${e(d)}"><meta property="og:url" content="${e(go)}"><meta property="og:image" content="https://scoreatlas.org/og-v3.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="description" content="${e(d)}"><link rel="canonical" href="${e(go)}"><meta http-equiv="refresh" content="0;url=${e(go)}"></head><body style="font-family:system-ui;background:#eef6f1;color:#0b2e1a;text-align:center;padding:40px"><p><b>${e(t)}</b></p><p><a href="${e(go)}">ScoreAtlas'ta aç ›</a></p><script>location.replace(${JSON.stringify(go)})</script></body></html>`;
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=" + ttl } }); } }
    if (u.pathname === "/anl") { const A = await anlGet(env), now = Date.now(); return new Response(JSON.stringify({ t: now, m: Object.entries(A).filter(([k, x]) => x.ts > now - 2 * 36e5).map(([k, x]) => ({ id: +k, ...x })).sort((x, y) => x.ts - y.ts) }), { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=300" } }); }
    if (u.pathname === "/pre") { const fid = +(u.searchParams.get("f") || 0), H = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=120" }; if (!fid) return new Response("{}", { status: 400, headers: H });
      try { const C = await ffKv(env, "pre:" + fid), now = Date.now();
        if (C && C.p && C.v2 && now - C.t < (preInc(C) ? 2 : 20) * 6e4) return new Response(JSON.stringify(C), { headers: H });
        if (C && C.p && now - C.t < 2 * 864e5) { ctx.waitUntil(preBuild(env, fid).catch(() => {})); return new Response(JSON.stringify(C), { headers: H }); }
        const v = await preBuild(env, fid); return new Response(JSON.stringify(v || {}), { headers: H });
      } catch (e) { return new Response("{}", { headers: H }); } }
    if (u.pathname === "/tb") { const tid = +(u.searchParams.get("t") || 0), H = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=300" }; if (!tid) return new Response("{}", { status: 400, headers: H });
      try { const C = await ffKv(env, "tb:" + tid), now = Date.now();
        if (C && C.v && now - C.t < (Object.keys(C.v.p || {}).length < TBP.length ? 10 * 6e4 : 12 * 36e5)) return new Response(JSON.stringify(C.v), { headers: H });
        if (C && C.v && now - C.t < 14 * 864e5) { ctx.waitUntil(tbBuild(env, tid).catch(() => {})); return new Response(JSON.stringify(C.v), { headers: H }); }
        return new Response(JSON.stringify(await tbBuild(env, tid)), { headers: H }); } catch (e) { return new Response(JSON.stringify({ err: String(e.message || e) }), { status: 502, headers: H }); } }
    if (u.pathname === "/pcar") { const pid = +(u.searchParams.get("p") || 0), H = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=300" }; if (!pid) return new Response("{}", { status: 400, headers: H });
      const key = "pcar:" + pid, C = await ffKv(env, key), now = Date.now();
      const build = async () => { const ys = ((await apiJ("/players/seasons?player=" + pid, env)) || []).map(Number).filter(Boolean).sort((a, b) => b - a).slice(0, 18); const seas = {}; let prof = null;
        for (let i = 0; i < ys.length; i += 6) await Promise.all(ys.slice(i, i + 6).map(async y => { try { const r = await apiJ("/players?id=" + pid + "&season=" + y, env); seas[y] = ((r[0] || {}).statistics) || []; if (!prof && r[0] && r[0].player) prof = r[0].player; } catch (e) {} }));
        let pf = null, tm = []; try { const pr = await apiJ("/players/profiles?player=" + pid, env); pf = (pr[0] || {}).player || null; } catch (e) {} try { tm = await apiJ("/players/teams?player=" + pid, env); } catch (e) {}
        const v = { ys, seas, prof: Object.assign({}, prof || {}, pf || {}), teams: tm || [] };
        if (C && C.v) { for (const y of ys) if (!(y in seas) && C.v.seas && C.v.seas[y]) seas[y] = C.v.seas[y]; v.prof = Object.assign({}, C.v.prof || {}, v.prof); if (!v.teams.length && C.v.teams) v.teams = C.v.teams; } // API-limiet: ontbrekende delen uit de vorige versie houden
        if (Object.keys(seas).length) await ffKv(env, key, { t: Date.now(), v }); return v; };
      const inc = C && C.v && (C.v.ys || []).some(y => !((C.v.seas || {})[y])); // onvolledig: na 10 min opnieuw
      try { if (C && C.v && now - C.t < (inc ? 10 * 6e4 : 12 * 36e5)) return new Response(JSON.stringify(C.v), { headers: H });
        if (C && C.v && now - C.t < 14 * 864e5) { ctx.waitUntil(build().catch(() => {})); return new Response(JSON.stringify(C.v), { headers: H }); }
        return new Response(JSON.stringify(await build()), { headers: H }); } catch (e) { return new Response(JSON.stringify({ err: String(e.message || e) }), { status: 502, headers: H }); } }
    if (u.pathname === "/pagg") { const pid = +(u.searchParams.get("p") || 0), y = +(u.searchParams.get("s") || 0); const H = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "no-store" };
      if (!pid || !y) return new Response("{}", { status: 400, headers: H });
      try { const key = "pagg:" + pid + ":" + y; let C = (await ffKv(env, key)) || { d: {}, R: {}, t: 0 };
        const ps = (await capi(env, "/players?id=" + pid + "&season=" + y, 3600)) || [], teams = [...new Set(((ps[0] || {}).statistics || []).map(z => z.team && z.team.id).filter(Boolean))];
        let todo = []; for (const tid of teams) { const F = (await capi(env, "/fixtures?team=" + tid + "&season=" + y, 1800)) || []; for (const f of F) if (/^(FT|AET|PEN)$/.test(f.fixture.status.short) && !C.d[f.fixture.id]) todo.push([f, tid]); }
        todo.sort((a, b) => a[0].fixture.timestamp - b[0].fixture.timestamp); const batch = todo.slice(0, 10);
        for (const [f, tid] of batch) { let X = null; try { X = await capi(env, "/fixtures/players?fixture=" + f.fixture.id, 2592000); } catch (e) { continue; } C.d[f.fixture.id] = 1;
          const T = (X || []).find(t => t.team && t.team.id === tid); const me = T && (T.players || []).find(x => x.player && x.player.id === pid); const st = me && (me.statistics || [])[0]; if (!st || !(st.games && st.games.minutes > 0)) continue;
          const k = tid + "|" + f.league.name, o = C.R[k] = C.R[k] || { tid, t: (T.team || {}).name || "", l: f.league.name, ty: /Cup|Copa|Coupe|Pokal|Coppa|Kupa|Beker|Super/i.test(f.league.name) || /Champions|Europa|Conference/i.test(f.league.name) ? "Cup" : "League", a: 0, s: 0, g: 0, as: 0, y: 0, r: 0 };
          o.a++; if (!st.games.substitute) o.s++; o.g += (st.goals && st.goals.total) || 0; o.as += (st.goals && st.goals.assists) || 0; o.y += (st.cards && st.cards.yellow) || 0; o.r += (st.cards && st.cards.red) || 0; }
        C.t = Date.now(); await ffKv(env, key, C);
        return new Response(JSON.stringify({ done: todo.length <= batch.length, left: Math.max(0, todo.length - batch.length), R: Object.values(C.R) }), { headers: H });
      } catch (e) { return new Response(JSON.stringify({ err: String(e.message || e) }), { status: 502, headers: H }); } }
    if (u.pathname === "/pub/adbg") { const S = (await ffKv(env, "xanl")) || {}, F = (await ffKv(env, "xanlf")) || {}, E = (await ffKv(env, "xerr")) || {}; return new Response(JSON.stringify({ n: S.n, t: S.t, m: (S.m || []).map(z => [z.id, z.h, z.a, z.skip || 0]), f: F, err: E }), { headers: { "content-type": "application/json", "access-control-allow-origin": "*" } }); }
    if (u.pathname === "/pub/qdbg") { const Q = (await ffKv(env, "xq2")) || {}; const o = {}; for (const [k, v] of Object.entries(Q.m || {})) o[k] = { dbg: v.dbg, n: v.n, since: !!v.since, pd: v.pd, b: Object.fromEntries(Object.entries(v.b || {}).map(([x, y]) => [x, y.who + " " + y.qs.length])) }; return new Response(JSON.stringify({ t: Q.t, m: o, p: (Q.p || []).map(x => ({ id: x.id, ok: x.ok, t: x.t })), err: await ffKv(env, "xerr"), poll: await ffKv(env, "xpoll") }), { headers: { "content-type": "application/json", "access-control-allow-origin": "*" } }); }
    if (u.pathname === "/pub/q") { const Q = (await ffKv(env, "xq2")) || { p: [] }; return new Response(JSON.stringify((Q.p || []).filter(x => !x.ok && Date.now() - x.t < 45 * 6e4).map(x => ({ id: x.id, img: x.img }))), { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "no-store" } }); }
    // SEO-wedstrijdpagina's: afgelopen Turkse competitiewedstrijden van één dag, met goals, kaarten en opstellingen
    if (u.pathname === "/pub/mx") { const d = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("d") || "") ? u.searchParams.get("d") : null; if (!d) return new Response("{}", { status: 400, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } });
      const ck = new Request("https://x.cache/mx/v1/" + d), hit = u.searchParams.get("fresh") ? null : await caches.default.match(ck); if (hit) return new Response(hit.body, { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=1800" } });
      try { const TRL = new Set([203, 204, 205, 552, 553, 554, 555]), done = f => /^(FT|AET|PEN)$/.test(f.fixture.status.short);
        const all = (await apiJ("/fixtures?date=" + d + "&timezone=Europe/Istanbul", env)) || [], ids = all.filter(f => TRL.has(f.league.id) && done(f)).map(f => f.fixture.id), out = [];
        for (let i = 0; i < ids.length; i += 20) { const X = (await apiJ("/fixtures?ids=" + ids.slice(i, i + 20).join("-") + "&timezone=Europe/Istanbul", env)) || [];
          for (const f of X) { const sc = f.score || {}; out.push({ id: f.fixture.id, t: f.fixture.timestamp, lg: { id: f.league.id, name: f.league.name, round: f.league.round || "", season: f.league.season }, ref: f.fixture.referee || "", ven: [f.fixture.venue && f.fixture.venue.name, f.fixture.venue && f.fixture.venue.city].filter(Boolean).join(", "),
            h: { id: f.teams.home.id, n: f.teams.home.name }, a: { id: f.teams.away.id, n: f.teams.away.name }, gh: f.goals.home, ga: f.goals.away, ht: sc.halftime && sc.halftime.home != null ? [sc.halftime.home, sc.halftime.away] : null, pen: sc.penalty && sc.penalty.home != null ? [sc.penalty.home, sc.penalty.away] : null, st: f.fixture.status.short,
            ev: (f.events || []).filter(e => /Goal|Card/.test(e.type) && !/Missed/i.test(e.detail || "")).map(e => ({ m: e.time && e.time.elapsed, x: e.time && e.time.extra, ty: e.type, de: e.detail || "", tm: e.team && e.team.id, p: e.player && e.player.name || "", as: e.assist && e.assist.name || "" })),
            lu: (f.lineups || []).map(l => ({ tm: l.team && l.team.id, fo: l.formation || "", co: l.coach && l.coach.name || "", xi: (l.startXI || []).map(x => x.player && x.player.name).filter(Boolean), sb: (l.substitutes || []).map(x => x.player && x.player.name).filter(Boolean) })) }); } }
        const res = new Response(JSON.stringify({ d, n: out.length, m: out }), { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "Cache-Control": "public, max-age=1800" } }); ctx.waitUntil(caches.default.put(ck, res.clone())); return res;
      } catch (e) { return new Response(JSON.stringify({ d, err: String(e.message || e) }), { status: 502, headers: { "content-type": "application/json", "access-control-allow-origin": "*" } }); } }
    if (u.pathname === "/pub/gfx" || u.pathname.startsWith("/pub/gfx/")) { const t = ["r", "e", "l", "k", "r0", "r1", "r2", "r3"].includes(u.searchParams.get("t")) ? u.searchParams.get("t") : "b", d = /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("d") || "") ? u.searchParams.get("d") : new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
      const ck = new Request("https://x.cache/gfx/" + t + "/" + d + "/" + (u.searchParams.get("f") || "j")), hit = await caches.default.match(ck); if (hit) { const h = new Headers(hit.headers); Object.entries(cors).forEach(([k, v]) => h.set(k, v)); return new Response(hit.body, { headers: h }); }
      try { const G = await gfxData(env, t, d), txt = u.searchParams.get("f") === "txt"; const body = txt ? ["N=" + G.n + " LO=" + G.lo + " T=" + G.t + " D=" + G.d].concat(...G.groups.map(g => ["G|" + g.n].concat(g.m.map(m => ["M", m.t, m.h, m.a, m.gh == null ? "-" : m.gh, m.ga == null ? "-" : m.ga, m.pen || "-", m.tr ? 1 : 0].join("|"))))).join("\n") : JSON.stringify(G);
        const res = new Response(body, { headers: { ...cors, "content-type": (txt ? "text/plain" : "application/json") + "; charset=utf-8", "Cache-Control": "public, max-age=300" } }); ctx.waitUntil(caches.default.put(ck, res.clone())); return res; } catch (e) { return new Response(JSON.stringify({ err: String(e.message || e) }), { status: 502, headers: { ...cors, "content-type": "application/json" } }); } }
    if (!ok || req.method !== "GET") return new Response("Forbidden", { status: 403, headers: cors });
    if (!/^\/(fixtures|standings|leagues|players|coachs|injuries|teams|transfers|sidelined|venues|countries|trophies|odds)/.test(u.pathname) || /^\/odds\/(live|mapping|bookmakers|bets)/.test(u.pathname)) return new Response("Not found", { status: 404, headers: cors });
    { const m = /^\/players\/(topscorers|topassists|topyellowcards|topredcards)\?league=(\d+)&season=(\d+)$/.exec(path); if (m && (+m[2] === 205 || XLO[+m[2]] || (+m[2] > 550 && +m[2] < 600 && (await xLoFill(env), XLO[+m[2]])))) { try { const A = await lgAgg(env, ctx, +m[2], +m[3]); if (A.n) return new Response(JSON.stringify(lgTopJson(A, m[1], +m[2], +m[3])), { headers: { ...cors, "content-type": "application/json", "Cache-Control": "no-store" } }); } catch (e) {} } }
    { const cm = /^\/coachs\?team=(\d+)$/.exec(path); if (cm) { try { // huidige trainer = trainer uit de laatste opstelling (API-Football /coachs loopt vaak achter)
        const tid = +cm[1], ck = path + (CDEP[tid] ? "#2" + CDEP[tid].d : ""), jh = { ...cors, "content-type": "application/json", "Cache-Control": "public, max-age=3600" };
        // centraal bewaard (max 3 dagen): direct tonen, na 3 uur op de achtergrond verversen (koud duurde dit tot 13 s)
        const build = async () => {
        let cs = (await capi(env, path, 43200)) || []; const lc = await luCoach(env, tid);
        if (lc) { if (!cs.some(c => c.id === lc)) { const L = await capi(env, "/coachs?id=" + lc, 86400); if (L && L[0]) cs = [L[0], ...cs]; }
          cs = cs.map(c => c.id === lc ? coFix(c, tid) : c); const me = cs.find(c => c.id === lc), st = me && ((me.career || []).find(k => k.team && k.team.id === tid && !k.end) || {}).start;
          if (me) cs = cs.map(c => c.id === lc ? c : { ...c, career: (c.career || []).map(k => k.team && k.team.id === tid && !k.end ? { ...k, end: st || new Date().toISOString().slice(0, 10) } : k) }); }
        const txt = JSON.stringify({ get: "coachs", parameters: { team: String(tid) }, errors: [], results: cs.length, paging: { current: 1, total: 1 }, response: cs });
        if (lc && cs.some(c => c.id === lc)) ctx.waitUntil(blPut(env, ck, txt)); // alleen bewaren als de trainer uit de opstelling bekend is
        return txt; };
        const h = await blGet(env, ck), ag = h && h.txt ? Date.now() - h.t : 1e12;
        if (ag < 3 * 864e5) { if (ag > 3 * 36e5) ctx.waitUntil(build().catch(() => {})); return new Response(h.txt, { headers: jh }); }
        return new Response(await build(), { headers: jh });
      } catch (e) {} } }
    { const im = /^\/coachs\?id=(\d+)$/.exec(path); if (im) { try { // huidige club volgens de opstellingen (coachmap) i.p.v. de achterlopende loopbaan
        const cid = +im[1]; let cs = (await capi(env, path, 86400)) || []; const st = await ffKv(env, "cmap"), cur = st && st.CM && st.CM[cid];
        if (cur && cur.id && Date.now() / 1000 - (cur.t || 0) < 60 * 86400 && cs[0]) { const c = coFix(cs[0], cur.id), s0 = ((c.career || []).find(k => k.team && k.team.id === cur.id && !k.end) || {}).start || new Date().toISOString().slice(0, 10);
          c.career = (c.career || []).map(k => k.team && k.team.id === cur.id && !k.end ? { ...k, team: { ...k.team, name: k.team.name || cur.name, logo: k.team.logo || "https://media.api-sports.io/football/teams/" + cur.id + ".png" } } : !k.end ? { ...k, end: s0 } : k); cs = [c, ...cs.slice(1)]; }
        for (const [t, X] of Object.entries(CDEP)) if (X.out.includes(cid) && cs[0]) cs[0] = { ...cs[0], team: cs[0].team && cs[0].team.id === +t ? null : cs[0].team, career: (cs[0].career || []).map(k => k.team && k.team.id === +t && !k.end ? { ...k, end: X.d } : k) };
        return new Response(JSON.stringify({ get: "coachs", parameters: { id: String(cid) }, errors: [], results: cs.length, paging: { current: 1, total: 1 }, response: cs }), { headers: { ...cors, "content-type": "application/json", "Cache-Control": "public, max-age=3600" } });
      } catch (e) {} } }
    if (path === "/fixtures?live=all" && env.LIVE) {
      try {
        const lr = await env.LIVE.get(env.LIVE.idFromName("live")).fetch("https://live/last");
        if (lr.ok) { const lj = await lr.json(); if (lj.t && Date.now() - lj.t < 20000 && lj.txt) return new Response(lj.txt, { headers: { ...cors, "content-type": "application/json", "Cache-Control": "no-store" } }); }
      } catch (e) {}
    }
    const cache = caches.default;
    const key = new Request(UP + path);
    const T = (FIN && !/live=/.test(path) ? 21600 : ttl(path)) * 1000;
    // Haalt vers antwoord op bij API-Football; bewaart het 6 uur (als "oud" antwoord blijft het bruikbaar)
    const fetchOnce0 = async (tries) => {
      let up, txt;
      if (await rlCool()) return { txt: RLTXT, status: 200, ok: false }; // afkoelen: niet opnieuw tegen de limiet aan lopen
      up = await upF(env, path);
      txt = await up.text(); rlNote(up, txt);
      { const rlx = /rateLimit|Too many requests/i.test(txt); upc("px" + path.split("?")[0], rlx); if (rlx) rlSet(ctx); } // geen directe herhaling meer
      const bad = /"errors":\s*(\{[^}]|\[[^\]])/.test(txt) || /rateLimit|Too many requests/i.test(txt);
      if (up.ok && !bad) {
        // Eén wedstrijd (/fixtures?id=) die al 3+ uur afgelopen is: markeren, dan geldt het antwoord 6 uur als vers (zoals _f=1)
        // Zelfde voor /fixtures?ids= en de wedstrijdlijst van een vorige dag (/fixtures?date=): alleen als ALLE wedstrijden erin 3+ uur geleden begonnen en definitief klaar zijn
        let fin = "";
        if (/^\/fixtures\?id=\d+$/.test(path)) { try { const f = (JSON.parse(txt).response || [])[0]; if (f && ["FT", "AET", "PEN"].includes(f.fixture.status.short) && f.fixture.timestamp && Date.now() / 1000 - f.fixture.timestamp > 3 * 3600) fin = "1"; } catch (e) {} }
        else if (/^\/fixtures\?ids=[\d-]+$/.test(path) || (/^\/fixtures\?date=\d{4}-\d{2}-\d{2}$/.test(path) && dayOff(path) < 0)) { try { const L = JSON.parse(txt).response || [], now = Date.now() / 1000; if (L.length && L.every(f => f && f.fixture && ["FT", "AET", "PEN", "CANC", "ABD", "AWD", "WO"].includes(f.fixture.status.short) && f.fixture.timestamp && now - f.fixture.timestamp > 3 * 3600)) fin = "1"; } catch (e) {} }
        const st = new Response(txt, { headers: { "content-type": "application/json", "Cache-Control": "public, max-age=" + Math.max(21600, Math.round(T / 1000)), "x-ts": String(Date.now()), ...(fin ? { "x-fin": fin } : {}) } });
        ctx.waitUntil(cache.put(key, st));
        if (/^\/fixtures\?date=\d{4}-\d{2}-\d{2}$/.test(path) && dayOff(path) !== 0 && dayOff(path) >= -3 && dayOff(path) <= 12) ctx.waitUntil(blPut(env, path, txt));
        if (TOPRX.test(path) && txt.length > 200) ctx.waitUntil(blPut(env, path, txt));
      }
      return { txt, status: up.status, ok: up.ok && !bad };
    };
    // Zelfde verzoek al onderweg naar API-Football? Dan daarop wachten i.p.v. een tweede upstream-call
    const fetchOnce = (tries) => { const k = T + path; let pr = UPF.get(k); if (!pr) { pr = fetchOnce0(tries).finally(() => UPF.delete(k)); UPF.set(k, pr); } return pr; };
    const fetchFresh = (tries) => fetchOnce(tries).then(x => ({ r: new Response(x.txt, { status: x.status, headers: { "content-type": "application/json" } }), ok: x.ok }));
    let res = await cache.match(key);
    if ((/^\/fixtures\?date=\d{4}-\d{2}-\d{2}$/.test(path) && dayOff(path) !== 0) || TOPRX.test(path)) { const ag0 = res ? Date.now() - Number(res.headers.get("x-ts") || 0) : 1e12; if (ag0 > T) { const h = await blGet(env, path); if (h && h.txt && h.t > Date.now() - ag0) { res = new Response(h.txt, { headers: { "content-type": "application/json", "Cache-Control": "public, max-age=21600", "x-ts": String(h.t) } }); ctx.waitUntil(cache.put(key, res.clone())); } } }
    const age = res ? Date.now() - Number(res.headers.get("x-ts") || 0) : 0;
    const TF = res && res.headers.get("x-fin") === "1" ? Math.max(T, 21600000) : T; // afgelopen wedstrijd (zie x-fin): 6 uur vers
    const maxStale = dayOff(path) !== null && TF <= 60000 ? 600000 : TF <= 60000 ? 120000 : Math.max(21600000, TF); // wedstrijdlijst: tot 10 min oud direct tonen en op de achtergrond verversen; overige live: max 2 min
    if (res && age <= maxStale) {
      if (age > TF) ctx.waitUntil(fetchFresh(2)); // verouderd: direct tonen, op achtergrond verversen
    } else {
      const fr = await fetchFresh(3);
      res = !fr.ok && res ? res : fr.r; // mislukt (bv. minuutlimiet) maar er is een ouder antwoord: dat tonen
    }
    let out = new Response(res.body, res);
    // Lopende wedstrijd: doelpunten/kaarten/stand direct uit de live-stroom (max ~5 s oud) i.p.v. een tot 2 min oude cache
    { const lm = res.headers.get("x-fin") !== "1" && /^\/fixtures(?:\?id=|\/events\?fixture=)(\d+)$/.exec(path); if (lm && env.LIVE) { try { const lf = await liveFx(env, +lm[1]); if (lf) { const j = JSON.parse(await out.clone().text()); if (path.includes("/events")) { if (Array.isArray(lf.events) && lf.events.length >= (j.response || []).length) { j.response = lf.events; j.results = lf.events.length; } } else { const f = (j.response || [])[0]; if (f) { f.goals = lf.goals; f.score = lf.score; f.fixture.status = lf.fixture.status; if (Array.isArray(lf.events) && lf.events.length >= (f.events || []).length) f.events = lf.events; } } out = new Response(JSON.stringify(j), { status: out.status, headers: out.headers }); } } catch (e) {} } }
    // Definitief afgelopen (x-fin, 3+ uur na aftrap): browser mag het 1 uur bewaren = geen nieuw verzoek bij terugkeren. Al het andere (live) blijft no-store.
    out.headers.set("Cache-Control", (out.headers.get("x-fin") === "1" || ttl(path) >= 86400) && !/live=/.test(path) ? "public, max-age=3600" : "no-store"); // ook vaste gegevens (teams, competities, landen, stadions, trainers, oude seizoenen; server bewaart die 1+ dag) mag de browser 1 uur bewaren
    out.headers.delete("x-fin");
    Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
    return out;
  }
};

// ---- Live forum: one Durable Object per room (match id) ----
const OYMIN = 20;
export class Chat {
  constructor(state, env) { this.s = state; this.env = env; this.rl = new Map(); }
  async fetch(req) {
    const u = new URL(req.url), me = (u.searchParams.get("u") || "").slice(0, 40), ip = u.searchParams.get("ip") || "";
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
    if (u.pathname === "/online") return this.online(ip, J);
    if (u.pathname === "/am") return this.am(req, ip, J);
    if (u.pathname.startsWith("/push-")) return this.pushOp(u.pathname, req, J);
    if (u.pathname.startsWith("/fb-")) return this.fb(u.pathname, req, ip, u, J);
    if (u.pathname === "/src-fix") { const k = u.searchParams.get("k") || "", d = u.searchParams.get("d") || "", n = Math.min(100, +u.searchParams.get("n") || 0), once = "once:" + (u.searchParams.get("once") || ""); if (await this.s.storage.get(once)) return J({ skip: 1 }); const o = (await this.s.storage.get("d:" + d)) || {}; o[k] = Math.max(0, (o[k] || 0) - n); if (!o[k]) delete o[k]; await this.s.storage.put("d:" + d, o); await this.s.storage.put(once, 1); return J({ ok: 1, o }); }
    if (u.pathname === "/oy-add") { const b = JSON.parse(await req.text()), k = "oy:" + (b.l && b.l !== "tr" ? b.l + ":" : "") + b.d, L = (await this.s.storage.get(k)) || [];
      if (!L.find(x => x.id === b.id) && L.length < 20000) { L.push({ id: b.id, n: b.n, s: b.s, ms: b.ms, t: Date.now() }); await this.s.storage.put(k, L); }
      const S = L.slice().sort((x, y) => x.s - y.s || x.ms - y.ms); return J(L.length >= OYMIN ? { ok: 1, r: S.findIndex(x => x.id === b.id) + 1, c: L.length } : { ok: 1 }); }
    if (u.pathname === "/oy-stats") { const days = [], t0 = Date.now() + 3 * 36e5; let top = [];
      for (let i = 0; i < 14; i++) { const d = new Date(t0 - i * 864e5).toISOString().slice(0, 10); let c = 0, w = 0; const by = {}; for (const lp of ["", "nl:", "en:", "de:", "es:", "it:", "fr:"]) { const L = (await this.s.storage.get("oy:" + lp + d)) || []; c += L.length; w += L.filter(x => x.s < 7).length; if (L.length) by[lp.slice(0, 2) || "tr"] = L.length; if (!i) top.push(...L.map(x => ({ n: x.n, s: x.s, ms: x.ms, l: lp.slice(0, 2) || "tr" }))); } days.push({ d, c, w, by }); } top = top.sort((x, y) => x.s - y.s || x.ms - y.ms).slice(0, 200);
      return J({ days, top }); }
    if (u.pathname === "/oy-top") { const d = u.searchParams.get("d"), me = u.searchParams.get("me") || "", lp = (u.searchParams.get("l") || "tr") === "tr" ? "" : u.searchParams.get("l") + ":", L = (await this.s.storage.get("oy:" + lp + d)) || [], S = L.slice().sort((x, y) => x.s - y.s || x.ms - y.ms);
      const y = new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10), Y = (await this.s.storage.get("oy:" + lp + y)) || [], ch = Y.filter(x => x.s < 7).sort((x, z) => x.s - z.s || x.ms - z.ms)[0];
      const ri = me ? S.findIndex(x => x.id === me) : -1, R = (x, i) => ({ r: i + 1, n: x.n, s: x.s, ms: x.ms, me: x.id === me ? 1 : 0 });
      // Openbaar pas vanaf OYMIN spelers per dag (anders ziet een bezoeker hoe weinig mensen er spelen)
      if (S.length < OYMIN) return J({ d, open: 0, champ: ch && Y.length >= OYMIN ? { n: ch.n, s: ch.s, ms: ch.ms } : null });
      return J({ d, open: 1, c: S.length, w: S.filter(x => x.s < 7).length, top: S.slice(0, 100).map(R), mine: ri >= 100 ? R(S[ri], ri) : null, champ: ch && Y.length >= OYMIN ? { n: ch.n, s: ch.s, ms: ch.ms } : null }); }
    if (u.pathname === "/src-add") { const k = u.searchParams.get("s") || "", d = new Date().toISOString().slice(0, 10); const o = (await this.s.storage.get("d:" + d)) || {}; o[k] = (o[k] || 0) + 1; await this.s.storage.put("d:" + d, o); return J({ ok: 1 }); }
    if (u.pathname === "/nws-add") { const d = new Date().toISOString().slice(0, 10), o = (await this.s.storage.get("n:" + d)) || {}; for (const k of (u.searchParams.get("k") || "").split(",")) { if (!/^(pg|mo|dq|dm|dl|[vr]:[0-9a-f-]{8})$/.test(k) || (!(k in o) && Object.keys(o).length >= 500)) continue; o[k] = (o[k] || 0) + 1; } await this.s.storage.put("n:" + d, o); return J({ ok: 1 }); }
    if (u.pathname === "/nws-get") { const n = Math.min(90, Math.max(1, +u.searchParams.get("d") || 1)), out = {}; for (let i = 0; i < n; i++) { const d = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10), o = (await this.s.storage.get("n:" + d)) || {}; for (const k in o) out[k] = (out[k] || 0) + o[k]; } return J({ n, s: out }); }
    if (u.pathname === "/src-get") { const n = Math.min(90, Math.max(1, +u.searchParams.get("d") || 1)), out = {}, days = []; for (let i = 0; i < n; i++) { const d = new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10); days.push(d); const o = (await this.s.storage.get("d:" + d)) || {}; for (const k in o) out[k] = (out[k] || 0) + o[k]; } return J({ n, from: days[days.length - 1], to: days[0], s: out }); }
    if (u.pathname.startsWith("/nw-")) return this.nw(u.pathname, req, J);
    if (u.pathname === "/sc-put") { const b = JSON.parse(await req.text()); if (b.keep) { const o = (await this.s.storage.get("s:" + b.id)) || { id: b.id, rows: [] }; o.t = b.t; o.err = b.err || ""; await this.s.storage.put("s:" + b.id, o); } else await this.s.storage.put("s:" + b.id, b); return J({ ok: 1 }); }
    if (u.pathname === "/sc-pg") { if (req.method === "POST") { const t = await req.text(); if (t === "null") await this.s.storage.delete("pg"); else await this.s.storage.put("pg", JSON.parse(t)); return J({ ok: 1 }); } return J((await this.s.storage.get("pg")) || null); }
    if (u.pathname === "/sc-meta") { const m = await this.s.storage.list({ prefix: "s:" }); const o = {}; for (const [k, v] of m) o[k.slice(2)] = { t: v.t || 0, c: (v.rows || []).length, e: v.err || "" }; return J(o); }
    if (u.pathname === "/sc-get") { return J((await this.s.storage.get("s:" + u.searchParams.get("id"))) || null); }
    if (u.pathname === "/sc-all") { const m = await this.s.storage.list({ prefix: "s:" }); const all = []; for (const v of m.values()) (v.rows || []).forEach(x => all.push(x)); all.sort((a, b) => b.sc - a.sc); return J({ t: Math.max(0, ...[...m.values()].map(v => v.t || 0)), n: m.size, rows: all.slice(0, 100), dg: [...m.values()].map(v => ({ id: v.id, c: (v.rows || []).length, e: v.err || "" })), pg: await this.s.storage.get("pg").then(p => p ? { id: p.id, p: p.p, tot: p.tot, seen: p.seen, rows: p.rows.length, err: p.err, smp: p.smp } : null) }); }
    if (u.pathname === "/rput") { const b = JSON.parse(await req.text()); await this.s.storage.put("r:" + b.id, b); return J({ ok: 1 }); }
    if (u.pathname === "/co-put") { const b = JSON.parse(await req.text()); await this.s.storage.put("c:" + b.id, b); return J({ ok: 1 }); }
    if (u.pathname === "/cnt-add") { const b = JSON.parse(await req.text()), k = "n:" + b.m, o = (await this.s.storage.get(k)) || {}; for (const [t, n] of Object.entries(b.c)) o[t] = (o[t] || 0) + n; await this.s.storage.put(k, o); if (Math.random() < 0.05) { const L = await this.s.storage.list({ prefix: "n:" }); for (const kk of L.keys()) if (+kk.slice(2) < b.m - 60) await this.s.storage.delete(kk); } return J({ ok: 1 }); }
    if (u.pathname === "/cnt-get") { const L = await this.s.storage.list({ prefix: "n:" }), out = {}; for (const [k, v] of L) out[k.slice(2)] = v; return J(out); }
    if (u.pathname === "/ff-put") { const b = JSON.parse(await req.text()); await this.s.storage.put("f:" + b.k, b.v); return J({ ok: 1 }); }
    if (u.pathname === "/bl-put") { const k = u.searchParams.get("k"), t = +u.searchParams.get("t") || Date.now(), txt = await req.text(), n = Math.ceil(txt.length / 40000), o = { ["b:" + k]: { t, n } }; for (let i = 0; i < n; i++) o["b:" + k + ":" + i] = txt.slice(i * 40000, (i + 1) * 40000); await this.s.storage.put(o); return J({ ok: 1, n }); }
    if (u.pathname === "/bl-get") { const k = u.searchParams.get("k"), h = await this.s.storage.get("b:" + k); if (!h) return new Response("", { status: 404 }); const ks = Array.from({ length: h.n }, (_, i) => "b:" + k + ":" + i), m = await this.s.storage.get(ks); return new Response(ks.map(x => m.get(x) || "").join(""), { headers: { "x-ts": String(h.t) } }); }
    if (u.pathname === "/ff-get") { return J((await this.s.storage.get("f:" + u.searchParams.get("k"))) ?? null); }
    if (u.pathname === "/co-all") { const m = await this.s.storage.list({ prefix: "c:" }); return J([...m.values()]); }
    if (u.pathname === "/rget") { const m = await this.s.storage.list({ prefix: "r:" }); return J([...m.values()]); }
    let list = (await this.s.storage.get("m")) || [];
    if (req.method === "GET") {
      return J(list.filter(x => (x.r || []).length < 3).slice(-300).map(x => ({
        id: x.id, ts: x.ts, u: x.u, n: x.n, t: x.t, p: x.p || null,
        lk: (x.l || []).length, dk: (x.d || []).length, ml: (x.l || []).includes(me), md: (x.d || []).includes(me)
      })));
    }
    let b; try { b = JSON.parse(await req.text()); } catch (e) { return J({ error: "Bad request" }, 400); }
    const uid = String(b.u || me || "").slice(0, 40); if (!uid) return J({ error: "Bad request" }, 400);
    const a = b.a, now = Date.now();
    const save = () => this.s.storage.put("m", list);
    if (a === "post") {
      const t = String(b.t || "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, 280);
      const n = String(b.n || "Gast").replace(/[^\p{L}\p{N} _.\-]/gu, "").trim().slice(0, 20) || "Gast";
      if (!t) return J({ error: "Leeg bericht" }, 400);
      if (/(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|nl|tr|io|me|ly|gg|co|xyz|info|biz|ru|cn)\b|@\w)/i.test(t)) return J({ error: "Links zijn niet toegestaan." }, 400);
      const k = uid + "|" + ip, hist = (this.rl.get(k) || []).filter(x => now - x < 60000);
      if (hist.length && now - hist[hist.length - 1] < 4000) return J({ error: "Te snel, wacht even" }, 429);
      if (hist.length >= 6) return J({ error: "Te snel, wacht even" }, 429);
      hist.push(now); this.rl.set(k, hist);
      let p = null;
      if (b.p) { const par = list.find(x => x.id === b.p && !x.p); if (par) p = par.id; }
      const msg = { id: crypto.randomUUID().slice(0, 8), ts: now, u: uid, n, t, p, l: [], d: [], r: [] };
      list.push(msg); if (list.length > 400) list = list.slice(-400);
      await save(); return J({ ok: 1, id: msg.id });
    }
    const m = list.find(x => x.id === b.id);
    if (!m) return J({ error: "Niet gevonden" }, 404);
    if (a === "like" || a === "dislike") {
      const on = a === "like" ? "l" : "d", off = a === "like" ? "d" : "l";
      m[off] = (m[off] || []).filter(x => x !== uid);
      m[on] = m[on] || [];
      if (m[on].includes(uid)) m[on] = m[on].filter(x => x !== uid); else if (m[on].length < 2000) m[on].push(uid);
      await save(); return J({ ok: 1 });
    }
    if (a === "report") {
      m.r = m.r || []; if (!m.r.includes(uid) && m.r.length < 50) m.r.push(uid);
      await save(); return J({ ok: 1 });
    }
    if (a === "del") {
      const admin = this.env.ADMIN && b.key === this.env.ADMIN;
      if (m.u !== uid && !admin) return J({ error: "Niet toegestaan" }, 403);
      list = list.filter(x => x.id !== m.id && x.p !== m.id);
      await save(); return J({ ok: 1 });
    }
    return J({ error: "Bad request" }, 400);
  }
}


// ---- Amateur- en jeugdwedstrijden (alleen Nederland): opslag in dezelfde Durable Object-klasse (kamer "__am") ----
Chat.prototype.am = async function (req, ip, J) {
  const st = this.s.storage, now = Date.now(), DAY = 864e5;
  const clean = x => String(x == null ? "" : x).replace(/[\u0000-\u001f\u007f<>"`\\]+/g, " ").replace(/ {2,}/g, " ").trim();
  const bad = t => /(https?:|www\.|@\w|\b[a-z0-9-]+\.(com|net|org|nl|tr|io|me|ly|gg|co|xyz|info|biz|ru|cn)\b)/i.test(t);
  const hash = async (id, code) => { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id + ":" + String(code))); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); };
  const pub = x => ({ id: x.id, h: x.h, a: x.a, c: x.c, ts: x.ts, sh: x.sh, sa: x.sa, ph: x.ph, up: x.up });
  const admin = c => !!(this.env.ADMIN && c === this.env.ADMIN);
  if (req.method === "GET") {
    const all = await st.list({ prefix: "am:" }), out = [], del = [];
    for (const [k, x] of all) { if (now - x.ts > 3 * DAY) { del.push(k); continue; } if ((x.rp || []).length >= 3) continue; out.push(pub(x)); }
    if (del.length) await st.delete(del);
    return J({ nl: true, list: out });
  }
  let b; try { b = JSON.parse(await req.text()); } catch (e) { return J({ error: "Bad request" }, 400); }
  const a = b.a;
  if (a === "new") {
    const h = clean(b.h).slice(0, 30), aw = clean(b.w).slice(0, 30), c = clean(b.c).slice(0, 20), ts = +b.ts;
    if (h.length < 2 || aw.length < 2 || bad(h) || bad(aw) || bad(c) || /[0-9]{6,}/.test(h + aw)) return J({ error: "bad_name" }, 400);
    if (!(ts > now - 12 * 36e5 && ts < now + 30 * DAY)) return J({ error: "bad_time" }, 400);
    const dk = "rl:" + new Date(now).toISOString().slice(0, 10) + ":" + ip, n = (await st.get(dk)) || 0;
    if (n >= 6) return J({ error: "limit" }, 429);
    const all = await st.list({ prefix: "am:" });
    if (all.size >= 400) return J({ error: "limit" }, 429);
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 8), code = [...crypto.getRandomValues(new Uint8Array(6))].map(v => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[v % 31]).join("");
    const x = { id, h, a: aw, c, ts, sh: 0, sa: 0, ph: "ns", up: now, k: await hash(id, code), rp: [] };
    await st.put("am:" + id, x); await st.put(dk, n + 1);
    return J({ ok: 1, id, code });
  }
  const x = await st.get("am:" + String(b.id || "").slice(0, 16));
  if (!x) return J({ error: "gone" }, 404);
  const mine = async () => admin(b.code) || (b.code && (await hash(x.id, String(b.code).toUpperCase().trim())) === x.k);
  if (a === "rep") {
    const u = String(b.u || ip).slice(0, 40); x.rp = x.rp || [];
    if (!x.rp.includes(u) && x.rp.length < 20) x.rp.push(u);
    await st.put("am:" + x.id, x); return J({ ok: 1 });
  }
  if (!(await mine())) return J({ error: "code" }, 403);
  if (a === "chk") return J({ ok: 1 });
  if (a === "del") { await st.delete("am:" + x.id); return J({ ok: 1 }); }
  if (a === "upd") {
    const n = v => Math.max(0, Math.min(99, parseInt(v) || 0));
    if (b.sh != null) x.sh = n(b.sh); if (b.sa != null) x.sa = n(b.sa);
    if (["ns", "1h", "ht", "2h", "ft"].includes(b.ph)) x.ph = b.ph;
    x.up = now; await st.put("am:" + x.id, x); return J({ ok: 1, x: pub(x) });
  }
  return J({ error: "Bad request" }, 400);
};

// Laatste live=all van de Live-DO (max 20 s oud), per isolate 2 s onthouden; geeft de wedstrijd terug als die nu live is
let LVC = { t: 0, m: null };
async function liveFx(env, id) {
  if (Date.now() - LVC.t > 2000) { LVC = { t: Date.now(), m: null }; try { const lr = await env.LIVE.get(env.LIVE.idFromName("live")).fetch("https://live/last"); const lj = await lr.json(); if (lj.t && Date.now() - lj.t < 20000 && lj.txt) { const m = new Map(); for (const f of JSON.parse(lj.txt).response || []) m.set(f.fixture.id, f); LVC.m = m; } } catch (e) {} }
  return LVC.m ? LVC.m.get(id) || null : null;
}
// ---- Live push: 1 Durable Object haalt live=all op (zolang er bezoekers zijn) en stuurt alleen veranderingen via SSE ----
// Variabele (optioneel): LIVE_MS = interval in ms (standaard 5000). Past zichzelf aan als het dagquotum van API-Football bijna op is.
export class Live {
  constructor(state, env) {
    this.s = state; this.env = env; this.cl = new Set(); this.sig = new Map(); this.mn = "";
    this.ready = false; this.running = false; this.empty = false; this.rem = null; this.enc = new TextEncoder();
  }
  put(c, str) {
    try {
      if (c.w.desiredSize !== null && c.w.desiredSize < -3) { this.cl.delete(c); try { c.w.abort(); } catch (e) {} return; }
      c.w.write(this.enc.encode(str)).catch(() => this.cl.delete(c));
    } catch (e) { this.cl.delete(c); }
  }
  all(str) { for (const c of [...this.cl]) this.put(c, str); }
  async fetch(req) {
    if (new URL(req.url).pathname === "/last") return new Response(JSON.stringify({ t: this.lastT || 0, txt: this.lastTxt || "" }), { headers: { "content-type": "application/json" } });
    const { readable, writable } = new TransformStream();
    const c = { w: writable.getWriter() };
    this.cl.add(c);
    this.put(c, "retry: 3000\nevent: hi\ndata: " + Date.now() + "\n\n");
    if (!this.running) { this.running = true; this.ready = false; this.sig = new Map(); this.mn = ""; setTimeout(() => this.tick(), 0); }
    return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
  }
  base() {
    let ms = Math.max(2000, +this.env.LIVE_MS || 5000);
    if (this.empty) ms = Math.max(ms, 30000);
    const r = this.rem;
    if (r != null) { if (r < 150) ms = Math.max(ms, 120000); else if (r < 600) ms = Math.max(ms, 30000); else if (r < 1500) ms = Math.max(ms, 15000); }
    return ms;
  }
  async tick() {
    if (!this.cl.size) { this.running = false; this.ready = false; return; }
    let wait = this.base();
    try { await this.pull(); } catch (e) { wait = Math.max(wait, 10000); }
    this.all("event: hb\ndata: " + Date.now() + "\n\n");
    setTimeout(() => this.tick(), wait);
  }
  async pull() {
    const r = await upF(this.env, "/fixtures?live=all");
    const rem = parseInt(r.headers.get("x-ratelimit-requests-remaining"), 10);
    if (!isNaN(rem)) this.rem = rem;
    const txt = await r.text();
    if (!r.ok || /rateLimit|Too many requests/i.test(txt)) throw new Error("api");
    const j = JSON.parse(txt);
    if (j.errors && (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors).length)) throw new Error("api");
    const arr = j.response || [];
    this.lastTxt = txt; this.lastT = Date.now();
    this.empty = !arr.length;
    const nx = new Map(), ch = [], mn = {};
    for (const f of arr) {
      const id = f.fixture.id, st = f.fixture.status || {};
      mn[id] = st.elapsed; if (st.extra) mn["x" + id] = st.extra;
      const sg = [f.goals.home, f.goals.away, st.short, (f.events || []).map(e => (e.time && e.time.elapsed) + e.type + e.detail + (e.player && e.player.id)).join("|")].join("~");
      nx.set(id, sg);
      if (this.ready && this.sig.get(id) !== sg) ch.push(f);
    }
    const wasReady = this.ready;
    this.sig = nx; this.ready = true;
    if (!wasReady) { this.mn = JSON.stringify(mn); return; }
    if (ch.length) this.all("event: d\ndata: " + JSON.stringify(ch) + "\n\n");
    const m = JSON.stringify(mn);
    if (m !== this.mn) { this.mn = m; this.all("event: m\ndata: " + m + "\n\n"); }
  }
}


// ---- "Nu online"-teller (kamer "__online"): alleen in het geheugen, niets wordt opgeslagen ----
Chat.prototype.online = async function (ip, J) {
  const now = Date.now();
  this.on = this.on || new Map(); this.slt = this.slt || (crypto.randomUUID ? crypto.randomUUID() : String(now));
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode((ip || "?") + this.slt));
  const k = [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
  if (this.on.size < 20000 || this.on.has(k)) this.on.set(k, now);
  for (const [x, t] of this.on) if (now - t > 90000) this.on.delete(x);
  return J({ n: this.on.size });
};

// ---- Pushmeldingen (Web Push, VAPID) ----
// Secrets/variabelen nodig: VAPID_PUBLIC (base64url, 65 bytes), VAPID_PRIVATE (base64url, 32 bytes). Optioneel: VAPID_SUB.
const PB = (buf) => { let s = ""; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const PU = (s) => { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - (s.length % 4)) % 4); return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
const PCAT = (...a) => { const n = a.reduce((t, x) => t + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const PENC = new TextEncoder();
const PHOSTS = /(\.push\.apple\.com|\.googleapis\.com|\.mozilla\.com|\.notify\.windows\.com)$/i;
function pushValid(sub) {
  try {
    const u = new URL(sub.endpoint);
    return u.protocol === "https:" && PHOSTS.test(u.hostname) && sub.keys && PU(sub.keys.p256dh).length === 65 && PU(sub.keys.auth).length >= 16 && String(sub.endpoint).length < 1000;
  } catch (e) { return false; }
}
async function vapidAuth(endpoint, env) {
  const pub = PU(env.VAPID_PUBLIC), d = env.VAPID_PRIVATE;
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d, x: PB(pub.slice(1, 33)), y: PB(pub.slice(33, 65)), ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = PB(PENC.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = PB(PENC.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUB || "https://scoreatlas.org" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, PENC.encode(head + "." + body));
  return "vapid t=" + head + "." + body + "." + PB(sig) + ", k=" + env.VAPID_PUBLIC;
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
async function pushEncrypt(sub, text) {
  const uaPub = PU(sub.keys.p256dh), auth = PU(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const prk = await hkdf(auth, ecdh, PCAT(PENC.encode("WebPush: info\0"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, prk, PENC.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, prk, PENC.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, PCAT(PENC.encode(text), new Uint8Array([2]))));
  return PCAT(salt, new Uint8Array([0, 0, 16, 0, 65]), asPub, ct);
}
async function pushSend(sub, payload, env, ttl) {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return { ok: false, status: 0, err: "VAPID ontbreekt" };
  try {
    const body = await pushEncrypt(sub, JSON.stringify(payload));
    const r = await fetch(sub.endpoint, { method: "POST", headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl || 600), Urgency: "high", Authorization: await vapidAuth(sub.endpoint, env) }, body });
    const t = r.ok ? "" : (await r.text().catch(() => "")).slice(0, 80);
    return { ok: r.ok, status: r.status, err: t, host: new URL(sub.endpoint).hostname };
  } catch (e) { return { ok: false, status: 0, err: String(e && e.message || e).slice(0, 80) }; }
}
// Doelpunt-controle (cron elke minuut): alleen als er abonnees zijn die iets volgen
let NLBSET = null;
async function pushJob(env) {
  if (!env.CHAT || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return;
  const st = env.CHAT.get(env.CHAT.idFromName("__push"));
  const subs = await (await st.fetch("https://chat/push-all")).json();
  const act = subs.filter((s) => (s.t || []).length || (s.f || []).length);
  if (!act.length) return;
  let fx = null;
  if (env.LIVE) {
    try { const lr = await env.LIVE.get(env.LIVE.idFromName("live")).fetch("https://live/last"); const lj = await lr.json(); if (lj.t && Date.now() - lj.t < 70000 && lj.txt) fx = JSON.parse(lj.txt).response || null; } catch (e) { fx = null; }
  }
  if (!fx) fx = await apiJ("/fixtures?live=all", env);
  const prev = await (await st.fetch("https://chat/push-score")).json();
  const now = {}, send = [];
  for (const f of fx) {
    const id = f.fixture.id, h = f.goals.home || 0, a = f.goals.away || 0;
    now[id] = h + "-" + a;
    const p0 = prev[id];
    if (p0 === undefined) continue;
    const pp = String(p0).split("~"), p = pp[0];
    if (p === now[id]) continue;
    const [ph, pa] = p.split("-").map(Number);
    if (h + a < ph + pa) {
      // Gol iptali (VAR): pas na ~75 s bevestigen, zodat een korte haper in de data geen valse melding geeft
      const tN = Date.now();
      if (pp[1] === now[id] && tN - (+pp[2] || tN) >= 75000) {
        const cs = h < ph && a >= pa ? 0 : a < pa && h >= ph ? 1 : -1, ct = cs === 0 ? f.teams.home : cs === 1 ? f.teams.away : null;
        const GC = { tr: "🚫 GOL İPTAL", nl: "🚫 DOELPUNT AFGEKEURD", en: "🚫 GOAL DISALLOWED", de: "🚫 TOR ABERKANNT", es: "🚫 GOL ANULADO", fr: "🚫 BUT ANNULÉ", it: "🚫 GOL ANNULLATO", pt: "🚫 GOLO ANULADO" };
        const hn0 = f.teams.home.name, an0 = f.teams.away.name;
        for (const s0 of act) if (((s0.f || []).includes(id) && pmask(s0, id, 8)) || (s0.t || []).includes(hn0) || (s0.t || []).includes(an0)) send.push([s0, { title: (GC[s0.l] || GC.en) + (ct ? " · " + ct.name : ""), body: pscore(f) + "\n📺 VAR\n🏆 " + f.league.name, icon: (ct && ct.logo) || "", tag: "g" + id + "-" + (ph + pa), url: "/?m=" + id }]);
        continue;
      }
      now[id] = p + "~" + now[id] + "~" + (pp[1] === now[id] ? pp[2] : tN);
      continue;
    }
    if (h + a <= ph + pa) continue;
    const gl = (f.events || []).filter((e) => e.type === "Goal" && !/missed|cancel/i.test(e.detail || ""));
    // Scorend team volgt uit de scorewijziging; de gebeurtenissenlijst loopt soms achter (dan is het "laatste doelpunt" nog een oud doelpunt)
    const side = h > ph && a <= pa ? 0 : a > pa && h <= ph ? 1 : -1;
    let e = gl.length >= h + a ? gl[gl.length - 1] : null;
    if (e && side >= 0 && !/own/i.test(e.detail || "") && e.team && (e.team.id === f.teams.home.id ? 0 : 1) !== side) e = null;
    const hn = f.teams.home.name, an = f.teams.away.name;
    const gt = side === 0 ? f.teams.home : side === 1 ? f.teams.away : e && e.team ? (e.team.id === f.teams.home.id ? f.teams.home : f.teams.away) : null;
    const mk = s => { const T = ptx2(s.l); const who = e ? ((e.player && e.player.name) || "") + " " + pmin(e) + (/own/i.test(e.detail || "") ? " (" + T.og + ")" : /penalty/i.test(e.detail || "") ? " (" + T.pen + ")" : "") + (e.assist && e.assist.name ? "  ·  🅰️ " + e.assist.name : "") : (f.fixture.status.elapsed || "") + "'";
      return { title: "⚽ " + T.goal + "! " + (gt ? gt.name : ""), body: pscore(f) + "\n👟 " + who + "\n🏆 " + f.league.name, icon: (gt && gt.logo) || "", tag: "g" + id + "-" + (h + a), url: "/?m=" + id }; };
    for (const s of act) if (((s.f || []).includes(id) && pmask(s, id, 8)) || (s.t || []).includes(hn) || (s.t || []).includes(an)) send.push([s, mk(s)]);
    // Oranje-legioen: wie "@nlb" volgt krijgt een melding bij elke goal van een Nederlander in het buitenland
    if (e && e.player && !/own/i.test(e.detail || "") && act.some(x => (x.t || []).includes("@nlb"))) {
      if (!NLBSET || Date.now() - NLBSET.t > 36e5) { try { const j = await (await fetch("https://scoreatlas.org/spelers.json", { cf: { cacheTtl: 3600 } })).json(); NLBSET = { t: Date.now(), s: new Set((j.nlb || []).map(r => r[0])) }; } catch (x) { NLBSET = NLBSET || { t: Date.now(), s: new Set() }; } }
      if (NLBSET.s.has(e.player.id)) { const nm = e.player.name || "", NT = { nl: "🧡 GOAL van " + nm + "!", tr: "🇳🇱 Hollandalı golcü: " + nm + "!", en: "🧡 Dutch goal: " + nm + "!", de: "🧡 Tor von " + nm + "!" };
        for (const s of act) if ((s.t || []).includes("@nlb") && !send.some(z => z[0] === s && z[1].tag === "g" + id + "-" + (h + a))) send.push([s, { title: NT[s.l] || NT.nl, body: pscore(f) + "\n⏱️ " + pmin(e) + (e.assist && e.assist.name ? "  ·  🅰️ " + e.assist.name : "") + "\n🏆 " + f.league.name, icon: (gt && gt.logo) || "", tag: "g" + id + "-" + (h + a), url: "/nl-nederlanders-in-het-buitenland.html" }]); }
    }
  }
  await st.fetch("https://chat/push-score", { method: "POST", body: JSON.stringify(now) });
  try { await pushEvents(env, st, fx, act, send); } catch (e) {}
  const dead = [];
  for (let i = 0; i < send.length; i += 10) {
    await Promise.all(send.slice(i, i + 10).map(async ([s, pay]) => { const r = await pushSend(s.sub, pay, env, 600); if (r.status === 404 || r.status === 410) dead.push(s.sub.endpoint); }));
  }
  for (const ep of dead) await st.fetch("https://chat/push-del", { method: "POST", body: JSON.stringify({ endpoint: ep }) });
}
Chat.prototype.pushOp = async function (path, req, J) {
  const S = this.s.storage;
  const key = async (ep) => "ps:" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", PENC.encode(ep)))].slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("");
  if (path === "/push-all") { const m = await S.list({ prefix: "ps:" }); return J([...m.values()]); }
  if (path === "/push-score") {
    if (req.method === "POST") { await S.put("pscore", JSON.parse(await req.text())); return J({ ok: 1 }); }
    return J((await S.get("pscore")) || {});
  }
  if (path === "/push-ev" && req.method !== "POST") return J((await S.get("pev")) || {});
  const b = JSON.parse(await req.text());
  if (path === "/push-put") {
    const k = await key(b.sub.endpoint);
    if (!(await S.get(k))) { const m = await S.list({ prefix: "ps:", limit: 20001 }); if (m.size > 20000) return J({ error: "vol" }, 507); }
    await S.put(k, { sub: { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, t: (b.t || []).slice(0, 60).map((x) => String(x).slice(0, 60)), f: (b.f || []).slice(0, 150).map(Number).filter((x) => x > 0), l: String(b.l || "").slice(0, 5), n: pclean(b.n), ts: Date.now() });
    return J({ ok: 1 });
  }
  if (path === "/push-ev") {
    if (req.method === "POST") { await S.put("pev", b); return J({ ok: 1 }); }
    return J((await S.get("pev")) || {});
  }
  if (path === "/push-del") { await S.delete(await key(b.endpoint)); return J({ ok: 1 }); }
  return J({ error: "Bad request" }, 400);
};

// ---- Feedback (kamer "__fb"): max 2000 reacties, max 5 per IP per dag ----
Chat.prototype.fb = async function (path, req, ip, u, J) {
  const st = this.s.storage;
  if (path === "/fb-list") return J((await st.get("fb")) || []);
  if (path !== "/fb-put") return J({ error: "Bad request" }, 400);
  let b; try { b = JSON.parse(await req.text()); } catch (e) { return J({ error: "Bad request" }, 400); }
  const r = Math.round(+b.r); if (!(r >= 1 && r <= 5)) return J({ error: "Bad rating" }, 400);
  const clean = (x, n) => String(x == null ? "" : x).replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, " ").trim().slice(0, n);
  const day = new Date().toISOString().slice(0, 10), dk = "fbrl:" + day + ":" + ip, n = (await st.get(dk)) || 0;
  if (n >= 5) return J({ error: "limit" }, 429);
  const L = (await st.get("fb")) || [];
  L.push({ r, txt: clean(b.txt, 1000), l: clean(b.l, 5), v: clean(b.v, 20), u: clean(b.u, 120), ua: clean(b.ua, 160), c: clean(u.searchParams.get("c"), 3), t: Date.now() });
  await st.put("fb", L.slice(-2000)); await st.put(dk, n + 1);
  return J({ ok: 1 });
};

// ---- v119: meldingen per wedstrijd (zoals Mackolik): start, rust, einde, penalty, rode kaart ----
// Bits: 1 start · 2 rust · 4 einde · 8 doelpunt · 16 penalty · 32 rode kaart. Geen instelling = alleen doelpunten (oude gedrag).
function pclean(n) { const o = {}; if (n && typeof n === "object") for (const k of Object.keys(n).slice(0, 150)) { const id = +k, v = +n[k]; if (id > 0 && v >= 0 && v < 64) o[id] = v; } return o; }
function pmask(s, id, bit) { const m = s.n && s.n[id]; return m == null ? bit === 8 : !!(m & bit); }
const PTX = {
  tr: { st: "▶️ Maç başladı", ht: "⏸️ İlk yarı bitti", ft: "🏁 Maç sonucu", rc: "🟥 Kırmızı kart", pg: "🎯 Penaltı golü", pm: "❌ Kaçan penaltı" },
  nl: { st: "▶️ Aftrap", ht: "⏸️ Rust", ft: "🏁 Einde wedstrijd", rc: "🟥 Rode kaart", pg: "🎯 Penalty benut", pm: "❌ Penalty gemist" },
  en: { st: "▶️ Kick-off", ht: "⏸️ Half-time", ft: "🏁 Full-time", rc: "🟥 Red card", pg: "🎯 Penalty scored", pm: "❌ Penalty missed" }
};
async function pushEvents(env, st, fx, act, send) {
  const want = act.filter(s => s.n && Object.keys(s.n).length);
  if (!want.length) return;
  const ids = new Set(); for (const s of want) for (const k of Object.keys(s.n)) if (s.n[k] & 55) ids.add(+k);
  if (!ids.size) return;
  const prev = await (await st.fetch("https://chat/push-ev")).json(), nx = {}, out = [], nowT = Date.now();
  const add = (id, kind, bit, f, extra, tag, team) => { for (const s of want) if (s.n[id] != null && (s.n[id] & bit)) { const T = ptx2(s.l); send.push([s, { title: T.e[kind] + (team ? " · " + team.name : ""), body: (kind === "st" ? f.teams.home.name + " – " + f.teams.away.name : pscore(f)) + (extra ? "\n" + extra : "") + "\n🏆 " + f.league.name, icon: (team && team.logo) || "", tag, url: "/?m=" + id }]); } };
  const seen = new Set();
  for (const f of fx) {
    const id = f.fixture.id; if (!ids.has(id)) continue; seen.add(id);
    const sh = (f.fixture.status || {}).short, el = (f.fixture.status || {}).elapsed || 0, h = f.goals.home || 0, a = f.goals.away || 0;
    const hn = f.teams.home.name, an = f.teams.away.name, title = hn + " " + h + "–" + a + " " + an;
    const ev = f.events || [];
    const reds = ev.filter(e => e.type === "Card" && /red|second yellow/i.test(e.detail || ""));
    const pens = ev.filter(e => /penalty/i.test(e.detail || "") && !/shootout/i.test(e.comments || "") && (e.type === "Goal" || /missed/i.test(e.detail || "")));
    const p = prev[id];
    if (!p) { if (sh === "1H" && el <= 10) add(id, "st", 1, f, "", "s" + id); }
    else {
      if (sh === "HT" && p.st !== "HT") add(id, "ht", 2, f, "", "h" + id);
      for (const e of reds.slice(p.rc || 0)) add(id, "rc", 32, f, "👤 " + ((e.player && e.player.name) || "") + " " + pmin(e), "r" + id + "-" + reds.indexOf(e), e.team && e.team.id === f.teams.home.id ? f.teams.home : f.teams.away);
      for (const e of pens.slice(p.pc || 0)) { const miss = /missed/i.test(e.detail || ""); for (const s of want) if (s.n[id] != null && (s.n[id] & 16) && (miss || !(s.n[id] & 8))) { const T = ptx2(s.l), tm = e.team && e.team.id === f.teams.home.id ? f.teams.home : f.teams.away; send.push([s, { title: T.e[miss ? "pm" : "pg"] + " · " + tm.name, body: pscore(f) + "\n👤 " + ((e.player && e.player.name) || "") + " " + pmin(e) + "\n🏆 " + f.league.name, icon: tm.logo || "", tag: "p" + id + "-" + pens.indexOf(e), url: "/?m=" + id }]); } }
    }
    nx[id] = { st: sh, rc: reds.length, pc: pens.length, t: nowT };
  }
  // Niet meer live: einde wedstrijd controleren
  const gone = Object.keys(prev).map(Number).filter(id => !seen.has(id) && ids.has(id) && nowT - (prev[id].t || 0) < 3 * 36e5);
  if (gone.length) {
    let res = [];
    try { res = await apiJ("/fixtures?ids=" + gone.slice(0, 20).join("-"), env); } catch (e) { res = null; }
    const fin = new Set();
    for (const f of res || []) {
      const id = f.fixture.id, sh = (f.fixture.status || {}).short;
      if (/^(FT|AET|PEN)$/.test(sh)) { fin.add(id); add(id, "ft", 4, f, sh === "FT" ? "" : "⏱️ " + sh, "f" + id); }
      else if (/^(PST|CANC|ABD|AWD|WO)$/.test(sh)) fin.add(id);
    }
    for (const id of gone) if (!fin.has(id) && res !== null && !(res || []).length) fin.add(id);
    for (const id of gone) if (!fin.has(id)) nx[id] = prev[id];
  }
  await st.fetch("https://chat/push-ev", { method: "POST", body: JSON.stringify(nx) });
}

// ---- Eigen nieuws (kamer "__news"): max 300 berichten ----
Chat.prototype.nw = async function (path, req, J) {
  const st = this.s.storage;
  let L = (await st.get("n")) || [];
  if (path === "/nw-list") return J(L.filter(x => !x.draft).slice(-100).reverse());
  if (path === "/nw-img-get") { const id = new URL(req.url).searchParams.get("id"), meta = await st.get("img:" + id); if (!meta) return J({ error: "nf" }, 404); let d = ""; for (let i = 0; i < meta.n; i++) d += (await st.get("img:" + id + ":" + i)) || ""; return J({ m: meta.m, d }); }
  if (path === "/nw-bad") {
    const ip = new URL(req.url).searchParams.get("ip") || "?", k = "bad:" + new Date().toISOString().slice(0, 13) + ":" + ip, n = (await st.get(k)) || 0;
    if (req.method === "POST") { await st.put(k, n + 1); return J({ n: n + 1 }); }
    return J({ n });
  }
  if (path !== "/nw-op") return J({ error: "Bad request" }, 400);
  let b; try { b = JSON.parse(await req.text()); } catch (e) { return J({ error: "Bad request" }, 400); }
  const clean = (x, n) => String(x == null ? "" : x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, "").trim().slice(0, n);
  const LGS = ["gen", "sl", "pl", "ll", "sa", "bl", "l1", "ed", "eu", "tk", "pt", "tr"], LNS = ["all", "tr", "nl", "en", "es", "de"];
  if (b.a === "all") return J(L.slice().reverse());
  if (b.a === "img") {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.d || ""));
    if (!m || m[2].length > 2900000) return J({ error: "Ongeldige foto" }, 400);
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12), C = 100000, parts = Math.ceil(m[2].length / C);
    for (let i = 0; i < parts; i++) await st.put("img:" + id + ":" + i, m[2].slice(i * C, (i + 1) * C));
    await st.put("img:" + id, { m: m[1], n: parts, ts: Date.now() });
    return J({ ok: 1, id });
  }
  if (b.a === "new" || b.a === "upd") {
    const t = clean(b.t, 160), body = clean(b.b, 6000);
    if (t.length < 3 || body.length < 10) return J({ error: "Titel en tekst verplicht" }, 400);
    const o = { t, b: body, lg: LGS.includes(b.lg) ? b.lg : "gen", l: LNS.includes(b.l) ? b.l : "all", img: /^[a-z0-9]{8,20}$/.test(b.img || "") ? b.img : "" };
    if (b.a === "new") { const nt = b.au && +b.ts > 0 && +b.ts <= Date.now() ? +b.ts : Date.now(); L.push({ id: crypto.randomUUID().slice(0, 8), ts: nt, ...o, ...(b.au ? { au: 1 } : {}) }); L.sort((x, y) => x.ts - y.ts); if (L.length > 300) L = L.slice(-300); }
    else { const x = L.find(z => z.id === b.id); if (!x) return J({ error: "Niet gevonden" }, 404); Object.assign(x, o, { up: Date.now() }); }
    await st.put("n", L); return J({ ok: 1 });
  }
  if (b.a === "del") { const x = L.find(z => z.id === b.id); L = L.filter(z => z.id !== b.id); await st.put("n", L); if (x && x.img) await this.nwImgDel(x.img); return J({ ok: 1 }); }
  return J({ error: "Bad request" }, 400);
};
const NEWS_PANEL = `<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>ScoreAtlas-paneel</title>
<style>body{font:16px -apple-system,system-ui,sans-serif;margin:0;background:#f3f8f4;color:#0b2b17}header{background:#0A5A33;color:#fff;padding:14px 18px;border-bottom:5px solid #F7D217;display:flex;justify-content:space-between;align-items:center}header b{font-size:19px}header button{background:#ffffff22;color:#fff;padding:7px 12px;font-size:13px}
main{padding:16px;max-width:680px;margin:auto}.c{background:#fff;border-radius:16px;padding:16px;margin:0 0 14px;box-shadow:0 1px 4px #0001}label{display:block;font-weight:700;font-size:14px;margin:10px 0 4px}
input,textarea,select{width:100%;box-sizing:border-box;border:1.5px solid #d6e2dc;border-radius:12px;padding:11px;font:inherit;background:#fff}textarea{min-height:220px;resize:vertical;line-height:1.5}
.r{display:flex;gap:10px}.r>div{flex:1}button{border:0;border-radius:24px;padding:12px 20px;font:inherit;font-weight:800;cursor:pointer}.p{background:#16a24a;color:#fff;width:100%;margin-top:14px;font-size:17px}
.g{background:#eef3f0;color:#123}.d{background:#fde8e8;color:#b42318}.it{border-top:1px solid #e6eee9;padding:12px 0}.it:first-child{border:0}.it b{display:block;font-size:16px}.it small{color:#6b7a72}.it .r{margin-top:8px}.it button{padding:8px 14px;font-size:14px}
#msg{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#0b2b17;color:#fff;padding:10px 18px;border-radius:20px;display:none;z-index:9}.n{font-size:13px;color:#6b7a72;margin-top:4px}
.tabs{display:flex;gap:8px;margin:0 0 14px}.tabs button{flex:1;background:#fff;color:#123;box-shadow:0 1px 4px #0001}.tabs button.on{background:#16a24a;color:#fff}.sd{display:flex;gap:8px;margin:12px 0 6px}.sd button{flex:1;background:#fff;color:#123;box-shadow:0 1px 4px #0001}.sd button.on{background:#16a24a;color:#fff}.sr{margin:12px 0}.srh{display:flex;justify-content:space-between;gap:8px;font-size:16px}.srh span{font-weight:700;white-space:nowrap}.srb{height:10px;border-radius:99px;background:#e8efe9;margin-top:6px;overflow:hidden}.srb i{display:block;height:100%;border-radius:99px;background:#16a24a}
.lg{max-width:380px;margin:60px auto;text-align:center}.lg h1{font-size:22px}.ck{display:flex;align-items:center;gap:8px;justify-content:center;margin:12px 0 0;font-size:14px;color:#456}.ck input{width:auto}
.st{color:#f5b301;font-size:20px}.st span{color:#ccd}</style>
<div id="login" style="display:none"><div class="lg c"><div style="font-size:44px">🔒</div><h1>ScoreAtlas-paneel</h1><p class="n">Vul je wachtwoord in om verder te gaan.</p>
<input id="pw" type="password" autocomplete="current-password" placeholder="Wachtwoord"><label class="ck"><input type="checkbox" id="rm" checked> Onthoud mij op dit apparaat</label><button class="p" id="lgb">Inloggen</button></div></div>
<div id="app" style="display:none"><header><b>✍️ ScoreAtlas-paneel</b><button id="out">Uitloggen</button></header><main>
<div class="tabs"><button class="on" data-tab="nw">📰 Nieuws</button><button data-tab="fb">⭐ Reacties</button><button data-tab="src">📊 Bronnen</button><button data-tab="nws">📰 Gelezen</button><button data-tab="oy">🎮 Spel</button></div>
<div id="tnw"><div class="c"><b id="fh" style="font-size:18px">Nieuw bericht</b>
<label>Titel</label><input id="t" maxlength="160" placeholder="Bijv.: Transfernieuws bij Feyenoord">
<label>Tekst</label><textarea id="b" maxlength="6000" placeholder="Schrijf hier het bericht. Laat een lege regel tussen alinea's."></textarea><div class="n"><span id="cnt">0</span> / 6000</div>
<div class="r"><div><label>Competitie</label><select id="lg"><option value="gen">Algemeen</option><option value="tr">Turks voetbal</option><option value="sl">Süper Lig</option><option value="tk">Turkse beker</option><option value="eu">UEFA</option><option value="pl">Premier League</option><option value="ll">La Liga</option><option value="sa">Serie A</option><option value="bl">Bundesliga</option><option value="l1">Ligue 1</option><option value="ed">Eredivisie</option><option value="pt">Portugal</option></select></div>
<div><label>Taal (wie ziet het)</label><select id="l"><option value="tr">🇹🇷 Turkse lezers</option><option value="nl">🇳🇱 Nederlands</option><option value="en">🇬🇧 Engels</option><option value="es">🇪🇸 Spaans</option><option value="de">🇩🇪 Duits</option><option value="all">🌍 Iedereen</option></select></div></div>
<label>Omslagfoto (optioneel)</label><input type="file" id="imf" accept="image/*"><div id="imp" style="display:none;margin-top:8px;position:relative"><img id="imv" style="width:100%;border-radius:12px;display:block"><button class="d" id="imx" type="button" style="position:absolute;top:8px;right:8px;padding:6px 12px;font-size:13px">✕ Verwijderen</button></div>
<button class="p" id="pub">🚀 Publiceren</button><button class="g" id="cancel" style="width:100%;margin-top:8px;display:none">Annuleren</button></div>
<div class="c"><b style="font-size:18px">Gepubliceerde berichten</b><div id="list"><p class="n">Laden…</p></div></div></div>
<div id="tsrc" style="display:none"><div class="c"><b style="font-size:18px">Waar komen bezoekers vandaan?</b><p class="n">Geteld bij het eerste bezoek (dezelfde persoon 1 keer per dag). Gebruik je ?k=x / ?k=ig / ?k=fb in je links, dan worden bezoekers uit apps ook goed geteld.</p><div class="sd"><button class="on" data-sd="1">Vandaag</button><button data-sd="7">7 dagen</button><button data-sd="30">30 dagen</button></div><p class="n" id="srt"></p><p class="n">Je eigen bezoeken tellen niet mee: het adres waarmee je dit paneel opent wordt 3 dagen overgeslagen. Op je telefoon of computer zeker uitsluiten? Open één keer <a href="https://scoreatlas.org/?me=1" target="_blank" style="color:#16a24a;font-weight:700">scoreatlas.org/?me=1</a> in die browser.</p><div id="srl"><p class="n">Laden…</p></div></div></div>
<div id="toy" style="display:none"><div class="c"><b style="font-size:18px">🎮 Günün Futbolcusu</b><p class="n">Hoeveel mensen speelden het spel? Elke telefoon telt 1 keer per dag. Dagen in Turkse tijd.</p><div id="oyl"><p class="n">Laden…</p></div></div></div>
<div id="tnws" style="display:none"><div class="c"><b style="font-size:18px">Wie leest de berichten?</b><p class="n">Alleen aantallen worden bewaard (geen naam, IP of persoonlijke gegevens). Dezelfde persoon telt 1 keer per dag. <b>Gezien</b> = bericht minstens 2 sec in beeld. <b>Gelezen</b> = op "lees verder" getikt of bericht minstens 10 sec in beeld.</p><div class="sd" id="nwsd"><button class="on" data-nd="1">Vandaag</button><button data-nd="7">7 dagen</button><button data-nd="30">30 dagen</button></div><div id="nwsl"><p class="n">Laden…</p></div></div></div>
<div id="tfb" style="display:none"><div class="c"><b style="font-size:18px">Reacties van bezoekers</b><p class="n" id="fbs"></p><div id="fbl"><p class="n">Laden…</p></div></div></div>
</main></div><div id="msg"></div>
<script>
const $=i=>document.getElementById(i),esc=x=>String(x==null?"":x).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const SG=k=>{try{return sessionStorage.getItem(k)||localStorage.getItem(k)}catch(e){return null}};
let PW=SG("sapw"),ED=null,ALL=[],IMG="",IMD="";
(()=>{const q=new URLSearchParams(location.search).get("key");if(q){PW=q;try{localStorage.setItem("sapw",q)}catch(e){}history.replaceState(null,"",location.pathname)}})();
const msg=t=>{const m=$("msg");m.textContent=t;m.style.display="block";clearTimeout(m._t);m._t=setTimeout(()=>m.style.display="none",2600)};
async function op(o,pw){const r=await fetch(location.pathname,{method:"POST",headers:{"x-key":pw||PW||""},body:JSON.stringify(o)});const j=await r.json().catch(()=>({}));if(r.status==403&&!pw){logout();throw new Error("Wachtwoord ongeldig")}if(!r.ok)throw new Error(j.error||r.status);return j}
function logout(){PW=null;try{sessionStorage.removeItem("sapw");localStorage.removeItem("sapw")}catch(e){}$("app").style.display="none";$("login").style.display="block";$("pw").value=""}
async function login(){const p=$("pw").value;if(!p)return;$("lgb").disabled=true;try{await op({a:"login"},p);PW=p;try{($("rm").checked?localStorage:sessionStorage).setItem("sapw",p)}catch(e){}start()}catch(e){msg(e.message)}$("lgb").disabled=false}
$("lgb").onclick=login;$("pw").onkeydown=e=>{if(e.key=="Enter")login()};$("out").onclick=logout;
async function start(){$("login").style.display="none";$("app").style.display="block";load()}
const LG={gen:"Algemeen",tr:"Turks voetbal",sl:"Süper Lig",tk:"Turkse beker",eu:"UEFA",pl:"Premier League",ll:"La Liga",sa:"Serie A",bl:"Bundesliga",l1:"Ligue 1",ed:"Eredivisie",pt:"Portugal"};
const dt=t=>new Date(t).toLocaleString("nl-NL",{timeZone:"Europe/Amsterdam"});
async function load(){try{ALL=await op({a:"all"});$("list").innerHTML=ALL.length?ALL.map(x=>'<div class="it"><b>'+esc(x.t)+'</b><small>'+(x.img?'🖼️ ':'')+dt(x.ts)+' · '+(LG[x.lg]||x.lg)+' · '+x.l+'</small><div class="r"><button class="g" data-e="'+x.id+'">✏️ Bewerken</button><button class="d" data-d="'+x.id+'">🗑️ Verwijderen</button></div></div>').join(""):'<p class="n">Nog geen berichten. Schrijf hierboven je eerste bericht!</p>'}catch(e){$("list").innerHTML='<p class="n">'+esc(e.message)+'</p>'}}
async function loadFb(){try{const L=await op({a:"fb"});const avg=L.length?(L.reduce((a,x)=>a+x.r,0)/L.length).toFixed(1):"–";$("fbs").textContent=L.length+" reacties · gemiddeld "+avg+"★";
$("fbl").innerHTML=L.length?L.slice().reverse().map(x=>'<div class="it"><div class="st">'+"★".repeat(x.r)+'<span>'+"★".repeat(5-x.r)+'</span></div><div style="margin:4px 0;white-space:pre-wrap">'+(esc(x.txt)||'<i class="n">(geen tekst)</i>')+'</div><small>'+dt(x.t)+' · '+esc(x.l)+' · '+esc(x.c)+'</small></div>').join(""):'<p class="n">Nog geen reacties.</p>'}catch(e){$("fbl").innerHTML='<p class="n">'+esc(e.message)+'</p>'}}
document.querySelector(".tabs").onclick=e=>{const b=e.target.closest("[data-tab]");if(!b)return;document.querySelectorAll("[data-tab]").forEach(z=>z.classList.toggle("on",z==b));$("tnw").style.display=b.dataset.tab=="nw"?"block":"none";$("tfb").style.display=b.dataset.tab=="fb"?"block":"none";$("tsrc").style.display=b.dataset.tab=="src"?"block":"none";$("tnws").style.display=b.dataset.tab=="nws"?"block":"none";$("toy").style.display=b.dataset.tab=="oy"?"block":"none";if(b.dataset.tab=="oy")loadOy();if(b.dataset.tab=="nws")loadNws();if(b.dataset.tab=="fb")loadFb();if(b.dataset.tab=="src")loadSrc()};
const SRN={x:"𝕏 X (Twitter)",ig:"📸 Instagram",fb:"📘 Facebook",tt:"🎵 TikTok",yt:"▶️ YouTube",wa:"💬 WhatsApp",tg:"✈️ Telegram",rd:"👽 Reddit",li:"💼 LinkedIn",google:"🔎 Google",search:"🔍 Andere zoekmachines",push:"🔔 Via melding",app:"📱 App op beginscherm",direct:"🔗 Direct",other:"🌐 Andere sites"};let SRD=1;
async function loadSrc(){$("srl").innerHTML='<p class="n">Laden…</p>';try{const j=await op({a:"src",d:SRD});const E=Object.entries(j.s||{}).sort((a,b)=>b[1]-a[1]),T=E.reduce((a,x)=>a+x[1],0);$("srt").textContent="Totaal "+T+" bezoekers";$("srl").innerHTML=T?E.map(([k,v])=>{const p=Math.round(v/T*100);return'<div class="sr"><div class="srh"><b>'+(SRN[k]||esc(k))+'</b><span>'+v+' · '+p+'%</span></div><div class="srb"><i style="width:'+Math.max(2,p)+'%"></i></div></div>'}).join(""):'<p class="n">Nog geen gegevens. Zodra er bezoekers komen, zie je ze hier.</p>'}catch(e){$("srl").innerHTML='<p class="n">'+esc(e.message)+'</p>'}}
document.querySelector(".sd").onclick=e=>{const b=e.target.closest("[data-sd]");if(!b)return;document.querySelectorAll("[data-sd]").forEach(z=>z.classList.toggle("on",z==b));SRD=+b.dataset.sd;loadSrc()};
async function loadOy(){$("oyl").innerHTML='<p class="n">Laden…</p>';try{const j=await op({a:"oyun"}),D=j.days||[],M=Math.max(1,...D.map(x=>x.c)),t=D[0]||{c:0,w:0};
const fm=ms=>{const s=Math.round(ms/1000);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
let h='<div class="sr"><div class="srh"><b>👥 Vandaag gespeeld</b><span style="font-size:20px;font-weight:900">'+t.c+'</span></div></div><div class="sr"><div class="srh"><b>✅ Speler gevonden</b><span>'+t.w+(t.c?' · '+Math.round(t.w/t.c*100)+'%':'')+'</span></div></div>';
h+='<p class="n" style="margin-top:14px"><b>Laatste 14 dagen</b></p>'+D.map(x=>'<div class="sr"><div class="srh"><b>'+x.d.slice(8)+'-'+x.d.slice(5,7)+'</b><span>'+x.c+' spelers · '+x.w+' gevonden'+(x.by&&Object.keys(x.by).length?' · '+Object.entries(x.by).map(([k,v])=>k.toUpperCase()+' '+v).join(' '):'')+'</span></div><div class="srb"><i style="width:'+Math.max(2,Math.round(x.c/M*100))+'%"></i></div></div>').join("");
h+='<p class="n" style="margin-top:14px"><b>Ranglijst vandaag</b></p>'+((j.top||[]).map((x,i)=>'<div class="sr"><div class="srh"><b>'+(i+1)+'. '+esc(x.n)+(x.l?' <small>'+x.l.toUpperCase()+'</small>':'')+'</b><span>'+(x.s<7?x.s+'/3':'X/3')+' · '+fm(x.ms)+'</span></div></div>').join("")||'<p class="n">Nog niemand vandaag.</p>');
$("oyl").innerHTML=h}catch(e){$("oyl").innerHTML='<p class="n">'+esc(e.message)+'</p>'}}
let NWD=1;
async function loadNws(){$("nwsl").innerHTML='<p class="n">Laden…</p>';try{const j=await op({a:"nws",d:NWD}),S=j.s||{},g=k=>S[k]||0,pg=g("pg"),dT=g("dq")+g("dm")+g("dl");
const bar=(l,v,T)=>{const p=T?Math.round(v/T*100):0;return'<div class="sr"><div class="srh"><b>'+l+'</b><span>'+v+(T?' · %'+p:'')+'</span></div><div class="srb"><i style="width:'+Math.max(2,p)+'%"></i></div></div>'};
let h='<div class="sr"><div class="srh"><b>👥 Bezoekers nieuwspagina</b><span>'+pg+' personen</span></div></div><div class="sr"><div class="srh"><b>⚽ Klikken op wedstrijdbericht</b><span>'+g("mo")+'</span></div></div><p class="n" style="margin-top:14px"><b>Hoe lang bleven ze op de pagina?</b> ('+dT+' bezoeken)</p>'+bar("⚡ Minder dan 10 sec (meteen weg)",g("dq"),dT)+bar("⏱️ 10–60 sec",g("dm"),dT)+bar("📖 Meer dan 1 minuut",g("dl"),dT);
const ids=[...new Set(Object.keys(S).filter(k=>/^[vr]:/.test(k)).map(k=>k.slice(2)))],T=id=>{const x=(Array.isArray(ALL)?ALL:[]).find(z=>z.id==id);return x?esc(x.t):"(verwijderd bericht "+esc(id)+")"};
ids.sort((a,b)=>(g("v:"+b)+g("r:"+b))-(g("v:"+a)+g("r:"+a)));
h+='<p class="n" style="margin-top:14px"><b>Jouw berichten</b></p>'+(ids.length?ids.map(id=>{const v=Math.max(g("v:"+id),g("r:"+id)),r=g("r:"+id);return'<div class="sr"><div class="srh"><b>'+T(id)+'</b><span>👀 '+v+' · 📖 '+r+'</span></div><div class="srb"><i style="width:'+Math.max(2,v?Math.round(r/v*100):0)+'%"></i></div></div>'}).join(""):'<p class="n">Nog geen gegevens.</p>');
$("nwsl").innerHTML=h}catch(e){$("nwsl").innerHTML='<p class="n">'+esc(e.message)+'</p>'}}
$("nwsd").onclick=e=>{const b=e.target.closest("[data-nd]");if(!b)return;document.querySelectorAll("[data-nd]").forEach(z=>z.classList.toggle("on",z==b));NWD=+b.dataset.nd;loadNws()};
function setImg(id,src){IMG=id||"";$("imp").style.display=src?"block":"none";$("imv").src=src||"";if(!src)$("imf").value=""}
$("imf").onchange=async()=>{const f=$("imf").files[0];if(!f)return;try{const bm=await createImageBitmap(f),w=Math.min(1080,bm.width),h=Math.round(bm.height*w/bm.width),c=document.createElement("canvas");c.width=w;c.height=h;c.getContext("2d").drawImage(bm,0,0,w,h);let q=.85,d=c.toDataURL("image/jpeg",q);while(d.length>1500000&&q>.4){q-=.1;d=c.toDataURL("image/jpeg",q)}IMD=d;setImg("",d);IMG="new"}catch(e){msg("Foto kon niet worden gelezen")}};
$("imx").onclick=()=>{IMD="";setImg("","")};
function reset(){ED=null;IMD="";setImg("","");$("t").value="";$("b").value="";$("cnt").textContent=0;$("fh").textContent="Nieuw bericht";$("pub").textContent="🚀 Publiceren";$("cancel").style.display="none"}
$("b").oninput=()=>$("cnt").textContent=$("b").value.length;
$("pub").onclick=async()=>{const o={a:ED?"upd":"new",id:ED,t:$("t").value,b:$("b").value,lg:$("lg").value,l:$("l").value,img:IMG=="new"?"":IMG};if(o.t.trim().length<3||o.b.trim().length<10){msg("Vul een titel en tekst in");return}
$("pub").disabled=true;try{if(IMG=="new"&&IMD){msg("Foto uploaden…");const r=await op({a:"img",d:IMD});o.img=r.id}await op(o);msg(ED?"✅ Bijgewerkt":"✅ Gepubliceerd! Binnen 1 minuut zichtbaar op de site.");reset();load()}catch(e){msg("Fout: "+e.message)}$("pub").disabled=false};
$("cancel").onclick=reset;
$("list").onclick=async e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.e){const x=ALL.find(z=>z.id==b.dataset.e);if(!x)return;ED=x.id;$("t").value=x.t;$("b").value=x.b;$("lg").value=x.lg;$("l").value=x.l;$("cnt").textContent=x.b.length;IMD="";setImg(x.img||"",x.img?"/img/"+x.img:"");$("fh").textContent="Bericht bewerken";$("pub").textContent="💾 Opslaan";$("cancel").style.display="block";scrollTo({top:0,behavior:"smooth"})}
if(b.dataset.d){if(!confirm("Dit bericht verwijderen?"))return;try{await op({a:"del",id:b.dataset.d});msg("🗑️ Verwijderd");load()}catch(e){msg("Fout: "+e.message)}}};
if(PW)op({a:"login"}).then(start).catch(()=>logout());else logout();
<\/script></html>`;

// ---- v2-meldingen: duidelijke opbouw (titel = gebeurtenis + team, tekst = stand / speler / competitie) ----
const PT2 = {
  tr: { goal: "GOL", og: "k.k.", pen: "pen.", e: { st: "▶️ Maç başladı", ht: "⏸️ Devre arası", ft: "🏁 Maç sonucu", rc: "🟥 Kırmızı kart", pg: "🎯 Penaltı golü", pm: "❌ Penaltı kaçtı" } },
  nl: { goal: "GOAL", og: "e.d.", pen: "pen.", e: { st: "▶️ Aftrap", ht: "⏸️ Rust", ft: "🏁 Eindstand", rc: "🟥 Rode kaart", pg: "🎯 Penalty benut", pm: "❌ Penalty gemist" } },
  de: { goal: "TOR", og: "ET", pen: "Elfm.", e: { st: "▶️ Anpfiff", ht: "⏸️ Halbzeit", ft: "🏁 Endstand", rc: "🟥 Rote Karte", pg: "🎯 Elfmetertor", pm: "❌ Elfmeter verschossen" } },
  en: { goal: "GOAL", og: "o.g.", pen: "pen.", e: { st: "▶️ Kick-off", ht: "⏸️ Half-time", ft: "🏁 Full-time", rc: "🟥 Red card", pg: "🎯 Penalty scored", pm: "❌ Penalty missed" } }
};
const ptx2 = l => PT2[l] || PT2[{ us: "en", uk: "en" }[l]] || PT2.en;
const pmin = e => ((e.time && e.time.elapsed) || "") + (e.time && e.time.extra ? "+" + e.time.extra : "") + "'";
const pscore = f => f.teams.home.name + "  " + (f.goals.home || 0) + " – " + (f.goals.away || 0) + "  " + f.teams.away.name;

// ---- Scout: per run 1 competitie (alleen als die >20 uur oud is). Spelers t/m 21 jaar, min. 300 minuten. ----
const SCL = [[39, "Premier League"], [140, "La Liga"], [135, "Serie A"], [78, "Bundesliga"], [61, "Ligue 1"], [88, "Eredivisie"], [94, "Primeira Liga"], [203, "Süper Lig"], [144, "Jupiler Pro League"], [40, "Championship"], [71, "Série A (BR)"], [128, "Liga Profesional"]];
const SCAL = { 71: 1, 128: 1 };

// Scout in kleine stappen: elke minuut max. 6 API-pagina's, voortgang wordt bewaard (blijft ruim onder Cloudflare-limieten)
async function scoutStep(env) {
  if (!env.CHAT || !env.API_KEY) return;
  // niet tegelijk met prewarm (min 0/20/40) en niet in de eerste seconden van de minuut: anders "rateLimit"
  if (new Date().getUTCMinutes() % 20 < 3) return;
  await new Promise(r => setTimeout(r, 25000));
  if (!bgOk()) return; // bezoekers eerst
  const st = env.CHAT.get(env.CHAT.idFromName("__scout"));
  let pg = await (await st.fetch("https://chat/sc-pg")).json();
  if (!pg) {
    const meta = await (await st.fetch("https://chat/sc-meta")).json();
    let pick = null, oldest = Infinity;
    for (const L of SCL) { const m = meta[L[0]], t = m ? (m.c ? m.t : (m.e && !/rate/i.test(m.e)) ? Math.min(m.t, Date.now() - 18 * 36e5) : 0) : 0; if (t < oldest) { oldest = t; pick = L; } }
    if (!pick || Date.now() - oldest < 20 * 36e5) return;
    const d = new Date(), y = d.getUTCFullYear();
    pg = { id: pick[0], ln: pick[1], s: SCAL[pick[0]] ? y : (d.getUTCMonth() >= 6 ? y : y - 1), p: 1, tot: 1, rows: [], f: 0, seen: 0, err: "" };
  }
  let done = false;
  for (let n = 0; n < 4; n++) {
    if (n) await new Promise(r => setTimeout(r, 1500));
    if ((n && !bgOk()) || await rlCool()) break; // bezoekers eerst; tijdens afkoelen geen nieuwe verzoeken (voortgang blijft bewaard)
    let j; try { const r = await upF(env, "/players?league=" + pg.id + "&season=" + pg.s + "&page=" + pg.p); j = await r.json(); rlNote(r, j && j.errors ? JSON.stringify(j.errors) : ""); const rlx = /rateLimit|Too many/i.test(JSON.stringify(j && j.errors || "")); upc("bg/players", rlx); if (rlx) await rlSet(); } catch (e) { pg.f++; pg.err = "fetch: " + String(e && e.message || e).slice(0, 120); break; }
    if (!j || (j.errors && (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors).length))) { const es = JSON.stringify(j && j.errors || ""); pg.err = "api p" + pg.p + ": " + es.slice(0, 160); if (/rate|limit|request/i.test(es)) break; pg.f++; done = true; break; }
    pg.tot = Math.min((j.paging && j.paging.total) || 1, 40);
    pg.seen += (j.response || []).length;
    for (const x of j.response || []) {
      const p = x.player || {}, z = (x.statistics || []).find(q => q.league && q.league.id === pg.id) || (x.statistics || [])[0] || {};
      const bd = p.birth && p.birth.date ? Date.parse(p.birth.date) : NaN;
      const age = !isNaN(bd) ? Math.floor((Date.now() - bd) / 31557600000) : (+p.age || 99);
      const g = z.games || {}, min = +g.minutes || (+g.appearences || +g.appearances || 0) * 60;
      if ((pg.smp || (pg.smp = [])).length < 3) pg.smp.push({ n: p.name, bd: p.birth && p.birth.date, age: p.age, min: g.minutes, ap: g.appearences, lid: z.league && z.league.id });
      if (age > 21 || age < 14) continue;
      if (min < 300) continue;
      const rt = parseFloat(g.rating) || 0, gl = (z.goals || {}).total || 0, as = (z.goals || {}).assists || 0;
      const per90 = (gl + as) / (min / 90);
      const sc = (rt ? rt : 6.4) + Math.min(min / 1500, 1) * 0.8 + Math.min(per90, 1.2) * 1.2 + (21 - age) * 0.12;
      pg.rows.push({ id: p.id, n: p.name, fn: [p.firstname, p.lastname].filter(Boolean).join(" "), age, nat: p.nationality || "", pos: g.position || "", tm: (z.team || {}).name || "", tl: (z.team || {}).logo || "", tid: (z.team || {}).id || 0, lg: pg.ln, lid: pg.id, mn: min, ap: g.appearences || 0, rt: rt ? +rt.toFixed(2) : null, g: gl, a: as, sc: +sc.toFixed(3) });
    }
    pg.p++;
    if (pg.p > pg.tot) { done = true; break; }
  }
  if (pg.f >= 5) done = true;
  if (done) {
    pg.rows.sort((a, b) => b.sc - a.sc);
    const body = pg.rows.length ? { id: pg.id, t: Date.now(), s: pg.s, rows: pg.rows.slice(0, 40), seen: pg.seen } : { id: pg.id, t: Date.now() - 18 * 36e5, s: pg.s, keep: 1, err: pg.err || ("0 rows, seen " + pg.seen) };
    await st.fetch("https://chat/sc-put", { method: "POST", body: JSON.stringify(body) });
    await st.fetch("https://chat/sc-pg", { method: "POST", body: "null" });
  } else await st.fetch("https://chat/sc-pg", { method: "POST", body: JSON.stringify(pg) });
}

async function scoutJob(env, k, force) {
  if (!env.CHAT || !env.API_KEY) return;
  const st = env.CHAT.get(env.CHAT.idFromName("__scout"));
  // zoek de oudste competitie
  const meta = await (await st.fetch("https://chat/sc-meta")).json();
  let pick = null, oldest = Infinity;
  for (let i = 0; i < SCL.length; i++) { const L = SCL[(k + i) % SCL.length], t = (meta[L[0]] && meta[L[0]].t) || 0; if (t < oldest) { oldest = t; pick = L; } }
  if (!pick || (!force && Date.now() - oldest < 20 * 36e5)) return;
  const [id, lname] = pick, d = new Date(), y = d.getUTCFullYear();
  const season = SCAL[id] ? y : (d.getUTCMonth() >= 6 ? y : y - 1);
  const rows = [];
  let page = 1, total = 1;
  do {
    let j; try { const r = await upF(env, "/players?league=" + id + "&season=" + season + "&page=" + page); j = await r.json(); } catch (e) { break; }
    if (!j || (j.errors && (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors).length))) break;
    total = Math.min((j.paging && j.paging.total) || 1, 40);
    for (const x of j.response || []) {
      const p = x.player || {}, z = (x.statistics || []).find(q => q.league && q.league.id === id) || (x.statistics || [])[0] || {};
      const bd = p.birth && p.birth.date ? Date.parse(p.birth.date) : NaN; if (isNaN(bd)) continue;
      const age = Math.floor((Date.now() - bd) / 31557600000); if (age > 21 || age < 14) continue;
      const g = z.games || {}, min = +g.minutes || 0; if (min < 300) continue;
      const rt = parseFloat(g.rating) || 0, gl = (z.goals || {}).total || 0, as = (z.goals || {}).assists || 0;
      const per90 = (gl + as) / (min / 90);
      const sc = (rt ? rt : 6.4) + Math.min(min / 1500, 1) * 0.8 + Math.min(per90, 1.2) * 1.2 + (21 - age) * 0.12;
      rows.push({ id: p.id, n: p.name, fn: [p.firstname, p.lastname].filter(Boolean).join(" "), age, nat: p.nationality || "", pos: g.position || "", tm: (z.team || {}).name || "", tl: (z.team || {}).logo || "", tid: (z.team || {}).id || 0, lg: lname, lid: id, mn: min, ap: g.appearences || 0, rt: rt ? +rt.toFixed(2) : null, g: gl, a: as, sc: +sc.toFixed(3) });
    }
    page++;
    await new Promise(r => setTimeout(r, 250));
  } while (page <= total);
  rows.sort((a, b) => b.sc - a.sc);
  // Lege uitkomst (bijv. API-fout): tijd wel bijwerken zodat de volgende competitie aan de beurt komt, oude lijst houden
  const body = rows.length ? { id, t: Date.now(), s: season, rows: rows.slice(0, 40) } : { id, t: Date.now(), s: season, keep: 1 };
  await st.fetch("https://chat/sc-put", { method: "POST", body: JSON.stringify(body) });
}

Chat.prototype.nwImgDel = async function (id) { const st = this.s.storage, meta = await st.get("img:" + id); if (!meta) return; const ks = ["img:" + id]; for (let i = 0; i < meta.n; i++) ks.push("img:" + id + ":" + i); await st.delete(ks); };
