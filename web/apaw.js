"use strict";
const $ = id => document.getElementById(id);
const root = document.documentElement;
const num = v => v === null || v === undefined || Number.isNaN(+v) ? null : +v;
const f2 = v => num(v) === null ? "n/a" : (+v).toFixed(2);
const mm = v => num(v) === null ? "n/a" : `${v} mm`;
const day = (s, o) => new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", ...o });
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

let DATA, pick;

/* one drawn icon set: 16 px box, 1.700 stroke */
const icon = p => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  ok: icon('<path d="M3 8.500 6.500 12 13 4.500"/>'),
  warn: icon('<path d="M8 2 14.500 13.500h-13zM8 6.500v3M8 11.600v.1"/>'),
  none: icon('<path d="M3.500 8h9"/>'),
  up: icon('<path d="M8 13V3M4 7l4-4 4 4"/>'),
  down: icon('<path d="M8 3v10M4 9l4 4 4-4"/>'),
  open: icon('<path d="m4 6 4 4 4-4"/>'),
};
const STATE = {
  "Normal": { word: "Normal", cls: "ok", i: I.ok },
  "Watch": { word: "Watch", cls: "watch", i: I.warn },
  "Spill Watch": { word: "Spill watch", cls: "spill", i: I.warn },
};
const st = r => STATE[r] || { word: "Not rated", cls: "none", i: I.none };
const roomOf = d => num(d.nhwl_m) === null ? null : d.nhwl_m - d.rwl_m;
const roomText = r => r === null ? "No full mark" : r < -0.005 ? `${f2(-r)} m over full` : r < 0.005 ? "At the full mark" : `${f2(r)} m to full`;

/* ---------- hero: every dam on one scale, hung from the full line ---------- */
function shafts() {
  const rows = DATA.dams.map(d => ({ d, room: roomOf(d) })).sort((a, b) => (a.room ?? Infinity) - (b.room ?? Infinity));
  const rooms = rows.map(r => r.room).filter(r => r !== null);
  const deep = Math.max(10, Math.ceil((Math.max(0, ...rooms) + 2) / 5) * 5);   // metres shown below full
  const head = Math.max(3, Math.ceil(-Math.min(0, ...rooms) + .5));            // metres shown above it
  const span = deep + head;
  const pct = room => Math.min(100, Math.max(2, (deep - room) / span * 100));
  const box = $("shafts");
  box.style.setProperty("--f", head / span);
  let ticks = "";
  for (let m = 5; m < deep; m += 5) ticks += `<span class="tick" style="--t:${(head + m) / span}" aria-hidden="true">${m} m left</span>`;
  box.innerHTML = `<div class="fullline" aria-hidden="true"><span>Full</span></div>${ticks}<ul aria-label="Nine dams, closest to full first">${rows.map(({ d, room }, i) => {
    const s = st(d.risk), last = d.forecasts[d.forecasts.length - 1];
    const cls = room === null ? " unknown" : room < 0 ? " over" : s.cls === "ok" ? "" : " warn";
    const next = room === null || !last ? "" : `<i class="ghost" style="--g:${pct(d.nhwl_m - last.pred_rwl_m).toFixed(2)}"></i>`;
    const well = room === null ? "<span>PAGASA publishes no full level</span>"
      : `<i class="water" style="--i:${i}"><svg class="wave" viewBox="0 0 200 8" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4q12.500-5 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V8H0z"/></svg></i>${next}`;
    return `<li><button type="button" class="shaft${cls}" data-dam="${d.dam}" style="--w:${room === null ? 0 : pct(room).toFixed(2)};--up:${room < 0 ? (Math.min(-room, head) / span * 100).toFixed(2) : 0}">
      <span class="well">${well}</span><b>${d.dam}</b><span class="room">${roomText(room)}</span><span class="is ${s.cls}">${s.i}${s.word}</span></button></li>`;
  }).join("")}</ul><p class="legend"><span><i></i>where APAW expects the water in 7 days</span><span>Pick a dam to see its week.</span></p>`;
  box.setAttribute("aria-busy", "false");
  box.onclick = e => {
    const b = e.target.closest(".shaft");
    if (!b) return;
    choose(b.dataset.dam);
    $("dam").scrollIntoView();
    $("dam").focus({ preventScroll: true });
  };
}

/* ---------- chosen dam ---------- */
function saying(d) {
  const rwl = d.rwl_m, full = num(d.nhwl_m), peak = Math.max(...d.forecasts.map(x => num(x.pred_rwl_m) ?? -Infinity));
  if (d.risk === "Spill Watch") return full !== null && rwl >= full
    ? ["It's full.", `${d.dam} is at the top of its normal range. When dams sit here, operators start letting water out, and rivers downstream rise.`]
    : ["It's about to be full.", `${d.dam} is forecast to reach the top of its normal range this week. That's the point where operators usually start releasing water.`];
  if (d.risk === "Watch") return ["Filling fast.", `${d.dam} is heading above the level operators aim to keep it at for this time of year. Not an emergency, but worth watching.`];
  if (d.risk !== "Normal") return ["No published limits.", `PAGASA doesn't publish a target or a full mark for ${d.dam}, so there's nothing honest to measure it against. We show the level and stop there.`];
  // Ipo and La Mesa have a full mark but no target, so only claim what exists.
  const mark = num(d.rule_curve_m) === null ? "its full mark" : "the level operators aim for";
  return ["Room to spare.", peak > rwl + .05 ? `${d.dam} is rising, but is forecast to stay under ${mark}.` : `${d.dam} is below ${mark}, and isn't forecast to climb this week.`];
}

