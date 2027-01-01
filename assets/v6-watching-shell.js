/* Desktop, phone and rollback layouts use the same action list. Resolve the
   app's globals on open so the current wrappers own playback and casting. */
window.RealSignalMenu = (function () {
  let opener;
  // The video surface resumes playback on click. Remote actions must stay inside the menu.
  document.getElementById('osdMenu')?.addEventListener('click', event => event.stopPropagation());
  function close() {
    if (!osdOpen()) return;
    $('osdMenu').classList.add('hide');
    $('rsV6Menu')?.setAttribute('aria-expanded', 'false');
    if (opener?.isConnected) opener.focus({preventScroll:true});
    opener = null;
  }
  function open() {
    const menu = $('osdMenu');
    if (!menu) return;
    opener = document.activeElement;
    const modern = document.documentElement.classList.contains('rs-guide-preview');
    const media = modern && powered && document.querySelector('#screenArea video, #screenArea audio');
    const items = [
      {label:media?.paused ? 'Resume' : 'Pause',act:()=>togglePlayback(),show:()=>media?.readyState >= 2 && !media.ended},
      {label:modern?"Program info":"Info",act:toggleInfo,modern:true},
      {label:"Cast",act:()=>window.__rsCastRequest?.(),modern:true,standby:true},
      {label:"Fullscreen",act:toggleFullscreen},
      {label:"Screen fit",act:toggleAspect,val:()=>aspectFill?"Fill":"Fit"},
      {label:"Picture-in-picture",act:togglePip,show:()=>!!document.pictureInPictureEnabled},
      {label:"Captions",act:toggleCC,val:()=>ccOn?"On":"Off",show:()=>!!curItem?.hasCC},
      {label:"Sleep timer",act:cycleSleep,val:()=>sleepMin?sleepMin+" min":"Off"},
      {label:"Program source",act:openSource,show:()=>!!curItem?.id||!!curItem?.url},
      {label:modern?"Hide this program":"Banish program",act:banishCurrent,show:()=>!!curItem?.id&&!byNum(curNum)?.source},
      {label:"Settings",act:()=>window.toggleSettings?.(),standby:true,show:()=>!modern},
      {label:modern?"Shortcuts":"Controls and shortcuts",act:toggleHelp,standby:true}
    ];
    const header = document.createElement('div');
    header.className = 'osd-h';
    header.textContent = modern ? 'Remote' : 'Menu';
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'osd-x';
    dismiss.textContent = modern ? '×' : 'Close';
    dismiss.setAttribute('aria-label', 'Close remote');
    dismiss.addEventListener('click', close);
    header.append(dismiss);
    const list = document.createElement('div');
    list.className = 'osd-list';
    if (modern && powered) window.RealSignalWatchingShell.volumeControls(list);
    for (const item of items) {
      if ((!modern && item.modern) || (!powered && !item.standby) || (item.show && !item.show())) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'osd-item';
      button.textContent = item.label;
      if (modern) window.RealSignalWatchingShell.icon(button, item.label);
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
    $('rsV6Menu')?.setAttribute('aria-expanded','true');
    (list.querySelector('button') || dismiss).focus({preventScroll:true});
  }
  function key(event) {
    if (event.key === 'Escape' || event.key.toLowerCase() === 'n') {
      event.preventDefault(); close(); return;
    }
    if (!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Tab'].includes(event.key)) return;
    event.preventDefault();
    const buttons = Array.from($('osdMenu').querySelectorAll('button'));
    const at = buttons.indexOf(document.activeElement);
    const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
    const grid = document.documentElement.classList.contains('rs-guide-preview');
    const step = grid && vertical && at > 0 ? 2 : 1;
    const back = event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.shiftKey;
    const next = at + (back ? -step : step);
    const wrap = next < 0 ? (at === 0 ? buttons.length - 1 : 0) : next % buttons.length;
    buttons[wrap].focus();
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
  const symbols = {
    "Pause": "M8 5v14 M16 5v14",
    "Resume": "M6 4l13 8-13 8Z",
    "Program info": "M12 11v5 M12 7.5v.5 M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Z",
    "Cast": "M3 16a5 5 0 0 1 5 5 M3 11a10 10 0 0 1 10 10 M3 7V4h18v15h-4 M3 20v1h1",
    "Fullscreen": "M4 9V4h5 M15 4h5v5 M20 15v5h-5 M4 15v5h5",
    "Screen fit": "M2 5h20v14H2z M9 12h6 M8 10l-2 2 2 2 M16 10l2 2-2 2",
    "Picture-in-picture": "M3 5h18v14H3z M12 11h6v5h-6z",
    "Captions": "M2 5h20v14H2z M10 10c-5-3-5 7 0 4 M17 10c-5-3-5 7 0 4",
    "Sleep timer": "M9 3a9.5 9.5 0 1 0 12 12A9 9 0 0 1 9 3Z M15 4h5l-5 5h5",
    "Program source": "M9 5H4v15h15v-5 M13 4h7v7 M20 4L10 14",
    "Hide this program": "M3 3l18 18 M9 5a13 13 0 0 1 13 7l-3 4 M15 19C9 20 4 16 2 12l3-4 M9 10a3 3 0 0 0 5 5",
    "Shortcuts": "M2 5h20v14H2z M6 9h.5 M10 9h.5 M14 9h.5 M18 9h.5 M6 12h.5 M10 12h.5 M14 12h.5 M18 12h.5 M9 15h6",
    "Settings": "M10 3h4l.5 2L17 6.5l2.2-.5 2 3.5-1.6 1.7v2l1.6 1.5-2 3.4-2.2-.5-2.5 1.4-.5 2h-4l-.5-2L7 17.6l-2.2.5-2-3.4 1.6-1.5v-2L2.8 9.5l2-3.5 2.2.5L9.5 5Z M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7",
    "Sound": "M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 6q6 6 0 12",
    "Muted": "M3 9h4l5-4v14l-5-4H3z M16 10l5 5 M21 10l-5 5",
    "Guide": "M3 4.5h18v15H3z M9 5v14 M3 12h18",
    "Next": "M6 5l10 7-10 7z M19 5v14",
    "Remote": "M9 2h6q3 0 3 3v14q0 3-3 3H9q-3 0-3-3V5q0-3 3-3Z M12 6a2.5 2.5 0 1 0 .01 0 M10 14h.1 M14 14h.1 M10 17.5h.1 M14 17.5h.1"
  };
  // Only the static symbols above enter the markup. Labels remain plain text.
  function icon(parent, name) {
    if (!preview || !Object.prototype.hasOwnProperty.call(symbols,name)) return;
    const mark = element("i", "", "", parent);
    mark.setAttribute("aria-hidden", "true");
    mark.className = "rs-glyph";
    mark.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + symbols[name] + '"/></svg>';
  }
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
      if (name !== 'menu' && window.RealSignalMenu && visiblePanel('osdMenu')) window.RealSignalMenu.close();
      if (typeof name === 'function') name();
      else api.command(name, value);
      wake(); refresh();
    });
    return el;
  }
  function volumeControls(list) {
    const group = element('div', '', '', list);
    group.className = 'rs-volume';
    const label = element('span', '', '', group);
    const meter = element('meter', '', '', group);
    meter.setAttribute('aria-hidden','true');
    function update() {
      textVolume();
      const quiet = refs.rsSound.getAttribute('aria-pressed') === 'true';
      label.textContent = quiet ? 'Muted' : 'Volume ' + Math.round(vol * 100) + '%';
      meter.value = quiet ? 0 : vol;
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
    const pressed = String(!!quiet);
    if (refs.rsSound.getAttribute('aria-pressed') === pressed) return;
    refs.rsSound.title = quiet ? 'Turn sound on' : 'Mute sound';
    refs.rsSound.setAttribute('aria-label', refs.rsSound.title);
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
      const audio = element('button', 'rsSound', '', readout);
      icon(audio, 'Sound');
      icon(audio, 'Muted');
      audio.type = 'button';
      audio.addEventListener('click', () => {
        if (visiblePanel('osdMenu')) window.RealSignalMenu.close();
        if (vol === 0) api.command('volume-step', .1);
        else api.command('mute');
        refresh(); wake();
      });
    }
    var clock = element('div', 'rsV6Clock', '', readout);
    element('time', 'rsV6Time', '', clock);
    element('div', 'rsV6Date', '', clock);
    if (preview) {
      const settings = button('Settings', 'Settings', () => {
        refs.rsV6Settings.focus({preventScroll:true});
        if (window.toggleSettings) toggleSettings();
        else quickBanner("Settings unavailable. Reload to try again.");
      }, null, readout);
      settings.title = 'Settings';
      settings.setAttribute('aria-haspopup', 'dialog');
      settings.setAttribute('aria-controls','settingsOv');
      icon(settings, 'Settings');
    }
    var controls = element('nav', 'rsV6Controls', '', dock);
    controls.setAttribute('aria-label', 'Playback controls');
    if (!preview) button('Power', '⏻ Power', 'power', null, controls, 'Power');
    button('ChDown', 'CH −', 'channel-step', -1, controls, 'Previous channel');
    button('ChUp', 'CH +', 'channel-step', 1, controls, 'Next channel');
    button('Guide', 'Guide', 'guide-open', null, controls);
    button('Next', preview ? 'Next' : 'Next ▶', 'next', null, controls, 'Play the next program');
    if (preview) button('Power', 'Start', 'power', null, controls, 'Start watching');
    const menu = button('Menu', preview ? 'Remote' : 'Menu', 'menu', null, controls);
    menu.setAttribute('aria-controls','osdMenu');
    menu.setAttribute('aria-haspopup','dialog');
    menu.setAttribute('aria-expanded','false');
    icon(refs.rsV6Guide,'Guide');
    icon(refs.rsV6Next,'Next');
    icon(menu,'Remote');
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
      const standby = state.state === 'standby';
      refs.rsV6Power.hidden = !standby;
      refs.rsV6Next.hidden = standby;
    }
    if (preview) root.classList.toggle('rs-watch-video', state.state === 'playing' && !!document.getElementById('screenArea')?.querySelector?.('video,iframe'));
    text('rsV6Channel', state.state === 'standby' ? '—' : String(state.channel && state.channel.number || '—'));
    const title = state.current ? state.current.title : state.state === 'standby' ? (preview ? 'Ready to watch' : 'Press Power to start watching') : state.channel?.name || 'Select a channel';
    if (refs.rsV6Title.textContent !== title) {
      text('rsV6Title', title);
      refs.rsV6Title.title = title;
    }
    const station = state.channel?.name;
    const label = preview && state.state === 'pending' ? 'TUNING' : state.state.toUpperCase();
    const duplicate = preview && (!state.current || state.current.title === station);
    const showStation = !duplicate && station;
    const liveStation = preview && label === 'LIVE' && /^live\b/i.test(showStation);
    text('rsV6Status', state.state === 'standby' ? 'STANDBY' :
      [!liveStation && label, showStation].filter(Boolean).join(' · '));
    const now = new Date(), minute = Math.floor(now.getTime() / 60000) + ':' + (typeof clk24 !== 'undefined' && clk24);
    if (clockMinute !== minute) {
      clockMinute = minute;
      text('rsV6Time', typeof fmtClock === 'function' ? fmtClock(now) : now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toUpperCase());
      text('rsV6Date', now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase());
    }
    if (!preview) refs.rsV6Power.setAttribute('aria-pressed', state.state !== 'standby');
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
  window.RealSignalWatchingShell = { refresh, scheduleRefresh, volumeControls, icon, blocked, tuning };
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
