/* Battery Passport web app: plain JavaScript, no build step. Talks to the API on the same origin. */
"use strict";

const DEMO_KEYS = { legitimate_interest: "demo-recycler", authorities: "demo-authority", owner: "demo-owner" };
const ROLE_NAMES = { public: "Public", legitimate_interest: "Recycler / repairer", authorities: "Authority", owner: "Owner" };
const CATEGORY_NAMES = { EV: "Electric vehicle", LMT: "Light means of transport", OTHER_INDUSTRIAL: "Industrial >2 kWh",
  SBESS: "Stationary storage >2 kWh", INDUSTRIAL_NO_BMS: "Industrial, no BMS" };
const GROUP_ORDER = ["Identifiers and product data", "Symbols, labels and documentation of conformity",
  "Battery materials and composition", "Performance and durability", "Circularity and resource efficiency",
  "Battery carbon footprint", "Supply chain due diligence", "Other"];
const view = document.getElementById("view");
const roleSelect = document.getElementById("role");
let attrs = null;              // name -> attribute info from /attributes

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const role = () => localStorage.getItem("role") || "public";

async function api(path, { method = "GET", body, form, as } = {}) {
  const headers = {};
  const r = as || role();
  if (DEMO_KEYS[r]) headers["X-API-Key"] = DEMO_KEYS[r];
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(path, { method, headers, body: payload });
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
  if (!res.ok) {
    const d = data && data.detail;
    const err = new Error(typeof d === "string" ? d : d?.message || `Request failed (${res.status})`);
    err.status = res.status; err.detail = d;
    throw err;
  }
  return data;
}

async function loadAttrs() {
  if (!attrs) attrs = Object.fromEntries((await api("/attributes")).map((a) => [a.name, a]));
  return attrs;
}
const label = (name) => attrs?.[name]?.label || name.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
  document.body.append(t); setTimeout(() => t.remove(), 2600);
}

function fmtNumber(v) { return typeof v === "number" ? v.toLocaleString("en-GB", { maximumFractionDigits: 3 }) : v; }

function fmtValue(v, unit = "") {
  if (v === null || v === undefined || v === "") return '<span class="muted">—</span>';
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return `${fmtNumber(v)} ${esc(unit)}`;
  if (Array.isArray(v)) {
    if (!v.length) return '<span class="muted">none</span>';
    return "<ul class='small' style='margin:0;padding-left:18px'>" + v.map((x) => `<li>${
      typeof x === "object" && x ? (x.recorded_at ? `${esc(x.recorded_at.slice(0, 10))}: ${esc(x.event)}` :
        esc(Object.entries(x).map(([k, y]) => `${k} ${y}`).join(", "))) : esc(x)}</li>`).join("") + "</ul>";
  }
  if (typeof v === "object") {
    const entries = Object.entries(v);
    if (entries.length && entries.every(([, y]) => typeof y === "number") && entries.length > 3) {   // histogram
      const max = Math.max(...entries.map(([, y]) => y), 1);
      return `<div class="hist">${entries.map(([k, y]) => `<span>${esc(k)}</span><i style="width:${(100 * y) / max}%"></i><span>${fmtNumber(y)}%</span>`).join("")}</div>`;
    }
    return esc(entries.map(([k, y]) => `${k}: ${y}`).join(", ")) + (unit ? ` ${esc(unit)}` : "");
  }
  const s = String(v);
  if (s.length > 180) return `<details class="long"><summary>${esc(s.slice(0, 140))}… show all</summary>${esc(s)}</details>`;
  if (/^https?:\/\//.test(s)) return `<a href="${esc(s)}" rel="noopener" target="_blank">${esc(s)}</a>`;
  return `${esc(s)}${unit ? " " + esc(unit) : ""}`;
}

function statusBadge(status) {
  const map = { approved: ["b-ok", "checked"], system: ["b-ok", "set by system"], live: ["b-ok", "live BMS"],
    extracted: ["b-info", "from document"], needs_review: ["b-warn", "in review"], missing: ["b-bad", "missing"],
    awaiting_bms_data: ["b-warn", "awaiting BMS data"], rejected: ["b-bad", "rejected"] };
  const [cls, text] = map[status] || ["b-info", status];
  return `<span class="badge ${cls}">${esc(text)}</span>`;
}

function meter(s) {
  const rev = Math.max(0, s.ready_incl_review_percent - s.ready_percent);
  return `<div class="meter" role="img" aria-label="${s.ready_percent}% ready, ${rev.toFixed(1)}% in review">
    <i class="m-ok" style="width:${s.ready_percent}%"></i><i class="m-rev" style="width:${rev}%"></i></div>`;
}

function setActiveNav() {
  document.querySelectorAll(".top nav a").forEach((a) => {
    const p = location.pathname;
    const on = p.startsWith(a.getAttribute("href")) || (a.getAttribute("href") === "/app/catalogue" && p.startsWith("/app/compare"));
    on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  });
}

function go(path) { history.pushState({}, "", path); render(); }

document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-link]");
  if (a && !e.metaKey && !e.ctrlKey && a.origin === location.origin) { e.preventDefault(); go(a.getAttribute("href")); }
});
window.addEventListener("popstate", render);
roleSelect.value = role();
roleSelect.addEventListener("change", () => { localStorage.setItem("role", roleSelect.value); render(); });