function dam() {
  const d = DATA.dams.find(x => x.dam === pick), s = st(d.risk), [head, body] = saying(d);
  const beyond = d.forecasts.filter(x => x.beyond_observed_rise).map(x => `+${x.horizon}d`);
  const flag = [d.extrapolating ? "This catchment has taken more rain this week than in any week the model has learned from." : "",
    beyond.length ? `The rise it predicts at ${beyond.join(", ")} is bigger than any rise on record here.` : ""].filter(Boolean).join(" ");
  const room = roomOf(d), tone = { ok: "ok-t", watch: "watch-t", spill: "spill-t", none: "none-t" }[s.cls];
  const fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`, m = v => num(v) === null ? "not published" : f2(v) + " m";
  $("dam").innerHTML = `<div class="damgrid"><div>
      <h2 class="pick"><select aria-label="Choose a dam">${DATA.dams.map(x => `<option${x.dam === pick ? " selected" : ""}>${x.dam}</option>`).join("")}</select>
        <svg viewBox="0 0 16 16" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" style="margin-top:-14px" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></h2>
      <p class="verdict ${tone}">${s.i}<span class="plain">${head}</span><span class="tech">${s.word}</span></p>
      <p class="say plain">${body}</p>
      <p class="say tech">Point forecasts from one pooled model. The target is the change in level over the horizon, added to today's reading; the rain forecast for the days ahead is an input.</p>
      <dl class="facts">${fact("Level now", m(d.rwl_m))}
        ${fact('<span class="plain">Full at</span><span class="tech">Normal high water level</span>', m(d.nhwl_m))}
        ${fact('<span class="plain">Operators aim for</span><span class="tech">Rule curve</span>', m(d.rule_curve_m))}
        ${fact(room < 0 && room !== null ? "Over full by" : "Room left", room === null ? "not known" : f2(Math.abs(room)) + " m")}
        ${fact("Rain, last 7 days", mm(d.rain_7d))}${fact("Rain, next 7 days", mm(d.rain_next_7d))}</dl>
      ${flag ? `<p class="flag">${flag} Read it as a guess outside known ground, not a forecast.</p>` : ""}
    </div><div id="damchart"></div></div>
    <h3 class="weekh">The next seven days</h3>
    <ol class="week">${d.forecasts.map(x => {
      const c = x.pred_rwl_m - d.rwl_m, flat = Math.abs(c) < .005;
      return `<li><span>${day(x.target_date, { weekday: "short" })}</span><b>${f2(x.pred_rwl_m)} m</b><span class="mv">${flat ? I.none : c > 0 ? I.up : I.down}${flat ? "no change" : `${f2(Math.abs(c))} m`}<span class="sr">${flat ? "" : c > 0 ? " up on today" : " down on today"}</span></span></li>`;
    }).join("")}</ol>`;
  $("dam").querySelector("select").onchange = e => { choose(e.target.value); $("dam").querySelector("select").focus(); };

  const obs = d.observed.filter(o => num(o.rwl_m) !== null).map(o => ({ date: o.date, y: o.rwl_m }));
  const next = d.forecasts.map(x => ({ date: x.target_date, y: x.pred_rwl_m }));
  const last = obs[obs.length - 1];
  lineChart($("damchart"), {
    label: `${d.dam} water level, last ${obs.length} readings and seven days ahead`, unit: "m", h: 400,
    series: [{ name: "Measured", cls: "l-obs", pts: obs, area: true }, { name: "Forecast", cls: "l-next", pts: last ? [last, ...next] : next, dots: true, from: 1 }],
    marks: [{ name: "Full", y: num(d.nhwl_m), cls: "l-full" }, { name: "Target", y: num(d.rule_curve_m), cls: "l-target" }],
  });
}

/* ---------- line chart with crosshair, arrow keys and a table ---------- */
function lineChart(box, o) {
  const all = o.series.flatMap(s => s.pts);
  const ys = all.map(p => p.y), min = Math.min(...ys), max = Math.max(...ys), reach = Math.max((max - min) * 1.600, 1);
  // A mark far off the data would flatten the line to nothing: say where it is instead.
  const marks = (o.marks || []).filter(m => m.y !== null);
  const near = marks.filter(m => m.y <= max + reach && m.y >= min - reach), far = marks.filter(m => !near.includes(m));
  let lo = o.zero ? 0 : Math.min(min, ...near.map(m => m.y)), hi = Math.max(max, ...near.map(m => m.y));
  const raw = Math.max(hi - lo, .2) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw);
  lo = o.zero ? 0 : Math.floor((lo - step * .15) / step) * step; hi = Math.ceil((hi + step * .15) / step) * step;
  const dec = Math.max(0, Math.ceil(-Math.log10(step) + (step / mag === 2.5 ? 1 : 0) - 1e-9));
  const dates = [...new Set(all.map(p => p.date))].sort(), t = d => Date.parse(d);
  const real = o.series.map(s => ({ ...s, map: new Map(s.pts.slice(s.from || 0).map(p => [p.date, p.y])) }));
  const key = s => `<svg width="26" height="8" aria-hidden="true"><path class="${s.cls}" d="M2 4h22"/></svg>${s.name}`;
  box.innerHTML = `<p class="read" aria-live="polite"></p>
    <div class="plot" tabindex="0" role="application" aria-label="${o.label}. Use the left and right arrow keys to read each day."></div>
    <p class="keys">${[...o.series, ...near].map(s => `<span>${key(s)}</span>`).join("")}</p>
    ${far.map(m => `<p class="keys">${m.name} mark is ${f2(m.y)} ${o.unit}, too far ${m.y > max ? "above" : "below"} to draw on this scale.</p>`).join("")}
    <details><summary>See the numbers as a table</summary><div class="scroll" tabindex="0" role="region" aria-label="${o.label}, table"><table><thead><tr><th scope="col">Date</th>${o.series.map(s => `<th scope="col">${s.name}, ${o.unit}</th>`).join("")}</tr></thead><tbody>
    ${dates.map(d => `<tr><th scope="row">${day(d, { year: "numeric" })}</th>${real.map(s => `<td>${s.map.has(d) ? s.map.get(d).toFixed(o.dec ?? 2) : ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
  const plot = box.querySelector(".plot"), read = box.querySelector(".read");
  const home = o.home ?? dates.indexOf(o.series[0].pts[o.series[0].pts.length - 1].date);
  let at = home, X, Y, W;
  const H = o.h, T = 14, B = 30, L = 56;
  function show() {
    const d = dates[at], vals = real.filter(s => s.map.has(d));
    read.innerHTML = `<b>${day(d, { year: "numeric" })}</b>` + vals.map(s => `<span>${s.name} ${s.map.get(d).toFixed(o.dec ?? 2)} ${o.unit}</span>`).join("");
    const g = plot.querySelector(".hover");
    g.innerHTML = `<line class="cross" x1="${X(d)}" x2="${X(d)}" y1="${T}" y2="${H - B}"/>` + vals.map(s => `<circle class="at" r="5" cx="${X(d)}" cy="${Y(s.map.get(d))}"/>`).join("");
  }
  function draw() {
    W = plot.clientWidth;
    if (!W) return;
    const R = W < 560 ? 14 : 74, t0 = t(dates[0]), t1 = t(dates[dates.length - 1]);
    X = d => +(L + (t(d) - t0) / (t1 - t0 || 1) * (W - L - R)).toFixed(1);
    Y = v => +(T + (hi - v) / (hi - lo) * (H - T - B)).toFixed(1);
    let g = "";
    for (let v = lo; v <= hi + step / 9; v += step) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 10}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(dec)}</text>`;
    const n = W < 560 ? 3 : 5;
    for (let i = 0; i <= n; i++) { const d = new Date(t0 + Math.round((t1 - t0) / 864e5 * i / n) * 864e5).toISOString().slice(0, 10); g += `<text x="${X(d)}" y="${H - 6}" text-anchor="${i ? i === n ? "end" : "middle" : "start"}">${day(d)}</text>`; }
    // Days with no reading stay empty: joining the ends would invent a level.
    const runs = p => p.reduce((r, q, i) => { if (!i || t(q.date) - t(p[i - 1].date) > 3 * 864e5) r.push([]); r[r.length - 1].push(q); return r; }, []);
    const seg = r => r.map((q, i) => `${i ? "L" : "M"}${X(q.date)} ${Y(q.y)}`).join("");
    const path = p => runs(p).map(r => seg(r) + "h0").join("");
    o.series.forEach(s => {
      if (s.area) g += `<path class="area" d="${runs(s.pts).map(r => `${seg(r)}V${H - B}H${X(r[0].date)}Z`).join("")}"/>`;
    });
    near.forEach(m => { g += `<path class="${m.cls}" d="M${L} ${Y(m.y)}H${W - R}"/>`; });
    o.series.forEach(s => {
      g += `<path class="${s.cls}" d="${path(s.pts)}"/>`;
      if (s.dots) g += s.pts.slice(s.from || 0).map(p => `<circle class="dot" r="4.500" cx="${X(p.date)}" cy="${Y(p.y)}"/>`).join("");
    });
    // Direct labels at the right edge, pushed apart so they never sit on each other.
    if (R > 20) {
      const labs = [...near.map(m => ({ n: m.name, y: Y(m.y) })), ...o.series.filter(s => !s.area).map(s => ({ n: s.name, y: Y(s.pts[s.pts.length - 1].y) }))].sort((a, b) => a.y - b.y);
      labs.forEach((l, i) => { if (i) l.y = Math.max(l.y, labs[i - 1].y + 17); g += `<text class="lab" x="${W - R + 9}" y="${l.y + 4}">${l.n}</text>`; });
    }
    plot.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${g}<g class="hover"></g></svg>`;
    show();
  }
  const move = e => {
    const x = e.clientX - plot.getBoundingClientRect().left;
    let best = 0;
    dates.forEach((d, i) => { if (Math.abs(X(d) - x) < Math.abs(X(dates[best]) - x)) best = i; });
    if (best !== at) { at = best; show(); }
  };
  plot.onpointermove = move; plot.onpointerdown = move;
  plot.onpointerleave = () => { at = home; show(); };
  plot.onkeydown = e => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: dates.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); at = Math.min(dates.length - 1, Math.max(0, to)); show();
  };
  draw();
  let w = plot.clientWidth;
  new ResizeObserver(() => { if (plot.clientWidth !== w) { w = plot.clientWidth; draw(); } }).observe(plot);
}

