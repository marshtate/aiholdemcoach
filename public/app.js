const supabaseUrl = 'https://gqzyvfjcfgmocknrnxob.supabase.co';
const supabaseKey = 'sb_publishable_sdYei5FXQLjoe8PKL062Mw_oACuTYYj';
const sb = supabase.createClient(supabaseUrl, supabaseKey);
const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const livePill = document.getElementById('live-pill');
const liveDot = document.getElementById('live-dot');
const liveLabel = document.getElementById('live-label');
const DISCORD_MIN_VISIBLE_MEMBERS = 50;
const sessionDot = document.getElementById('session-dot');
const appHeader = document.getElementById('app-header');
const modeToggle = document.getElementById('mode-toggle-header');
let currentMode = localStorage.getItem('aihc_last_mode') || 'coach';
let cachedHistory = null;
let recapActive = false;
let reviewActive = false;
let reviewHistory = [];
let drillActive = false;
let drillHistory = [];
let oppActive = false;
let oppHistory = [];
let learnActive = false;
let learnHistory = [];
let ladderActive = false;
let ladderHistory = [];
let ladderLevel = 1;
let deepActive = localStorage.getItem('aihc_deep_analysis') === '1';
let activeTab = null;
let recapSessionId = null;
let __usage = null;
let __dismissedGoPro = localStorage.getItem('aihc_gopro_dismissed') === '1';
const settingsBtn = document.getElementById('settings-btn');
let currentTheme = localStorage.getItem('aihc_theme') || 'dark';
let currentUnits = localStorage.getItem('aihc_units') || 'dollars';
let currentDefaultBuyin = localStorage.getItem('aihc_default_buyin') === null ? '5' : localStorage.getItem('aihc_default_buyin');
function seg(el, on) {
if (!el) return;
if (on) el.className = el.className.replace('mode-inactive', 'mode-active');
else el.className = el.className.replace('mode-active', 'mode-inactive');
}
function refreshSettingsUI() {
seg(document.getElementById('theme-dark-btn'), currentTheme === 'dark');
seg(document.getElementById('theme-light-btn'), currentTheme === 'light');
seg(document.getElementById('unit-dollars-btn'), currentUnits === 'dollars');
seg(document.getElementById('unit-bb-btn'), currentUnits === 'bb');
seg(document.getElementById('unit-chips-btn'), currentUnits === 'chips');
const db = document.getElementById('default-buyin');
if (db) db.value = currentDefaultBuyin;
updatePlanLabel();
updateQuotaPill();
}
function setDefaultBuyin(v) {
const val = v === '' || v === null ? '' : String(parseFloat(v));
currentDefaultBuyin = val;
localStorage.setItem('aihc_default_buyin', val);
}
async function exportMyData() {
const data = await authedFetch('/api/export');
if (!data || data.error) { alert((data && data.error) || 'Could not export your data.'); return; }
const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'ai-holdem-coach-export.json';
document.body.appendChild(a);
a.click();
URL.revokeObjectURL(url);
a.remove();
}
async function deleteMyAccount() {
const check = prompt('This permanently deletes every hand, session, and stat. Type DELETE to confirm:');
if (check === null) return;
if ((check || '').trim().toLowerCase() !== 'delete') { alert('Not confirmed - your account was not deleted.'); return; }
const res = await authedFetch('/api/account/delete', { method: 'POST', body: JSON.stringify({ confirm: 'delete' }) });
if (res && res.error) { alert(res.error); return; }
try { await sb.auth.signOut(); } catch (e) {}
showAuth();
closeSettings();
alert('Your account and all data have been deleted. Goodbye!');
}
function toggleImportForm() {
if (__usage && __usage.tier === 'free') { paywallNotice('import'); return; }
const f = document.getElementById('import-form');
const t = document.getElementById('import-toggle');
if (f.classList.contains('hidden')) { f.classList.remove('hidden'); t.textContent = 'Hide form'; }
else { f.classList.add('hidden'); t.textContent = 'Add past session'; }
}
function toggleImportResult() {
const as = document.getElementById('import-as').value;
const cw = document.getElementById('import-cashout-wrap');
const pw = document.getElementById('import-profit-wrap');
if (as === 'profit') { cw.classList.add('hidden'); pw.classList.remove('hidden'); }
else { pw.classList.add('hidden'); cw.classList.remove('hidden'); }
if (typeof updateImportSummary === 'function') updateImportSummary();
}
function onImportUnitsChange() {
const u = document.getElementById('import-units').value;
const cb = document.getElementById('import-bankroll');
const hint = document.getElementById('import-bankroll-hint');
if (u !== 'dollars') { cb.checked = false; cb.disabled = true; hint.classList.remove('hidden'); }
else { cb.disabled = false; hint.classList.add('hidden'); }
if (typeof updateImportSummary === 'function') updateImportSummary();
}
function planLabel(plan) {
const labels = { free: 'Free', pro: 'Pro', premium: 'Premium', trial: '7-day trial', legacy: 'Pro (legacy)', admin: 'Admin' };
return labels[plan] || plan || 'Free';
}
function updateQuotaPill() {
const el = document.getElementById('quota-pill');
if (el && __usage && __usage.tier === 'free') {
const c = __usage.counts || {};
const l = __usage.limits || {};
const parts = [];
if (l.coach) parts.push('Coach left today: ' + Math.max(0, l.coach - (c.coach || 0)));
if (l.track) parts.push('Hands left: ' + Math.max(0, l.track - (c.track || 0)));
if (l.recap_daily && (c.recap || 0) < l.recap_daily) parts.push('Free recap left: ' + Math.max(0, l.recap_daily - (c.recap || 0)));
el.textContent = parts.join(' · ');
el.classList.remove('hidden');
} else if (el) el.classList.add('hidden');
}
function updatePlanLabel() {
const val = document.getElementById('settings-plan-value');
const btn = document.getElementById('settings-plan-btn');
const trial = document.getElementById('settings-plan-trial');
if (!val) return;
if (__usage) {
val.textContent = planLabel(__usage.plan);
if (__usage.plan === 'trial') { if (trial) { trial.classList.remove('hidden'); trial.textContent = (__usage.trial && __usage.trial.days_left !== undefined) ? (__usage.trial.days_left + (__usage.trial.days_left === 1 ? ' day' : ' days') + ' left in your trial') : '7-day trial'; } }
else if (trial) trial.classList.add('hidden');
if (btn) {
if (__usage.tier === 'free') { btn.textContent = 'See plans'; btn.onclick = showPlanModal; }
else if (__usage.tier === 'admin') { btn.textContent = '—'; btn.onclick = null; const ap = document.getElementById('admin-panel'); if (ap) ap.classList.remove('hidden'); }
else { btn.textContent = 'Manage'; btn.onclick = managePlan; }
}
} else {
val.textContent = 'Free';
if (trial) trial.classList.add('hidden');
if (btn) { btn.textContent = 'See plans'; btn.onclick = showPlanModal; }
}
}
async function refreshUsage() {
try {
const r = await authedFetch('/api/usage');
if (r && !r.error) __usage = r;
} catch {}
if (__usage && __usage.tier === 'free' && __usage.trial && __usage.trial.ended && !localStorage.getItem('aihc_trial_end_seen')) {
localStorage.setItem('aihc_trial_end_seen', '1');
setTimeout(appendTrialEndCard, 400);
}
updatePlanLabel();
updateQuotaPill();
updateDeepToggle();
const hv = document.getElementById('home-view');
if (hv && !hv.classList.contains('hidden')) loadHome();
}
function showPlanModal() {
const m = document.getElementById('plan-modal');
if (!m) return;
m.classList.remove('hidden');
m.classList.add('flex', 'items-center', 'justify-center');
}
function hidePlanModal() {
const m = document.getElementById('plan-modal');
if (!m) return;
m.classList.add('hidden');
m.classList.remove('flex', 'items-center', 'justify-center');
}
function showSupportModal() {
const m = document.getElementById('support-modal');
if (!m) return;
m.classList.remove('hidden');
m.classList.add('flex', 'items-center', 'justify-center');
}
function hideSupportModal() {
const m = document.getElementById('support-modal');
if (!m) return;
m.classList.add('hidden');
m.classList.remove('flex', 'items-center', 'justify-center');
}
async function submitSupportTicket() {
const topic = document.getElementById('support-topic').value;
const msg = document.getElementById('support-msg').value.trim();
const status = document.getElementById('support-status');
if (!msg) { status.textContent = 'Write a message first.'; status.className = 'text-xs text-red-400'; return; }
status.textContent = 'Sending...'; status.className = 'text-xs text-gray-400';
const res = await authedFetch('/api/support', { method: 'POST', body: JSON.stringify({ topic: topic, message: msg }) });
if (res && res.ok) {
document.getElementById('support-msg').value = '';
status.textContent = 'Sent! Ticket #' + res.ticket + ' - we usually reply within a day.';
setTimeout(hideSupportModal, 1800);
} else {
status.textContent = (res && res.error) || 'Could not send right now. Try again in a minute.';
status.className = 'text-xs text-red-400';
}
}
function togglePasteForm() { const f = document.getElementById('paste-form'); if (f) f.classList.toggle('hidden'); }
function toggleShotForm() { const f = document.getElementById('shot-form'); if (f) f.classList.toggle('hidden'); }
function onPasteSourceChange() { const s = document.getElementById('paste-source'); const u = document.getElementById('paste-units'); if (s && u && s.value === 'offsuit') u.value = 'chips'; }
let __shotData = null;
function setupShotInput() {
const input = document.getElementById('shot-file');
if (!input || input.dataset.bound) return;
input.dataset.bound = '1';
input.addEventListener('change', async () => {
const file = input.files && input.files[0];
const nameEl = document.getElementById('shot-filename');
const statusEl = document.getElementById('shot-status');
if (!file) return;
if (!file.type.startsWith('image/')) { statusEl.textContent = 'That is not an image file.'; __shotData = null; return; }
if (file.size > 15 * 1024 * 1024) { statusEl.textContent = 'Image is over 15 MB - pick a smaller one.'; __shotData = null; return; }
statusEl.textContent = 'Reading image...';
try {
__shotData = await downscaleImage(file, 1280);
nameEl.textContent = file.name;
statusEl.textContent = '';
} catch (e) { statusEl.textContent = 'Could not read that image.'; __shotData = null; }
});
}
function downscaleImage(file, maxDim) {
return new Promise((resolve, reject) => {
const url = URL.createObjectURL(file);
const img = new Image();
img.onload = () => {
URL.revokeObjectURL(url);
let w = img.width, h = img.height;
const m = Math.max(w, h);
if (m > maxDim) { const s = maxDim / m; w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s)); }
const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
cv.getContext('2d').drawImage(img, 0, 0, w, h);
resolve(cv.toDataURL('image/jpeg', 0.7));
};
img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
img.src = url;
});
}
async function submitShotImport() {
const statusEl = document.getElementById('shot-status');
const btn = document.getElementById('shot-submit');
if (!__shotData) { statusEl.textContent = 'Choose a screenshot first.'; return; }
btn.disabled = true;
statusEl.textContent = 'Reading image...';
try {
const res = await authedFetch('/api/import/screenshot', { method: 'POST', body: JSON.stringify({ image: __shotData, source: document.getElementById('shot-source').value, units: document.getElementById('shot-units').value, label: (document.getElementById('shot-label').value || '').trim() }) });
if (res && res.ok) {
if (res.summary) statusEl.textContent = 'Added the session from your photo (net ' + (res.profit >= 0 ? '+' : '') + res.profit + ').';
else statusEl.textContent = 'Imported ' + res.hands + ' hands' + (res.profit != null ? ' (net ' + (res.profit >= 0 ? '+' : '') + res.profit + ')' : '') + '.';
cachedHistory = null;
loadHistory();
__shotData = null;
document.getElementById('shot-file').value = '';
document.getElementById('shot-filename').textContent = '';
document.getElementById('shot-label').value = '';
} else {
statusEl.textContent = (res && res.error) || 'Could not import right now.';
}
} catch (e) { statusEl.textContent = 'Could not import right now.'; }
finally { btn.disabled = false; }
}
async function submitPasteImport() {
const el = document.getElementById('paste-status');
const btn = document.getElementById('paste-submit');
const text = (document.getElementById('paste-text').value || '').trim();
if (!text) { el.textContent = 'Paste some hands first.'; return; }
btn.disabled = true;
el.textContent = 'Importing...';
try {
const res = await authedFetch('/api/import/hands', { method: 'POST', body: JSON.stringify({ text: text, source: document.getElementById('paste-source').value, units: document.getElementById('paste-units').value, label: (document.getElementById('paste-label').value || '').trim() }) });
if (res && res.ok) {
el.textContent = 'Imported ' + res.hands + ' hands' + (res.profit != null ? ' (net ' + (res.profit >= 0 ? '+' : '') + res.profit + ')' : '') + '.';
cachedHistory = null;
loadHistory();
document.getElementById('paste-text').value = '';
} else {
el.textContent = (res && res.error) || 'Could not import right now.';
}
} catch (e) { el.textContent = 'Could not import right now.'; }
finally { btn.disabled = false; }
}
async function openCheckout(plan) {
if (plan === 'premium' || plan === 'pro') {
const res = await authedFetch('/api/stripe/checkout', { method: 'POST', body: JSON.stringify({ plan: plan }) });
if (res && res.url) { window.location.href = res.url; return; }
alert((res && res.error) || 'Billing is not set up yet. Come back soon.');
hidePlanModal();
}
}
async function managePlan() {
const res = await authedFetch('/api/stripe/portal', { method: 'POST' });
if (res && res.url) { window.location.href = res.url; return; }
alert((res && res.error) || 'No active subscription found for this account.');
}
function dismissGoPro() {
__dismissedGoPro = true;
localStorage.setItem('aihc_gopro_dismissed', '1');
const card = document.getElementById('gopro-card');
if (card) card.remove();
}
function paywallNotice(feature) {
if (!document.getElementById('plan-modal')) return;
showPlanModal();
refreshUsage();
}
let __importArmed = false;
function updateImportSummaryKeepArm() { const armed = __importArmed; updateImportSummary(); __importArmed = armed; }
function importFormValues() {
const date = document.getElementById('import-date').value;
const label = document.getElementById('import-label').value.trim();
const buyins = parseFloat(document.getElementById('import-buyin').value) || 0;
const useProfit = document.getElementById('import-as').value === 'profit';
const cashout = useProfit ? null : parseFloat(document.getElementById('import-cashout').value);
const profit = useProfit ? parseFloat(document.getElementById('import-profit').value) : (isNaN(cashout) ? null : Math.round((cashout - buyins) * 100) / 100);
const units = document.getElementById('import-units').value;
return { date, label, buyins, cashout, profit, useProfit, units };
}
function updateImportSummary() {
__importArmed = false;
const btn = document.getElementById('import-submit');
if (btn) btn.textContent = 'Add session';
const el = document.getElementById('import-summary');
if (!el) return;
const v = importFormValues();
if (!v.date || v.profit === null || isNaN(v.profit)) { el.classList.add('hidden'); el.textContent = ''; return; }
const out = v.useProfit ? v.buyins + v.profit : v.cashout;
el.textContent = v.date + ' \u00b7 ' + (v.label || 'Session') + ' \u00b7 ' + fmtAmt(v.buyins, v.units) + ' in \u00b7 ' + fmtAmt(out, v.units) + ' out \u00b7 ' + fmtSigned(v.profit, v.units);
el.classList.remove('hidden');
}
async function addPastSession() {
const status = document.getElementById('import-status');
const btn = document.getElementById('import-submit');
status.textContent = '';
const date = document.getElementById('import-date').value;
if (!date) { status.textContent = 'Pick a date for the session.'; return; }
const buyins = parseFloat(document.getElementById('import-buyin').value) || 0;
const as = document.getElementById('import-as').value;
let use_profit = as === 'profit';
let cashout = null, profit = null;
if (use_profit) {
profit = parseFloat(document.getElementById('import-profit').value);
if (isNaN(profit)) { status.textContent = 'Enter a profit or loss amount.'; return; }
} else {
cashout = parseFloat(document.getElementById('import-cashout').value);
if (isNaN(cashout) || cashout < 0) { status.textContent = 'Enter a cash-out amount.'; return; }
}
const units = document.getElementById('import-units').value;
const label = document.getElementById('import-label').value.trim();
const apply = document.getElementById('import-bankroll').checked;
updateImportSummaryKeepArm();
if (!__importArmed) {
__importArmed = true;
btn.textContent = 'Confirm add';
status.textContent = 'Check the summary above, then tap Confirm add.';
return;
}
__importArmed = false;
btn.textContent = 'Add session';
btn.disabled = true;
status.textContent = 'Adding...';
try {
const res = await authedFetch('/api/import/session', { method: 'POST', body: JSON.stringify({ date: date, label: label, buyins: buyins, cashout: cashout, profit: use_profit ? profit : null, use_profit: use_profit, units: units, apply_bankroll: apply }) });
if (!res || res.error) {
if (res && res.paywall) { status.textContent = res.error || 'This is a Pro feature.'; showPlanModal(); return; }
status.textContent = (res && res.error) || 'Something went wrong.'; return; }
const wantProfit = use_profit ? profit : Math.round((cashout - buyins) * 100) / 100;
if (Math.abs((res.profit || 0) - wantProfit) > 0.001 || (!use_profit && Math.abs((res.cashout || 0) - cashout) > 0.001)) {
status.textContent = 'Warning: saved amounts differ from what you entered (profit ' + fmtSigned(res.profit || 0, units) + '). Open the session in Stats to fix it.';
} else {
status.textContent = 'Added ' + res.date + ' \u00b7 ' + fmtAmt(res.buyins, units) + ' in \u00b7 ' + fmtSigned(res.profit, units) + '. It now shows in your stats.';
}
updateImportSummary();
document.getElementById('import-date').value = '';
document.getElementById('import-label').value = '';
document.getElementById('import-buyin').value = '';
if (use_profit) document.getElementById('import-profit').value = '';
else document.getElementById('import-cashout').value = '';
} catch (e) { status.textContent = 'Could not reach the server.'; }
finally { btn.disabled = false; }
}
function applyTheme() {
document.documentElement.setAttribute('data-theme', currentTheme);
localStorage.setItem('aihc_theme', currentTheme);
const meta = document.querySelector('meta[name="theme-color"]');
if (meta) meta.setAttribute('content', currentTheme === 'light' ? '#f4f4f5' : '#000000');
}
function setTheme(t) { currentTheme = t; applyTheme(); refreshSettingsUI(); }
const sessionUnit = (s) => (s && s.units) || 'dollars';
const fmtAmt = (v, unit) => { const u = unit || 'dollars'; const n = Number(v) || 0; return u === 'dollars' ? '$' + n.toFixed(2) : n.toFixed(2) + ' ' + u; };
const fmtSigned = (v, unit) => { const u = unit || 'dollars'; const n = Number(v) || 0; return u === 'dollars' ? (n >= 0 ? '+$' : '-$') + Math.abs(n).toFixed(2) : (n >= 0 ? '+' : '') + n.toFixed(2) + ' ' + u; };
const dollarSession = (s) => sessionUnit(s) === 'dollars';
// Past sessions are date-only. New rows are stored at noon UTC; legacy rows
// sit at exactly midnight UTC. Either way the calendar date is the UTC date
// part, so render that directly instead of converting to local time (which
// showed the previous day west of UTC). Live sessions have real timestamps
// and keep normal local rendering.
function sessionDateParts(ts) {
if (!ts) return null;
const m = String(ts).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
if (!m) return null;
const hh = +m[4], mm = +m[5];
if ((hh === 0 && mm === 0) || (hh === 12 && mm === 0)) return { y: +m[1], mo: +m[2], d: +m[3] };
return null;
}
function fmtSessionDate(ts, opts) {
const p = sessionDateParts(ts);
if (p) return new Date(p.y, p.mo - 1, p.d).toLocaleDateString([], opts);
return new Date(ts).toLocaleDateString([], opts);
}
function sessionDateInputValue(ts) {
const p = sessionDateParts(ts);
if (p) return p.y + '-' + String(p.mo).padStart(2, '0') + '-' + String(p.d).padStart(2, '0');
const d = new Date(ts);
return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function openAddPastSession() {
if (__usage && __usage.tier === 'free') { paywallNotice('import'); return; }
openSettings();
const f = document.getElementById('import-form');
const t = document.getElementById('import-toggle');
if (f && f.classList.contains('hidden')) { f.classList.remove('hidden'); if (t) t.textContent = 'Hide form'; }
setTimeout(() => { const el = document.getElementById('import-date'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 80);
}
function unitAmount(v) {
if (v === null || v === undefined) return '';
if (currentUnits === 'bb') return v.toFixed(2) + 'bb';
if (currentUnits === 'chips') return Math.round(v) + ' chips';
return '$' + v.toFixed(2);
}
function setUnits(u) {
currentUnits = u;
localStorage.setItem('aihc_units', u);
refreshSettingsUI();
renderQuickChips();
if (cachedHistory) renderHandList();
}
function openSettings() {
refreshSettingsUI();
const m = document.getElementById('settings-modal');
m.classList.remove('hidden');
m.classList.add('flex', 'items-center', 'justify-center');
}
function closeSettings() {
const m = document.getElementById('settings-modal');
m.classList.add('hidden');
m.classList.remove('flex', 'items-center', 'justify-center');
}
applyTheme();
refreshSettingsUI();
settingsBtn.addEventListener('click', openSettings);

function hideSplash() {
const s = document.getElementById('splash');
if (!s || s.classList.contains('hidden')) return;
s.classList.add('hidden');
setTimeout(() => s.remove(), 400);
}
function showHomeSkeleton() {
const el = document.getElementById('home-view');
if (!el || el.dataset.loaded) return;
el.innerHTML = `<div class="space-y-4 view-in">
<div class="loading-skeleton h-16"></div>
<div class="grid grid-cols-2 gap-3">
<div class="loading-skeleton h-20"></div>
<div class="loading-skeleton h-20"></div>
</div>
<div class="loading-skeleton h-28"></div>
<div class="loading-skeleton h-40"></div>
</div>`;
}
function viewSkeleton(viewId, blocks) {
const el = document.getElementById(viewId);
if (!el) return;
el.innerHTML = `<div class="space-y-4 view-in">${blocks.map(b => `<div class="loading-skeleton ${b}"></div>`).join('')}</div>`;
}
function showApp() {
hideSplash();
document.getElementById('bottom-nav').classList.remove('hidden');
appHeader.classList.remove('hidden');
authScreen.classList.add('hidden');
appScreen.classList.remove('hidden');
livePill.style.display = 'flex';
livePill.classList.remove('hidden');
startLivePoll();
settingsBtn.classList.remove('hidden');
activeTab = tabHome;
setHeaderTitle();
checkSession();
showHomeSkeleton();
loadHome();
showOnboarding();
refreshUsage();
}
function showAuth() {
hideSplash();
stopLivePoll();
document.getElementById('bottom-nav').classList.add('hidden');
appHeader.classList.add('hidden');
authScreen.classList.remove('hidden');
appScreen.classList.add('hidden');
settingsBtn.classList.add('hidden');
modeToggle.classList.add('hidden');
modeToggle.classList.remove('flex');
}
function showError(m) {
const e = document.getElementById('auth-error');
e.textContent = m;
e.classList.remove('hidden');
setTimeout(() => e.classList.add('hidden'), 4000);
}
function showNotice(m) {
const e = document.getElementById('auth-notice');
e.textContent = m;
e.classList.remove('hidden');
setTimeout(() => e.classList.add('hidden'), 6000);
}

async function checkSession() {
const { data: { session } } = await sb.auth.getSession();
if (!session) return;
try {
const res = await fetch('/api/sessions', { headers: { 'Authorization': 'Bearer ' + session.access_token } });
const data = await res.json();
const open = (data.sessions || []).find(s => s.status === 'open');
if (open) { sessionDot.className = 'w-3 h-3 bg-emerald-500 rounded-full pulse-green'; }
else { sessionDot.className = 'w-3 h-3 bg-neutral-700 rounded-full'; }
} catch {}
}

let authMode = 'signup';
const AUTH_PRIMARY = 'w-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold py-3 rounded-lg transition shadow-md shadow-emerald-900/40';
const AUTH_SECONDARY = 'w-full bg-[#1a1a1a] hover:bg-neutral-800 border border-neutral-800 text-white text-sm font-semibold py-3 rounded-lg transition';
function setAuthMode(mode) {
authMode = mode;
const signup = mode === 'signup';
const tabSignup = document.getElementById('auth-mode-signup');
const tabSignin = document.getElementById('auth-mode-signin');
tabSignup.className = 'mode-btn flex-1 text-xs font-semibold py-2 rounded-lg ' + (signup ? 'mode-active' : 'mode-inactive');
tabSignin.className = 'mode-btn flex-1 text-xs font-semibold py-2 rounded-lg ' + (signup ? 'mode-inactive' : 'mode-active');
tabSignup.setAttribute('aria-selected', signup ? 'true' : 'false');
tabSignin.setAttribute('aria-selected', signup ? 'false' : 'true');
document.getElementById('signup-btn').className = signup ? AUTH_PRIMARY : AUTH_SECONDARY;
document.getElementById('signin-btn').className = signup ? AUTH_SECONDARY : AUTH_PRIMARY;
document.getElementById('password-hint').classList.toggle('hidden', !signup);
document.getElementById('forgot-btn').classList.toggle('hidden', signup);
document.getElementById('agree-row').classList.toggle('hidden', !signup);
document.getElementById('password').setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
}
document.getElementById('auth-mode-signup').addEventListener('click', () => setAuthMode('signup'));
document.getElementById('auth-mode-signin').addEventListener('click', () => setAuthMode('signin'));
document.getElementById('password-toggle').addEventListener('click', () => {
const pw = document.getElementById('password');
const show = pw.type === 'password';
pw.type = show ? 'text' : 'password';
document.getElementById('password-toggle').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});
async function doSignUp() {
const email = document.getElementById('email').value, password = document.getElementById('password').value;
if (!email || !password) { showError('Enter email and password.'); return; }
const agree = document.getElementById('agree-terms');
if (!agree || !agree.checked) { showError('Please tick the box to confirm you\'re 18+ and agree to the Terms & Privacy Policy.'); return; }
const { data, error } = await sb.auth.signUp({ email, password });
if (error) { showError(error.message); return; }
if (data.session) showApp();
else {
document.getElementById('resend-btn').classList.remove('hidden');
showNotice('Account created — check your email to confirm. Didn\'t get it? Resend below.');
}
}
document.getElementById('signup-btn').addEventListener('click', doSignUp);
document.getElementById('auth-form').addEventListener('submit', async (ev) => {
ev.preventDefault();
if (authMode === 'signup') { doSignUp(); return; }
const raw = document.getElementById('email').value, password = document.getElementById('password').value;
if (!raw ||!password) { showError('Enter email and password.'); return; }
let identifier = raw.trim();
if (!identifier.includes('@')) { showError('Sign in with your email address.'); return; }
const { data, error } = await sb.auth.signInWithPassword({ email: identifier, password });
if (error) { showError(error.message); if (/confirm/i.test(error.message)) document.getElementById('resend-btn').classList.remove('hidden'); return; }
showApp();
});
document.getElementById('forgot-btn').addEventListener('click', () => {
document.getElementById('auth-form').classList.add('hidden');
document.getElementById('forgot-form').classList.remove('hidden');
});
document.getElementById('resend-btn').addEventListener('click', () => {
document.getElementById('auth-form').classList.add('hidden');
document.getElementById('resend-form').classList.remove('hidden');
});
document.getElementById('resend-back').addEventListener('click', () => {
document.getElementById('auth-form').classList.remove('hidden');
document.getElementById('resend-form').classList.add('hidden');
});
document.getElementById('send-resend-btn').addEventListener('click', async () => {
const email = document.getElementById('resend-email').value.trim();
if (!email || !email.includes('@')) { showError('Enter your email.'); return; }
const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin } });
if (error) { showError(error.message); return; }
document.getElementById('resend-form').classList.add('hidden');
document.getElementById('auth-form').classList.remove('hidden');
showNotice('Confirmation email sent. Check your inbox.');
});
document.getElementById('forgot-back').addEventListener('click', () => {
document.getElementById('auth-form').classList.remove('hidden');
document.getElementById('forgot-form').classList.add('hidden');
});
document.getElementById('send-reset-btn').addEventListener('click', async () => {
const email = document.getElementById('forgot-email').value.trim();
if (!email || !email.includes('@')) { showError('Enter your email.'); return; }
const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
if (error) { showError(error.message); return; }
document.getElementById('forgot-form').classList.add('hidden');
document.getElementById('auth-form').classList.remove('hidden');
showNotice('Reset link sent. Check your email.');
});
function showResetPanel() {
stopLivePoll();
document.getElementById('bottom-nav').classList.add('hidden');
appHeader.classList.add('hidden');
authScreen.classList.remove('hidden');
appScreen.classList.add('hidden');
settingsBtn.classList.add('hidden');
modeToggle.classList.add('hidden');
modeToggle.classList.remove('flex');
document.getElementById('auth-form').classList.add('hidden');
document.getElementById('auth-error').classList.add('hidden');
document.getElementById('reset-panel').classList.remove('hidden');
}
document.getElementById('reset-submit-btn').addEventListener('click', async () => {
const p1 = document.getElementById('new-password').value;
const p2 = document.getElementById('new-password-2').value;
if (p1.length < 6) { showError('Password must be at least 6 characters.'); return; }
if (p1 !== p2) { showError('Passwords don\'t match.'); return; }
const { error } = await sb.auth.updateUser({ password: p1 });
if (error) { showError(error.message); return; }
history.replaceState(null, '', window.location.pathname + window.location.search);
document.getElementById('reset-panel').classList.add('hidden');
document.getElementById('auth-form').classList.remove('hidden');
showNotice('Password updated. Sign in with your new password.');
});
let livePollTimer = null;
async function signOutAccount() {
closeSettings();
try { await sb.auth.signOut(); } catch (e) {}
showAuth();
}
async function refreshLivePill() {
try {
const r = await authedFetch('/api/discord/widget');
if (!r || r.error) return;
const n = (r.members != null ? r.members : 0);
if (n >= DISCORD_MIN_VISIBLE_MEMBERS) {
const onl = r.online || 0;
liveLabel.textContent = n.toLocaleString() + ' in Discord';
liveDot.classList.toggle('bg-emerald-500', onl > 0);
liveDot.classList.toggle('bg-neutral-600', !(onl > 0));
} else {
liveLabel.textContent = 'community';
liveDot.classList.add('bg-neutral-600');
liveDot.classList.remove('bg-emerald-500');
}
} catch (e) {}
}
function startLivePoll() {
stopLivePoll();
refreshLivePill();
livePollTimer = setInterval(refreshLivePill, 30000);
}
function stopLivePoll() {
if (livePollTimer) { clearInterval(livePollTimer); livePollTimer = null; }
livePill.classList.add('hidden');
livePill.style.display = '';
}
function onbLoaded() { return localStorage.getItem('onboarded'); }
function showOnboarding() {
if (onbLoaded()) return;
document.getElementById('onboarding').classList.remove('hidden');
document.getElementById('onboarding').classList.add('flex');
}
function hideOnboarding() {
localStorage.setItem('onboarded', '1');
const o = document.getElementById('onboarding');
o.classList.add('hidden');
o.classList.remove('flex');
}
document.getElementById('onb-done-btn').addEventListener('click', hideOnboarding);
function isRecovery() { return (window.location.hash || '').includes('type=recovery'); }
sb.auth.onAuthStateChange((event, session) => {
if (event === 'PASSWORD_RECOVERY') {
window.history.replaceState(null, '', window.location.pathname);
showResetPanel();
}
if (event === 'SIGNED_OUT') { showAuth(); }
});
handleDiscordCallback();
sb.auth.getSession().then(({ data: { session } }) => { if (session && !isRecovery()) showApp(); else hideSplash(); });
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(function() {}); }
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
e.preventDefault();
deferredInstallPrompt = e;
if (localStorage.getItem('aihc_install_dismissed')) return;
const bar = document.createElement('div');
bar.id = 'install-bar';
bar.className = 'fixed left-3 right-3 bottom-24 z-40 bg-[#1a1a1a] border border-emerald-800 rounded-xl px-4 py-3 flex items-center gap-3 shadow-2xl';
bar.innerHTML = '<p class="text-xs text-gray-300 flex-1">Install AI Holdem Coach for one-tap access at the table.</p><button id="install-btn" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Install</button><button id="install-dismiss" class="text-gray-500 hover:text-gray-300 text-xs px-1" aria-label="Dismiss install prompt">✕</button>';
document.body.appendChild(bar);
document.getElementById('install-btn').addEventListener('click', async () => {
bar.remove();
if (!deferredInstallPrompt) return;
deferredInstallPrompt.prompt();
await deferredInstallPrompt.userChoice;
deferredInstallPrompt = null;
});
document.getElementById('install-dismiss').addEventListener('click', () => {
localStorage.setItem('aihc_install_dismissed', '1');
bar.remove();
});
});
const modeCoachBtn = document.getElementById('mode-coach-btn');
const modeTrackBtn = document.getElementById('mode-track-btn');
const modeSessionBtn = document.getElementById('mode-session-btn');
const modeBtns = [modeCoachBtn, modeTrackBtn, modeSessionBtn];