// ---------- router ----------
let stopCamera = null;
let screenSeq = 0;             // only the newest screen load may draw (avoids late responses overwriting)
async function render() {
  screenSeq++;
  if (stopCamera) { stopCamera(); stopCamera = null; }
  setActiveNav();
  const p = location.pathname.replace(/\/+$/, "") || "/";
  let m;
  try {
    await loadAttrs();
    if (p === "/" || p === "/app") return home();
    if ((m = p.match(/^\/p\/(.+)$/))) return passportView(decodeURIComponent(m[1]));
    if (p === "/app/catalogue") return catalogueView();
    if (p === "/app/compare") return compareView();
    if (p === "/app/scan") return scanView();
    if (p === "/app/provider") return providerHome();
    if (p === "/app/provider/new") return scopeWizard();
    if ((m = p.match(/^\/app\/provider\/(.+)$/))) return workspace(decodeURIComponent(m[1]));
    view.innerHTML = `<h1>Page not found</h1><p><a href="/" data-link>Home</a></p>`;
  } catch (err) {
    view.innerHTML = `<div class="error">${esc(err.message)}</div><p><a href="/" data-link>Home</a></p>`;
  }
}

// ---------- home ----------
function home() {
  document.title = "Battery Passport";
  view.innerHTML = `
  <section class="hero">
    <h1>EU battery passports, ready before 18 Feb 2027</h1>
    <p class="muted">From then on, every EV battery, LMT battery (e-bikes, scooters) and industrial battery over 2 kWh sold in the EU
    needs a digital passport behind a QR code (Regulation (EU) 2023/1542). This demo shows both sides.</p>
  </section>
  <div class="doors">
    <a class="door" href="/app/provider" data-link><b>I make or import batteries →</b>Check if you need a passport, fill it from your datasheets, see the gaps and publish.</a>
    <a class="door" href="/app/catalogue" data-link><b>I buy batteries →</b>Find passport-ready batteries, compare up to three and request missing data.</a>
    <a class="door" href="/app/scan" data-link><b>Scan a battery's QR code →</b>Or just point your phone's camera at the code: it opens the passport here.</a>
  </div>`;
}

// ---------- passport ----------
async function passportView(serial) {
  document.title = `Passport ${serial}`;
  view.innerHTML = `<p class="muted">Loading passport…</p>`;
  const mine = screenSeq;
  const [p, rd] = await Promise.all([api(`/passports/${encodeURIComponent(serial)}`), api(`/passports/${encodeURIComponent(serial)}/readiness`)]);
  if (mine !== screenSeq) return;
  const h = p.header, s = rd.summary, r = p.role;
  const groups = {};
  for (const [name, f] of Object.entries(p.fields)) {
    const g = attrs[name]?.category || (f.status === "live" ? "Performance and durability" : "Other");
    (groups[g] ||= []).push([name, f]);
  }
  const groupHtml = GROUP_ORDER.filter((g) => groups[g]).map((g) => `
    <section class="card"><h2 style="margin-top:0">${esc(g)}</h2><ul class="fields">${groups[g]
      .sort((a, b) => (attrs[a[0]]?.id || 999) - (attrs[b[0]]?.id || 999))
      .map(([name, f]) => `<li><div class="lbl">${esc(label(name))}</div><div class="val">${fmtValue(f.value, f.unit)}</div>
        <div class="meta">${f.status ? statusBadge(f.status) : f.checked ? statusBadge("approved") : '<span class="badge b-info">not yet reviewed</span>'}
        ${f.source_document ? `<span>Source: ${esc(f.source_document)}</span>` : ""}
        ${r !== "public" && f.access !== "public" ? `<span class="badge b-info">${esc(f.access.replace("_", " "))}</span>` : ""}</div></li>`).join("")}
    </ul></section>`).join("");
  const missing = rd.gaps.filter((g) => g.status === "missing");
  view.innerHTML = `
  <p class="small muted" style="margin:0"><a href="/app/catalogue" data-link>← Catalogue</a></p>
  <div class="row spread" style="margin-top:8px">
    <div><h1>${esc(attrs && p.fields.modelIdentifier?.value ? p.fields.modelIdentifier.value : serial)}</h1>
      <div class="muted small">${esc(CATEGORY_NAMES[h.categoryCode] || "")} · passport ${esc(serial)} · version ${p.version} · updated ${esc((h.lastUpdate || "").slice(0, 10))}</div></div>
    <span class="badge ${h.dppStatus === "published" ? "b-ok" : "b-warn"}">${esc(h.dppStatus)}</span>
  </div>
  <section class="card">
    <div class="row spread"><b>Passport readiness for 18 Feb 2027</b><span><b>${s.ready_percent}%</b> <span class="muted small">(${s.ready_incl_review_percent}% incl. review)</span></span></div>
    <div style="margin:8px 0">${meter(s)}</div>
    <div class="small muted">${s.filled} of ${s.required_fields} required fields filled and checked · ${s.needs_review} in review · ${s.missing} missing${s.awaiting_bms_data ? ` · ${s.awaiting_bms_data} awaiting BMS data` : ""}</div>
  </section>
  ${r === "public" ? `<div class="lock"><b>You're seeing the public view.</b> Repairers, recyclers, second-life operators and authorities
    see dismantling, composition and battery health after signing in (Art. 77(2), Annex XIII).
    <div class="row" style="margin-top:8px"><button class="btn small ghost" data-signin="legitimate_interest">Sign in as recycler (demo)</button>
    <button class="btn small ghost" data-signin="authorities">Sign in as authority (demo)</button></div></div>`
    : `<div class="notice">Viewing as <b>${esc(ROLE_NAMES[r])}</b>: restricted fields are included and marked.</div>`}
  ${groupHtml || '<p class="muted">No visible fields yet.</p>'}
  ${missing.length ? `<section class="card"><h2 style="margin-top:0">Missing data</h2>
    <p class="small muted">Ask the provider for any missing field. The request lands in their gap list.</p>
    ${missing.map((g) => `<div class="gap row spread"><div><b>${esc(g.attribute)}</b>
      ${g.open_requests ? `<span class="badge b-info">${g.open_requests} request${g.open_requests > 1 ? "s" : ""} open</span>` : ""}</div>
      <button class="btn small ghost" data-request="${esc(g.name)}">Request</button></div>`).join("")}</section>` : ""}
  <section class="card row"><img class="qr" alt="QR code for this passport" src="/passports/${encodeURIComponent(serial)}/qr">
    <div><b>QR code for the label</b><p class="small muted">Scanning it opens this page. Anyone can see the public view, free of charge.</p></div></section>`;

  view.querySelectorAll("[data-signin]").forEach((b) => b.addEventListener("click", () => {
    localStorage.setItem("role", b.dataset.signin); roleSelect.value = b.dataset.signin; render();
  }));
  view.querySelectorAll("[data-request]").forEach((b) => b.addEventListener("click", () => requestForm(serial, b)));
}

