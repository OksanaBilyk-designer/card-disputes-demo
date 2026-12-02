/* ==========================================================================
   Usability-testing overlay — MECHANICS (do not edit per prototype).
   Yellow pin top-right → welcome → task(s) → SEQ rating → UMUX-Lite → thanks,
   with confetti on the thanks screen. Session saved to localStorage only.
   Self-contained vanilla JS, works over file://. No dependencies.

   Config (prototype name + welcome + tasks) comes from window.TOV_CONFIG,
   defined in testing-overlay.config.js — load that BEFORE this file. Edit the
   config, never this file.
   ========================================================================== */
(function () {
  // ---- Config (from testing-overlay.config.js) ---------------------------
  var CFG = (window.TOV_CONFIG) || {};
  var PROTOTYPE_NAME = CFG.prototypeName || 'Prototype';
  var WELCOME = CFG.welcome || { title: 'Welcome!', body: 'You have a couple of tasks to do. Please think aloud as you go.' };
  var TASKS = (CFG.tasks && CFG.tasks.length) ? CFG.tasks : [{ context: 'Explore the prototype.', steps: ['Think out loud as you go.'] }];

  // ---- Session (localStorage only) ---------------------------------------
  function participantId() {
    try {
      var k = 'tov_participant_id';
      var v = localStorage.getItem(k);
      if (!v) { v = 'p_' + Math.random().toString(36).slice(2, 10); localStorage.setItem(k, v); }
      return v;
    } catch (e) { return 'p_anon'; }
  }
  function umuxScore(cap, easy) {
    // UMUX-Lite: ((cap-1)+(easy-1)) / 12 * 100
    return Math.round((((cap - 1) + (easy - 1)) / 12) * 100);
  }
  function saveSession(s) {
    try {
      var all = JSON.parse(localStorage.getItem('tov_sessions') || '[]');
      all.push(s);
      localStorage.setItem('tov_sessions', JSON.stringify(all));
    } catch (e) {}
  }

  // ---- State --------------------------------------------------------------
  // Progress persists across page loads (per browser session) so reopening the
  // pin lands on the CURRENT task, not the welcome again. `tov_task` holds the
  // task index once the user has started; absent = not started yet.
  function saveProgress(i) { try { sessionStorage.setItem('tov_task', String(i)); } catch (e) {} }
  function loadProgress() {
    try { var v = sessionStorage.getItem('tov_task'); return v === null ? null : parseInt(v, 10); }
    catch (e) { return null; }
  }

  var savedTask = loadProgress();
  var started = savedTask !== null;

  var stage, collapsed;
  if (started) {
    // Already started (in an earlier page load): restore the current task,
    // collapsed to the pin so navigation isn't interrupted. Reopening the pin
    // shows this task — not the welcome.
    stage = { kind: 'task', index: Math.min(savedTask, TASKS.length - 1) };
    collapsed = true;
  } else {
    // First load of the session: show the welcome.
    stage = { kind: 'welcome' };
    collapsed = false;
  }
  var rating = null;
  var startedAt = '';
  var taskStarts = {};
  var taskResults = [];
  var pid = participantId();

  var root = document.createElement('div');
  root.className = 'tov-root';
  document.body.appendChild(root);

  var backdropEl = null;   // persistent backdrop (reused so fade-in doesn't replay)
  var panelEl = null;      // persistent panel node (reused so pop-in doesn't replay)

  function h(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&':'&amp;','<':'&lt;','>':'&gt;' }[c]; }); }
  function nl2 (s) { return esc(s); } // white-space:pre-line handles newlines

  var closeSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M6 18L18 6"/></svg>';
  var pinSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  var checkSvg = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';

  // Confetti burst for the thanks screen. Pieces fall from the top, drift,
  // rotate, and fade; the layer removes itself when done.
  function launchConfetti() {
    var colors = ['#FFE992', '#3D5AFE', '#16a34a', '#D6F5E0', '#F97316', '#EC4899'];
    var layer = document.createElement('div');
    layer.className = 'tov-confetti';
    for (var i = 0; i < 80; i++) {
      var p = document.createElement('span');
      p.className = 'tov-confetti-piece';
      p.style.left = (Math.random() * 100) + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.4) + 's';
      p.style.animationDuration = (2.4 + Math.random() * 1.6) + 's';
      p.style.setProperty('--drift', (Math.random() * 240 - 120) + 'px');
      p.style.setProperty('--spin', (360 + Math.random() * 720) + 'deg');
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(function () { layer.remove(); }, 4600);
  }

  function startTask(i) { taskStarts[i] = new Date().toISOString(); saveProgress(i); stage = { kind: 'task', index: i }; render(); }
  function handleStart() { startedAt = new Date().toISOString(); startTask(0); }
  function dismissWelcome() { handleStart(); collapsed = true; render(); }
  function markComplete(i) {
    var done = new Date().toISOString();
    var s = taskStarts[i] || done;
    taskResults[i] = { index: i, startedAt: s, completedAt: done, durationMs: new Date(done) - new Date(s), seqScore: 0 };
    stage = { kind: 'rate', index: i }; render();
  }
  function submitRating() {
    if (rating === null || stage.kind !== 'rate') return;
    if (taskResults[stage.index]) taskResults[stage.index].seqScore = rating;
    var next = stage.index + 1; rating = null;
    if (next >= TASKS.length) { stage = { kind: 'umux' }; } else { startTask(next); return; }
    render();
  }
  function submitUmux(cap, easy) {
    var done = new Date().toISOString();
    saveSession({
      participantId: pid, prototypeName: PROTOTYPE_NAME,
      startedAt: startedAt || done, completedAt: done,
      totalDurationMs: new Date(done) - new Date(startedAt || done),
      tasks: taskResults.filter(Boolean),
      umux: { capabilitiesMeetRequirements: cap, easyToUse: easy, scoreOutOf100: umuxScore(cap, easy) },
    });
    stage = { kind: 'thanks' }; render();
  }

  // Animate the panel out (slide right + fade backdrop), then collapse to pin.
  var closing = false;
  function closePanel() {
    if (closing) return;
    if (panelEl) {
      closing = true;
      panelEl.classList.add('tov-panel--out');
      if (backdropEl) backdropEl.style.opacity = '0';
      setTimeout(function () { closing = false; collapsed = true; render(); }, 250);
    } else {
      collapsed = true; render();
    }
  }

  // ---- Render -------------------------------------------------------------
  function render() {
    if (collapsed) {
      // Tear down backdrop + panel; show only the pin.
      root.innerHTML = '';
      backdropEl = null;
      panelEl = null;
      var pin = h('<button type="button" class="tov-pin' + (stage.kind === 'thanks' ? ' tov-pin--green' : '') + '" aria-label="Reopen testing panel">' + pinSvg + '</button>');
      pin.addEventListener('click', function () { collapsed = false; render(); });
      root.appendChild(pin);
      return;
    }

    // Backdrop is created ONCE and reused across panel transitions, so its
    // fade-in doesn't replay (which caused the flicker on Start Testing).
    if (!backdropEl) {
      root.innerHTML = '';
      backdropEl = h('<div class="tov-backdrop" aria-hidden="true" style="cursor:pointer"></div>');
      root.appendChild(backdropEl);
    }
    backdropEl.onclick = function () {
      // Welcome: an outside click shows Task 1 (same as "Start Testing") so people
      // see the task instead of dismissing the overlay unread. Any later outside
      // click (task, rating, ...) closes the panel as before.
      if (stage.kind === 'welcome') { handleStart(); } else { closePanel(); }
    };

    var wide = stage.kind === 'umux';
    // Reuse the panel node across renders too, so its pop-in doesn't replay on
    // every state change — only its class + inner content update.
    var isNewPanel = !panelEl;
    var panel = panelEl || document.createElement('div');
    panel.innerHTML = '';
    panel.className = 'tov-panel tov-panel--' + (stage.kind === 'thanks' ? 'green' : 'yellow') + (wide ? ' tov-panel--wide' : '');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Testing panel');
    if (isNewPanel) {
      // Start off-screen, then slide in on the next frame (250ms ease-in-out).
      panel.classList.add('tov-panel--out');
      panelEl = panel;
      root.appendChild(panel);
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { panel.classList.remove('tov-panel--out'); });
      });
    }

    var close = h('<button type="button" class="tov-close" aria-label="Minimize panel">' + closeSvg + '</button>');
    close.addEventListener('click', function () {
      if (stage.kind === 'welcome') { handleStart(); closePanel(); } else { closePanel(); }
    });
    panel.appendChild(close);

    if (stage.kind === 'welcome') {
      panel.insertAdjacentHTML('beforeend',
        '<div class="tov-emoji" aria-hidden="true">\uD83D\uDC4B</div>' +
        '<h2 class="tov-title">' + esc(WELCOME.title) + '</h2>' +
        '<p class="tov-body">' + esc(WELCOME.body) + '</p>');
      var startBtn = h('<button type="button" class="tov-btn-primary">Start Testing</button>');
      startBtn.addEventListener('click', handleStart);
      panel.appendChild(startBtn);
    }

    if (stage.kind === 'task') {
      var t = TASKS[stage.index];
      var html = '<div class="tov-badge">' + (stage.index + 1) + '</div>';
      if (t.role) html += '<p class="tov-body"><span class="tov-label">Role:</span>\n' + nl2(t.role) + '</p>';
      if (t.context) html += '<p class="tov-body"><span class="tov-label">Context:</span>\n' + nl2(t.context) + '</p>';
      if (t.contextEmphasis) html += '<p class="tov-body-emph">' + esc(t.contextEmphasis) + '</p>';
      if (t.prompt) html += '<p class="tov-body"><span class="tov-label">Task:</span>\n' + nl2(t.prompt) + '</p>';
      if (t.steps && t.steps.length) {
        if (!t.prompt) html += '<p class="tov-body" style="margin-bottom:6px"><span class="tov-label">Task:</span></p>';
        html += '<ol class="tov-steps">' + t.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
      }
      panel.insertAdjacentHTML('beforeend', html);
      var mc = h('<button type="button" class="tov-btn-secondary">Finished? Rate Experience</button>');
      mc.addEventListener('click', function () { markComplete(stage.index); });
      panel.appendChild(mc);
    }

    if (stage.kind === 'rate') {
      panel.insertAdjacentHTML('beforeend',
        '<div class="tov-badge">' + (stage.index + 1) + '</div>' +
        '<p class="tov-question">How easy or difficult was it to complete this task?</p>' +
        '<div class="tov-rating-labels"><span>Very Difficult</span><span>Very Easy</span></div>');
      var scale = document.createElement('div');
      scale.className = 'tov-rating-scale';
      scale.setAttribute('role', 'radiogroup');
      [1,2,3,4,5,6,7].forEach(function (n) {
        var b = h('<button type="button" class="tov-rating-btn' + (rating === n ? ' tov-rating-btn--active' : '') + '">' + n + '</button>');
        b.addEventListener('click', function () { rating = n; render(); });
        scale.appendChild(b);
      });
      panel.appendChild(scale);
      var sub = h('<button type="button" class="tov-btn-primary"' + (rating === null ? ' disabled' : '') + '>' + (rating === null ? 'Choose Grade' : 'Submit') + '</button>');
      sub.addEventListener('click', submitRating);
      panel.appendChild(sub);
    }

    if (stage.kind === 'umux') {
      var cap = null, easy = null;
      panel.insertAdjacentHTML('beforeend', '<h2 class="tov-title" style="font-size:18px">A couple quick questions</h2>');
      function scaleRow(label, onPick) {
        var wrap = document.createElement('div');
        wrap.className = 'tov-umux-item';
        wrap.insertAdjacentHTML('beforeend', '<p class="tov-umux-prompt">' + label + '</p>');
        var row = document.createElement('div'); row.className = 'tov-rating-scale';
        [1,2,3,4,5,6,7].forEach(function (n) {
          var b = h('<button type="button" class="tov-rating-btn">' + n + '</button>');
          b.addEventListener('click', function () {
            onPick(n);
            Array.prototype.forEach.call(row.children, function (c) { c.classList.remove('tov-rating-btn--active'); });
            b.classList.add('tov-rating-btn--active');
            refreshUmuxSubmit();
          });
          row.appendChild(b);
        });
        wrap.appendChild(row);
        return wrap;
      }
      panel.appendChild(scaleRow("This prototype\u2019s capabilities meet my requirements.", function (n){cap=n;}));
      panel.appendChild(scaleRow('This prototype is easy to use.', function (n){easy=n;}));
      var submit = h('<button type="button" class="tov-btn-primary" disabled>Submit</button>');
      function refreshUmuxSubmit() { submit.disabled = !(cap && easy); }
      submit.addEventListener('click', function () { if (cap && easy) submitUmux(cap, easy); });
      panel.appendChild(submit);
    }

    if (stage.kind === 'thanks') {
      panel.insertAdjacentHTML('beforeend',
        '<div class="tov-check-circle">' + checkSvg + '</div>' +
        '<h2 class="tov-title tov-center">Thank you for your participation!</h2>' +
        '<p class="tov-subtitle">Your feedback has been recorded.</p>');
      var done = h('<button type="button" class="tov-btn-primary" style="margin-top:16px">Close</button>');
      done.addEventListener('click', function () { closePanel(); });
      panel.appendChild(done);
      launchConfetti();
    }
  }

  render();
})();