/* ---------- the rest of the page ---------- */
function basins() {
  const rows = [...(DATA.basins || [])].sort((a, b) => b.on_watch - a.on_watch), on = rows.filter(r => r.on_watch);
  const own = Object.values(DATA.basin_forecast?.per_horizon || {}), ahead = own.filter(h => h.beats_baseline).length;
  $("basintech").textContent = "Status is PAGASA's own classification, collected daily and shown as published." +
    (own.length ? ` APAW also scores a 1 to ${own.length} day flood-watch forecast of its own. It beats "same as today" at ${ahead} of ${own.length} ranges so far, so it isn't shown here.` : "");
  $("basinlist").innerHTML = rows.length ? `<p class="big">${on.length
      ? `${plural(on.length, "basin")} of ${rows.length} ${on.length === 1 ? "is" : "are"} on flood watch right now.`
      : `None of the ${rows.length} basins are on flood watch right now.`}</p>
    <ul class="blist">${rows.map(r => `<li${r.on_watch ? ' class="hot"' : ""}>${r.basin.replace(" Sub-basin", "")}<span>${r.on_watch ? I.warn + "Flood watch" : I.ok + "Quiet"}</span></li>`).join("")}</ul>`
    : "<p>No basin status collected yet. It appears after the next bulletin is read.</p>";
}

