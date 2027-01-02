/* Host tools: blind timer + payout calculator. Client-side only.
   State persists in localStorage so a refresh mid-game resumes the clock. */
(function () {
'use strict';
var STORE_KEY = 'aihc_host_tools_v1';

function tatePreset() {
  return [
    { sb: 0.05, bb: 0.10, minutes: 45 },
    { sb: 0.05, bb: 0.10, minutes: 45 },
    { sb: 0.10, bb: 0.20, minutes: 45 },
    { sb: 0.10, bb: 0.20, minutes: 45 }
  ];
}
function defaultState() {
  return {
    levels: tatePreset(),
    timer: { levelIdx: 0, running: false, endsAt: null, remainingMs: null, finished: false },
    payout: { players: 8, buyin: 5, rebuys: 0, rebuyAmount: 5, percents: [50, 30, 20] },
    tab: 'timer'
  };
}
var state = defaultState();
try {
  var saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (saved && Array.isArray(saved.levels) && saved.levels.length) {
    state = Object.assign(defaultState(), saved);
    state.timer = Object.assign(defaultState().timer, saved.timer || {});
    state.payout = Object.assign(defaultState().payout, saved.payout || {});
  }
} catch (e) { /* fresh state */ }

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function fmtBlind(v) {
  var n = Number(v) || 0;
  if (n > 0 && n < 1) return Math.round(n * 100) + '¢';
  return '$' + (Math.round(n * 100) / 100).toString().replace(/\.0+$/, '').replace(/(\.\d)0$/, '$1');
}
function fmtMoney(v) {
  var n = Number(v) || 0;
  return (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2);
}
function fmtClock(ms) {
  var s = Math.max(0, Math.ceil(ms / 1000));
  var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  var mm = (h > 0 && m < 10 ? '0' : '') + m;
  var ss = (sec < 10 ? '0' : '') + sec;
  return (h > 0 ? h + ':' : '') + mm + ':' + ss;
}
function levelMs(lv) { return Math.max(1, Number(lv.minutes) || 1) * 60000; }

/* Exact-to-the-cent payouts via largest remainder, so places sum to the pool. */
function computePayouts(poolCents, percents) {
  var totalPct = percents.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
  if (poolCents <= 0 || totalPct <= 0) return percents.map(function () { return 0; });
  var raw = percents.map(function (p) { return poolCents * (Number(p) || 0) / totalPct; });
  var floors = raw.map(function (r) { return Math.floor(r); });
  var left = poolCents - floors.reduce(function (a, b) { return a + b; }, 0);
  var order = raw.map(function (r, i) { return { i: i, frac: r - floors[i] }; })
    .sort(function (a, b) { return b.frac - a.frac || a.i - b.i; });
  for (var k = 0; k < left && k < order.length; k++) floors[order[k].i] += 1;
  return floors;
}

var tickHandle = null;
var audioCtx = null;
function beep(times) {
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
  } catch (e) {}
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    for (var i = 0; i < times; i++) {
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, audioCtx.currentTime + i * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.35, audioCtx.currentTime + i * 0.35 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + i * 0.35 + 0.3);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + i * 0.35);
      osc.stop(audioCtx.currentTime + i * 0.35 + 0.32);
    }
  } catch (e) {}
}
function flashAlert(text) {
  var el = document.getElementById('host-tools-alert');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden');
  var n = 0;
  var iv = setInterval(function () {
    el.style.opacity = (n % 2 === 0) ? '0.25' : '1';
    if (++n > 7) { clearInterval(iv); el.style.opacity = '1'; }
  }, 220);
  setTimeout(function () { el.classList.add('hidden'); }, 6000);
}

function remainingMs() {
  var t = state.timer;
  if (t.finished) return 0;
  if (t.running && t.endsAt) return Math.max(0, t.endsAt - Date.now());
  if (t.remainingMs != null) return t.remainingMs;
  var lv = state.levels[t.levelIdx] || state.levels[0];
  return levelMs(lv);
}
/* Advance through any levels that fully elapsed (e.g. phone was asleep). */
function catchUp(alert) {
  var t = state.timer;
  var advanced = false;
  while (t.running && t.endsAt && Date.now() >= t.endsAt) {
    if (t.levelIdx >= state.levels.length - 1) {
      t.running = false; t.finished = true; t.endsAt = null; t.remainingMs = 0;
      if (alert) { beep(5); flashAlert('Final level complete'); }
      advanced = true;
      break;
    }
    var overshoot = Date.now() - t.endsAt;
    t.levelIdx += 1;
    t.endsAt = Date.now() + levelMs(state.levels[t.levelIdx]) - overshoot;
    advanced = true;
    if (alert) {
      var lv = state.levels[t.levelIdx];
      beep(3);
      flashAlert('Blinds up: ' + fmtBlind(lv.sb) + ' / ' + fmtBlind(lv.bb));
    }
  }
  if (advanced) save();
  return advanced;
}
function ensureTicking() {
  if (tickHandle) return;
  tickHandle = setInterval(function () {
    var wasRunning = state.timer.running;
    catchUp(true);
    if (document.getElementById('host-tools-modal')) renderTimerFace();
    if (!state.timer.running && !wasRunning) { /* keep ticking cheaply for resume */ }
  }, 250);
}

