/* Desktop, phone and rollback layouts use the same action list. Resolve the
   app's globals on open so the current wrappers own playback and casting. */
window.RealSignalMenu = (function () {
  let opener;
  function close() {
    if (!osdOpen()) return;
    $('osdMenu').classList.add('hide');
    if (opener?.isConnected) opener.focus({preventScroll:true});
    opener = null;
  }
  function open() {
    const menu = $('osdMenu');
    if (!menu) return;
    opener = document.activeElement;
    const modern = document.documentElement.classList.contains('rs-guide-preview');
    const items = [
      {label:modern?"Program info":"Info",act:toggleInfo,modern:true},
      {label:"Cast",act:()=>window.__rsCastRequest?.(),modern:true,standby:true},
      {label:"Volume down",remote:true,act:()=>setVol(-0.1),val:()=>Math.round(vol*100)+"%",modern:true},
      {label:"Volume up",remote:true,act:()=>setVol(0.1),val:()=>Math.round(vol*100)+"%",modern:true},
      {label:"Mute",remote:true,act:toggleMute,val:()=>muted?"On":"Off",modern:true},
      {label:"Fullscreen",act:toggleFullscreen},
      {label:"Screen fit",act:toggleAspect,val:()=>aspectFill?"Fill":"Fit"},
      {label:"Picture-in-picture",act:togglePip,show:()=>!!document.pictureInPictureEnabled},
      {label:"Captions",act:toggleCC,val:()=>ccOn?"On":"Off",show:()=>!!curItem?.hasCC},
      {label:"Sleep timer",act:cycleSleep,val:()=>sleepMin?sleepMin+" min":"Off"},
      {label:"Program source",act:openSource,show:()=>!!curItem?.id||!!curItem?.url},
      {label:modern?"Hide this program":"Banish program",act:banishCurrent,show:()=>!!curItem?.id&&!byNum(curNum)?.source},
      {label:"Settings",act:toggleSettings,standby:true},
      {label:"Controls and shortcuts",act:toggleHelp,standby:true}
    ];
    const header = document.createElement('div');
    header.className = 'osd-h';
    header.textContent = 'Menu';
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'osd-x';
    dismiss.textContent = 'Close';
    dismiss.addEventListener('click', close);
    header.append(dismiss);
    const list = document.createElement('div');
    list.className = 'osd-list';
    if (modern && powered) window.RealSignalWatchingShell.volumeControls(list);
    for (const [index, item] of items.entries()) {
      if ((modern && item.remote) || (!modern && item.modern) || (!powered && !item.standby) || (item.show && !item.show())) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'osd-item';
      button.dataset.menuAction = index;
      button.textContent = item.label;
      let value;
      if (item.val) {
        value = document.createElement('span');
        value.textContent = item.val();
        button.append(value);
      }
      button.addEventListener('click', () => {
        if (!value) close();
        item.act();
        if (value) value.textContent = item.val();
      });
      list.append(button);
    }
    menu.replaceChildren(header, list);
    menu.classList.remove('hide');
    (list.querySelector('button') || dismiss).focus({preventScroll:true});
  }
  function key(event) {
    if (event.key === 'Escape' || event.key.toLowerCase() === 'n') {
      event.preventDefault(); close(); return;
    }
    if (!['ArrowUp','ArrowDown','Tab'].includes(event.key)) return;
    event.preventDefault();
    const buttons = Array.from($('osdMenu').querySelectorAll('button'));
    const at = buttons.indexOf(document.activeElement);
    const delta = event.key === 'ArrowUp' || event.shiftKey ? -1 : 1;
    buttons[(at + delta + buttons.length) % buttons.length].focus();
  }
  return { open, close, key };
})();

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
    idleTimer = setTimeout(function () { if (!keepAwake()) dock.classList.add('is-idle'); }, preview ? 3000 : 4500);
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
  let waiting, clockMinute;
  function blocked(video, id) {
    if (!preview || !api.enabled || !dock) return;
    waiting = { video, id };
    refs.rsPlay.textContent = 'Play';
    refs.rsPlay.hidden = false;
    wake();
  }
  function tuning(big, prompt) {
    const pending = big === "YOU'RE WATCHING" || big === 'TUNING…' || big === 'LOADING PROGRAM' ||
      prompt === 'FINDING NEXT PROGRAM' || prompt === 'BUILDING QUEUE';
    const station = preview && api.enabled && pending && byNum(curNum);
    ov.classList.toggle('rs-tuning', !!station);
    if (!station) return false;
    ovBig.textContent = 'CH ' + String(station.num).padStart(2, '0');
    ovStandby.style.display = 'block';
    ovStandby.textContent = canonicalChannelLabel(station);
    ovSub.textContent = 'Tuning';
    return true;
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
    if (!preview) element('div', 'rsV6Brand', 'REALSIGNAL / RETRO CABLE', copy);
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
    button('Power', preview ? 'Power' : '⏻ Power', 'power', null, controls, 'Power').title = 'Power';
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
    document.addEventListener('pointermove', wake, { passive: true });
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
    const title = state.current ? state.current.title : state.state === 'standby' ? 'Press Power to start watching' : state.channel?.name || 'Select a channel';
    if (refs.rsV6Title.textContent !== title) {
      text('rsV6Title', title);
      refs.rsV6Title.title = title;
    }
    const station = state.channel?.name;
    const label = preview && state.state === 'pending' ? 'TUNING' : state.state.toUpperCase();
    const duplicate = preview && (!state.current || state.current.title === station);
    text('rsV6Status', state.state === 'standby' ? 'STANDBY' : [label, !duplicate && station].filter(Boolean).join(' · '));
    const now = new Date(), minute = Math.floor(now.getTime() / 60000) + ':' + (typeof clk24 !== 'undefined' && clk24);
    if (clockMinute !== minute) {
      clockMinute = minute;
      text('rsV6Time', typeof fmtClock === 'function' ? fmtClock(now) : now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toUpperCase());
      text('rsV6Date', now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase());
    }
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
  window.RealSignalWatchingShell = { refresh, scheduleRefresh, volumeControls, blocked, tuning };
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