function learning() {
  const rows = (DATA.learning_curve || []).filter(r => num(r.roll_abs_err_model) !== null && num(r.roll_abs_err_persistence) !== null);
  if (rows.length < 2) { $("learnchart").innerHTML = "<p>Fills in once enough forecasts have been checked against what actually happened.</p>"; return; }
  const end = rows[rows.length - 1];
  $("learnnow").textContent = `On the latest count APAW is off by ${f2(end.roll_abs_err_model)} m and the guess by ${f2(end.roll_abs_err_persistence)} m.`;
  const pts = k => rows.map(r => ({ date: r.target_date, y: r[k] }));
  lineChart($("learnchart"), { label: "Running average error in metres", unit: "m", h: 330, zero: true,
    series: [{ name: "APAW", cls: "l-obs", pts: pts("roll_abs_err_model") }, { name: "Guess", cls: "l-base", pts: pts("roll_abs_err_persistence") }] });
}

function skill() {
  const m = DATA.metrics || {}, hs = Object.keys(m).sort((a, b) => a - b);
  if (!hs.length) { $("skilllist").innerHTML = "<p>Nothing scored yet. The first results land the day after the first forecast.</p>"; return; }
  const rel = h => (m[h].mae_best_baseline - m[h].mae_model) / m[h].mae_best_baseline;
  // Wins and losses share one scale, so a loss is never drawn smaller than it is.
  const lose = Math.max(0, ...hs.map(h => -rel(h))), top = Math.max(.1, lose + Math.max(0, ...hs.map(rel))), wins = hs.filter(h => rel(h) > 0).length;
  const src = DATA.metrics_by_rain_source, a = src?.forecast, b = src?.era5_proxy;
  $("skilllist").innerHTML = `<p class="big">Closer than the simple guess at ${wins} of ${hs.length} ranges.</p>
    <ol class="skill" style="--z:${(lose / top).toFixed(3)}">${hs.map(h => {
      const r = rel(h), thin = m[h].enough_data === false, c = (r < 0 ? "lost" : "") + (thin ? " thin" : ""), p = Math.abs(r * 100);
      return `<li><b>${plural(+h, "day")}</b><span class="t" style="--l:${(Math.abs(r) / top).toFixed(3)}"><i class="${c}"></i><em class="${r < 0 ? "lost" : ""}">${p < 1 ? p.toFixed(1) : Math.round(p)}% ${r < 0 ? "worse" : "better"}</em></span>
        <span class="v"><span class="plain">off by ${m[h].mae_model.toFixed(2)} m on average, ${m[h].n.toLocaleString("en")} checked</span><span class="tech">${m[h].mae_model.toFixed(3)} vs ${m[h].mae_best_baseline.toFixed(3)} m, n=${m[h].n.toLocaleString("en")}</span>${thin ? ", too few to rank yet" : ""}</span></li>`;
    }).join("")}</ol>
    ${a && b ? `<p class="note tech">Forward rain comes from the real archived forecast where Open-Meteo's archive reaches (2025 onward): MAE ${a.mae_model.toFixed(3)} m (n=${a.n}). Older rows fall back to observed rain nobody could have known at the time: MAE ${b.mae_model.toFixed(3)} m (n=${b.n}). Those groups are different eras as well as different rain sources, so the gap is not a clean measure of what the shortcut is worth.</p>` : ""}`;
}