function renderTimerFace() {
  var t = state.timer;
  var lv = state.levels[Math.min(t.levelIdx, state.levels.length - 1)];
  var clock = document.getElementById('ht-clock');
  if (!clock) return;
  var rem = remainingMs();
  clock.textContent = t.finished ? '0:00' : fmtClock(rem);
  var blinds = document.getElementById('ht-blinds');
  if (blinds) blinds.textContent = fmtBlind(lv.sb) + ' / ' + fmtBlind(lv.bb);
  var lvl = document.getElementById('ht-level-label');
  if (lvl) lvl.textContent = t.finished ? 'Finished' :
    'Level ' + (t.levelIdx + 1) + ' of ' + state.levels.length;
  var next = document.getElementById('ht-next');
  if (next) {
    var nx = state.levels[t.levelIdx + 1];
    next.textContent = t.finished ? 'That was the last level.' :
      nx ? 'Next: ' + fmtBlind(nx.sb) + ' / ' + fmtBlind(nx.bb) + ' in ' + fmtClock(rem)
         : 'Last level — no more blind increases.';
  }
  var bar = document.getElementById('ht-progress');
  if (bar) {
    var total = levelMs(lv);
    bar.style.width = Math.min(100, Math.max(0, (1 - rem / total) * 100)) + '%';
  }
  var btn = document.getElementById('ht-startpause');
  if (btn) btn.textContent = t.finished ? 'Restart' : t.running ? 'Pause' :
    (t.remainingMs != null && t.remainingMs < levelMs(lv) ? 'Resume' : 'Start');
  document.querySelectorAll('[data-ht-level-row]').forEach(function (row, i) {
    row.classList.toggle('border-emerald-600', i === t.levelIdx && !t.finished);
  });
}