function setModeBtn(activeBtn) {
modeBtns.forEach(b => {
let c = b.className.split(' ').filter(x => x !== 'mode-active' && x !== 'mode-inactive');
c.push(b === activeBtn ? 'mode-active' : 'mode-inactive');
b.className = c.join(' ');
});
}
function setMode(m) {
currentMode = m;
recapActive = false;
reviewActive = false;
drillActive = false;
drillHistory = [];
oppActive = false;
oppHistory = [];
learnActive = false;
learnHistory = [];
ladderActive = false;
ladderHistory = [];
renderQuickChips();
refreshSessionBanner();
setHeaderTitle();
localStorage.setItem('aihc_last_mode', m);
setModeBtn(m === 'coach' ? modeCoachBtn : m === 'session' ? modeSessionBtn : modeTrackBtn);
resetChat();
}
modeCoachBtn.addEventListener('click', () => setMode('coach'));
modeTrackBtn.addEventListener('click', () => setMode('track'));
modeSessionBtn.addEventListener('click', () => setMode('session'));
setModeBtn(currentMode === 'coach' ? modeCoachBtn : currentMode === 'session' ? modeSessionBtn : modeTrackBtn);

function resetChat() {
const chatbox = document.getElementById('chatbox');
let intro = 'Send me any hand - your cards, the board, your position - and I\'ll give you a real read.';
let ph = 'Type your hand...';
if (currentMode === 'coach') { intro = 'Send me any hand - your cards, the board, your position - and I\'ll give you a real read.'; ph = 'Type your hand...'; }
else if (currentMode === 'session') { intro = 'Session mode. Tell me your buy-ins as you play, and how you ended up at the end of the night - no cards needed. Say "done" to close your session.'; ph = 'Buy-in or done...'; }
else { intro = 'Track mode. Log hands as you play. When you call it a night, say "done" and I\'ll confirm your buy-in and cash-out before closing.'; ph = 'Log your hand...'; }
chatbox.innerHTML = `<div class="flex items-start"><div class="bg-[#1a1a1a] text-gray-200 px-4 py-2.5 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm">${intro}</div></div>`;
document.getElementById('user-input').placeholder = ph;
renderQuickChips();
refreshSessionBanner();
}
function deepAllowed() {
return !__usage || !!(__usage.limits && __usage.limits.deep);
}
function updateDeepToggle() {
const row = document.getElementById('deep-toggle-row');
if (!row) return;
const show = currentMode === 'coach' && !recapActive && !reviewActive && !drillActive && !oppActive && !learnActive && !ladderActive;
row.classList.toggle('hidden', !show);
if (!show) return;
if (deepActive && __usage && !deepAllowed()) { deepActive = false; localStorage.setItem('aihc_deep_analysis', '0'); }
const btn = document.getElementById('deep-toggle-btn');
const state = document.getElementById('deep-toggle-state');
if (btn) {
btn.setAttribute('aria-pressed', deepActive ? 'true' : 'false');
btn.className = 'w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left transition border ' + (deepActive ? 'bg-purple-950/60 border-purple-500/60' : 'bg-[#1a1a1a] border-neutral-800 hover:border-purple-500/50');
}
if (state) { state.textContent = deepActive ? 'On' : 'Off'; state.className = 'text-[11px] font-semibold ' + (deepActive ? 'text-purple-300' : 'text-gray-500'); }
}
function toggleDeep() {
if (!deepActive && __usage && !deepAllowed()) { showPlanModal(); return; }
deepActive = !deepActive;
localStorage.setItem('aihc_deep_analysis', deepActive ? '1' : '0');
updateDeepToggle();
}
function renderQuickChips() {
updateDeepToggle();
const chips = document.getElementById('quick-chips');
if (recapActive || reviewActive || drillActive || oppActive || learnActive || ladderActive) { chips.classList.add('hidden'); chips.innerHTML = ''; return; }
if (currentMode !== 'track' && currentMode !== 'session') { chips.classList.add('hidden'); chips.innerHTML = ''; return; }
const mk = (amt) => currentUnits === 'dollars' ? '$' + amt.toFixed(2) : (currentUnits === 'bb' ? amt.toFixed(2) + 'bb' : amt + ' chips');
let defs;
if (currentMode === 'session') {
defs = [
{ a: 'Bought in ' + mk(5), b: 'Bought in ' + mk(5) },
{ a: 'Bought in ' + mk(20), b: 'Bought in ' + mk(20) },
{ a: 'Bought in ' + mk(100), b: 'Bought in ' + mk(100) },
{ a: 'Done', b: 'Done for the night' }
];
} else {
defs = [
{ a: 'Won +' + mk(20), b: 'Won ' + mk(20) },
{ a: 'Rebuy ' + mk(5), b: 'Bought in ' + mk(5) },
{ a: 'Rebuy ' + mk(20), b: 'Bought in ' + mk(20) },
{ a: 'Rebuy ' + mk(100), b: 'Bought in ' + mk(100) },
{ a: 'Done', b: 'Done for the night' }
];
}
chips.innerHTML = defs.map(c => `<button type="button" data-fill="${c.b}" class="flex-shrink-0 bg-[#1a1a1a] hover:bg-neutral-800 border border-neutral-800 text-gray-300 text-xs font-medium px-3 py-1.5 rounded-full transition">${c.a}</button>`).join('');
if (recapSessionId && !recapActive) {
chips.innerHTML += `<button type="button" data-action="recap" class="flex-shrink-0 border border-emerald-600 text-emerald-400 hover:bg-emerald-600 hover:text-white text-xs font-semibold px-3 py-1.5 rounded-full transition">Recap session</button>`;
}
chips.classList.remove('hidden');
}
async function offerRecap() {
if (recapActive) return;
const sessions = await fetchSessions();
const closed = sessions.find(s => s.status === 'closed');
if (!closed) { recapSessionId = null; return; }
recapSessionId = closed.id;
renderQuickChips();
appendRecapPrompt();
}
function appendRecapPrompt() {
const chatbox = document.getElementById('chatbox');
const old = document.getElementById('recap-prompt');
if (old) old.remove();
if (!chatbox || !recapSessionId) return;
const w = document.createElement('div');
w.id = 'recap-prompt';
w.className = 'flex flex-col items-start';
w.innerHTML = `<div class="bg-purple-900/40 border border-purple-800 text-gray-100 px-4 py-3 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm space-y-2">
<p>Night's over. Want a coaching review of how you played?</p>
<button onclick="startRecap()" class="bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition">Recap with coach</button>
</div>`;
chatbox.appendChild(w);
chatbox.scrollTop = chatbox.scrollHeight;
}
async function startReview() {
if (reviewActive) return;
recapActive = false;
drillActive = false;
drillHistory = [];
learnActive = false;
learnHistory = [];
ladderActive = false;
ladderHistory = [];
oppActive = false;
oppHistory = [];
reviewActive = true;
reviewHistory = [];
const chatbox = document.getElementById('chatbox');
chatbox.innerHTML = `<div class="flex items-start"><div class="bg-cyan-900/40 border border-cyan-800 text-gray-100 px-4 py-3 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm">Performance review - I'll analyze all your saved sessions and hands: session length vs profit, where you win, where you leak. Ask me anything about how you're playing.</div></div>`;
const banner = document.getElementById('session-banner');
banner.innerHTML = `<div class="bg-cyan-900/30 border border-cyan-800 rounded-xl px-3 py-2 flex items-center gap-2">
<span class="text-xs font-semibold text-cyan-400">Performance review</span>
<span class="ml-auto text-xs text-gray-500">all saved sessions</span>
</div>`;
banner.classList.remove('hidden');
document.getElementById('quick-chips').classList.add('hidden');
setActiveTab(tabChat);
chatView.classList.remove('hidden');
const inp = document.getElementById('user-input');
inp.placeholder = 'Ask about your game...';
inp.value = 'Review my overall performance. Are there themes in how I play? Am I more profitable when I play fewer hands, and where are my biggest leaks?';
document.getElementById('chat-form').requestSubmit();
}
async function startDrill() {
if (drillActive) return;
recapActive = false;
reviewActive = false;
reviewHistory = [];
learnActive = false;
learnHistory = [];
ladderActive = false;
ladderHistory = [];
oppActive = false;
oppHistory = [];
drillActive = true;
drillHistory = [];
const chatbox = document.getElementById('chatbox');
chatbox.innerHTML = `<div class="flex items-start"><div class="bg-orange-900/40 border border-orange-800 text-gray-100 px-4 py-3 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm">Leak drills - I'll pull scenarios straight from your logged hands and play each one street by street to showdown. Make your decision on every street; at the end I'll grade your full line.</div></div>`;
const banner = document.getElementById('session-banner');
banner.innerHTML = `<div class="bg-orange-900/30 border border-orange-800 rounded-xl px-3 py-2 flex items-center gap-2">
<span class="text-xs font-semibold text-orange-400">Leak drills</span>
<button onclick="exitDrill()" class="ml-auto text-xs text-gray-400 hover:text-orange-400">exit</button>
</div>`;
banner.classList.remove('hidden');
document.getElementById('quick-chips').classList.add('hidden');
setActiveTab(tabChat);
chatView.classList.remove('hidden');
const inp = document.getElementById('user-input');
inp.placeholder = 'Your play...';
inp.value = 'Hit me with a drill. Start with my biggest leak.';
document.getElementById('chat-form').requestSubmit();
}
async function startRecap() {
if (!recapSessionId || recapActive) return;
reviewActive = false;
drillActive = false;
drillHistory = [];
learnActive = false;
learnHistory = [];
ladderActive = false;
ladderHistory = [];
oppActive = false;
oppHistory = [];
recapActive = true;
setHeaderTitle();
const chatbox = document.getElementById('chatbox');
chatbox.innerHTML = `<div class="flex items-start"><div class="bg-purple-900/40 text-gray-100 px-4 py-2.5 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm">Recap mode - I'll go over your finished session, hand by hand. This conversation doesn't touch your logged hands or stats.</div></div>`;
const banner = document.getElementById('session-banner');
banner.innerHTML = `<div class="bg-purple-900/30 border border-purple-800 rounded-xl px-3 py-2 flex items-center gap-2">
<span class="text-xs font-semibold text-purple-400">Recap session</span>
<span class="ml-auto text-xs text-gray-500">won't affect your stats</span>
</div>`;
banner.classList.remove('hidden');
document.getElementById('quick-chips').classList.add('hidden');
const inp = document.getElementById('user-input');
inp.placeholder = 'Ask about the session...';
inp.value = 'Review my session. Where did I play well, and where did I lose value?';
document.getElementById('chat-form').requestSubmit();
}
document.getElementById('quick-chips').addEventListener('click', (e) => {
const btn = e.target.closest('button[data-fill], button[data-action]');
if (!btn) return;
if (btn.dataset.action === 'recap') { startRecap(); return; }
const inp = document.getElementById('user-input');
inp.value = btn.dataset.fill;
inp.focus();
chatbox.scrollTop = chatbox.scrollHeight;
});
async function refreshSessionBanner() {
const banner = document.getElementById('session-banner');
if (!banner || recapActive || reviewActive || drillActive || oppActive || learnActive || ladderActive) return;
if (currentMode !== 'track' && currentMode !== 'session') { banner.classList.add('hidden'); return; }
const sessions = await fetchSessions();
const open = sessions.find(s => s.status === 'open');
if (open) {
const bin = open.buyins || 0;
banner.innerHTML = `<div class="bg-emerald-900/30 border border-emerald-800 rounded-xl px-3 py-2 flex items-center gap-2">
<div class="w-2 h-2 bg-emerald-500 rounded-full pulse-green"></div>
<span class="text-xs font-semibold text-emerald-400">Session open</span>
<span class="ml-auto text-xs text-emerald-400">${bin > 0 ? '$' + bin.toFixed(2) + ' in' : 'no buy-ins yet'}</span>
</div>`;
} else {
banner.innerHTML = `<div class="bg-neutral-900/60 border border-neutral-800 rounded-xl px-3 py-2 flex items-center gap-2">
<span class="text-xs text-gray-500">No open session.</span>
<span class="ml-auto flex gap-1.5">
<button onclick="openAddPastSession()" class="bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition">Add past session</button>
<button onclick="startSession()" id="start-session-btn" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition">Start session</button>
</span>
</div>`;
}
banner.classList.remove('hidden');
}
let sessionStarting = false;
async function startSession() {
if (sessionStarting) return;
const data = await authedFetch('/api/sessions');
const hasOpen = data && (data.sessions || []).some(s => s.status === 'open');
if (hasOpen) { refreshSessionBanner(); return; }
const unitWord = currentUnits === 'bb' ? 'bb' : currentUnits === 'chips' ? 'chips' : '$';
const amtStr = prompt('Buy-in amount (' + unitWord + ') - or leave blank to start without one:', currentDefaultBuyin || '5');
if (amtStr === null) return;
let amount = 0;
if (amtStr.trim() !== '') {
amount = parseFloat(amtStr);
if (isNaN(amount) || amount < 0) { alert('Enter a valid buy-in amount (' + (currentUnits === 'bb' ? 'bb' : currentUnits === 'chips' ? 'chips' : '$') + ').'); return; }
}
sessionStarting = true;
try {
const res = await authedFetch('/api/session/start', { method: 'POST', body: JSON.stringify({ amount: amount, units: currentUnits }) });
if (res && res.error) { alert(res.error); return; }
checkSession();
refreshSessionBanner();
} finally { sessionStarting = false; }
}