function choose(name) {
  pick = name;
  document.querySelectorAll(".shaft").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.dam === name)));
  dam();
}

/* ---------- theme and reading level ---------- */
const save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
function theme(t) { root.dataset.theme = t; $("theme").setAttribute("aria-label", `Switch to ${t === "dark" ? "light" : "dark"} theme`); }
function mode(m) { root.dataset.mode = m; $("mode").setAttribute("aria-pressed", String(m === "tech")); }
theme(root.dataset.theme); mode(root.dataset.mode);
$("theme").onclick = () => { const t = root.dataset.theme === "dark" ? "light" : "dark"; theme(t); save("apaw-theme", t); };
$("mode").onclick = () => { const m = root.dataset.mode === "tech" ? "plain" : "tech"; mode(m); save("apaw-mode", m); };

fetch("data/forecasts.json", { cache: "no-store" })
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(j => {
    // Names are scraped from PAGASA and go into innerHTML all over this page.
    // Escape them once here so outside HTML can never run.
    const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    (j.dams || []).forEach(d => { d.dam = esc(d.dam); });
    (j.basins || []).forEach(b => { b.basin = esc(b.basin); });
    DATA = j;
    $("stamp").textContent = j.latest_observation ? `Last reading ${day(j.latest_observation, { year: "numeric" })}.` : "";
    if (j.data_age_days >= 2) $("stale").innerHTML = `<p class="stale">The newest reading APAW has is <b>${plural(j.data_age_days, "day")} old</b>. PAGASA's bulletin may be down or its page may have changed, so these forecasts are running on old input. Check <a href="https://www.pagasa.dost.gov.ph/flood">PAGASA</a> directly.</p>`;
    $("main").hidden = false;
    shafts();
    choose((j.dams.find(x => x.risk === "Spill Watch") || j.dams[0]).dam);
    basins(); learning(); skill();
  })
  .catch(err => {
    console.error(err);
    $("shafts").setAttribute("aria-busy", "false");
    $("shafts").innerHTML = `<p class="wait err">The dam readings didn't load. Check your connection and reload the page, or read the levels straight from <a href="https://www.pagasa.dost.gov.ph/flood">PAGASA</a>.</p>`;
  });