function levelRowsHtml() {
  return state.levels.map(function (lv, i) {
    var inp = 'bg-black text-gray-200 text-sm rounded-lg px-2 py-2 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500 w-full text-center';
    return '<div data-ht-level-row class="flex items-center gap-2 border border-neutral-800 rounded-xl px-2 py-2">' +
      '<span class="text-xs font-semibold text-gray-400 w-6 text-center">' + (i + 1) + '</span>' +
      '<label class="flex-1"><span class="sr-only">Small blind level ' + (i + 1) + '</span>' +
      '<input type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(lv.sb) + '" class="' + inp + '" onchange="HostTools.setLevel(' + i + ',\'sb\',this.value)"></label>' +
      '<span class="text-gray-600">/</span>' +
      '<label class="flex-1"><span class="sr-only">Big blind level ' + (i + 1) + '</span>' +
      '<input type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(lv.bb) + '" class="' + inp + '" onchange="HostTools.setLevel(' + i + ',\'bb\',this.value)"></label>' +
      '<label class="w-20"><span class="sr-only">Minutes level ' + (i + 1) + '</span>' +
      '<input type="number" inputmode="numeric" min="1" step="1" value="' + esc(lv.minutes) + '" class="' + inp + '" onchange="HostTools.setLevel(' + i + ',\'minutes\',this.value)"></label>' +
      '<span class="text-[10px] text-gray-500">min</span>' +
      '<button type="button" aria-label="Remove level ' + (i + 1) + '" onclick="HostTools.removeLevel(' + i + ')" class="text-gray-500 hover:text-red-400 px-1 text-sm">✕</button>' +
      '</div>';
  }).join('');
}

function payoutHtml() {
  var p = state.payout;
  var pool = (Number(p.players) || 0) * (Number(p.buyin) || 0) +
             (Number(p.rebuys) || 0) * (Number(p.rebuyAmount) || 0);
  var poolCents = Math.round(pool * 100);
  var totalPct = p.percents.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
  var inp = 'bg-black text-gray-200 text-sm rounded-lg px-3 py-2.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500 w-full';
  var field = function (label, key, step) {
    return '<label class="block"><span class="text-xs text-gray-400">' + label + '</span>' +
      '<input type="number" inputmode="decimal" min="0" step="' + step + '" value="' + esc(p[key]) +
      '" class="' + inp + ' mt-1" oninput="HostTools.setPayout(\'' + key + '\',this.value)"></label>';
  };
  var rows = p.percents.map(function (pct, i) {
    return '<div class="flex items-center gap-2">' +
      '<span class="text-xs font-semibold text-gray-400 w-14">' + (i + 1) + (i === 0 ? 'st' : i === 1 ? 'nd' : i === 2 ? 'rd' : 'th') + ' place</span>' +
      '<input type="number" inputmode="decimal" min="0" max="100" step="0.5" value="' + esc(pct) +
      '" aria-label="Percent for place ' + (i + 1) + '" class="' + inp + '" oninput="HostTools.setPercent(' + i + ',this.value)">' +
      '<span class="text-gray-500 text-sm">%</span>' +
      '<button type="button" aria-label="Remove place ' + (i + 1) + '" onclick="HostTools.removePlace(' + i + ')" class="text-gray-500 hover:text-red-400 px-1 text-sm">✕</button>' +
      '</div>';
  }).join('');
  var results;
  if (Math.abs(totalPct - 100) > 0.001) {
    results = '<div class="bg-amber-950/40 border border-amber-800 rounded-xl p-3 space-y-2">' +
      '<p class="text-xs text-amber-300">Percentages add to ' + (Math.round(totalPct * 10) / 10) +
      '% — they need to total 100% before payouts are exact.</p>' +
      '<button type="button" onclick="HostTools.scalePercents()" class="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Scale to 100%</button></div>';
  } else if (poolCents <= 0) {
    results = '<p class="text-xs text-gray-500">Enter players and a buy-in to see payouts.</p>';
  } else {
    var cents = computePayouts(poolCents, p.percents);
    results = '<div class="space-y-1.5">' + cents.map(function (c, i) {
      var amt = c / 100;
      var profit = amt - (Number(p.buyin) || 0);
      return '<div class="flex items-center justify-between bg-black rounded-lg px-3 py-2.5">' +
        '<span class="text-sm text-gray-300">' + (i + 1) + (i === 0 ? 'st' : i === 1 ? 'nd' : i === 2 ? 'rd' : 'th') +
        ' <span class="text-gray-600 text-xs">(' + esc(p.percents[i]) + '%)</span></span>' +
        '<span class="text-right"><span class="font-bold text-emerald-400">' + fmtMoney(amt) + '</span>' +
        '<span class="block text-[10px] text-gray-500">' + (profit >= 0 ? '+' : '') + fmtMoney(profit) + ' vs buy-in</span></span></div>';
    }).join('') +
    '<p class="text-[11px] text-gray-500 text-right">Payouts sum to ' +
    fmtMoney(cents.reduce(function (a, b) { return a + b; }, 0) / 100) + ' — the full pool, to the cent.</p></div>';
  }
  var presets = [[100], [70, 30], [50, 30, 20], [40, 30, 20, 10]];
  return '<div class="grid grid-cols-2 gap-3">' +
    field('Players', 'players', '1') + field('Buy-in ($)', 'buyin', '0.01') +
    field('Rebuys (count)', 'rebuys', '1') + field('Rebuy amount ($)', 'rebuyAmount', '0.01') +
    '</div>' +
    '<div class="bg-[#1a1a1a] border border-neutral-800 rounded-xl p-3 flex items-center justify-between">' +
    '<span class="text-xs text-gray-400">Prize pool</span>' +
    '<span class="text-xl font-bold text-emerald-400">' + fmtMoney(pool) + '</span></div>' +
    '<div class="flex flex-wrap gap-1.5">' + presets.map(function (pr) {
      return '<button type="button" onclick="HostTools.setPercents(\'' + pr.join(',') + '\')" class="bg-neutral-800 hover:bg-neutral-700 text-gray-200 text-xs font-semibold px-2.5 py-1.5 rounded-full transition">' +
        pr.join('/') + '</button>';
    }).join('') + '</div>' +
    '<div class="space-y-2">' + rows + '</div>' +
    '<button type="button" onclick="HostTools.addPlace()" class="text-xs text-emerald-400 hover:text-emerald-300 font-semibold">+ Add a paid place</button>' +
    results;
}

function render() {
  var body = document.getElementById('host-tools-body');
  if (!body) return;
  var tabBtn = function (id, label) {
    var on = state.tab === id;
    return '<button type="button" onclick="HostTools.setTab(\'' + id + '\')" class="flex-1 text-xs font-semibold py-2 rounded-lg transition ' +
      (on ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-gray-200') + '">' + label + '</button>';
  };
  var head = '<div class="flex gap-1 bg-black rounded-xl p-1 border border-neutral-800">' +
    tabBtn('timer', 'Blind timer') + tabBtn('payout', 'Payouts') + '</div>' +
    '<div id="host-tools-alert" class="hidden bg-emerald-600 text-white text-center text-sm font-bold rounded-xl px-3 py-2.5"></div>';
  if (state.tab === 'payout') {
    body.innerHTML = head + payoutHtml();
    return;
  }
  body.innerHTML = head +
    '<div class="text-center space-y-1 pt-1">' +
    '<p id="ht-level-label" class="text-xs font-semibold text-gray-400 uppercase tracking-wider"></p>' +
    '<p id="ht-blinds" class="text-4xl font-bold text-emerald-400"></p>' +
    '<p id="ht-clock" class="text-6xl font-bold font-mono tabular-nums text-gray-100">--:--</p>' +
    '<p id="ht-next" class="text-xs text-gray-500"></p>' +
    '<div class="w-full bg-black rounded-full h-2 overflow-hidden"><div id="ht-progress" class="bar bg-emerald-500" style="width:0%"></div></div>' +
    '</div>' +
    '<div class="flex gap-2">' +
    '<button type="button" onclick="HostTools.prevLevel()" class="px-3 py-2.5 text-xs font-semibold text-gray-400 hover:text-gray-200 border border-neutral-800 rounded-lg transition">← Level</button>' +
    '<button type="button" id="ht-startpause" onclick="HostTools.toggleTimer()" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold py-2.5 rounded-lg transition">Start</button>' +
    '<button type="button" onclick="HostTools.nextLevel()" class="px-3 py-2.5 text-xs font-semibold text-gray-400 hover:text-gray-200 border border-neutral-800 rounded-lg transition">Level →</button>' +
    '</div>' +
    '<button type="button" onclick="HostTools.resetTimer()" class="w-full text-xs text-gray-500 hover:text-gray-300 py-1">Reset clock to level 1</button>' +
    '<div class="space-y-2">' +
    '<div class="flex items-center justify-between"><h3 class="text-sm font-semibold text-gray-300">Levels</h3>' +
    '<span class="text-[10px] text-gray-500">small / big blind · minutes</span></div>' +
    levelRowsHtml() +
    '<div class="flex gap-3">' +
    '<button type="button" onclick="HostTools.addLevel()" class="text-xs text-emerald-400 hover:text-emerald-300 font-semibold">+ Add level</button>' +
    '<button type="button" onclick="HostTools.loadPreset()" class="text-xs text-gray-500 hover:text-gray-300 font-semibold">Restore 5¢/10¢ → 10¢/20¢ preset</button>' +
    '</div>' +
    '<p class="text-[11px] text-gray-600">Editing a level applies the next time that level starts; the running clock is not disturbed. Level-ups beep, flash, and vibrate.</p>' +
    '</div>';
  renderTimerFace();
}

var HostTools = {
  open: function (tab) {
    if (tab) state.tab = tab;
    catchUp(false);
    var old = document.getElementById('host-tools-modal');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'host-tools-modal';
    wrap.className = 'fixed inset-0 z-[75] p-4 flex items-center justify-center';
    wrap.innerHTML =
      '<div class="absolute inset-0 bg-black/80" onclick="HostTools.close()"></div>' +
      '<div class="relative bg-[#1a1a1a] border border-neutral-800 rounded-2xl p-5 w-full max-w-sm space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto overscroll-contain">' +
      '<div class="flex items-center justify-between">' +
      '<h2 class="font-semibold text-gray-100">Host tools</h2>' +
      '<button type="button" onclick="HostTools.close()" aria-label="Close host tools" class="text-gray-500 hover:text-gray-300 p-1 text-lg leading-none">✕</button>' +
      '</div><div id="host-tools-body" class="space-y-4"></div></div>';
    document.body.appendChild(wrap);
    render();
    ensureTicking();
    save();
  },
  close: function () {
    var m = document.getElementById('host-tools-modal');
    if (m) m.remove();
  },
  setTab: function (tab) { state.tab = tab; save(); render(); },
  toggleTimer: function () {
    var t = state.timer;
    catchUp(false);
    if (t.finished) { HostTools.resetTimer(); t = state.timer; }
    if (t.running) {
      t.remainingMs = Math.max(0, t.endsAt - Date.now());
      t.running = false; t.endsAt = null;
    } else {
      var rem = t.remainingMs != null ? t.remainingMs : levelMs(state.levels[t.levelIdx]);
      t.endsAt = Date.now() + rem;
      t.remainingMs = null;
      t.running = true; t.finished = false;
      beep(1); /* unlock audio on the user gesture so level-ups can sound later */
    }
    save(); renderTimerFace(); ensureTicking();
  },
  resetTimer: function () {
    state.timer = { levelIdx: 0, running: false, endsAt: null, remainingMs: null, finished: false };
    save(); render();
  },
  goLevel: function (idx) {
    var t = state.timer;
    t.levelIdx = Math.min(Math.max(0, idx), state.levels.length - 1);
    t.finished = false;
    if (t.running) { t.endsAt = Date.now() + levelMs(state.levels[t.levelIdx]); t.remainingMs = null; }
    else t.remainingMs = null;
    save(); renderTimerFace();
  },
  prevLevel: function () { HostTools.goLevel(state.timer.levelIdx - 1); },
  nextLevel: function () { HostTools.goLevel(state.timer.levelIdx + 1); },
  setLevel: function (i, key, value) {
    var n = parseFloat(value);
    if (isNaN(n) || n < 0) return;
    if (key === 'minutes') n = Math.max(1, Math.round(n));
    state.levels[i][key] = n;
    save(); renderTimerFace();
  },
  addLevel: function () {
    var last = state.levels[state.levels.length - 1] || { sb: 0.05, bb: 0.10, minutes: 45 };
    state.levels.push({ sb: last.sb, bb: last.bb, minutes: last.minutes });
    save(); render();
  },
  removeLevel: function (i) {
    if (state.levels.length <= 1) return;
    state.levels.splice(i, 1);
    if (state.timer.levelIdx >= state.levels.length) state.timer.levelIdx = state.levels.length - 1;
    save(); render();
  },
  loadPreset: function () {
    state.levels = tatePreset();
    state.timer = { levelIdx: 0, running: false, endsAt: null, remainingMs: null, finished: false };
    save(); render();
  },
  setPayout: function (key, value) {
    var n = parseFloat(value);
    state.payout[key] = isNaN(n) ? 0 : n;
    save();
    var body = document.getElementById('host-tools-body');
    if (body && state.tab === 'payout') {
      var active = document.activeElement;
      var val = active ? active.value : null;
      render();
      /* restore focus to the field being typed in */
      var inputs = body.querySelectorAll('input');
      inputs.forEach(function (inp) {
        if (inp.getAttribute('oninput') && inp.getAttribute('oninput').indexOf("'" + key + "'") > -1) {
          inp.focus(); inp.value = val;
          try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
        }
      });
    }
  },
  setPercent: function (i, value) {
    var n = parseFloat(value);
    state.payout.percents[i] = isNaN(n) ? 0 : n;
    save();
    var active = document.activeElement;
    var val = active ? active.value : null;
    render();
    var body = document.getElementById('host-tools-body');
    if (body) body.querySelectorAll('input').forEach(function (inp) {
      if (inp.getAttribute('aria-label') === 'Percent for place ' + (i + 1)) {
        inp.focus(); inp.value = val;
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
      }
    });
  },
  setPercents: function (csv) {
    state.payout.percents = csv.split(',').map(function (x) { return parseFloat(x) || 0; });
    save(); render();
  },
  addPlace: function () { state.payout.percents.push(0); save(); render(); },
  removePlace: function (i) {
    if (state.payout.percents.length <= 1) return;
    state.payout.percents.splice(i, 1);
    save(); render();
  },
  scalePercents: function () {
    var p = state.payout.percents;
    var total = p.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
    if (total <= 0) return;
    var scaled = p.map(function (x) { return Math.round((Number(x) || 0) / total * 1000) / 10; });
    var diff = Math.round((100 - scaled.reduce(function (a, b) { return a + b; }, 0)) * 10) / 10;
    scaled[0] = Math.round((scaled[0] + diff) * 10) / 10;
    state.payout.percents = scaled;
    save(); render();
  },
  /* exposed for tests */
  _computePayouts: computePayouts,
  _fmtBlind: fmtBlind,
  _fmtClock: fmtClock
};

if (typeof window !== 'undefined') {
  window.HostTools = HostTools;
  window.openHostTools = function (tab) { HostTools.open(tab); };
  if (state.timer.running) { catchUp(false); ensureTicking(); }
}
if (typeof module !== 'undefined' && module.exports) module.exports = HostTools;
})();
