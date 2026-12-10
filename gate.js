"use strict";
/* ฮวงจุ้ยยุค 9, the locked copy: the login page. lock/publish.cjs writes index.html with window.LOCKED = {kid, ub, app}
   and the app sealed in app.enc ({js, css}: Vite's bundle). A name + e-mail opens one box in users.json; the box holds
   the content key; the key opens app.enc; the app then runs in #root as it does in the plain build.
   A box of someone with role "admin" also holds ka, the key of admin.enc (the admin part, LOCKED.adm): the app is
   told through window.MIRACLE_GATE.admin and shows its ผู้ดูแล page, which opens admin.enc only when it is used.
   A box of a name in the publisher's tech list (nabo) also holds kt, the key of tech.enc (LOCKED.tech: the #tech page,
   its module and its people): window.MIRACLE_GATE.tech, opened the same way.
   The login is remembered on this device (the user's choice): the next visit opens the app by itself, offline too.
   Taken from บันทึกหน้าจอ (D:\xProjects\Screen\gate.js, the PURE block), without the one-device rule. */

// ---- PURE-BEGIN: no DOM in here
function b64d(s) {
  const b = atob(s), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}
function normId(s) { return String(s || "").trim().toLowerCase(); }
async function openBox(key, bytes) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));
}
async function userKey(name, email, salt, iter) {
  const raw = new TextEncoder().encode(normId(name) + "\n" + normId(email));
  const base = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base,
                                 { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
}
// what this name and e-mail open in users.json: {k, until} ({k, until, ka} for an admin), or null. The boxes carry no name: each is tried.
async function unlock(users, name, email) {
  const key = await userKey(name, email, b64d(users.salt), users.iter);
  for (const box of users.entries || []) {
    try { return JSON.parse(new TextDecoder().decode(await openBox(key, b64d(box)))); } catch (e) { /* not this one */ }
  }
  return null;
}
function contentKey(k) { return crypto.subtle.importKey("raw", b64d(k), "AES-GCM", false, ["decrypt"]); }
function dayOf(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function expired(until, today) { return !!until && until < today; }  // the last day is still a day they can use
function thaiDate(ymd) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ymd || "");
  if (!m) return "";
  return +m[3] + " " + ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."][+m[2] - 1] + " " + (+m[1] + 543);
}
// ---- PURE-END
if (typeof module !== "undefined") module.exports = { b64d, normId, openBox, userKey, unlock, contentKey, dayOf, expired, thaiDate };

