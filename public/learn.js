/* Course track: structured beginner lessons with saved progress.
   Progress lives in localStorage (per device) - no schema change needed.
   Each lesson ties into Learn chat (AI teacher) and a drill-ladder level. */
(function () {
'use strict';
var STORE_KEY = 'aihc_course_v1';

var LESSONS = [
  { id: 'rankings', title: 'Hand rankings & how a hand flows', ladder: 1,
    topic: 'hand rankings and how a Texas Holdem hand flows, street by street',
    points: [
      'Everyone gets 2 private cards. Five shared board cards arrive as flop (3), turn (1), river (1), with betting after each.',
      'Your hand is the best 5 cards out of your 7. Rankings run: high card, pair, two pair, three of a kind, straight, flush, full house, four of a kind, straight flush.',
      'A pair of aces beats a pair of kings; if both have the same pair, the next card (the kicker) decides.',
      'You can win by having the best hand at showdown, or by betting and making everyone else fold.'
    ],
    quiz: { q: 'You hold A♠ 7♣. The board is A♥ K♦ 9♣ 4♠ 2♦. What do you have?',
      options: ['Two pair, aces and kings', 'One pair of aces with a king kicker', 'A straight'],
      answer: 1, why: 'Only your ace pairs the board. Your best five are A A K 9 7 — one pair, king kicker.' } },
  { id: 'position', title: 'Blinds & position', ladder: 2,
    topic: 'blinds, the button, and why position matters at a home game',
    points: [
      'The two players left of the dealer button post forced bets: small blind, then big blind (5¢/10¢ in a $5 home game).',
      'Action moves clockwise. The button acts last on the flop, turn, and river — seeing what everyone else does first is a real edge.',
      'Early position (first to act) should play fewer, stronger hands. Late position can play more hands.',
      'The blinds act first after the flop, which is why defending them with weak hands is expensive.'
    ],
    quiz: { q: 'Why is the button the best seat at the table?',
      options: ['It gets better cards', 'It acts last on most streets, with the most information', 'It never posts blinds'],
      answer: 1, why: 'Acting last means you see everyone else\'s move before deciding. Cards are random; information is the edge.' } },
  { id: 'starting-hands', title: 'Starting hands: what to play', ladder: 2,
    topic: 'which starting hands to play and which to fold, by position',
    points: [
      'Most hands should be folded before the flop. Playing too many hands is the most common beginner leak.',
      'Strong starters: any pair, ace-king, ace-queen, king-queen suited. Play these from anywhere, and usually raise.',
      'Suited connectors (like 8♠7♠) and small pairs are fine in late position when it is cheap to see a flop.',
      'Weak aces (A-6 offsuit) and random king-high hands lose money quietly. Fold them, especially early.'
    ],
    quiz: { q: 'You are first to act with K♣ 7♦. Best play at a friendly 5¢/10¢ game?',
      options: ['Raise — king high is strong', 'Call the 10¢ and see a flop', 'Fold'],
      answer: 2, why: 'King-seven offsuit, first to act, is a classic money-loser. Folding is free.' } },
  { id: 'flop', title: 'The flop: made hands & draws', ladder: 3,
    topic: 'reading the flop: made hands, draws, and when to continue',
    points: [
      'After the flop, sort your hand into: made hand (pair or better), draw (four cards to a flush or straight), or nothing.',
      'Top pair with a good kicker is usually worth betting. Bottom pair with no draw usually is not worth calling raises.',
      'A flush draw has 9 cards that complete it; an open-ended straight draw has 8. Rough odds: multiply outs by 2 for the next card, by 4 with two cards to come.',
      'If you have nothing and someone bets, folding is the default. Chasing with no draw is just donating.'
    ],
    quiz: { q: 'You hold J♠ T♠ and the flop is Q♠ 9♦ 2♠. What are you drawing to?',
      options: ['Only a flush', 'A flush and a straight — a very strong draw', 'Nothing yet'],
      answer: 1, why: 'Any spade makes a flush, any king or 8 makes a straight. That is a draw worth playing aggressively.' } },
  { id: 'betting', title: 'Betting & pot odds basics', ladder: 3,
    topic: 'why we bet, bet sizing, and pot odds in plain language',
    points: [
      'Bet for three reasons: to get called by worse hands (value), to make better hands fold (bluff), or to charge draws.',
      'A common home-game sizing is half the pot to the full pot. Tiny bets give draws a cheap price; huge bets only get called by hands that beat you.',
      'Pot odds: if the pot is $1.00 and you must call 25¢, you need to win about 1 time in 5 (20%) for the call to break even.',
      'Compare that to your draw odds. Flush draw on the flop completes by the river about 35% of the time.'
    ],
    quiz: { q: 'Pot is $1.00, opponent bets 50¢, you have a flush draw (about 35% by the river). Calling 50¢ to win $1.50 needs what win rate?',
      options: ['About 25%', 'About 50%', 'About 75%'],
      answer: 0, why: 'You risk 50¢ to win $1.50 total, so you need to win 50/200 = 25% of the time. At 35%, the call is profitable.' } },
  { id: 'later-streets', title: 'Turn & river decisions', ladder: 4,
    topic: 'turn and river decisions: value bets, bluff-catching, and letting draws go',
    points: [
      'On the river there are no more cards coming — a missed draw is just a weak hand. Do not call hoping.',
      'Value bet when worse hands will call. If only better hands call, checking is better.',
      'Big river raises at home games are usually strong hands. Folding one pair to a huge raise saves real money.',
      'Think about the story: does their betting line make sense as a bluff, or does it look like a made hand all the way?'
    ],
    quiz: { q: 'Your flush draw misses on the river. Opponent bets the pot. You have king-high. Best play?',
      options: ['Call — you have come this far', 'Fold', 'Raise as a bluff every time'],
      answer: 1, why: 'King-high beats only bluffs, and a pot-sized river bet at a home game is rarely a bluff. Fold and keep the money.' } },
  { id: 'table', title: 'Reading the table & home-game etiquette', ladder: 5,
    topic: 'reading other players and home-game etiquette',
    points: [
      'Watch who plays almost every hand (loose) and who waits for premium hands (tight). Bet your good hands bigger against loose callers; respect tight players\' raises.',
      'Note who bluffs. Against someone who never bluffs, folding to their big bets is correct, not cowardly.',
      'Act in turn, announce your action clearly ("raise to 50"), and keep your cards visible on the table.',
      'Do not comment on a hand you folded while others are still playing, and do not slow-roll a winning hand.'
    ],
    quiz: { q: 'A tight player who has folded for an hour suddenly raises big on the river. Your one pair is probably…',
      options: ['Ahead — they are due to bluff', 'Behind — tight players raising big usually have it', 'A coin flip'],
      answer: 1, why: 'Tight players\' big river raises are value hands far more often than bluffs. One pair can fold.' } },
  { id: 'bankroll', title: 'Bankroll & session habits', ladder: 5,
    topic: 'bankroll basics and good session habits for a $5 home game',
    points: [
      'Decide your buy-in and rebuy limit before the game starts, when you are calm — not mid-tilt.',
      'A $5 buy-in at 5¢/10¢ is 50 big blinds. Expect swings: losing a buy-in with the best hand happens regularly.',
      'Track your sessions (this app does it in Track/Session mode). Patterns over 10 nights teach more than one bad beat.',
      'Quit while you are still having fun. Poker study is entertainment; the money should never matter.'
    ],
    quiz: { q: 'You lost two buy-ins to bad beats and feel yourself playing angry. Best move?',
      options: ['Rebuy bigger to win it back', 'Play looser to get unstuck', 'Take a break or call it a night'],
      answer: 2, why: 'Playing on tilt is how a $10 night becomes a $30 night. The game will be there next week.' } }
];

var progress = { done: {}, quiz: {} };
try {
  var saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  if (saved && typeof saved === 'object') {
    progress.done = saved.done || {};
    progress.quiz = saved.quiz || {};
  }
} catch (e) {}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (e) {}
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
var openLessonId = null;

function render() {
  var body = document.getElementById('course-body');
  if (!body) return;
  var doneCount = LESSONS.filter(function (l) { return progress.done[l.id]; }).length;
  var pct = Math.round(doneCount / LESSONS.length * 100);
  var html = '<div class="space-y-1.5">' +
    '<div class="flex items-center justify-between text-xs"><span class="text-gray-400">' +
    doneCount + ' of ' + LESSONS.length + ' lessons done</span><span class="text-emerald-400 font-semibold">' + pct + '%</span></div>' +
    '<div class="w-full bg-black rounded-full h-2 overflow-hidden"><div class="bar bg-emerald-500" style="width:' + pct + '%"></div></div>' +
    '<p class="text-[11px] text-gray-600">Progress saves on this device. Each lesson pairs with the AI teacher and a drill-ladder level.</p></div>';
  html += LESSONS.map(function (l, i) {
    var done = !!progress.done[l.id];
    var open = openLessonId === l.id;
    var out = '<div class="border ' + (done ? 'border-emerald-800' : 'border-neutral-800') + ' rounded-xl overflow-hidden">' +
      '<button type="button" onclick="Course.toggle(\'' + l.id + '\')" class="w-full flex items-center gap-2.5 px-3 py-3 text-left hover:bg-black/40 transition">' +
      '<span class="w-6 h-6 rounded-lg ' + (done ? 'bg-emerald-600' : 'bg-neutral-800') + ' text-[11px] font-bold flex items-center justify-center text-white flex-shrink-0">' +
      (done ? '✓' : (i + 1)) + '</span>' +
      '<span class="flex-1 min-w-0"><span class="block text-sm font-semibold text-gray-200">' + esc(l.title) + '</span>' +
      '<span class="block text-[11px] text-gray-500">Drill ladder level ' + l.ladder + '</span></span>' +
      '<span class="text-gray-500 text-xs">' + (open ? '▲' : '▼') + '</span></button>';
    if (open) {
      out += '<div class="px-3 pb-3 space-y-3">' +
        '<ul class="space-y-1.5">' + l.points.map(function (pt) {
          return '<li class="flex items-start gap-2 text-xs text-gray-400 leading-relaxed">' +
            '<span class="text-emerald-500 mt-0.5">•</span><span>' + esc(pt) + '</span></li>';
        }).join('') + '</ul>' +
        '<div class="bg-black rounded-xl p-3 space-y-2">' +
        '<p class="text-xs font-semibold text-gray-300">Check yourself</p>' +
        '<p class="text-xs text-gray-400">' + esc(l.quiz.q) + '</p>' +
        l.quiz.options.map(function (opt, oi) {
          var picked = progress.quiz[l.id];
          var cls = 'border-neutral-800 text-gray-300 hover:border-emerald-600';
          if (picked !== undefined && oi === l.quiz.answer) cls = 'border-emerald-600 text-emerald-300';
          else if (picked === oi) cls = 'border-red-700 text-red-300';
          return '<button type="button" onclick="Course.answer(\'' + l.id + '\',' + oi + ')" class="w-full text-left text-xs border rounded-lg px-3 py-2 transition ' + cls + '">' + esc(opt) + '</button>';
        }).join('') +
        (progress.quiz[l.id] !== undefined
          ? '<p class="text-[11px] ' + (progress.quiz[l.id] === l.quiz.answer ? 'text-emerald-400' : 'text-amber-300') + '">' +
            (progress.quiz[l.id] === l.quiz.answer ? 'Correct. ' : 'Not quite. ') + esc(l.quiz.why) + '</p>'
          : '') +
        '</div>' +
        '<div class="flex gap-2">' +
        '<button type="button" onclick="Course.learn(\'' + l.id + '\')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Learn with AI teacher</button>' +
        '<button type="button" onclick="Course.drill(\'' + l.id + '\')" class="flex-1 bg-neutral-700 hover:bg-neutral-600 text-white text-xs font-semibold px-3 py-2 rounded-lg transition">Drill level ' + l.ladder + '</button>' +
        '</div>' +
        '<button type="button" onclick="Course.toggleDone(\'' + l.id + '\')" class="text-xs font-semibold ' +
        (done ? 'text-gray-500 hover:text-gray-300' : 'text-emerald-400 hover:text-emerald-300') + '">' +
        (done ? 'Mark not done' : 'Mark lesson done') + '</button>' +
        '</div>';
    }
    return out + '</div>';
  }).join('');
  if (doneCount === LESSONS.length) {
    html += '<p class="text-center text-sm text-emerald-400 font-semibold py-1">Course complete — see you at the table.</p>';
  }
  html += '<button type="button" onclick="Course.reset()" class="text-[11px] text-gray-600 hover:text-gray-400">Reset course progress</button>';
  body.innerHTML = html;
}

function lessonById(id) {
  for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return LESSONS[i];
  return null;
}

var Course = {
  open: function () {
    var old = document.getElementById('course-modal');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'course-modal';
    wrap.className = 'fixed inset-0 z-[75] p-4 flex items-center justify-center';
    wrap.innerHTML =
      '<div class="absolute inset-0 bg-black/80" onclick="Course.close()"></div>' +
      '<div class="relative bg-[#1a1a1a] border border-neutral-800 rounded-2xl p-5 w-full max-w-sm space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto overscroll-contain">' +
      '<div class="flex items-center justify-between">' +
      '<h2 class="font-semibold text-gray-100">Learn poker — course</h2>' +
      '<button type="button" onclick="Course.close()" aria-label="Close course" class="text-gray-500 hover:text-gray-300 p-1 text-lg leading-none">✕</button>' +
      '</div><div id="course-body" class="space-y-3"></div></div>';
    document.body.appendChild(wrap);
    render();
  },
  close: function () {
    var m = document.getElementById('course-modal');
    if (m) m.remove();
  },
  toggle: function (id) {
    openLessonId = openLessonId === id ? null : id;
    render();
  },
  answer: function (id, oi) {
    var l = lessonById(id);
    if (!l) return;
    progress.quiz[id] = oi;
    if (oi === l.quiz.answer) progress.done[id] = true;
    save(); render();
  },
  toggleDone: function (id) {
    if (progress.done[id]) delete progress.done[id];
    else progress.done[id] = true;
    save(); render();
  },
  learn: function (id) {
    var l = lessonById(id);
    Course.close();
    if (l && typeof window.startLearn === 'function') {
      window.startLearn('Teach me about ' + l.topic + '.');
    }
  },
  drill: function (id) {
    var l = lessonById(id);
    Course.close();
    if (l && typeof window.startLadder === 'function') window.startLadder(l.ladder);
  },
  reset: function () {
    progress = { done: {}, quiz: {} };
    save(); render();
  },
  _lessons: LESSONS,
  _progress: function () { return progress; }
};

if (typeof window !== 'undefined') {
  window.Course = Course;
  window.openCourse = function () { Course.open(); };
}
if (typeof module !== 'undefined' && module.exports) module.exports = Course;
})();