const tabHome = document.getElementById('tab-home');
const tabChat = document.getElementById('tab-chat');
const tabHistory = document.getElementById('tab-history');
const tabStats = document.getElementById('tab-stats');
const tabSocial = document.getElementById('tab-social');
const homeView = document.getElementById('home-view');
const chatView = document.getElementById('chat-view');
const historyView = document.getElementById('history-view');
const statsView = document.getElementById('stats-view');
const socialView = document.getElementById('social-view');

function todayGreeting() {
const h = new Date().getHours();
if (h < 12) return 'Good morning';
if (h < 18) return 'Good afternoon';
return 'Good evening';
}
function pageTitle() {
if (activeTab === tabChat) {
if (recapActive) return 'Recap';
if (reviewActive) return 'Performance review';
if (drillActive) return 'Leak drills';
if (oppActive) return 'Opponent profiles';
if (learnActive) return 'Learn poker';
if (ladderActive) return 'Drill ladder · level ' + ladderLevel;
return { coach: 'Coach', track: 'Track', session: 'Session' }[currentMode] || 'Coach';
}
if (activeTab === tabHome) return todayGreeting();
if (activeTab === tabHistory) return 'History';
if (activeTab === tabStats) return 'Stats';
if (activeTab === tabSocial) return 'Friends';
return 'AI Holdem Coach';
}
function setHeaderTitle() {
const el = document.getElementById('header-title');
if (el) el.textContent = pageTitle();
}

function setActiveTab(active) {
activeTab = active;
tabs = [tabHome, tabChat, tabHistory, tabStats, tabSocial];
views = [homeView, chatView, historyView, statsView, socialView];
tabs.forEach(t => {
const icon = t.querySelector('.nav-icon');
const label = t.querySelector('span');
icon.classList.remove('text-emerald-400'); icon.classList.add('text-gray-500');
label.classList.remove('text-emerald-400'); label.classList.add('text-gray-500');
});
views.forEach(v => v.classList.add('hidden'));
const aIcon = active.querySelector('.nav-icon');
const aLabel = active.querySelector('span');
aIcon.classList.remove('text-gray-500'); aIcon.classList.add('text-emerald-400');
aLabel.classList.remove('text-gray-500'); aLabel.classList.add('text-emerald-400');
if (active === tabHome) homeView.classList.remove('hidden');
if (active === tabChat) chatView.classList.remove('hidden');
if (active === tabHistory) historyView.classList.remove('hidden');
if (active === tabStats) statsView.classList.remove('hidden');
if (active === tabSocial) socialView.classList.remove('hidden');
const toggle = document.getElementById('mode-toggle-header');
if (active === tabChat) { toggle.classList.remove('hidden'); toggle.classList.add('flex'); }
else { toggle.classList.add('hidden'); toggle.classList.remove('flex'); }
setHeaderTitle();
}
tabHome.addEventListener('click', () => { setActiveTab(tabHome); homeView.classList.remove('hidden'); loadHome(); });
tabChat.addEventListener('click', () => { setActiveTab(tabChat); chatView.classList.remove('hidden'); renderQuickChips(); refreshSessionBanner(); });
tabHistory.addEventListener('click', () => { setActiveTab(tabHistory); historyView.classList.remove('hidden'); loadHistory(); });
tabStats.addEventListener('click', () => { setActiveTab(tabStats); statsView.classList.remove('hidden'); loadStats(); });
tabSocial.addEventListener('click', () => { setActiveTab(tabSocial); socialView.classList.remove('hidden'); loadSocial(); });
function goToTab(which) {
if (which === 'chat' && currentMode !== 'track') modeTrackBtn.click();
const map = { home: tabHome, chat: tabChat, history: tabHistory, stats: tabStats, social: tabSocial };
const btn = map[which];
if (btn) btn.click();
}
function tierClass(t) {
if (!t) return 'tier-speculative';
const l = t.toLowerCase();
if (l === 'premium') return 'tier-premium';
if (l === 'strong') return 'tier-strong';
if (l === 'playable') return 'tier-playable';
if (l === 'speculative') return 'tier-speculative';
if (l === 'trash') return 'tier-trash';
return 'tier-speculative';
}