(function () {
  if (typeof document === "undefined") return;
  const LOCKED = window.LOCKED;
  if (!LOCKED) return;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const store = {  // the app's own keys start with "miracle."; every site on sixlamp.github.io shares this storage
    get(k, d) { try { const v = localStorage.getItem("miracle.gate." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("miracle.gate." + k, JSON.stringify(v)); } catch (e) { /* private window */ } },
  };
  // the app's theme and text size, so this page looks like the app
  try {
    const t = localStorage.getItem("miracle.theme");
    if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
    const z = Number(localStorage.getItem("miracle.zoom"));
    if (z >= 0.9 && z <= 1.35) document.documentElement.style.fontSize = z * 100 + "%";
  } catch (e) { /* private window */ }
  // offline copy: works after the first login (the service worker keeps this page, app.enc and the pictures)
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/fs9/sw.js", { scope: "/fs9/" }).catch(() => {});

  let AUTH = null;
  const gate = $("#gate");
  function page(html) { gate.innerHTML = `<div class="gate">${html}</div>`; }

  async function fetchApp(key) {
    const r = await fetch("/fs9/" + LOCKED.app);
    if (!r.ok) throw new Error("HTTP " + r.status);
    return JSON.parse(new TextDecoder().decode(await openBox(key, new Uint8Array(await r.arrayBuffer()))));
  }
  const fetchUsers = () => fetch("/fs9/users.json?t=" + Date.now(), { cache: "no-store" }).then(r => r.json());

  async function enter(a, users) {
    try {
      if (!a || !a.name || !a.email) return "";
      if (!a.k || a.kid !== LOCKED.kid || a.ub !== LOCKED.ub) {  // the list or the key changed: still on it?
        const box = await unlock(users || await fetchUsers(), a.name, a.email);
        if (!box) { forget(a); return "revoked"; }
        a = { name: normId(a.name), email: normId(a.email), k: box.k, ka: box.ka || null, kt: box.kt || null, until: box.until,
              kid: LOCKED.kid, ub: LOCKED.ub };
      }
      if (expired(a.until, dayOf(new Date()))) { AUTH = a; forget(a); return "expired"; }
      const app = await fetchApp(await contentKey(a.k));
      AUTH = a;
      store.set("auth", a);
      mount(app);
      return "ok";
    } catch (e) { return "error"; }
  }
  // the app takes over: its style, then its module script (from a blob: it imports nothing else)
  function mount(app) {
    window.MIRACLE_GATE = { name: AUTH.name, until: AUTH.until, logout,
                            admin: AUTH.ka && LOCKED.adm ? { load: loadAdmin } : null,
                            tech: AUTH.kt && LOCKED.tech ? { load: loadTech } : null };
    gate.remove();
    // a zoom left from typing in the form (iPhone) would make the app overflow the screen: back to the page's width
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
      const was = vp.content;
      vp.content = was + ", maximum-scale=1";
      setTimeout(() => { vp.content = was; }, 400);
    }
    const st = document.createElement("style");
    st.textContent = app.css;
    document.head.appendChild(st);
    const s = document.createElement("script");
    s.type = "module";
    s.src = URL.createObjectURL(new Blob([app.js], { type: "text/javascript" }));
    document.body.appendChild(s);
  }
  // the admin part, the first time the app asks for it: its style, then its module ({mount})
  let adminP = null;
  function loadAdmin() {
    if (!adminP) adminP = (async () => {
      const r = await fetch("/fs9/" + LOCKED.adm);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const a = JSON.parse(new TextDecoder().decode(await openBox(await contentKey(AUTH.ka), new Uint8Array(await r.arrayBuffer()))));
      if (a.css) {
        const st = document.createElement("style");
        st.textContent = a.css;
        document.head.appendChild(st);
      }
      return import(URL.createObjectURL(new Blob([a.js], { type: "text/javascript" })));
    })().catch(e => { adminP = null; throw e; });  // offline the first time: it may be tried again
    return adminP;
  }
  // the tech page, the same way: {js, css, people}; the module is given its people when it is mounted
  let techP = null;
  function loadTech() {
    if (!techP) techP = (async () => {
      const r = await fetch("/fs9/" + LOCKED.tech);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const t = JSON.parse(new TextDecoder().decode(await openBox(await contentKey(AUTH.kt), new Uint8Array(await r.arrayBuffer()))));
      if (t.css) {
        const st = document.createElement("style");
        st.textContent = t.css;
        document.head.appendChild(st);
      }
      const m = await import(URL.createObjectURL(new Blob([t.js], { type: "text/javascript" })));
      return { mount: (el, ctx) => m.mount(el, { ...ctx, people: t.people }) };
    })().catch(e => { techP = null; throw e; });
    return techP;
  }
  // this device no longer opens the app by itself; the name and e-mail stay only to fill in the form
  function forget(a) {
    store.set("auth", null);
    if (a && a.name) store.set("last", { name: a.name, email: a.email });
  }
  function logout() { forget(AUTH); AUTH = null; location.reload(); }

  const WHY = { revoked: "ชื่อผู้ใช้นี้ใช้ไม่ได้แล้ว ติดต่อผู้ดูแล", error: "เปิดแอปไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง",
                wrong: "ชื่อผู้ใช้หรืออีเมลไม่ถูก" };
  function showLogin(why) {
    const a = store.get("last") || {};
    const msg = why === "expired" ? `สิทธิ์ของคุณหมดอายุเมื่อ ${thaiDate(AUTH && AUTH.until)} ติดต่อผู้ดูแล` : WHY[why] || "";
    page(`<form class="gatecard" id="gForm" autocomplete="on">
      <div class="emblem" aria-hidden="true">☯</div>
      <h1>ฮวงจุ้ยยุค 9</h1><p>ใส่ชื่อผู้ใช้และอีเมลที่ได้รับ (ชุดเดียวกับชั้นหนังสือเสียง)</p>
      <label>ชื่อผู้ใช้<input id="gName" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(a.name || "")}" required></label>
      <label>อีเมล<input id="gEmail" name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" value="${esc(a.email || "")}" required></label>
      <button class="big" id="gGo" type="submit">เข้าใช้งาน</button>
      <p class="err" id="gErr" role="alert">${esc(msg)}</p>
      <p class="foot">เข้าครั้งเดียว เครื่องนี้จะจำไว้</p></form>`);
    $("#gForm").addEventListener("submit", async e => {
      e.preventDefault();
      const btn = $("#gGo");
      btn.disabled = true;
      btn.textContent = "กำลังตรวจ…";
      $("#gErr").textContent = "";
      let res = "error";
      try {
        res = await enter({ name: $("#gName").value, email: $("#gEmail").value }, await fetchUsers());
        if (res === "revoked") res = "wrong";
      } catch (err) { res = "error"; }
      if (res !== "ok") showLogin(res);
    });
  }

  page('<p class="note">กำลังเปิด…</p>');
  enter(store.get("auth")).then(res => { if (res !== "ok") showLogin(res); });
})();
