/* Default V6 presentation. Existing playback/rotation retain ownership; v6=0 rolls back UI. */
(function () {
  var api = window.RealSignalPresentation;
  if (!api || !api.available) return;
  var preview = new URLSearchParams(location.search).get('guidePreview') !== '0';
  var root = document.documentElement, dock, idleTimer, state, guideWasOpen = false, guideWasV6 = false;
  var refs = {}, refreshPending = false;
  function element(tag, id, text, parent) {
    var el = document.createElement(tag);
    if (id) { el.id = id; refs[id] = el; }
    if (text) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  }
  function text(id, value) {
    var el = refs[id];
    if (el && el.textContent !== value) el.textContent = value;
  }
  function visiblePanel(id) {
    if (id === 'gwrap' && window.RealSignalGuide && window.RealSignalGuide.isOpen()) return true;
    var el = document.getElementById(id);
    return el && !el.classList.contains('hide') && (id !== 'gwrap' || el.classList.contains('show'));
  }
  function keepAwake() {
    // A radio or live directory reserves room for the remote. Only fade it over a picture.
    return !!waiting || !state || (state.state !== 'playing' && state.state !== 'live') ||
      (state.state === 'live' && (!preview || !document.querySelector?.('#screenArea video, #screenArea iframe'))) ||
      dock.contains(document.activeElement) && (!preview || !document.activeElement.matches || document.activeElement.matches(':focus-visible')) ||
      visiblePanel('gwrap') || visiblePanel('infoPanel') || visiblePanel('osdMenu');
  }
  function wake() {
    if (!dock || dock.hidden) return;
    dock.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { if (!keepAwake()) dock.classList.add('is-idle'); }, 4500);
  }
  function button(id, label, name, value, parent, aria) {
    var el = element('button', 'rsV6' + id, label, parent);
    el.type = 'button';
    if (aria) el.setAttribute('aria-label', aria);
    el.addEventListener('keydown', function (event) {
      if (/^[0-9]$/.test(event.key)) { el.blur(); return; }
      // Keep native button activation; legacy document shortcuts must not consume it.
      if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
    });
    el.addEventListener('click', function () {
      api.command(name, value); wake(); refresh();
    });
    return el;
  }
  function volumeControls(list) {
    const group = element('div', '', '', list);
    group.className = 'rs-volume';
    const label = element('span', '', '', group);
    function update() {
      textVolume();
      label.textContent = 'Volume ' + Math.round(vol * 100) + '%';
    }
    for (const step of [-0.1, 0.1]) {
      const key = element('button', '', step < 0 ? '−' : '+', group);
      key.type = 'button';
      key.setAttribute('aria-label', step < 0 ? 'Volume down' : 'Volume up');
      key.addEventListener('click', () => { api.command('volume-step', step); update(); });
    }
    update();
  }
  function textVolume() {
    if (!preview || !refs.rsSound) return;
    const quiet = typeof muted !== 'undefined' && muted ||
      typeof soundBlocked !== 'undefined' && soundBlocked || typeof vol !== 'undefined' && vol === 0;
    text('rsSound', quiet ? 'Sound on' : 'Mute');
    refs.rsSound.setAttribute('aria-label', quiet ? 'Turn sound on' : 'Mute sound');
    refs.rsSound.setAttribute('aria-pressed', !!quiet);
  }
  let waiting;
  function blocked(video, id) {
    if (!preview || !api.enabled || !dock) return;
    waiting = { video, id };
    refs.rsPlay.textContent = 'Play';
    refs.rsPlay.hidden = false;
    wake();
  }
  function mount() {
    dock = element('section', 'rsV6Dock', '', document.body);
    if (preview && typeof ResizeObserver === 'function') {
      new ResizeObserver(function () {
        if (!dock.hidden && dock.offsetHeight) root.style.setProperty('--rs-remote-height', dock.offsetHeight + 'px');
      }).observe(dock);
    }
    dock.setAttribute('aria-label', 'RealSignal television controls');
    var readout = element('div', 'rsV6Readout', '', dock);
    var dial = element('div', 'rsV6Dial', '', readout);
    element('small', '', 'CHANNEL', dial);
    element('strong', 'rsV6Channel', '—', dial);
    var copy = element('div', 'rsV6Copy', '', readout);
    element('div', 'rsV6Brand', 'REALSIGNAL / RETRO CABLE', copy);
    element('div', 'rsV6Title', 'Television is off', copy);
    element('div', 'rsV6Status', 'STANDBY', copy);
    if (preview) {
      const play = element('button', 'rsPlay', 'Play', readout);
      play.type = 'button'; play.hidden = true;
      play.addEventListener('click', () => {
        const pending = waiting;
        if (!pending || pending.id !== token || !powered) return;
        pending.video.play().then(() => {
          if (waiting === pending) { play.hidden = true; waiting = null; }
        }, () => { if (waiting === pending) play.textContent = 'Retry'; });
      });
      const audio = element('button', 'rsSound', 'Sound on', readout);
      audio.type = 'button';
      audio.addEventListener('click', () => {
        if (vol === 0) api.command('volume-step', .1);
        else api.command('mute');
        refresh(); wake();
      });
    }
    var clock = element('div', 'rsV6Clock', '', readout);
    element('time', 'rsV6Time', '', clock);
    element('div', 'rsV6Date', '', clock);
    var controls = element('nav', 'rsV6Controls', '', dock);
    controls.setAttribute('aria-label', 'Playback controls');
    button('Power', preview ? 'Power' : '⏻ Power', 'power', null, controls);
    button('ChDown', 'CH −', 'channel-step', -1, controls, 'Previous channel');
    button('ChUp', 'CH +', 'channel-step', 1, controls, 'Next channel');
    button('Guide', 'Guide', 'guide-open', null, controls);
    button('Next', preview ? 'Next' : 'Next ▶', 'next', null, controls, 'Play the next program');
    button('Menu', 'Menu', 'menu', null, controls);
    if (!preview) {
      button('Info', 'Info', 'info', null, controls);
      button('VolDown', 'VOL −', 'volume-step', -0.1, controls, 'Lower volume');
      button('VolUp', 'VOL +', 'volume-step', 0.1, controls, 'Raise volume');
      button('Mute', 'Mute', 'mute', null, controls);
      button('Cast', 'Cast', 'cast', null, controls, 'Cast RealSignal to a television');
    }
    document.addEventListener('pointermove', wake);
    document.addEventListener('pointerdown', wake);
    document.addEventListener('keydown', wake);
    document.addEventListener('focusin', wake);
    document.addEventListener('focusout', wake);
  }
  function refresh() {
    var active = !!api.enabled;
    root.classList.toggle('rs-v6-watch', active);
    if (preview) root.classList.toggle('rs-guide-preview', active);
    if (!active) {
      root.classList.remove('rs-watch-video'); root.classList.remove('rs-after-hours');
      if (dock) { dock.hidden = true; clearTimeout(idleTimer); }
      guideWasOpen = false;
      guideWasV6 = false;
      return;
    }
    if (!dock) mount();
    var entering = dock.hidden;
    dock.hidden = false;
    state = api.snapshot();
    if (preview) {
      if (waiting && (!powered || waiting.id !== token || !waiting.video.isConnected || !waiting.video.paused)) {
        waiting = null; refs.rsPlay.hidden = true;
      }
      const station = state.state !== 'standby' && state.channel && typeof byNum === 'function' && byNum(state.channel.number);
      root.classList.toggle('rs-after-hours', !!window.RealSignalViewer?.movie(station));
      textVolume();
    }
    if (preview) root.classList.toggle('rs-watch-video', state.state === 'playing' && !!document.getElementById('screenArea')?.querySelector?.('video,iframe'));
    text('rsV6Channel', state.state === 'standby' ? '—' : String(state.channel && state.channel.number || '—'));
    text('rsV6Title', state.current ? state.current.title : state.state === 'standby' ? 'Press Power to start watching' : state.channel ? state.channel.name : 'Select a channel');
    text('rsV6Status', state.state === 'standby' ? 'STANDBY' : [state.state.toUpperCase(), state.channel && state.channel.name].filter(Boolean).join(' · '));
    var now = new Date();
    text('rsV6Time', typeof fmtClock === 'function' ? fmtClock(now) : now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toUpperCase());
    text('rsV6Date', now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase());
    refs.rsV6Power.setAttribute('aria-pressed', state.state !== 'standby');
    if (refs.rsV6Mute) refs.rsV6Mute.setAttribute('aria-pressed', typeof muted !== 'undefined' && !!muted);
    var guideOpen = !!visiblePanel('gwrap');
    refs.rsV6Guide.setAttribute('aria-expanded', guideOpen || !!window.RealSignalGuide?.isOpen());
    if (guideWasOpen && !guideOpen && !guideWasV6) refs.rsV6Guide.focus();
    guideWasOpen = guideOpen;
    guideWasV6 = !!(window.RealSignalGuide && window.RealSignalGuide.isOpen());
    if (entering || keepAwake()) wake();
  }
  function scheduleRefresh() {
    if (refreshPending || !api.enabled) return;
    refreshPending = true;
    requestAnimationFrame(function () {
      refreshPending = false;
      refresh();
    });
  }
  window.RealSignalWatchingShell = { refresh, scheduleRefresh, volumeControls, blocked };
  refresh();
  wake();
  setInterval(refresh, 1000);
  if (window.RealSignalViewer?.automatic) {
    const boot = () => window.RealSignalViewer.start(powered, !api.enabled, () => {
      api.command('power');
      refresh();
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true});
    else boot();
  }
})();