async function fetchHistory() {
if (cachedHistory) return cachedHistory;
const { data: { session } } = await sb.auth.getSession();
if (!session) return [];
try {
const res = await fetch('/api/history', { headers: { 'Authorization': 'Bearer ' + session.access_token } });
const data = await res.json();
cachedHistory = data.history || [];
return cachedHistory;
} catch { return []; }
}

async function fetchSessions() {
const { data: { session } } = await sb.auth.getSession();
if (!session) return [];
try {
const res = await fetch('/api/sessions', { headers: { 'Authorization': 'Bearer ' + session.access_token } });
const data = await res.json();
return data.sessions || [];
} catch { return []; }
}

function hostToolsCardHtml() {
return `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-3">
<div>
<h3 class="text-sm font-semibold text-gray-300">Host tools</h3>
<p class="text-xs text-gray-500 mt-0.5">Run the night: a blind timer (5\u00a2/10\u00a2 rising to 10\u00a2/20\u00a2 halfway, fully editable) and a payout calculator that's exact to the cent.</p>
</div>
<div class="flex gap-2">
<button onclick="openHostTools('timer')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Blind timer</button>
<button onclick="openHostTools('payout')" class="flex-1 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Payout calculator</button>
</div>
</div>`;
}
function learnCardHtml() {
return `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-3">
<div>
<h3 class="text-sm font-semibold text-gray-300">New to poker? Learn here</h3>
<p class="text-xs text-gray-500 mt-0.5">Free on every plan: an AI teacher that starts at your level, an 8-lesson course with saved progress, and a drill ladder that plays every hand through to showdown.</p>
</div>
<div class="flex gap-2">
<button onclick="startLearn()" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">AI teacher</button>
<button onclick="openCourse()" class="flex-1 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Course</button>
<button onclick="startLadder(1)" class="flex-1 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Drill ladder</button>
</div>
</div>`;
}
async function loadHome() {
const el = document.getElementById('home-view');
if (!el.dataset.loaded) showHomeSkeleton();
const entries = await fetchHistory();
const sessions = await fetchSessions();
if (entries.length === 0 && sessions.length === 0) {
el.dataset.loaded = '1';
el.innerHTML = `<div class="text-center py-12 space-y-4 view-in">
<div class="mx-auto w-16 h-16 rounded-2xl bg-[#1a1a1a] flex items-center justify-center">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-emerald-500"><path fill-rule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zM8.25 10.5a.75.75 0 00-.75.75v2.25a.75.75 0 001.5 0v-2.25a.75.75 0 00-.75-.75zm3.75 0a.75.75 0 00-.75.75v3.75a.75.75 0 001.5 0V11.25a.75.75 0 00-.75-.75zm3.75 0a.75.75 0 00-.75.75v1.5a.75.75 0 001.5 0v-1.5a.75.75 0 00-.75-.75z" clip-rule="evenodd"/></svg>
</div>
<p class="text-lg font-semibold">Let's get your first night logged.</p>
<p class="text-sm text-gray-500">Three quick wins to get started:</p>
<div class="text-left max-w-xs mx-auto space-y-2.5 text-sm text-gray-300">
<div class="flex items-start gap-2.5"><span class="w-5 h-5 rounded-md bg-emerald-600 text-[11px] font-bold flex items-center justify-center text-white flex-shrink-0 mt-0.5">1</span><span>Log a hand in <span class="font-semibold text-gray-100">Track</span> mode — cards, action, result.</span></div>
<div class="flex items-start gap-2.5"><span class="w-5 h-5 rounded-md bg-emerald-600 text-[11px] font-bold flex items-center justify-center text-white flex-shrink-0 mt-0.5">2</span><span>Ask <span class="font-semibold text-gray-100">Coach</span> about a tough spot from your last game.</span></div>
<div class="flex items-start gap-2.5"><span class="w-5 h-5 rounded-md bg-emerald-600 text-[11px] font-bold flex items-center justify-center text-white flex-shrink-0 mt-0.5">3</span><span>Start a <span class="font-semibold text-gray-100">Session</span> next game night — buy-in now, cash-out when you call it.</span></div>
</div>
<div class="flex justify-center">
<button onclick="goToTab('chat')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition shadow-md shadow-emerald-900/40">Log your first hand</button>
</div>
</div>` + learnCardHtml() + hostToolsCardHtml();
return;
}

const open = sessions.find(s => s.status === 'open');
const closed = sessions.filter(s => s.status === 'closed' && s.profit!== null);
const moneyClosed = closed.filter(dollarSession);
let folds = 0;
entries.forEach(e => { if (e.player_action && e.player_action.toLowerCase() === 'fold') folds++; });
const foldPct = entries.length > 0? Math.round((folds / entries.length) * 100): 0;
const totalProfit = moneyClosed.reduce((sum, s) => sum + (s.profit || 0), 0);
const profitStr = totalProfit >= 0? '+$' + totalProfit.toFixed(2): '-$' + Math.abs(totalProfit).toFixed(2);
const wins = closed.filter(s => s.profit > 0).length;
const winRate = closed.length > 0? Math.round((wins / closed.length) * 100): null;

let html = '';

let bankroll = null;
try { bankroll = await authedFetch('/api/bankroll'); } catch {}

if (open) {
const bin = open.buyins || 0;
html += `<div class="bg-emerald-900/30 border border-emerald-800 rounded-xl p-4 space-y-1">
<div class="flex items-center gap-2">
<div class="w-2 h-2 bg-emerald-500 rounded-full pulse-green"></div>
<span class="text-xs font-semibold text-emerald-400">Session open</span>
${bin > 0 ? `<span class="ml-auto text-xs text-emerald-400">${fmtAmt(bin, open.units)} in</span>` : ''}
</div>
<p class="text-xs text-gray-500">Log hands. Say "done" when you're ready and confirm your buy-in and cash-out to close.</p>
</div>`;
}

html += learnCardHtml();
html += hostToolsCardHtml();
if (closed.length > 0) {
let streak = 0;
const byDate = closed.slice().sort((a, b) => new Date(b.closed_at || b.created_at) - new Date(a.closed_at || a.created_at));
for (const s of byDate) { if ((s.profit || 0) > 0) streak++; else break; }
let bestNight = null;
for (const s of closed) { if (!bestNight || (s.profit || 0) > (bestNight.profit || 0)) bestNight = s; }
const bestDate = bestNight ? fmtSessionDate(bestNight.closed_at || bestNight.created_at) : null;
const headline = totalProfit > 0 ? 'Up all-time — keep going.'
  : totalProfit < 0 ? 'Down all-time — your best night says it\'s possible.'
  : 'Even all-time — one good night gets you ahead.';
html += `<div class="bg-gradient-to-b from-[#0d1f17] to-[#1a1a1a] border border-emerald-900/50 rounded-xl p-4 space-y-3 view-in">
<div class="flex items-baseline justify-between">
<h3 class="text-sm font-semibold text-emerald-300">Your run</h3>
<span class="text-xs text-gray-500">all time</span>
</div>
<div class="flex items-end justify-between gap-3">
<div class="min-w-0">
<p class="text-3xl font-bold ${totalProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}">${profitStr}</p>
<p class="text-xs text-gray-500 mt-1">${headline}</p>
</div>
<div class="text-right flex-shrink-0">
<p class="text-2xl font-bold font-mono ${(bestNight && (bestNight.profit || 0) > 0) ? 'text-amber-400' : 'text-gray-400'}">${bestNight ? fmtSigned(bestNight.profit, bestNight.units) : '-'}</p>
<p class="text-xs text-gray-500">best night${bestDate ? ' · ' + bestDate : ''}</p>
</div>
</div>
<div class="flex gap-2 pt-1">
<div class="flex-1 bg-black/40 rounded-lg p-2.5 text-center">
<p class="text-lg font-bold ${winRate !== null && winRate >= 50 ? 'text-emerald-400' : 'text-gray-100'}">${winRate !== null ? winRate + '%' : '-'}</p>
<p class="text-[10px] text-gray-500">Win rate</p>
</div>
<div class="flex-1 bg-black/40 rounded-lg p-2.5 text-center">
<p class="text-lg font-bold ${streak >= 2 ? 'text-emerald-400' : 'text-gray-500'}">${streak >= 2 ? streak : '-'}</p>
<p class="text-[10px] text-gray-500">Winning nights in a row</p>
</div>
</div>
</div>`;
}

if (bankroll && typeof bankroll.amount === 'number') {
const amt = bankroll.amount || 0;
const goal = bankroll.goal;
const pct = goal > 0 ? Math.min(100, Math.round((amt / goal) * 100)) : 0;
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<div class="flex items-center justify-between">
<h3 class="text-sm font-semibold text-gray-300">Bankroll</h3>
<button onclick="openBankroll()" class="text-xs text-gray-500 hover:text-emerald-400 transition">${bankroll.goal ? 'edit' : (amt === 0 ? 'setup' : 'set goal')}</button>
</div>
<div class="flex items-end justify-between">
<p class="text-2xl font-bold ${amt >= 0 ? 'text-emerald-400' : 'text-red-400'}">$${amt.toFixed(2)}</p>
${goal ? `<p class="text-xs text-gray-500">Goal $${goal.toFixed(2)}</p>` : ''}
</div>
${goal && goal > 0 ? `<div class="w-full bg-black rounded-full h-2"><div class="bar bg-emerald-500" style="width: ${pct}%"></div></div><p class="text-xs text-gray-500">${pct}% of goal</p>` : ''}
<p class="text-[10px] text-gray-600">Auto-updates with your session profit.</p>
</div>`;
}

html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Overview</h3>
<div class="grid grid-cols-2 gap-3">
<div class="bg-black rounded-lg p-3 text-center">
<p class="text-xl font-bold text-emerald-400">${entries.length}</p>
<p class="text-xs text-gray-500">Hands</p>
</div>
<div class="bg-black rounded-lg p-3 text-center">
<p class="text-xl font-bold text-gray-300">${foldPct}%</p>
<p class="text-xs text-gray-500">Fold rate</p>
</div>
</div>
</div>`;

if (closed.length > 0) {
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Sessions</h3>
<div class="grid grid-cols-2 gap-3">
<div class="bg-black rounded-lg p-3 text-center">
<p class="text-xl font-bold text-emerald-400">${closed.length}</p>
<p class="text-xs text-gray-500">Played</p>
</div>
<div class="bg-black rounded-lg p-3 text-center">
<p class="text-xl font-bold ${totalProfit >= 0? 'text-emerald-400': 'text-red-400'}">${profitStr}</p>
<p class="text-xs text-gray-500">Total profit</p>
</div>
<div class="bg-black rounded-lg p-3 text-center">
<p class="text-xl font-bold text-amber-400">${winRate!== null? winRate + '%': '-'}</p>
<p class="text-xs text-gray-500">Win rate</p>
</div>
<div class="bg-black rounded-lg p-3 text-center">
<p class="text-xl font-bold ${totalProfit >= 0? 'text-emerald-400': 'text-red-400'}">${moneyClosed.length > 0? (totalProfit >= 0? '+': '') + '$' + (totalProfit / moneyClosed.length).toFixed(2): '-'}</p>
<p class="text-xs text-gray-500">Avg per night</p>
</div>
</div>
</div>`;

html += await weeklyCardHtml();

const recent = closed.slice().sort((a, b) => (b.profit || 0) - (a.profit || 0)).slice(0, 5);
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-3">
<h3 class="text-sm font-semibold text-gray-300">Best nights</h3>
${recent.map(s => {
const d = fmtSessionDate(s.closed_at || s.created_at);
const p = s.profit || 0;
const label = s.label ? s.label + ' · ' : '';
return `<button onclick="openSession(${s.id}, 'home-view')" class="w-full flex justify-between items-center text-xs text-left hover:bg-black/40 rounded-lg px-2 py-1 -mx-2 transition">
<span class="text-gray-400">${label}${d}</span>
<span class="font-semibold ${p >= 0? 'text-emerald-400': 'text-red-400'}">${fmtSigned(p, s.units)}</span>
</button>`;
}).join('')}
<div class="flex gap-2 pt-1">
<button onclick="goToTab('chat')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Log a session</button>
<button onclick="openAddPastSession()" class="flex-1 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Add past session</button>
</div>
</div>`;
}

el.innerHTML = html;
}
function sigMoney(x) {
if (x === null || x === undefined) return '-';
return (x >= 0 ? '+' : '-') + '$' + Math.abs(x).toFixed(2);
}
async function weeklyReportHtml() {
let r = null;
try { r = await authedFetch('/api/weekly-report'); } catch {}
if (!r || r.error === 'unauthorized') return '';
let html = '<div class="border-t border-neutral-800 pt-2.5 space-y-2">';
html += '<p class="text-xs font-semibold text-gray-300">AI weekly report</p>';
if (r.upgrade) {
html += '<p class="text-xs text-gray-500">The scoreboard above is free. Pro adds an AI leak check and one focus for your next session, from your last 30 days of logged hands.</p>';
html += '<button onclick="showPlanModal()" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">See plans</button>';
} else if (r.cache_unavailable && !r.report) {
html += '<p class="text-xs text-gray-500">Your AI weekly report is almost ready — check back soon.</p>';
} else if (r.quota) {
html += '<p class="text-xs text-gray-500">' + escH(r.quota) + '</p>';
} else if (r.report && r.report.thin) {
html += '<p class="text-xs text-gray-500">Not enough logged hands yet for an honest leak check (' + (r.report.hands || 0) + ' in the last 30 days). ' + escH(r.report.focus || '') + '</p>';
} else if (r.report) {
const rep = r.report;
if (rep.leak) html += '<p class="text-xs text-gray-400"><span class="font-semibold text-amber-300">Leak:</span> ' + escH(rep.leak) + '</p>';
if (rep.focus) html += '<p class="text-xs text-gray-400"><span class="font-semibold text-emerald-400">Focus:</span> ' + escH(rep.focus) + '</p>';
if (rep.opponent_note) html += '<p class="text-xs text-gray-400"><span class="font-semibold text-purple-400">Opponent note:</span> ' + escH(rep.opponent_note) + '</p>';
if (rep.trend) html += '<p class="text-xs text-gray-400"><span class="font-semibold text-purple-400">Trend:</span> ' + escH(rep.trend) + '</p>';
html += '<button onclick="startDrill()" class="text-xs font-semibold text-orange-400 hover:text-orange-300">Drill this leak</button>';
} else {
html += '<p class="text-xs text-gray-500">Could not generate this week\'s report. Your scoreboard above is still current.</p>';
}
return html + '</div>';
}
async function weeklyCardHtml() {
let w = null;
try { w = await authedFetch('/api/weekly'); } catch {}
if (!w || w.error) return '';
const wk = w.week || {}, pv = w.prev || {};
if (!wk.nights && !pv.nights && !wk.hands) {
return `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Your week</h3>
<p class="text-xs text-gray-500">No sessions logged this week. Play a night and log it - your weekly wrap-up shows up here.</p>
<div class="flex gap-2">
<button onclick="goToTab('chat')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Log a session</button>
<button onclick="openAddPastSession()" class="flex-1 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Add past session</button>
</div>
${await weeklyReportHtml()}
</div>`;
}
let html = `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<div class="flex items-center justify-between">
<h3 class="text-sm font-semibold text-gray-300">Your week in poker</h3>
<button onclick="startReview()" class="text-xs text-emerald-400 hover:text-emerald-300">deep dive</button>
</div>`;
if (!wk.nights) {
html += `<p class="text-xs text-gray-500">No sessions yet this week.`;
if (pv.nights) html += ` Last week: ${pv.nights} night${pv.nights > 1 ? 's' : ''} ${sigMoney(pv.profit)}.`;
html += `</p>`;
return html + await weeklyReportHtml() + '</div>';
}
const box = (label, val, cls) => `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold ${cls}">${val}</p><p class="text-xs text-gray-500">${label}</p></div>`;
html += `<div class="grid grid-cols-3 gap-2">
${box('Nights', wk.nights, 'text-emerald-400')}
${box('Profit', sigMoney(wk.profit), wk.profit >= 0 ? 'text-emerald-400' : 'text-red-400')}
${box('Win rate', wk.win_rate !== null && wk.win_rate !== undefined ? wk.win_rate + '%' : '-', 'text-amber-400')}
</div>`;
if (wk.best) html += `<p class="text-xs text-gray-500">Best night: <span class="text-emerald-400 font-semibold">${sigMoney(wk.best.profit)}</span> <span class="text-gray-600">${fmtSessionDate(wk.best.date)}</span></p>`;
if (wk.worst && wk.worst.profit < 0) html += `<p class="text-xs text-gray-500">Roughest night: <span class="text-red-400 font-semibold">${sigMoney(wk.worst.profit)}</span> <span class="text-gray-600">${fmtSessionDate(wk.worst.date)}</span></p>`;
if (wk.biggest_win) html += `<p class="text-xs text-gray-500">Biggest win: <span class="text-emerald-400 font-semibold">${wk.biggest_win}</span></p>`;
if (wk.biggest_loss) html += `<p class="text-xs text-gray-500">Biggest loss: <span class="text-red-400 font-semibold">${wk.biggest_loss}</span></p>`;
if (wk.leak) html += `<p class="text-xs text-amber-300/90">${wk.leak}</p>`;
if (pv.nights) {
const delta = Math.round((wk.profit - pv.profit) * 100) / 100;
html += `<p class="text-xs text-gray-500">vs last week: <span class="font-semibold ${delta >= 0 ? 'text-emerald-400' : 'text-red-400'}">${sigMoney(delta)}</span> (${pv.nights} nights)</p>`;
}
return html + await weeklyReportHtml() + '</div>';
}
if (__usage && __usage.tier === 'free' && !__dismissedGoPro) {
const card = `<div id="gopro-card" class="bg-black border border-neutral-800 rounded-xl p-4 space-y-2 mb-3">
<div class="flex items-center justify-between gap-3">
<div>
<p class="text-sm font-semibold text-gray-200">Unlimited with Pro</p>
<p class="text-xs text-gray-500">No daily caps, recap mode, import past sessions, and full history.</p>
</div>
<button onclick="dismissGoPro()" class="text-gray-500 hover:text-gray-300 p-1 flex-shrink-0" aria-label="Dismiss">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-4 h-4"><path fill-rule="evenodd" d="M5.47 5.47a.75.75 0 011.06 0L12 10.94l5.47-5.47a.75.75 0 111.06 1.06L13.06 12l5.47 5.47a.75.75 0 11-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 01-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 010-1.06z" clip-rule="evenodd"/></svg>
</button>
</div>
<button onclick="showPlanModal()" class="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition mt-1">See plans</button>
</div>`;
document.getElementById('home-view').insertAdjacentHTML('afterbegin', card);
}
async function loadHistory() {
const el = document.getElementById('history-view');
viewSkeleton('history-view', ['h-12', 'h-10', 'h-10', 'h-10', 'h-24']);
const entries = await fetchHistory();
if (entries.length === 0) {
el.innerHTML = `<div class="text-center py-16 space-y-4">
<div class="mx-auto w-16 h-16 rounded-2xl bg-[#1a1a1a] flex items-center justify-center">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-gray-500"><path d="M4.848 2.771A49.144 49.144 0 0112 2.25c2.43 0 4.817.178 7.152.52 1.978.292 3.348 2.024 3.348 3.97v6.02c0 1.946-1.37 3.678-3.348 3.97a48.901 48.901 0 01-3.476.383.39.39 0 00-.297.17l-2.755 4.133a.75.75 0 01-1.248 0l-2.755-4.133a.39.39 0 00-.297-.17 48.9 48.9 0 01-3.476-.384c-1.978-.29-3.348-2.024-3.348-3.97V6.741c0-1.946 1.37-3.678 3.348-3.97z"/></svg>
</div>
<p class="text-sm text-gray-400">No hands yet.</p>
<div class="flex justify-center">
<button onclick="goToTab('chat')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition shadow-md shadow-emerald-900/40">Log a hand</button>
</div>
</div>`;
return;
}
el.innerHTML = `<div class="space-y-3">
<div class="flex gap-2">
<input id="hist-search" type="text" placeholder="Search hands..." value="" oninput="applyHandFilters()" class="flex-1 bg-black text-gray-200 text-sm rounded-lg px-3 py-2.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-600" />
<select id="hist-result" onchange="applyHandFilters()" class="bg-black text-gray-300 text-xs rounded-lg px-2 py-2.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500">
<option value="">All</option>
<option value="won">Won</option>
<option value="lost">Lost</option>
</select>
<select id="hist-tier" onchange="applyHandFilters()" class="bg-black text-gray-300 text-xs rounded-lg px-2 py-2.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500">
<option value="">Any tier</option>
<option value="premium">Premium</option>
<option value="strong">Strong</option>
<option value="playable">Playable</option>
<option value="speculative">Speculative</option>
<option value="trash">Trash</option>
</select>
</div>
<div id="hist-list" class="space-y-3"></div>
</div>`;
renderHandList();
}
function isWon(r) { return ['won','win','w'].includes((r||'').toLowerCase()); }
function applyHandFilters() { renderHandList(); }
function renderHandList() {
const listEl = document.getElementById('hist-list');
if (!listEl) return;
const allEntries = cachedHistory || [];
const q = (document.getElementById('hist-search').value || '').toLowerCase().trim();
const rf = document.getElementById('hist-result').value;
const tf = document.getElementById('hist-tier').value;
const entries = allEntries.filter(e => {
if (rf && !(isWon(e.result) === (rf === 'won'))) return false;
if (tf && e.tier && e.tier.toLowerCase() !== tf) return false;
if (tf && !e.tier) return false;
if (q) {
const hay = ((e.hand || '') + ' ' + (e.position || '') + ' ' + (e.player_action || '') + ' ' + (e.reply || '')).toLowerCase();
if (!hay.includes(q)) return false;
}
return true;
});
if (entries.length === 0) { listEl.innerHTML = '<p class="text-sm text-gray-500 text-center py-8">No matching hands.</p>'; return; }
listEl.innerHTML = entries.map(e => {
let top = '<div class="flex items-center gap-2 flex-wrap">';
if (e.hand) top += `<span class="text-sm font-bold text-emerald-400">${e.hand}</span>`;
if (e.tier) top += `<span class="text-xs font-semibold px-2 py-0.5 rounded ${tierClass(e.tier)} text-white capitalize">${e.tier}</span>`;
if (e.position) top += `<span class="text-xs text-gray-500">${e.position}</span>`;
if (e.player_action) top += `<span class="text-xs font-semibold text-gray-300">${e.player_action}</span>`;
top += `<span class="text-xs text-gray-600 ml-auto">${new Date(e.created_at).toLocaleDateString()}</span>`;
top += `<button onclick="beginEdit('${e.id}')" class="text-[10px] text-gray-600 hover:text-emerald-400 ml-1 transition">edit</button>`;
top += '</div>';
let resultHTML = '';
if (e.result) {
resultHTML = `<div class="flex items-center gap-2 pt-1 border-t border-neutral-800 mt-1">
<span class="text-xs font-semibold ${isWon(e.result)? 'text-emerald-400': 'text-red-400'}">${isWon(e.result)? 'Won': 'Lost'}</span>
${e.amount? `<span class="text-xs ${isWon(e.result)? 'text-emerald-400': 'text-red-400'}">${unitAmount(e.amount)}</span>`: ''}
</div>`;
}
return `<div id="hist-${e.id}" class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">${top}<p class="text-sm text-gray-300">${e.reply}</p>${resultHTML}</div>`;
}).join('');
}
function beginEdit(id) {
const e = (cachedHistory || []).find(h => h.id == id);
if (!e) return;
const card = document.getElementById('hist-' + id);
card.innerHTML = `<div class="space-y-2">
<div class="flex gap-2">
<input id="eh-${id}" value="${e.hand || ''}" placeholder="Hand" class="flex-1 bg-black text-emerald-400 text-sm font-bold rounded px-2 py-1.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500" />
<input id="ep-${id}" value="${e.position || ''}" placeholder="Position" class="w-20 bg-black text-gray-300 text-xs rounded px-2 py-1.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500" />
</div>
<div class="flex gap-2">
<input id="ea-${id}" value="${e.player_action || ''}" placeholder="Action" class="flex-1 bg-black text-gray-300 text-xs rounded px-2 py-1.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500" />
<select id="er-${id}" class="bg-black text-gray-300 text-xs rounded px-2 py-1.5 border border-neutral-800 outline-none"><option value="">—</option><option value="won" ${isWon(e.result)? 'selected': ''}>Won</option><option value="lost" ${e.result && !isWon(e.result) ? 'selected': ''}>Lost</option></select>
<input id="eamt-${id}" type="number" value="${e.amount || ''}" placeholder="$" class="w-16 bg-black text-gray-300 text-xs rounded px-2 py-1.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500" />
</div>
<div class="flex items-center gap-2 pt-1">
<button onclick="saveEdit('${id}')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold px-3 py-1 rounded transition">Save</button>
<button onclick="cancelEdit()" class="text-gray-500 hover:text-gray-300 text-[11px] px-2 py-1 transition">Cancel</button>
<button onclick="deleteHand('${id}')" class="text-red-500 hover:text-red-400 text-[11px] ml-auto">Delete</button>
</div></div>`;
}
async function saveEdit(id) {
const hand = document.getElementById('eh-' + id).value.trim();
const position = document.getElementById('ep-' + id).value.trim();
const action = document.getElementById('ea-' + id).value.trim();
const result = document.getElementById('er-' + id).value || null;
const amtVal = document.getElementById('eamt-' + id).value;
const amount = amtVal ? parseFloat(amtVal) : null;
await authedFetch('/api/history/update', { method: 'POST', body: JSON.stringify({ id, hand, position, player_action: action, result, amount }) });
cachedHistory = null;
loadHistory();
}
function cancelEdit() { cachedHistory = null; loadHistory(); }
async function deleteHand(id) {
if (!confirm('Delete this hand entry?')) return;
await authedFetch('/api/history/delete', { method: 'POST', body: JSON.stringify({ id }) });
cachedHistory = null;
loadHistory();
}

async function loadStats() {
viewSkeleton('stats-view', ['h-20', 'h-16', 'h-16', 'h-40', 'h-10']);
const entries = await fetchHistory();
const sessions = await fetchSessions();
const el = document.getElementById('stats-view');
if (entries.length === 0 && sessions.length === 0) {
el.innerHTML = `<div class="text-center py-16 space-y-4">
<div class="mx-auto w-16 h-16 rounded-2xl bg-[#1a1a1a] flex items-center justify-center">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-8 h-8 text-gray-500"><path d="M18.375 2.25c-1.035 0-1.875.84-1.875 1.875v15.75c0 1.035.84 1.875 1.875 1.875h.75c1.035 0 1.875-.84 1.875-1.875V4.125c0-1.036-.84-1.875-1.875-1.875h-.75zM9.75 8.625c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-.75a1.875 1.875 0 01-1.875-1.875V8.625zM3 13.125c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v6.75c0 1.035-.84 1.875-1.875 1.875h-.75A1.875 1.875 0 013 19.875v-6.75z"/></svg>
</div>
<p class="text-sm text-gray-400">No stats yet.</p>
<div class="flex justify-center">
<button onclick="goToTab('chat')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition shadow-md shadow-emerald-900/40">Start tracking</button>
</div>
</div>`;
return;
}

const tiers = {}, hands = {}, actions = {};
entries.forEach(e => {
if (e.tier) { const k = e.tier.toLowerCase(); tiers[k] = (tiers[k] || 0) + 1; }
if (e.hand) { hands[e.hand] = (hands[e.hand] || 0) + 1; }
if (e.player_action) { const a = e.player_action.toLowerCase(); actions[a] = (actions[a] || 0) + 1; }
});

const closed = sessions.filter(s => s.status === 'closed' && s.profit!== null);
const moneyClosed = closed.filter(dollarSession);
const open = sessions.find(s => s.status === 'open');
const totalBuyins = moneyClosed.reduce((sum, s) => sum + (s.buyins || 0), 0);
const totalCashouts = moneyClosed.reduce((sum, s) => sum + (s.cashout || 0), 0);
const totalProfit = moneyClosed.reduce((sum, s) => sum + (s.profit || 0), 0);
const roi = totalBuyins > 0 ? (totalProfit / totalBuyins) * 100 : null;
const roiStr = roi === null ? '-' : (roi >= 0 ? '+' : '') + roi.toFixed(1) + '%';

let html = '';
if (sessions.length > 0 || entries.length > 0) {
html += `<button onclick="startReview()" class="w-full bg-cyan-950/40 border border-cyan-800/70 rounded-xl p-4 flex items-center justify-between gap-3 hover:bg-cyan-900/40 transition text-left">
<div>
<p class="text-sm font-semibold text-cyan-400">Performance review</p>
<p class="text-xs text-gray-500 mt-0.5">AI analyzes all your saved sessions and hands - are you more profitable when you play fewer hands, where do you leak, themes across nights.</p>
</div>
<span class="text-cyan-400 flex-shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path fill-rule="evenodd" d="M16.28 11.47a.75.75 0 010 1.06l-7.5 7.5a.75.75 0 01-1.06-1.06L14.69 12 7.72 5.03a.75.75 0 011.06-1.06l7.5 7.5z" clip-rule="evenodd"/></svg></span>
</button>
<button onclick="startDrill()" class="w-full bg-orange-950/40 border border-orange-800/70 rounded-xl p-4 flex items-center justify-between gap-3 hover:bg-orange-900/40 transition text-left">
<div>
<p class="text-sm font-semibold text-orange-400">Leak drills</p>
<p class="text-xs text-gray-500 mt-0.5">Hands pulled from your own game, played street by street to showdown and graded on your full line - tighten up the leaks that cost you.</p>
</div>
<span class="text-orange-400 flex-shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path fill-rule="evenodd" d="M16.28 11.47a.75.75 0 010 1.06l-7.5 7.5a.75.75 0 01-1.06-1.06L14.69 12 7.72 5.03a.75.75 0 011.06-1.06l7.5 7.5z" clip-rule="evenodd"/></svg></span>
</button>
<button onclick="startLearn()" class="w-full bg-emerald-950/40 border border-emerald-800/70 rounded-xl p-4 flex items-center justify-between gap-3 hover:bg-emerald-900/40 transition text-left">
<div>
<p class="text-sm font-semibold text-emerald-400">Learn poker <span class="text-[10px] font-semibold text-emerald-300 border border-emerald-700 rounded px-1 align-middle">Free</span></p>
<p class="text-xs text-gray-500 mt-0.5">AI teacher, 8-lesson course with saved progress, and a drill ladder from hand rankings to full hands played to showdown.</p>
</div>
<span class="text-emerald-400 flex-shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path fill-rule="evenodd" d="M16.28 11.47a.75.75 0 010 1.06l-7.5 7.5a.75.75 0 01-1.06-1.06L14.69 12 7.72 5.03a.75.75 0 011.06-1.06l7.5 7.5z" clip-rule="evenodd"/></svg></span>
</button>
<button onclick="startOpponents()" class="w-full bg-purple-950/40 border border-purple-800/70 rounded-xl p-4 flex items-center justify-between gap-3 hover:bg-purple-900/40 transition text-left">
<div>
<p class="text-sm font-semibold text-purple-400">Opponent profiles <span class="text-[10px] font-semibold text-purple-300 border border-purple-700 rounded px-1 align-middle">Premium</span></p>
<p class="text-xs text-gray-500 mt-0.5">Tendency reads on the regulars you name in your logged hands - who's loose, who bluffs, who never folds, and how to adjust.</p>
</div>
<span class="text-purple-400 flex-shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5"><path fill-rule="evenodd" d="M16.28 11.47a.75.75 0 010 1.06l-7.5 7.5a.75.75 0 01-1.06-1.06L14.69 12 7.72 5.03a.75.75 0 011.06-1.06l7.5 7.5z" clip-rule="evenodd"/></svg></span>
</button>`;
html += await weeklyCardHtml();
}
if (open) {
const bin = open.buyins || 0;
html += `<div class="bg-emerald-900/30 border border-emerald-800 rounded-xl p-4 space-y-1">
<div class="flex items-center gap-2">
<div class="w-2 h-2 bg-emerald-500 rounded-full pulse-green"></div>
<span class="text-xs font-semibold text-emerald-400">Session open</span>
${bin > 0 ? `<span class="ml-auto text-xs text-emerald-400">${fmtAmt(bin, open.units)} in</span>` : ''}
</div>
<p class="text-xs text-gray-500">Log hands. Say "done" when you're ready and confirm your buy-in and cash-out to close.</p>
</div>`;
}
if (closed.length > 0) {
if (totalBuyins > 0) {
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Money</h3>
<div class="grid grid-cols-2 gap-3">
<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">$${totalBuyins.toFixed(2)}</p><p class="text-xs text-gray-500">Total buy-ins</p></div>
<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">$${totalCashouts.toFixed(2)}</p><p class="text-xs text-gray-500">Total cash-outs</p></div>
<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold ${roi >= 0? 'text-emerald-400': 'text-red-400'}">${roiStr}</p><p class="text-xs text-gray-500">ROI</p></div>
<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">$${(totalBuyins / moneyClosed.length).toFixed(2)}</p><p class="text-xs text-gray-500">Avg buy-in</p></div>
</div>
</div>`;
}
if (closed.length >= 2) {
const chartSessions = closed.slice(0, 10).reverse();
const maxAbs = Math.max(1, ...chartSessions.map(s => Math.abs(s.profit || 0)));
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-3">
<h3 class="text-sm font-semibold text-gray-300">Profit trend</h3>
<div class="flex items-end gap-1 h-20">
${chartSessions.map(s => {
const p = s.profit || 0;
const pct = Math.max(4, Math.round((Math.abs(p) / maxAbs) * 100));
const color = p >= 0 ? 'bg-emerald-500' : 'bg-red-500';
const d = fmtSessionDate(s.closed_at || s.created_at, {month:'short', day:'numeric'});
return `<div class="flex-1 flex flex-col items-center gap-0.5 h-full justify-end" title="${d}: ${p >= 0 ? '+' : ''}$${p.toFixed(2)}"><div class="w-full ${color} rounded-sm" style="height:${pct}%"></div></div>`;
}).join('')}
</div>
</div>`;
}
const allSessions = closed.slice().sort((a, b) => new Date(b.closed_at || b.created_at) - new Date(a.closed_at || a.created_at));
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-3">
<div class="flex items-center justify-between">
<h3 class="text-sm font-semibold text-gray-300">All sessions</h3>
<button onclick="openAddPastSession()" class="text-xs text-emerald-400 hover:text-emerald-300 transition">Add past session</button>
</div>
${allSessions.map(s => {
const d = fmtSessionDate(s.closed_at || s.created_at);
const p = s.profit || 0;
const label = s.label ? escH(s.label) + ' \u00b7 ' : '';
const out = s.cashout !== null && s.cashout !== undefined ? s.cashout : (s.buyins || 0) + p;
return `<button onclick="openSession(${s.id}, 'stats-view')" class="w-full flex justify-between items-center gap-2 text-xs text-left hover:bg-black/40 rounded-lg px-2 py-1 -mx-2 transition">
<span class="text-gray-400 truncate">${label}${d}</span>
<span class="flex items-center gap-2 flex-shrink-0"><span class="text-gray-500">${fmtAmt(s.buyins || 0, s.units)} in \u00b7 ${fmtAmt(out, s.units)} out</span><span class="font-semibold ${p >= 0? 'text-emerald-400': 'text-red-400'}">${fmtSigned(p, s.units)}</span></span>
</button>`;
}).join('')}
</div>`;
}

const topHands = Object.entries(hands).sort((a, b) => b[1] - a[1]).slice(0, 5);
if (topHands.length > 0) {
const maxH = topHands[0][1];
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-3">
<h3 class="text-sm font-semibold text-gray-300">Most frequent hands</h3>
${topHands.map(([h, c]) => `<div class="space-y-1"><div class="flex justify-between text-xs"><span class="text-emerald-400 font-bold">${h}</span><span class="text-gray-500">${c}</span></div><div class="w-full bg-black rounded-full"><div class="bar bg-emerald-500" style="width: ${Math.round((c / maxH) * 100)}%"></div></div></div>`).join('')}
</div>`;
}

const actionOrder = ['fold', 'call', 'raise', '3-bet', 'check', 'all-in'];
const actionColors = { fold: 'bg-gray-500', call: 'bg-blue-500', raise: 'bg-emerald-500', '3-bet': 'bg-purple-500', check: 'bg-gray-400', 'all-in': 'bg-red-500' };
const actionEntries = actionOrder.filter(a => actions[a]);
if (actionEntries.length > 0) {
const maxA = Math.max(...actionEntries.map(a => actions[a]));
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-3">
<h3 class="text-sm font-semibold text-gray-300">Actions</h3>
${actionEntries.map(a => `<div class="space-y-1"><div class="flex justify-between text-xs"><span class="capitalize text-gray-300">${a}</span><span class="text-gray-500">${actions[a]}</span></div><div class="w-full bg-black rounded-full"><div class="bar ${actionColors[a] || 'bg-gray-500'}" style="width: ${Math.round((actions[a] / maxA) * 100)}%"></div></div></div>`).join('')}
</div>`;
}
el.innerHTML = html;
}
async function logResult(entryId, result) {
const { data: { session } } = await sb.auth.getSession();
if (!session) return;
const amtInput = document.getElementById('amt-' + entryId);
const amount = amtInput && amtInput.value? parseFloat(amtInput.value): null;
try {
await fetch('/api/result', {
method: 'POST',
headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + session.access_token },
body: JSON.stringify({ id: entryId, result, amount })
});
cachedHistory = null;
loadHistory();
} catch {}
}

const chatbox = document.getElementById('chatbox');
const input = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');

function appendMessage(text, isUser) {
const w = document.createElement('div'); w.className = isUser? 'flex justify-end': 'flex justify-start';
const b = document.createElement('div');
b.className = isUser? 'bg-emerald-600 text-white px-4 py-2.5 rounded-2xl rounded-tr-sm text-sm max-w-[85%] shadow-sm break-words whitespace-pre-wrap': 'bg-[#1a1a1a] text-gray-200 px-4 py-2.5 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm break-words whitespace-pre-wrap';
b.textContent = text; w.appendChild(b); chatbox.appendChild(w); chatbox.scrollTop = chatbox.scrollHeight; return b;
}
function appendTyping(chatbox) {
const w = document.createElement('div'); w.className = 'flex justify-start';
const b = document.createElement('div');
b.className = 'bg-[#1a1a1a] px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm';
const d = document.createElement('div'); d.className = 'typing-dots'; d.innerHTML = '<span></span><span></span><span></span>';
b.appendChild(d); w.appendChild(b); chatbox.appendChild(w); chatbox.scrollTop = chatbox.scrollHeight; return b;
}

function appendUpgradeCard(kind, msg, bullets) {
const w = document.createElement('div'); w.className = 'flex justify-start';
const b = document.createElement('div');
b.className = 'bg-neutral-900/70 border border-neutral-800 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm overflow-hidden';
const head = document.createElement('p'); head.className = 'px-4 pt-3 text-xs font-semibold text-emerald-400 uppercase tracking-wide';
head.textContent = 'Free ' + (kind === 'recap' ? 'recap' : kind) + ' used up';
b.appendChild(head);
const body = document.createElement('p'); body.className = 'mt-1 px-4 text-gray-200 whitespace-pre-wrap'; body.textContent = msg;
b.appendChild(body);
if (bullets && bullets.length) {
const ul = document.createElement('ul'); ul.className = 'mt-2 px-4 space-y-1';
bullets.forEach((x) => { const li = document.createElement('li'); li.className = 'flex items-start gap-2 text-gray-300'; const s = document.createElement('span'); s.className = 'text-emerald-400'; s.textContent = '+'; const t = document.createElement('span'); t.textContent = x; li.appendChild(s); li.appendChild(t); ul.appendChild(li); });
b.appendChild(ul);
}
if (kind === 'recap') { const fb = document.createElement('p'); fb.className = 'mt-2 px-4 text-xs text-gray-500'; fb.textContent = 'Your free recap resets at midnight. Pro users get unlimited recap.'; b.appendChild(fb); }
const row = document.createElement('div'); row.className = 'mt-3 px-4 pb-3 flex items-center gap-2';
const btn = document.createElement('button'); btn.className = 'bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition'; btn.textContent = 'See plans'; btn.onclick = showPlanModal;
const no = document.createElement('button'); no.className = 'text-gray-500 hover:text-gray-300 text-xs px-2 py-1.5'; no.textContent = 'Not now'; no.onclick = () => { localStorage.setItem('aihc_card_dismissed_' + kind, '1'); w.remove(); };
row.appendChild(btn); row.appendChild(no); b.appendChild(row);
w.appendChild(b); chatbox.appendChild(w); chatbox.scrollTop = chatbox.scrollHeight;
}
function appendTrialEndCard() {
const chatbox = document.getElementById('chatbox');
if (!chatbox) return;
const w = document.createElement('div'); w.className = 'flex justify-start';
const b = document.createElement('div');
b.className = 'bg-neutral-900/70 border border-neutral-800 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm overflow-hidden';
const head = document.createElement('p'); head.className = 'px-4 pt-3 text-xs font-semibold text-amber-400 uppercase tracking-wide'; head.textContent = 'Your free trial ended';
b.appendChild(head);
const body = document.createElement('p'); body.className = 'mt-1 px-4 text-gray-200'; body.textContent = 'The Free plan still works - 5 coach chats, 10 tracked hands, and 1 recap a day. Pro brings back unlimited coaching, nightly recap, and session import.';
b.appendChild(body);
const row = document.createElement('div'); row.className = 'mt-3 px-4 pb-3 flex items-center gap-2';
const btn = document.createElement('button'); btn.className = 'bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition'; btn.textContent = 'See plans'; btn.onclick = showPlanModal;
const no = document.createElement('button'); no.className = 'text-gray-500 hover:text-gray-300 text-xs px-2 py-1.5'; no.textContent = 'Not now'; no.onclick = () => w.remove();
row.appendChild(btn); row.appendChild(no); b.appendChild(row);
w.appendChild(b); chatbox.appendChild(w); chatbox.scrollTop = chatbox.scrollHeight;
}
function exitReview() {
if (!reviewActive) return;
reviewActive = false;
reviewHistory = [];
refreshSessionBanner();
renderQuickChips();
setHeaderTitle();
}
function exitDrill() {
if (!drillActive) return;
drillActive = false;
drillHistory = [];
refreshSessionBanner();
renderQuickChips();
setHeaderTitle();
}
function exitOpponents() {
if (!oppActive) return;
oppActive = false;
oppHistory = [];
refreshSessionBanner();
renderQuickChips();
setHeaderTitle();
}
function exitLearn() {
if (!learnActive) return;
learnActive = false;
learnHistory = [];
refreshSessionBanner();
renderQuickChips();
setHeaderTitle();
}
function exitLadder() {
if (!ladderActive) return;
ladderActive = false;
ladderHistory = [];
refreshSessionBanner();
renderQuickChips();
setHeaderTitle();
}
function clearSpecialModes() {
recapActive = false;
reviewActive = false;
reviewHistory = [];
drillActive = false;
drillHistory = [];
oppActive = false;
oppHistory = [];
learnActive = false;
learnHistory = [];
ladderActive = false;
ladderHistory = [];
}
const LADDER_NAMES = { 1: 'Hand rankings', 2: 'Preflop basics', 3: 'Flop decisions', 4: 'Turn and river', 5: 'Full hand' };
async function startLearn(topic) {
clearSpecialModes();
learnActive = true;
learnHistory = [];
const chatbox = document.getElementById('chatbox');
chatbox.innerHTML = `<div class="flex items-start"><div class="bg-emerald-900/40 border border-emerald-800 text-gray-100 px-4 py-3 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm">Learn mode - I'm your poker teacher. I'll start at your level, teach one idea at a time in plain language, and check your understanding as we go. This is study, not live-play advice.</div></div>`;
const banner = document.getElementById('session-banner');
banner.innerHTML = `<div class="bg-emerald-900/30 border border-emerald-800 rounded-xl px-3 py-2 flex items-center gap-2">
<span class="text-xs font-semibold text-emerald-400">Learn poker</span>
<span class="text-[10px] font-semibold text-emerald-300 border border-emerald-700 rounded px-1">Free</span>
<button onclick="openCourse()" class="ml-auto text-xs text-gray-400 hover:text-emerald-400">course</button>
<button onclick="exitLearn()" class="text-xs text-gray-400 hover:text-emerald-400">exit</button>
</div>`;
banner.classList.remove('hidden');
document.getElementById('quick-chips').classList.add('hidden');
setActiveTab(tabChat);
chatView.classList.remove('hidden');
setHeaderTitle();
const inp = document.getElementById('user-input');
inp.placeholder = 'Ask your teacher...';
inp.value = topic || "Hi, I want to learn poker for a friendly home game.";
document.getElementById('chat-form').requestSubmit();
}
async function startLadder(level) {
clearSpecialModes();
ladderActive = true;
ladderHistory = [];
ladderLevel = Math.min(5, Math.max(1, parseInt(level, 10) || 1));
const chatbox = document.getElementById('chatbox');
chatbox.innerHTML = `<div class="flex items-start"><div class="bg-teal-900/40 border border-teal-800 text-gray-100 px-4 py-3 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm">Drill ladder level ${ladderLevel}: ${LADDER_NAMES[ladderLevel]}. Every hand plays street by street to showdown - make your call on each street, and I'll grade your full line at the end.</div></div>`;
const banner = document.getElementById('session-banner');
banner.innerHTML = `<div class="bg-teal-900/30 border border-teal-800 rounded-xl px-3 py-2 flex items-center gap-2">
<span class="text-xs font-semibold text-teal-400">Drill ladder · level ${ladderLevel}</span>
<span class="text-[10px] font-semibold text-teal-300 border border-teal-700 rounded px-1">Free</span>
<button onclick="exitLadder()" class="ml-auto text-xs text-gray-400 hover:text-teal-400">exit</button>
</div>`;
banner.classList.remove('hidden');
document.getElementById('quick-chips').classList.add('hidden');
setActiveTab(tabChat);
chatView.classList.remove('hidden');
setHeaderTitle();
const inp = document.getElementById('user-input');
inp.placeholder = 'Your play...';
inp.value = 'Deal me in at level ' + ladderLevel + ' (' + LADDER_NAMES[ladderLevel] + ').';
document.getElementById('chat-form').requestSubmit();
}
async function startOpponents() {
if (oppActive) return;
recapActive = false;
reviewActive = false;
reviewHistory = [];
drillActive = false;
drillHistory = [];
learnActive = false;
learnHistory = [];
ladderActive = false;
ladderHistory = [];
oppActive = true;
oppHistory = [];
const chatbox = document.getElementById('chatbox');
chatbox.innerHTML = `<div class="flex items-start"><div class="bg-purple-900/40 border border-purple-800 text-gray-100 px-4 py-3 rounded-2xl rounded-tl-sm text-sm max-w-[85%] shadow-sm">Opponent profiles - I'll read your logged hands and profile the regulars you name: who's loose, who bluffs, who never folds, and how to adjust against each.</div></div>`;
const banner = document.getElementById('session-banner');
banner.innerHTML = `<div class="bg-purple-900/30 border border-purple-800 rounded-xl px-3 py-2 flex items-center gap-2">
<span class="text-xs font-semibold text-purple-400">Opponent profiles</span>
<span class="text-[10px] font-semibold text-purple-300 border border-purple-700 rounded px-1">Premium</span>
<button onclick="exitOpponents()" class="ml-auto text-xs text-gray-400 hover:text-purple-400">exit</button>
</div>`;
banner.classList.remove('hidden');
document.getElementById('quick-chips').classList.add('hidden');
setActiveTab(tabChat);
chatView.classList.remove('hidden');
const inp = document.getElementById('user-input');
inp.placeholder = 'Ask about an opponent...';
inp.value = 'Profile my regular opponents from my logged hands. What are their tendencies and how should I adjust?';
document.getElementById('chat-form').requestSubmit();
}
async function sendMessage(e) {
e.preventDefault(); const text = input.value.trim(); if (!text) return;
appendMessage(text, true); input.value = ''; input.disabled = true; sendBtn.disabled = true;
const lb = appendTyping(chatbox);
const { data: { session } } = await sb.auth.getSession();
const mode = recapActive ? 'recap' : reviewActive ? 'review' : drillActive ? 'drill' : oppActive ? 'opponents' : learnActive ? 'learn' : ladderActive ? 'ladder' : currentMode;
const body = { message: text, mode, units: currentUnits };
if (mode === 'coach' && deepActive) body.deep = true;
if (recapActive && recapSessionId) body.session_id = recapSessionId;
if (reviewActive) body.history = reviewHistory;
if (drillActive) body.history = drillHistory;
if (oppActive) body.history = oppHistory;
if (learnActive) body.history = learnHistory;
if (ladderActive) { body.history = ladderHistory; body.level = ladderLevel; }
try {
const h = {'Content-Type': 'application/json'}; if (session) h['Authorization'] = 'Bearer ' + session.access_token;
const res = await fetch('/api/chat', { method: 'POST', headers: h, body: JSON.stringify(body) });
const data = await res.json();
if (data.quota) {
if (recapActive) { recapActive = false; recapSessionId = null; refreshSessionBanner(); renderQuickChips(); }
if (reviewActive) exitReview();
if (drillActive) exitDrill();
if (oppActive) exitOpponents();
if (learnActive) exitLearn();
if (ladderActive) exitLadder();
if (data.quota === 'learn' || data.quota === 'ladder') lb.textContent = data.reply || data.error || 'No response.';
else if (localStorage.getItem('aihc_card_dismissed_' + data.quota)) lb.textContent = data.reply || data.error || 'No response.';
else { lb.remove(); appendUpgradeCard(data.quota, data.reply, data.bullets); }
} else {
lb.textContent = data.reply || data.error || 'No response.';
if (data.reply && !data.error) {
const hist = reviewActive ? reviewHistory : drillActive ? drillHistory : oppActive ? oppHistory : learnActive ? learnHistory : ladderActive ? ladderHistory : null;
if (hist) hist.push({ role: 'user', content: text }, { role: 'assistant', content: data.reply });
}
}
if (!recapActive && !reviewActive && !drillActive && !oppActive && !learnActive && !ladderActive) cachedHistory = null;
if (data.paywall) {
if (data.paywall === 'deep') { deepActive = false; localStorage.setItem('aihc_deep_analysis', '0'); updateDeepToggle(); }
if (recapActive) { recapActive = false; recapSessionId = null; refreshSessionBanner(); renderQuickChips(); }
if (reviewActive) exitReview();
if (drillActive) exitDrill();
if (oppActive) exitOpponents();
if (learnActive) exitLearn();
if (ladderActive) exitLadder();
showPlanModal();
}
if (data.reply && data.reply.includes('Session closed') && !recapActive && !reviewActive && !drillActive && !oppActive && !learnActive && !ladderActive) {
checkSession();
offerRecap();
}
if (recapActive && data.recap_session_id) recapSessionId = data.recap_session_id;
refreshSessionBanner();
refreshUsage();
} catch { lb.textContent = 'Error: Could not reach the server.'; }
finally { input.disabled = false; sendBtn.disabled = false; input.blur(); setTimeout(() => { chatbox.scrollTop = chatbox.scrollHeight; }, 100); }
}
var nav = document.getElementById('bottom-nav');
var kbInput = document.getElementById('user-input');
var kbFooter = document.getElementById('chat-footer');
function hideNav() { nav.classList.add('hidden'); kbFooter.classList.add('kb-open'); }
function showNav() { nav.classList.remove('hidden'); kbFooter.classList.remove('kb-open'); }
kbInput.addEventListener('focus', hideNav);
kbInput.addEventListener('blur', function() { setTimeout(showNav, 250); });
setupShotInput();

async function authedFetch(path, opts) {
const { data: { session } } = await sb.auth.getSession();
if (!session) return null;
const headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + session.access_token };
const res = await fetch(path, Object.assign({ headers: headers }, opts || {}));
return res.json();
}
function money(x) {
if (x === null || x === undefined) return '-';
const v = Math.round(x * 100) / 100;
return (v >= 0 ? '+' : '') + '$' + v.toFixed(2);
}
function statGrid(stats, omitBest) {
if (!stats || stats.nights === 0) return '<p class="text-xs text-gray-500 text-center py-4">No completed sessions yet.</p>';
let html = '<div class="grid grid-cols-2 gap-2">';
const winRate = stats.win_rate === null ? '-' : stats.win_rate + '%';
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-emerald-400">${stats.nights}</p><p class="text-xs text-gray-500">Nights</p></div>`;
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold ${stats.total_profit >= 0 ? 'text-emerald-400' : 'text-red-400'}">${money(stats.total_profit)}</p><p class="text-xs text-gray-500">Total profit</p></div>`;
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-amber-400">${winRate}</p><p class="text-xs text-gray-500">Win rate</p></div>`;
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold ${stats.avg_profit >= 0 ? 'text-emerald-400' : 'text-red-400'}">${money(stats.avg_profit)}</p><p class="text-xs text-gray-500">Avg / night</p></div>`;
if (!omitBest) {
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">${money(stats.best_night)}</p><p class="text-xs text-gray-500">Best night</p></div>`;
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">${stats.streak}</p><p class="text-xs text-gray-500">Win streak</p></div>`;
}
html += '</div>';
if (stats.total_buyins) {
html += `<div class="grid grid-cols-2 gap-2">`;
const roi = stats.roi === null || stats.roi === undefined ? '-' : stats.roi + '%';
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">${money(stats.total_buyins)}</p><p class="text-xs text-gray-500">Buy-ins</p></div>`;
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">${money(stats.total_cashouts)}</p><p class="text-xs text-gray-500">Cashouts</p></div>`;
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold ${stats.roi >= 0 ? 'text-emerald-400' : 'text-red-400'}">${roi}</p><p class="text-xs text-gray-500">ROI</p></div>`;
html += `<div class="bg-black rounded-lg p-3 text-center"><p class="text-xl font-bold text-gray-300">${money(stats.total_buyins / stats.nights)}</p><p class="text-xs text-gray-500">Avg buy-in</p></div>`;
html += '</div>';
}
return html;
}
let mySocial = null;
function escH(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function toggleGameForm() { const f = document.getElementById('game-form'); if (f) f.classList.toggle('hidden'); }
async function createGame() {
const btn = document.getElementById('game-create-btn');
const status = document.getElementById('game-status');
if (!btn || !status) return;
const invites = Array.from(document.querySelectorAll('#game-invite-list input:checked')).map(i => i.value);
btn.disabled = true;
status.textContent = 'Creating...';
try {
const res = await authedFetch('/api/games', { method: 'POST', body: JSON.stringify({ name: document.getElementById('game-name').value.trim(), happened_at: document.getElementById('game-date').value, invites: invites }) });
if (res && res.error) { status.textContent = res.error; btn.disabled = false; return; }
toggleGameForm();
document.getElementById('game-name').value = '';
document.getElementById('game-date').value = '';
status.textContent = '';
loadGames();
} catch (e) { status.textContent = 'Could not create right now.'; }
finally { btn.disabled = false; }
}
function gameCard(g) {
const dateStr = g.happened_at || new Date(g.created_at).toLocaleDateString();
const isHost = g.host.user_id === g.you;
const name = escH(g.name || 'Game night');
let h = `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<div class="flex items-center justify-between gap-2">
<h3 class="text-sm font-semibold text-gray-200 truncate">${name}</h3>
<span class="text-xs text-gray-500 flex-shrink-0">${dateStr}</span>
</div>
<div class="text-xs text-gray-500">host: <span class="text-gray-300">${g.host.username}</span></div>
<div class="space-y-1.5 pt-1">`;
for (const p of g.players) {
const tag = p.you ? ' <span class="text-emerald-400 text-xs">(you)</span>' : '';
if (p.status === 'pending') {
h += `<div class="flex items-center justify-between gap-2 text-sm">
<span class="text-gray-300 truncate">${escH(p.username)}${tag}<span class="text-xs text-gray-600 ml-1">invited</span></span>`;
if (p.you) h += `<span class="flex gap-2 flex-shrink-0"><button onclick="gameAction('${g.id}','join')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1 rounded-lg transition">Join</button><button onclick="gameAction('${g.id}','decline')" class="text-gray-500 text-xs px-2 py-1">Decline</button></span>`;
else if (isHost) h += `<button onclick="gameAction('${g.id}','remove','${p.user_id}')" class="text-xs text-gray-500 hover:text-red-400 flex-shrink-0">remove</button>`;
h += `</div>`;
} else if (p.status === 'accepted') {
if (p.profit !== null) {
h += `<div class="flex items-center justify-between gap-2 text-sm">
<span class="text-gray-200 truncate"><span class="font-semibold text-gray-400">${p.rank != null ? p.rank + '.' : ''}</span> ${escH(p.username)}${tag}</span>
<span class="font-mono font-semibold flex-shrink-0 ${p.profit >= 0 ? 'text-emerald-400' : 'text-red-400'}">${p.profit >= 0 ? '+' : ''}$${p.profit.toFixed(2)}</span>
</div>`;
} else {
const canAdd = (p.you || isHost);
h += `<div class="flex items-center justify-between gap-2 text-sm">
<span class="text-gray-400 truncate">${escH(p.username)}${tag}</span>
<span class="text-xs text-gray-600 flex-shrink-0">${p.you ? 'waiting for you' : 'waiting'}</span>
${canAdd ? `<button onclick="enterGameResult('${g.id}','${p.user_id}')" class="bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-1 rounded-lg transition flex-shrink-0">add result</button>` : ''}
</div>`;
}
} else {
h += `<div class="flex items-center justify-between text-sm"><span class="text-gray-500 truncate">${escH(p.username)}</span><span class="text-xs text-gray-600 flex-shrink-0">declined</span></div>`;
}
}
if (isHost && g.status === 'open') {
h += `<div class="flex gap-2 pt-1">
<button onclick="invitePlayer('${g.id}')" class="flex-1 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition">Invite friend</button>
<button onclick="gameAction('${g.id}','close')" class="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs font-semibold px-3 py-1.5 rounded-lg transition">Close the night</button>
</div>`;
}
return h + '</div></div>';
}
async function loadGames() {
const holder = document.getElementById('games-holder');
if (!holder) return;
const data = await authedFetch('/api/games');
if (!data || data.error) { holder.innerHTML = '<p class="text-xs text-red-400 py-2">' + ((data && data.error) || 'Could not load.') + '</p>'; return; }
const games = data.games || [];
if (games.length === 0) { holder.innerHTML = ''; return; }
const active = games.filter(g => g.status === 'open');
const past = games.filter(g => g.status === 'closed');
let h = active.map(gameCard).join('');
if (past.length > 0) {
h += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Past nights</h3>
${past.slice(0, 5).map(g => `<div class="flex items-center justify-between text-xs py-0.5">
<span class="text-gray-400 truncate">${escH(g.name || 'Game night')}</span>
<span class="text-gray-600 flex-shrink-0">${g.happened_at || new Date(g.created_at).toLocaleDateString()}</span>
</div>`).join('')}
</div>`;
}
holder.innerHTML = h;
}
async function gameAction(gameId, action, userId) {
const path = (action === 'join' || action === 'decline') ? 'join' : action;
const body = (action === 'join' || action === 'decline') ? { action: action } : {};
if ((action === 'remove' || action === 'close') && userId) body.user_id = userId;
const res = await authedFetch('/api/games/' + gameId + '/' + path, { method: 'POST', body: JSON.stringify(body) });
if (res && res.error) { alert(res.error); return; }
loadGames();
}
async function invitePlayer(gameId) {
const uname = prompt('Friend username to invite:');
if (!uname) return;
const res = await authedFetch('/api/games/' + gameId + '/invite', { method: 'POST', body: JSON.stringify({ username: uname.trim().toLowerCase() }) });
if (res && res.error) { alert(res.error); return; }
loadGames();
}
async function enterGameResult(gameId, userId) {
const binStr = prompt('Buy-in total ($):', '5');
if (binStr === null) return;
const bin = parseFloat(binStr);
if (isNaN(bin) || bin < 0) { alert('Enter a valid buy-in.'); return; }
const outStr = prompt('Cash-out total ($) - or type a net like +20 or -15:', '');
if (outStr === null) return;
let payload;
const t = outStr.trim();
if (/^[+-]/.test(t)) {
const p = parseFloat(t);
if (isNaN(p)) { alert('Enter a valid result.'); return; }
payload = { buyin: bin, profit: p };
} else {
const co = parseFloat(t);
if (isNaN(co) || co < 0) { alert('Enter a valid cash-out.'); return; }
payload = { buyin: bin, cashout: co };
}
payload.user_id = userId;
const res = await authedFetch('/api/games/' + gameId + '/result', { method: 'POST', body: JSON.stringify(payload) });
if (res && res.error) { alert(res.error); return; }
loadGames();
}
async function loadSocial() {
const el = document.getElementById('social-view');
viewSkeleton('social-view', ['h-28', 'h-24', 'h-16']);
const data = await authedFetch('/api/friends');
if (!data || data.error) { el.innerHTML = '<p class="text-sm text-red-400 text-center py-8">' + ((data && data.error) || 'Could not load.') + '</p>'; return; }
mySocial = data;
let html = '';
const friendChecks = (data.friends || []).length > 0
? data.friends.map(u => `<label class="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" value="${u.username}" class="accent-emerald-500">${u.username}</label>`).join('')
: '<p class="text-xs text-gray-600">No friends yet - add one above to invite them.</p>';
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<div class="flex items-center justify-between">
<h3 class="text-sm font-semibold text-gray-300">Game nights</h3>
<button onclick="toggleGameForm()" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition">New game</button>
</div>
<p class="text-xs text-gray-500">Start a table for tonight - friends join, everyone logs their result, and the night ranks the whole table.</p>
<div id="game-form" class="hidden space-y-3 pt-2">
<div>
<p class="text-xs text-gray-400 mb-1">Name (optional)</p>
<input id="game-name" type="text" placeholder="e.g. Friday 1/2 at my place" class="w-full bg-black text-gray-200 text-sm rounded-lg px-3 py-2.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-600">
</div>
<div>
<p class="text-xs text-gray-400 mb-1">Date (optional)</p>
<input id="game-date" type="date" class="w-full bg-black text-gray-200 text-sm rounded-lg px-3 py-2.5 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500">
</div>
<div>
<p class="text-xs text-gray-400 mb-1">Invite friends</p>
<div id="game-invite-list" class="space-y-1.5">${friendChecks}</div>
</div>
<button id="game-create-btn" onclick="createGame()" class="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2.5 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed">Create game night</button>
<p id="game-status" class="text-xs text-gray-400"></p>
</div>
</div>`;
html += `<div id="games-holder"></div>`;
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<div class="flex items-center justify-between">
<h3 class="text-sm font-semibold text-gray-300">You</h3>
<button onclick="setUsername()" class="text-xs text-gray-400 hover:text-emerald-400">edit</button>
</div>
<p class="text-sm text-emerald-400 font-bold">${data.username}</p>
${statGrid(data.stats)}
</div>`;
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Add a friend</h3>
<div class="flex items-center gap-2">
<input id="friend-username" type="text" placeholder="Username" class="flex-1 bg-black text-gray-100 text-sm rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-emerald-500 border border-neutral-800 placeholder-gray-600" />
<button onclick="sendFriendRequest()" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2.5 rounded-lg transition">Add</button>
</div>
<p id="friend-error" class="text-xs text-red-400 hidden"></p>
</div>`;
if (data.incoming && data.incoming.length > 0) {
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Friend requests</h3>
${data.incoming.map(u => `<div class="flex items-center justify-between text-sm">
<span class="text-gray-200">${u.username}</span>
<button onclick="friendAction('${u.user_id}', 'accept')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition">Accept</button>
</div>`).join('')}
</div>`;
}
if (data.outgoing && data.outgoing.length > 0) {
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Pending sent</h3>
${data.outgoing.map(u => `<div class="flex items-center justify-between text-sm"><span class="text-gray-500">${u.username}</span><span class="text-xs text-gray-600">requested</span></div>`).join('')}
</div>`;
}
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Friends</h3>
${data.friends && data.friends.length > 0 ? data.friends.map(u => `<div class="flex items-center justify-between text-sm gap-2">
<button onclick="viewProfile('${u.username}')" class="text-gray-200 hover:text-emerald-400 text-left font-medium">${u.username}</button>
<button onclick="friendAction('${u.user_id}', 'remove')" class="text-xs text-gray-500 hover:text-red-400">remove</button>
</div>`).join('') : '<p class="text-sm text-gray-500 text-center py-3">No friends yet. Add one by username above.</p>'}
</div>`;
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Friend leaderboard</h3>
<p class="text-xs text-gray-500">Ranks you and your friends by profit - tap the period to compare this week, month, year, or all time. Sessions only - no hand data is shared.</p>
<div id="leaderboard-holder"></div>
</div>`;
html += `<div id="discord-card" class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Discord</h3>
<p class="text-xs text-gray-500">Join the table, ask about hands, and post your nights to the community server.</p>
<div id="discord-body" class="space-y-2">
<p class="text-xs text-gray-400">Loading...</p>
</div>
</div>`;
el.innerHTML = html;
loadGames();
loadLeaderboard();
loadDiscordCard();
}
async function loadDiscordCard() {
const el = document.getElementById('discord-body');
if (!el) return;
const config = await authedFetch('/api/discord/config');
const link = await authedFetch('/api/discord/link');
const data = await authedFetch('/api/discord/widget');
if (!config || !config.enabled) { el.innerHTML = '<p class="text-xs text-gray-500">Discord sharing isn\'t configured by the owner yet.</p>'; return; }
let html = '';
if (data && data.ok && (data.members || 0) >= DISCORD_MIN_VISIBLE_MEMBERS) {
const n = data.members || 0;
html += `<p class="text-xs text-emerald-400"><span class="inline-block w-2 h-2 bg-emerald-500 rounded-full mr-1.5 pulse-green"></span>${n.toLocaleString()} players here</p>`;
if (data.online > 0) html += `<p class="text-xs text-gray-400">${data.online} at the table right now</p>`;
}
if (link && link.linked) {
html += `<p class="text-xs text-gray-400">Connected as <span class="text-[#5865F2] font-semibold">@${link.username}</span></p>`;
html += `<button onclick="shareTonight()" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded-lg transition">Share my latest night</button>`;
} else {
html += `<button onclick="startDiscordLink()" class="bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs font-semibold px-4 py-2 rounded-lg transition">Connect Discord</button>`;
}
const invite = (data && data.invite) || 'https://discord.gg/5VMkqxsmJ6';
html += `<a href="${invite}" target="_blank" rel="noopener" class="inline-block bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs font-semibold px-4 py-2 rounded-lg transition">Join Discord</a>`;
if (data && !data.ok) html += '<p class="text-[10px] text-gray-600">Server counts unavailable right now - the community is still firing up.</p>';
el.innerHTML = html;
}
async function startDiscordLink() {
const config = await authedFetch('/api/discord/config');
if (!config || !config.client_id) { alert('Discord sharing isn\'t configured yet.'); return; }
const state = Math.random().toString(36).slice(2);
localStorage.setItem('discord_state', state);
const redirect = encodeURIComponent(window.location.origin + '/');
window.location.href = 'https://discord.com/api/oauth2/authorize?client_id=' + config.client_id + '&response_type=code&redirect_uri=' + redirect + '&scope=identify&state=' + state;
}
async function shareTonight() {
const data = await authedFetch('/api/discord/share', { method: 'POST', body: JSON.stringify({ tz: new Date().getTimezoneOffset() }) });
if (data && data.error) { alert(data.error); return; }
const s = document.getElementById('discord-body');
if (s) s.innerHTML = '<p class="text-emerald-400">Posted! Check your Discord channel.</p>';
setTimeout(() => { loadDiscordCard(); }, 3000);
}
async function handleDiscordCallback() {
const params = new URLSearchParams(window.location.search);
const code = params.get('code');
const state = params.get('state');
if (!code || !state) return false;
if (state !== localStorage.getItem('discord_state')) { history.replaceState(null, '', window.location.pathname); return false; }
localStorage.removeItem('discord_state');
const { data: { session } } = await sb.auth.getSession();
if (!session) { history.replaceState(null, '', window.location.pathname); alert('Sign in first, then connect Discord.'); return true; }
const data = await authedFetch('/api/discord/link', { method: 'POST', body: JSON.stringify({ code, redirect_uri: window.location.origin + '/' }) });
history.replaceState(null, '', window.location.pathname);
if (data && data.ok) alert('Connected to Discord as @' + data.username);
else alert((data && data.error) || 'Could not connect Discord.');
return true;
}
async function openSession(sid, targetId) {
const el = document.getElementById(targetId);
el.innerHTML = '<div class="space-y-4 view-in"><div class="loading-skeleton h-24"></div><div class="loading-skeleton h-48"></div></div>';
const data = await authedFetch('/api/session?id=' + sid);
if (!data || data.error) { el.innerHTML = '<p class="text-sm text-red-400 text-center py-8">' + ((data && data.error) || 'Not found.') + '</p>'; return; }
const s = data.session;
const dateOnly = sessionDateParts(s.closed_at || s.created_at);
const d = new Date(s.closed_at || s.created_at);
const dateStr = dateOnly ? fmtSessionDate(s.closed_at || s.created_at) : d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
const cashOutVal = s.cashout !== null && s.cashout !== undefined ? s.cashout : (s.buyins_total || 0) + (s.profit || 0);
const p = s.profit || 0;
const pStr = fmtSigned(p, s.units);
let html = `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<button onclick="relaunchTab('${targetId}')" class="text-xs text-gray-400 hover:text-emerald-400">&larr; Back</button>
<div class="flex items-center justify-between pt-1">
<h2 class="text-base font-bold text-gray-200">${s.label || 'Session'}</h2>
<span class="text-xs text-gray-500">${dateStr}</span>
</div>
<div class="grid grid-cols-4 gap-2 mt-2">
<div class="bg-black rounded-lg p-2 text-center"><p class="text-sm font-bold ${p >= 0? 'text-emerald-400': 'text-red-400'}">${pStr}</p><p class="text-[10px] text-gray-500">Profit</p></div>
<div class="bg-black rounded-lg p-2 text-center"><p class="text-sm font-bold text-gray-300">${fmtAmt(s.buyins_total || 0, s.units)}</p><p class="text-[10px] text-gray-500">Buy-ins</p></div>
<div class="bg-black rounded-lg p-2 text-center"><p class="text-sm font-bold text-gray-300">${fmtAmt(cashOutVal, s.units)}</p><p class="text-[10px] text-gray-500">Cash-out</p></div>
<div class="bg-black rounded-lg p-2 text-center"><p class="text-sm font-bold text-gray-300">${s.hands.length}</p><p class="text-[10px] text-gray-500">Hands</p></div>
</div>
<div id="session-edit-${s.id}" class="hidden space-y-2 pt-2">
<div class="grid grid-cols-2 gap-2">
<div><p class="text-[10px] text-gray-500 mb-1">Date</p><input id="se-date-${s.id}" type="date" value="${sessionDateInputValue(s.closed_at || s.created_at)}" class="w-full bg-black text-gray-200 text-sm rounded-lg px-3 py-2 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500"></div>
<div><p class="text-[10px] text-gray-500 mb-1">Label</p><input id="se-label-${s.id}" type="text" value="${escH(s.label || '')}" class="w-full bg-black text-gray-200 text-sm rounded-lg px-3 py-2 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500"></div>
<div><p class="text-[10px] text-gray-500 mb-1">Buy-in total</p><input id="se-buyin-${s.id}" type="number" inputmode="decimal" min="0" step="0.01" value="${(s.buyins_total || 0).toFixed(2)}" class="w-full bg-black text-gray-200 text-sm rounded-lg px-3 py-2 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500"></div>
<div><p class="text-[10px] text-gray-500 mb-1">Cash-out total</p><input id="se-cashout-${s.id}" type="number" inputmode="decimal" min="0" step="0.01" value="${cashOutVal.toFixed(2)}" class="w-full bg-black text-gray-200 text-sm rounded-lg px-3 py-2 border border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500"></div>
</div>
<p class="text-[10px] text-gray-600">Profit and bankroll adjust to match. Changing the buy-in total replaces the individual buy-in entries with one total.</p>
<div class="flex items-center gap-2">
<button onclick="saveSessionEdit(${s.id}, '${targetId}')" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Save changes</button>
<button onclick="document.getElementById('session-edit-${s.id}').classList.add('hidden')" class="text-xs text-gray-500 hover:text-gray-300 px-2 py-2 transition">Cancel</button>
<p id="se-status-${s.id}" class="text-xs text-gray-400"></p>
</div>
</div>
<div class="flex gap-3 pt-1">
<button onclick="document.getElementById('session-edit-${s.id}').classList.toggle('hidden')" class="text-xs text-gray-500 hover:text-emerald-400 transition">Edit</button>
<button onclick="renameSession(${s.id})" class="text-xs text-gray-500 hover:text-emerald-400 transition">Rename</button>
<button onclick="deleteSession(${s.id})" class="text-xs text-gray-500 hover:text-red-400 transition">Delete</button>
<button onclick="recapSession(${s.id})" class="text-xs text-emerald-400 hover:text-emerald-300 ml-auto transition">Recap with coach</button>
</div>
</div>`;
if (s.buyin_list && s.buyin_list.length > 0) {
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Buy-ins</h3>
${s.buyin_list.map(b => `<div class="flex justify-between text-xs"><span class="text-gray-400">${new Date(b.created_at).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span><span class="text-gray-300">${fmtAmt(b.amount, s.units)}</span></div>`).join('')}
</div>`;
}
if (s.hands.length > 0) {
html += `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<h3 class="text-sm font-semibold text-gray-300">Hands</h3>
${s.hands.map(h => {
let left = h.hand || '?';
if (h.position) left += ' / ' + h.position;
if (h.player_action) left += ' / ' + h.player_action;
let right = '';
if (h.result) { const w = isWon(h.result); right += `<span class="${w ? 'text-emerald-400' : 'text-red-400'}">${w ? 'Won' : 'Lost'}</span>`; }
if (h.amount) right += ` <span class="text-gray-400">${unitAmount(h.amount)}</span>`;
return `<div class="flex justify-between text-xs py-1 border-b border-neutral-800 last:border-0"><span class="text-emerald-400 font-semibold">${left}</span><span>${right}</span></div>`;
}).join('')}
</div>`;
}
el.innerHTML = html;
}
async function saveSessionEdit(sid, targetId) {
const status = document.getElementById('se-status-' + sid);
const date = document.getElementById('se-date-' + sid).value;
const label = document.getElementById('se-label-' + sid).value.trim();
const buyins = parseFloat(document.getElementById('se-buyin-' + sid).value);
const cashout = parseFloat(document.getElementById('se-cashout-' + sid).value);
if (!date) { status.textContent = 'Pick a date.'; return; }
if (isNaN(buyins) || buyins < 0 || isNaN(cashout) || cashout < 0) { status.textContent = 'Enter valid amounts.'; return; }
status.textContent = 'Saving...';
const res = await authedFetch('/api/session/update', { method: 'POST', body: JSON.stringify({ id: sid, date: date, label: label, buyins: buyins, cashout: cashout }) });
if (!res || res.error) { status.textContent = (res && res.error) || 'Could not save.'; return; }
cachedHistory = null;
openSession(sid, targetId);
}
function relaunchTab(targetId) {
if (targetId === 'home-view') goToTab('home');
else goToTab('stats');
}
function renameSession(sid) {
const name = prompt('Session name (e.g. "Tuesday night game"):', '');
if (name === null) return;
authedFetch('/api/session/rename', { method: 'POST', body: JSON.stringify({ id: sid, label: name.trim() }) }).then(() => {
cachedHistory = null;
openSession(sid, document.querySelector('#home-view:not(.hidden), #stats-view:not(.hidden)') ? document.querySelector('#home-view:not(.hidden), #stats-view:not(.hidden)').id : 'stats-view');
});
}
function deleteSession(sid) {
if (!confirm('Delete this session and all its hands? This cannot be undone.')) return;
authedFetch('/api/session/delete', { method: 'POST', body: JSON.stringify({ id: sid }) }).then(() => {
cachedHistory = null;
const active = document.querySelector('#home-view:not(.hidden), #stats-view:not(.hidden)');
if (active && active.id === 'home-view') goToTab('home');
else goToTab('stats');
});
}
function recapSession(sid) {
recapSessionId = sid;
recapActive = false;
goToTab('chat');
setTimeout(() => startRecap(), 150);
}
async function openBankroll() {
const data = await authedFetch('/api/bankroll');
const amtStr = prompt('Current bankroll amount ($):', data && typeof data.amount === 'number' ? String(data.amount) : '');
if (amtStr === null) return;
const val = parseFloat(amtStr);
if (isNaN(val)) { alert('Enter a number for bankroll.'); return; }
const goalStr = prompt('Goal amount ($) - leave blank for no goal:', data && data.goal ? String(data.goal) : '');
if (goalStr === null) return;
let goal = null;
if (goalStr.trim() !== '') { const g = parseFloat(goalStr); if (isNaN(g)) { alert('Enter a number for the goal.'); return; } goal = g; }
await authedFetch('/api/bankroll', { method: 'POST', body: JSON.stringify({ amount: val, goal: goal }) });
loadHome();
}
async function loadLeaderboard(range) {
range = range || window.__lbRange || 'all';
window.__lbRange = range;
const holder = document.getElementById('leaderboard-holder');
if (!holder) return;
const labels = { all: 'All time', ytd: 'YTD', month: 'Month', week: 'Week' };
holder.innerHTML = `<div class="flex gap-1.5 mt-1">${['all', 'ytd', 'month', 'week'].map(r => `<button onclick="loadLeaderboard('${r}')" class="text-[11px] font-semibold px-2.5 py-1 rounded-lg transition ${r === range ? 'bg-emerald-600 text-white' : 'bg-neutral-800/60 text-gray-400 hover:text-gray-200'}">${labels[r]}</button>`).join('')}</div><div id="lb-rows" class="mt-1 text-xs text-gray-500">Loading...</div>`;
const data = await authedFetch('/api/leaderboard?range=' + range);
const rowsEl = document.getElementById('lb-rows');
if (!data || data.error) { if (rowsEl) rowsEl.innerHTML = '<p class="text-xs text-red-400 py-2">' + ((data && data.error) || 'Could not load.') + '</p>'; return; }
const rows = data.leaderboard || [];
if (rows.length === 0) { if (rowsEl) rowsEl.innerHTML = '<p class="text-xs text-gray-500 py-2">No completed sessions in this period yet.</p>'; return; }
if (rowsEl) rowsEl.innerHTML = rows.map(r => `<div class="flex items-center justify-between text-sm py-1 ${r.you ? 'text-emerald-400' : 'text-gray-300'}">
<span class="font-semibold">${r.rank}. ${r.username}${r.you ? ' (you)' : ''}</span>
<span class="font-mono ${r.total_profit >= 0 ? 'text-emerald-400' : 'text-red-400'}">${money(r.total_profit)}</span>
</div>`).join('');
}
async function sendFriendRequest() {
const input = document.getElementById('friend-username');
const err = document.getElementById('friend-error');
const username = input.value.trim().toLowerCase();
if (!username) return;
err.classList.add('hidden');
const data = await authedFetch('/api/friend-request', { method: 'POST', body: JSON.stringify({ username: username }) });
if (data && data.error) { err.textContent = data.error; err.classList.remove('hidden'); return; }
input.value = '';
loadSocial();
}
async function friendAction(friendId, action) {
const data = await authedFetch('/api/friend-action', { method: 'POST', body: JSON.stringify({ action: action, friend_id: friendId }) });
if (data && data.error) { alert(data.error); return; }
loadSocial();
}
async function setUsername() {
const current = mySocial ? mySocial.username : '';
const next = prompt('Your public username (3-20 chars, letters/numbers/underscore):', current || '');
if (!next) return;
const clean = next.trim().toLowerCase();
if (!/^[a-z0-9_]{3,20}$/.test(clean)) { alert('Usernames are 3-20 letters, numbers, or underscores.'); return; }
const data = await authedFetch('/api/username', { method: 'POST', body: JSON.stringify({ username: clean }) });
if (data && data.error) { alert(data.error); return; }
loadSocial();
}
async function viewProfile(username) {
const el = document.getElementById('social-view');
el.innerHTML = '<div class="space-y-4 view-in"><div class="loading-skeleton h-24"></div><div class="loading-skeleton h-40"></div></div>';
const data = await authedFetch('/api/profile?username=' + encodeURIComponent(username));
if (!data || data.error) { el.innerHTML = '<p class="text-sm text-red-400 text-center py-8">' + ((data && data.error) || 'Could not load.') + '</p>'; return; }
const theirs = data.profile;
const mine = mySocial ? mySocial.stats : null;
let html = `<div class="bg-[#1a1a1a] rounded-xl p-4 space-y-2">
<button onclick="loadSocial()" class="text-xs text-gray-400 hover:text-emerald-400">&larr; Back</button>
<div class="flex items-center justify-between pt-1">
<div><h3 class="text-sm font-semibold text-gray-300">${theirs.username}</h3></div>
<div><h3 class="text-sm font-semibold text-gray-300">You</h3></div>
</div>
${statGrid(theirs.stats, true)}
${mine ? statGrid(mine, true) : ''}
</div>`;
el.innerHTML = html;
}
async function adminSetTier() {
const email = document.getElementById('admin-email').value.trim();
const tier = document.getElementById('admin-tier').value;
const st = document.getElementById('admin-status');
if (!email) { st.textContent = 'Enter an email.'; return; }
st.textContent = 'Working...';
const { data: { session } } = await sb.auth.getSession();
const res = await fetch('/api/admin/set-tier', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (session ? session.access_token : '') }, body: JSON.stringify({ email, tier, months: tier === 'free' ? 0 : parseInt(document.getElementById('admin-months').value, 10) }) });
const data = await res.json();
st.textContent = data.ok ? ('Done — ' + email + ' is now ' + data.tier + (tier === 'free' ? '' : ' for ' + document.getElementById('admin-months').selectedOptions[0].text.toLowerCase()) + '.') : ('Error: ' + (data.error || 'failed'));
}