function requestForm(serial, button) {
  const box = button.closest(".gap");
  if (box.querySelector("form")) return;
  const form = document.createElement("form");
  form.style.width = "100%";
  form.innerHTML = `<label class="field">Your company (optional)<input name="requester" autocomplete="organization"></label>
    <label class="field">Message (optional)<input name="message" placeholder="e.g. needed for our tender"></label>
    <button class="btn small">Send request</button>`;
  box.append(form);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      await api(`/passports/${encodeURIComponent(serial)}/requests`, { method: "POST",
        body: { field: button.dataset.request, requester: fd.get("requester") || null, message: fd.get("message") || null } });
      form.remove(); button.replaceWith(Object.assign(document.createElement("span"), { className: "badge b-ok", textContent: "Requested ✓" }));
    } catch (err) { toast(err.message); }
  });
}

// ---------- catalogue ----------
const CAT_FILTERS = [["", "All"], ["EV", "EV"], ["LMT", "LMT"], ["SBESS", "Stationary"], ["OTHER_INDUSTRIAL", "Industrial"], ["INDUSTRIAL_NO_BMS", "Industrial, no BMS"]];
async function catalogueView() {
  document.title = "Catalogue · Battery Passport";
  const q = new URLSearchParams(location.search);
  const selected = new Set(JSON.parse(sessionStorage.getItem("compare") || "[]"));
  const params = new URLSearchParams();
  for (const k of ["category", "chemistry", "min_kwh", "max_kwh"]) if (q.get(k)) params.set(k, q.get(k));
  if (q.get("ready")) params.set("min_ready_percent", q.get("ready"));
  const items = await api(`/catalogue?${params}`);
  const setQ = (k, v) => { v ? q.set(k, v) : q.delete(k); go(`/app/catalogue?${q}`); };
  view.innerHTML = `
  <h1>Find batteries</h1>
  <p class="muted small">15 sample batteries from the hackathon board (illustrative specs, not real products).</p>
  <div class="seg" role="group" aria-label="Category">${CAT_FILTERS.map(([v, t]) =>
    `<button class="chip" data-cat="${v}" aria-pressed="${(q.get("category") || "") === v}">${t}</button>`).join("")}</div>
  <div class="row" style="margin-top:8px">
    <label class="field" style="margin:0;flex:1;min-width:130px">Chemistry<select id="chem"><option value="">All</option>
      ${["NMC", "LFP", "Lead"].map((c) => `<option ${q.get("chemistry") === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>
    <label class="field" style="margin:0;flex:1;min-width:100px">Min kWh<input id="minkwh" inputmode="decimal" value="${esc(q.get("min_kwh") || "")}"></label>
    <label class="field" style="margin:0;flex:1;min-width:100px">Max kWh<input id="maxkwh" inputmode="decimal" value="${esc(q.get("max_kwh") || "")}"></label>
    <label class="field" style="margin:0;flex:1;min-width:140px">Readiness<select id="ready"><option value="">Any</option>
      ${[["25", "≥ 25 %"], ["50", "≥ 50 %"], ["100", "Passport-ready"]].map(([v, t]) => `<option value="${v}" ${q.get("ready") === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
  </div>
  <p class="small muted">${items.length} batter${items.length === 1 ? "y" : "ies"}</p>
  <div class="grid">${items.map((b) => `
    <article class="card bat" style="margin:0">
      <h3><span class="id">${esc(b.id)}</span>${esc(b.name)}</h3>
      <div class="small muted">${esc(b.used_in)}</div>
      <div class="specs"><span class="chip">${esc(b.chemistry)}</span><span class="chip">${fmtNumber(b.energy_kwh)} kWh</span>
        <span class="chip">${fmtNumber(b.mass_kg)} kg</span><span class="chip">${esc(b.nominal_voltage)}</span>
        ${b.category ? `<span class="chip">${esc(CATEGORY_NAMES[b.category])}</span>` : ""}</div>
      ${b.passport_needed ? `<div class="row spread small"><span>Passport readiness</span><b>${b.ready_percent}%</b></div>${meter(b)}
        <div class="foot-row"><a class="btn small" href="${esc(b.passport_url)}" data-link>Open passport</a>
        <label class="small row"><input type="checkbox" data-cmp="${esc(b.id)}" ${selected.has(b.id) ? "checked" : ""}> Compare</label></div>`
      : `<div class="notice small" style="margin-bottom:0"><b>No passport needed.</b> ${esc(b.note)}</div>`}
    </article>`).join("")}</div>
  <div id="cmpbar"></div>`;
  view.querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => setQ("category", b.dataset.cat)));
  view.querySelector("#chem").addEventListener("change", (e) => setQ("chemistry", e.target.value));
  view.querySelector("#ready").addEventListener("change", (e) => setQ("ready", e.target.value));
  view.querySelector("#minkwh").addEventListener("change", (e) => setQ("min_kwh", e.target.value));
  view.querySelector("#maxkwh").addEventListener("change", (e) => setQ("max_kwh", e.target.value));
  const bar = () => {
    sessionStorage.setItem("compare", JSON.stringify([...selected]));
    view.querySelector("#cmpbar").innerHTML = selected.size ? `<div class="compare-bar"><span>${selected.size} of 3 selected</span>
      <a class="btn small" href="/app/compare?ids=${[...selected].join(",")}" data-link>Compare</a></div>` : "";
  };
  view.querySelectorAll("[data-cmp]").forEach((c) => c.addEventListener("change", () => {
    if (c.checked && selected.size >= 3) { c.checked = false; return toast("Compare up to 3 batteries"); }
    c.checked ? selected.add(c.dataset.cmp) : selected.delete(c.dataset.cmp); bar();
  }));
  bar();
}

async function compareView() {
  document.title = "Compare · Battery Passport";
  const ids = new URLSearchParams(location.search).get("ids") || "";
  const data = await api(`/catalogue/compare?ids=${encodeURIComponent(ids)}`);
  const bs = data.batteries;
  const specRows = [["Category", (b) => esc(CATEGORY_NAMES[b.category] || "no passport needed")], ["Chemistry", (b) => esc(b.chemistry)],
    ["Energy", (b) => `${fmtNumber(b.energy_kwh)} kWh`], ["Mass", (b) => `${fmtNumber(b.mass_kg)} kg`],
    ["Nominal voltage", (b) => esc(b.nominal_voltage)], ["Used in", (b) => esc(b.used_in)],
    ["Passport readiness", (b) => b.passport_needed ? `<b>${b.ready_percent}%</b>${meter(b)}` : "—"],
    ["Missing fields", (b) => b.passport_needed ? b.missing_fields : "—"]];
  const skip = new Set(["batteryChemistry", "batteryWeight", "nominalVoltage", "certifiedUsableBatteryEnergy", "batteryCategory", "modelIdentifier"]);
  const fieldRows = Object.entries(data.rows).filter(([n, vals]) => !skip.has(n) && vals.some((v) => v !== null && v !== undefined))
    .sort((a, b) => (attrs[a[0]]?.id || 999) - (attrs[b[0]]?.id || 999));
  const units = (n) => bs.map((b) => b.fields[n]?.unit || "");
  view.innerHTML = `
  <p class="small muted" style="margin:0"><a href="/app/catalogue" data-link>← Catalogue</a></p>
  <h1>Compare</h1><p class="small muted">Public passport data only: what any buyer may see. Highlighted rows differ.</p>
  <div class="table-wrap"><table class="cmp"><thead><tr><th></th>${bs.map((b) => `<th><a href="${esc(b.passport_url || "#")}" data-link>${esc(b.id)}</a><br><span class="small">${esc(b.name)}</span></th>`).join("")}</tr></thead>
  <tbody>${specRows.map(([t, f]) => `<tr><th scope="row">${t}</th>${bs.map((b) => `<td>${f(b)}</td>`).join("")}</tr>`).join("")}
  ${fieldRows.map(([n, vals]) => { const u = units(n); const differs = new Set(vals.map((v) => JSON.stringify(v))).size > 1;
    return `<tr><th scope="row">${esc(label(n))}</th>${vals.map((v, i) => `<td class="${differs ? "diff" : ""}">${fmtValue(v, u[i])}</td>`).join("")}</tr>`; }).join("")}
  </tbody></table></div>
  ${fieldRows.length ? "" : '<p class="muted small">The selected batteries have few public fields yet: most demo passports are early drafts.</p>'}`;
}

// ---------- scanner ----------
function scanView() {
  document.title = "Scan · Battery Passport";
  view.innerHTML = `
  <h1>Scan a battery's QR code</h1>
  <p class="muted small">Tip: your phone's normal camera app also opens the passport directly.</p>
  <div class="scan-box" id="box" hidden><video id="video" playsinline muted></video><div class="frame"></div></div>
  <div id="scanmsg"></div>
  <div class="row"><button class="btn" id="start">Start camera</button></div>
  <form class="card" id="manual"><label class="field" style="margin-top:0">Or enter the battery ID
    <input name="serial" placeholder="e.g. EBW-P77-26110042 or DEMO-B05" autocapitalize="characters"></label><button class="btn ghost">Open passport</button></form>`;
  view.querySelector("#manual").addEventListener("submit", (e) => {
    e.preventDefault(); const s = new FormData(e.target).get("serial").trim(); if (s) go(`/p/${encodeURIComponent(s)}`);
  });
  const msg = (html) => (view.querySelector("#scanmsg").innerHTML = html);
  view.querySelector("#start").addEventListener("click", async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      return msg(`<div class="error">This browser can't use the camera here. Camera access needs HTTPS (or localhost).
        Use your phone's camera app instead, or enter the ID below.</div>`);
    }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); }
    catch (err) { return msg(`<div class="error">Camera not available: ${esc(err.message)}</div>`); }
    const video = view.querySelector("#video");
    view.querySelector("#box").hidden = false; view.querySelector("#start").hidden = true;
    video.srcObject = stream; await video.play();
    const canvas = document.createElement("canvas"); const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let running = true;
    stopCamera = () => { running = false; stream.getTracks().forEach((t) => t.stop()); };
    const tick = () => {
      if (!running) return;
      if (video.readyState === video.HAVE_ENOUGH_DATA && window.jsQR) {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);
        const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        if (code?.data) { stopCamera(); stopCamera = null; return openScanned(code.data); }
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  function openScanned(text) {
    const m = text.match(/\/p\/([^/?#]+)/);
    if (m) return go(`/p/${m[1]}`);
    if (/^[\w.-]+$/.test(text)) return go(`/p/${encodeURIComponent(text)}`);
    msg(`<div class="error">This QR code is not a battery passport link: ${esc(text)}</div>`);
  }
}

// ---------- provider ----------
const OWNER = { as: "owner" };   // the provider area always acts as the owner (demo)

async function providerHome() {
  document.title = "Provider · Battery Passport";
  const list = await api("/passports", OWNER);
  const ready = await Promise.all(list.map((p) => api(`/passports/${encodeURIComponent(p.serial)}/readiness`).then((r) => r.summary).catch(() => null)));
  view.innerHTML = `
  <div class="row spread"><h1>Your battery passports</h1><a class="btn" href="/app/provider/new" data-link>+ Add a battery model</a></div>
  <div class="notice small">Demo: the provider area acts as the responsible company (EU importer or OEM) with the <code>demo-owner</code> key.</div>
  <div class="grid">${list.map((p, i) => `<a class="card door" style="margin:0" href="/app/provider/${encodeURIComponent(p.serial)}" data-link>
    <div class="row spread"><b style="margin:0">${esc(p.serial)}</b><span class="badge ${p.dppStatus === "published" ? "b-ok" : "b-warn"}">${esc(p.dppStatus)}</span></div>
    <div class="small muted">${esc(CATEGORY_NAMES[p.categoryCode] || "")}</div>
    ${ready[i] ? `<div class="row spread small" style="margin-top:8px"><span>${ready[i].missing} missing · ${ready[i].needs_review} in review</span><b>${ready[i].ready_percent}%</b></div>${meter(ready[i])}` : ""}
  </a>`).join("")}</div>`;
}

function scopeWizard() {
  document.title = "Add a battery · Battery Passport";
  view.innerHTML = `
  <p class="small muted" style="margin:0"><a href="/app/provider" data-link>← Your passports</a></p>
  <h1>Does this battery need a passport?</h1>
  <form id="scope" class="card">
    <fieldset><legend>Battery type</legend><div class="seg">${[["EV", "Electric vehicle"], ["LMT", "E-bike, scooter, moped (LMT)"], ["industrial", "Industrial / storage"], ["portable", "Portable"], ["SLI", "Car starter (SLI)"]]
      .map(([v, t], i) => `<label class="chip"><input type="radio" name="battery_type" value="${v}" ${i === 0 ? "checked" : ""}> ${t}</label>`).join("")}</div></fieldset>
    <div class="two"><label class="field">Energy (kWh)<input name="energy_kwh" inputmode="decimal" placeholder="e.g. 0.5"></label>
      <label class="field">Mass (kg)<input name="mass_kg" inputmode="decimal" placeholder="e.g. 2.7"></label></div>
    <label class="field">Chemistry<select name="chemistry"><option value="">Not sure yet</option>${["NMC", "LFP", "NCA", "LMO", "Lead-acid", "Na-ion"].map((c) => `<option>${c}</option>`).join("")}</select></label>
    <div class="seg"><label class="chip"><input type="checkbox" name="sealed" checked> Sealed</label>
      <label class="chip"><input type="checkbox" name="has_bms" checked> Has a BMS</label>
      <label class="chip"><input type="checkbox" name="stationary"> Stationary</label>
      <label class="chip"><input type="checkbox" name="rechargeable" checked> Rechargeable</label></div>
    <div id="result" aria-live="polite"></div>
    <div id="draft" hidden>
      <h2>Create the draft passport</h2>
      <div class="two"><label class="field">Model ID<input name="model_id" required placeholder="e.g. EB-500"></label>
        <label class="field">Nominal voltage (V)<input name="nominal_voltage" inputmode="decimal"></label></div>
      <label class="field">Manufacturer (name and address)<input name="manufacturer"></label>
      <label class="field">One passport per<select name="granularity"><option value="model">model</option><option value="batch">batch</option><option value="item">single battery</option></select></label>
      <button class="btn" id="create" type="button">Create draft passport</button>
    </div>
  </form>`;
  const form = view.querySelector("#scope");
  const answers = () => {
    const fd = new FormData(form); const num = (k) => (fd.get(k) ? Number(String(fd.get(k)).replace(",", ".")) : null);
    return { battery_type: fd.get("battery_type"), energy_kwh: num("energy_kwh"), mass_kg: num("mass_kg"), chemistry: fd.get("chemistry") || "",
      sealed: fd.has("sealed"), has_bms: fd.has("has_bms"), stationary: fd.has("stationary"), rechargeable: fd.has("rechargeable") };
  };
  let last = null, seq = 0;
  const check = async () => {
    const out = view.querySelector("#result"), draft = view.querySelector("#draft");
    const mine = ++seq;
    try {
      const r = await api("/scope-check", { method: "POST", body: answers() });
      if (mine !== seq) return;                     // a newer answer is on its way
      last = r;
      out.innerHTML = r.passport_needed ? `
        <div class="notice"><b>Yes, it needs a passport: ${esc(CATEGORY_NAMES[r.category])}.</b><br>
        ${r.required_fields} fields apply from 18 Feb 2027: ${r.breakdown.from_documents} from your documents,
        ${r.breakdown.from_bms} from the battery's BMS, ${r.breakdown.set_by_system} set by the system.
        ${r.reasons.length > 1 ? `<br><span class="small">${esc(r.reasons[0])}</span>` : ""}</div>`
        : `<div class="notice"><b>No passport needed.</b> ${esc(r.reasons.join(" "))}</div>`;
      draft.hidden = !r.passport_needed;
    } catch (err) { if (mine === seq) { out.innerHTML = `<div class="error">${esc(err.message)}</div>`; draft.hidden = true; } }
  };
  const create = async () => {
    const fd = new FormData(form);
    if (!fd.get("model_id")) return toast("Enter a model ID");
    try {
      const r = await api("/passports/draft", { ...OWNER, method: "POST", body: { ...answers(), model_id: fd.get("model_id").trim(),
        manufacturer: fd.get("manufacturer") || null, granularity: fd.get("granularity"),
        nominal_voltage: fd.get("nominal_voltage") ? Number(fd.get("nominal_voltage")) : null } });
      toast("Draft passport created"); go(`/app/provider/${encodeURIComponent(r.serial)}`);
    } catch (err) { toast(err.message); }
  };
  view.querySelector("#create").addEventListener("click", create);
  form.addEventListener("change", (e) => { if (!e.target.closest("#draft")) check(); });
  form.addEventListener("submit", (e) => e.preventDefault());
  check();
}

async function workspace(serial, tab = new URLSearchParams(location.search).get("tab") || "gaps") {
  document.title = `${serial} · Provider`;
  const mine = ++screenSeq;
  const enc = encodeURIComponent(serial);
  const [p, rd, queue, reqs] = await Promise.all([api(`/passports/${enc}`, OWNER), api(`/passports/${enc}/readiness`),
    api(`/passports/${enc}/review-queue`, OWNER), api(`/passports/${enc}/requests?status=open`, OWNER)]);
  if (mine !== screenSeq) return;
  const s = rd.summary;
  const tabs = [["gaps", `Gaps (${s.missing})`], ["upload", "Upload documents"], ["review", `Review (${queue.length})`],
    ["requests", `Requests (${reqs.length})`], ["publish", "Publish"]];
  const byOwner = {};
  rd.gaps.filter((g) => g.status === "missing").forEach((g) => (byOwner[g.owner] ||= []).push(g));
  const panels = {
    gaps: Object.keys(byOwner).length ? Object.entries(byOwner).map(([owner, gs]) => `
      <h3>Owner: ${esc(owner)}</h3>${gs.map((g) => `<div class="gap"><div class="row spread"><div><b>${esc(g.attribute)}</b>
        <span class="small muted">${esc(g.name)}${g.conditional ? " · conditional" : ""}</span>
        ${g.open_requests ? `<span class="badge b-info">${g.open_requests} buyer request${g.open_requests > 1 ? "s" : ""}</span>` : ""}</div>
        <button class="btn small ghost" data-fill="${esc(g.name)}">Enter value</button></div></div>`).join("")}`).join("")
      + (s.awaiting_bms_data ? `<p class="small muted">${s.awaiting_bms_data} dynamic fields wait for BMS data (POST /passports/{serial}/telemetry).</p>` : "")
      : `<p>No missing fields. ${s.needs_review ? "Review the remaining values, then publish." : "Ready to publish."}</p>`,
    upload: `<form id="up"><label class="field">Document (PDF): datasheet, safety data sheet, declaration of conformity…
        <input type="file" name="file" accept="application/pdf" required></label>
      <label class="field">Extraction<select name="method"><option value="rules">Rules (demo documents only)</option>
        <option value="llm">AI (Claude, needs ANTHROPIC_API_KEY on the server)</option></select></label>
      <button class="btn">Upload and prefill</button></form><div id="upres" aria-live="polite"></div>`,
    review: queue.length ? queue.map((f) => `<div class="gap"><div class="row spread"><b>${esc(label(f.name))}</b>
        <span class="small muted">confidence ${f.confidence ?? "—"}</span></div>
      <div class="val">${fmtValue(f.value, f.unit)}</div>
      ${f.source?.quote ? `<div class="small muted">“${esc(f.source.quote)}” — ${esc(f.source.file)}${f.source.page ? `, p. ${f.source.page}` : ""}</div>` : `<div class="small muted">${esc(f.source?.file || "")}</div>`}
      <div class="row" style="margin-top:6px"><button class="btn small" data-approve="${esc(f.name)}">Approve</button>
        <button class="btn small ghost" data-fill="${esc(f.name)}">Correct</button></div></div>`).join("")
      : "<p>Nothing to review.</p>",
    requests: reqs.length ? reqs.map((q) => `<div class="gap"><b>${esc(label(q.field))}</b>
      <div class="small muted">from ${esc(q.requester || "anonymous")} (${esc(q.requested_by_role)}) · ${esc(q.created_at.slice(0, 10))}</div>
      ${q.message ? `<p class="small">“${esc(q.message)}”</p>` : ""}
      <form class="row" data-answer="${q.id}"><input name="value" placeholder="Value" style="flex:1;min-width:120px;padding:8px;border:1px solid #b9d0d8;border-radius:10px">
        <input name="unit" placeholder="Unit" style="width:80px;padding:8px;border:1px solid #b9d0d8;border-radius:10px">
        <button class="btn small">Answer</button><button class="btn small danger" type="button" data-decline="${q.id}">Decline</button></form></div>`).join("")
      : "<p>No open data requests.</p>",
    publish: `<div class="row" style="align-items:flex-start;gap:16px"><img class="qr" alt="QR code" src="/passports/${enc}/qr">
      <div style="flex:1;min-width:220px"><p>${s.complete ? "All Feb 2027 fields are filled and reviewed." : `Still open: ${s.missing} missing, ${s.needs_review} in review${s.awaiting_bms_data ? `, ${s.awaiting_bms_data} awaiting BMS data` : ""}.`}</p>
      <div class="row"><button class="btn" id="pub">Publish</button>${s.complete ? "" : '<button class="btn ghost" id="force">Publish anyway (demo)</button>'}
      <a class="btn ghost" href="/p/${enc}" data-link>Open public page</a></div>
      <p class="small muted">Share the readiness link with buyers: <a href="/p/${enc}" data-link>${esc(location.origin)}/p/${esc(serial)}</a></p></div></div>`,
  };
  view.innerHTML = `
  <p class="small muted" style="margin:0"><a href="/app/provider" data-link>← Your passports</a></p>
  <div class="row spread" style="margin-top:8px"><div><h1>${esc(p.fields.modelIdentifier?.value || serial)}</h1>
    <div class="small muted">${esc(CATEGORY_NAMES[p.header.categoryCode] || "")} · ${esc(serial)} · version ${p.version}</div></div>
    <span class="badge ${p.header.dppStatus === "published" ? "b-ok" : "b-warn"}">${esc(p.header.dppStatus)}</span></div>
  <div class="kpis"><div class="kpi"><b>${s.ready_percent}%</b><span>ready</span></div><div class="kpi"><b>${s.required_fields}</b><span>required fields</span></div>
    <div class="kpi"><b>${s.needs_review}</b><span>in review</span></div><div class="kpi"><b>${s.missing}</b><span>missing</span></div></div>
  ${meter(s)}
  <div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${k === tab}" data-tab="${k}">${t}</button>`).join("")}</div>
  <section class="card" role="tabpanel">${panels[tab]}</section>`;

  const reload = (t = tab) => { history.replaceState({}, "", `/app/provider/${enc}?tab=${t}`); workspace(serial, t); };
  view.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => reload(b.dataset.tab)));
  view.querySelectorAll("[data-approve]").forEach((b) => b.addEventListener("click", async () => {
    try { await api(`/passports/${enc}/fields/${b.dataset.approve}`, { ...OWNER, method: "PATCH", body: { status: "approved" } }); toast("Approved"); reload(); }
    catch (err) { toast(err.message); }
  }));
  view.querySelectorAll("[data-fill]").forEach((b) => b.addEventListener("click", () => {
    const box = b.closest(".gap"); if (box.querySelector("form.fill")) return;
    const a = attrs[b.dataset.fill] || {};
    const f = document.createElement("form"); f.className = "fill row"; f.style.marginTop = "8px";
    f.innerHTML = `<input name="value" required placeholder="${esc(a.definition ? a.definition.slice(0, 60) : "Value")}" style="flex:1;min-width:160px;padding:8px;border:1px solid #b9d0d8;border-radius:10px">
      <input name="unit" placeholder="${esc(a.unit && a.unit !== "n.a." ? a.unit : "Unit")}" style="width:90px;padding:8px;border:1px solid #b9d0d8;border-radius:10px"><button class="btn small">Save</button>`;
    box.append(f); f.querySelector("input").focus();
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); const fd = new FormData(f); const raw = fd.get("value").trim();
      const value = raw !== "" && !isNaN(Number(raw)) ? Number(raw) : raw;
      try { await api(`/passports/${enc}/fields/${b.dataset.fill}`, { ...OWNER, method: "PATCH", body: { value, unit: fd.get("unit") || undefined, status: "approved" } }); toast("Saved"); reload(); }
      catch (err) { toast(err.message); }
    });
  }));
  view.querySelector("#up")?.addEventListener("submit", async (e) => {
    e.preventDefault(); const fd = new FormData(e.target); const out = view.querySelector("#upres");
    const body = new FormData(); body.append("file", fd.get("file"));
    out.innerHTML = '<p class="muted">Reading the document…</p>';
    try {
      const r = await api(`/passports/${enc}/documents?method=${fd.get("method")}`, { ...OWNER, method: "POST", form: body });
      out.innerHTML = `<div class="notice">Recognised as <b>${esc(r.type.replace(/_/g, " "))}</b>. Prefilled ${r.prefilled.length} field${r.prefilled.length === 1 ? "" : "s"}${r.kept_approved.length ? `, kept ${r.kept_approved.length} already approved` : ""}.
        Readiness now ${r.readiness.ready_percent}% (${r.readiness.ready_incl_review_percent}% incl. review).</div>
        <ul class="fields">${r.prefilled.map((f) => `<li><div class="lbl">${esc(label(f.name))}</div><div class="val">${fmtValue(f.value, f.unit)} ${statusBadge(f.status)}</div></li>`).join("")}</ul>
        <button class="btn" data-tab-go="review">Review prefilled values →</button>`;
      out.querySelector("[data-tab-go]").addEventListener("click", () => reload("review"));
    } catch (err) { out.innerHTML = `<div class="error">${esc(err.message)}</div>`; }
  });
  view.querySelectorAll("[data-answer]").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault(); const fd = new FormData(f); const raw = fd.get("value").trim();
    if (!raw) return toast("Enter a value, or decline");
    try { await api(`/requests/${f.dataset.answer}/answer`, { ...OWNER, method: "POST", body: { value: isNaN(Number(raw)) ? raw : Number(raw), unit: fd.get("unit") || null } });
      toast("Answered: the value is now in review"); reload(); } catch (err) { toast(err.message); }
  }));
  view.querySelectorAll("[data-decline]").forEach((b) => b.addEventListener("click", async () => {
    try { await api(`/requests/${b.dataset.decline}/answer`, { ...OWNER, method: "POST", body: { decline: true } }); toast("Declined"); reload(); }
    catch (err) { toast(err.message); }
  }));
  const publish = async (force) => {
    try { const r = await api(`/passports/${enc}/publish${force ? "?force=true" : ""}`, { ...OWNER, method: "POST" }); toast(`Status: ${r.dppStatus}`); reload(); }
    catch (err) { toast(err.status === 409 ? "Not complete yet: fill the gaps and review first" : err.message); }
  };
  view.querySelector("#pub")?.addEventListener("click", () => publish(false));
  view.querySelector("#force")?.addEventListener("click", () => publish(true));
}

render();
