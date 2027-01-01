/* One default guide presenter. Reads shelves; never discovers or prepares media. */
(function () {
  var api = window.RealSignalPresentation;
  if (!api || !api.available) return;
  var guideMode = new URLSearchParams(location.search).get('guidePreview');
  var preview = guideMode !== '0';
  var listings = preview && window.RealSignalGuidePreviews;
  var active = {}, tuned = null;
  var panel, list, refs = {}, rowRefs = {}, entries = [], selected = null, opener, timer, opened = false;
  var scrollFrame = null, expanded = false, lastTuned = null;
  var category = 'all', view = 'all', search = '', scroll = 0, focusId = '', renderedKey = '';
  var oldOpen = window.openGuide, oldClose = window.closeGuide;
  function el(tag, id, text, parent, cls) {
    var node = document.createElement(tag);
    if (id) { node.id = id; refs[id] = node; }
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    if (parent) parent.appendChild(node);
    return node;
  }
  function put(node, text) { text = String(text == null ? '' : text); if (node.textContent !== text) node.textContent = text; }
  function now() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  function measured(action, started) {
    var ms = Math.max(0, now() - started);
    panel.setAttribute('data-' + action + '-ms', ms.toFixed(2));
    try { if (window.__rsRelease2Telemetry) window.__rsRelease2Telemetry.record({ type: 'guide-' + action, ms: ms, requested: true, presentation: 'v6' }); } catch (_) {}
  }
  function button(id, label, parent, fn, cls) {
    var node = el('button', id, label, parent, cls); node.type = 'button'; node.addEventListener('click', fn); return node;
  }
  function snapshot(number) {
    try {
      var s = api.snapshot(number) || {};
      if (listings && number != null && number !== tuned && s.state === 'pending' && !s.current && !s.starting && !s.next) {
        var offer = listings.read(number);
        if (offer) return Object.assign({}, s, { available: offer });
      }
      return s;
    } catch (_) { return { state: 'pending' }; }
  }
  function runtime(program) {
    var seconds = program && program.durationSeconds;
    if (!(Number(seconds) > 0) || !Number.isFinite(Number(seconds))) return '';
    var minutes = Math.max(1, Math.round(seconds / 60));
    return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' hr' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');
  }
  function airTime(program) {
    return Number(program && program.startsAt) > 0
      ? new Date(program.startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  }
  function programs(s) {
    const first = s.available || s.current || s.starting || s.next || null;
    let second = s.available ? s.available.alternative : s.current || s.starting ? s.next : s.later;
    // A duplicate preview adds no information. Never suppress an actual Next reservation.
    if (s.available && second && first.title === second.title) second = null;
    return { first, second,
      label: s.available ? 'Available' : s.live ? 'Live' : s.current ? (s.current.isAd ? 'Commercial break' : 'Playing') : s.starting ? 'Starting' : 'Coming up' };
  }
  function updateRow(row, s) {
    var p = programs(s);
    if (preview) {
      row.host.classList.toggle('is-pending', !p.first);
      row.host.classList.toggle('has-preview', !!s.available);
      row.host.classList.toggle('has-next', !!p.second);
      if (s.current && s.current.durationSeconds > 0 && s.position != null) {
        if (!row.progress) {
          row.progress = el('progress', '', '', row.playing);
          row.progress.setAttribute('aria-hidden', 'true');
        }
        row.progress.hidden = false;
        row.progress.max = s.current.durationSeconds;
        row.progress.value = s.position;
      } else if (row.progress) row.progress.hidden = true;
    }
    if (p.first && !row.meta) row.meta = el('small', '', '', row.playing);
    if (p.second && !row.nextMeta) row.nextMeta = el('small', '', '', row.following);
    put(row.now, p.first ? p.first.title : preview ? (expanded ? 'Details on tune' : row.about || 'Listing pending') : 'Program information pending');
    if (preview) {
      row.now.title = p.first ? p.first.title : row.about || 'Program details pending';
      row.next.title = p.second ? p.second.title : '';
    }
    put(row.next, p.second ? p.second.title : preview ? '—' : s.live ? 'Program information unavailable' : 'Next program pending');
    if (row.meta) {
      var meta = [p.label, runtime(p.first)].filter(Boolean).join(' · ');
      if (preview && s.available) meta = runtime(p.first) || p.label;
      else if (preview && !p.first) meta = '';
      else if (preview && s.current && s.remainingSeconds > 0) meta = runtime({ durationSeconds: s.remainingSeconds }) + ' left';
      put(row.meta, meta);
    }
    if (row.nextMeta) {
      var preparing = p.second && p.second.preparing;
      row.nextMeta.hidden = preview && !preparing;
      put(row.nextMeta, preview ? (preparing ? 'Preparing' : '') : [airTime(p.second), runtime(p.second), preparing ? 'Preparing' : ''].filter(Boolean).join(' · '));
    }
  }
  function markTuned(row, on) {
    row.button.setAttribute('aria-current', on ? 'true' : 'false');
    row.host.classList.toggle('is-tuned', on);
    row.tuned.hidden = !on;
  }
  function updateActive(s) {
    active = s;
    var number = s.state !== 'standby' && s.channel ? s.channel.number : null;
    if (number !== tuned) {
      if (rowRefs[tuned]) markTuned(rowRefs[tuned], false);
      tuned = number;
      if (rowRefs[tuned]) markTuned(rowRefs[tuned], true);
    }
    put(refs.rsGuideClock, new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    var screen = document.getElementById('screenArea');
    var video = screen && screen.querySelector('video');
    var picture = s.state === 'playing' && screen && (video && video.videoWidth > 0 || screen.querySelector('iframe'));
    document.documentElement.classList.toggle('rs-guide-picture', !!picture);
  }
  function watch(number) {
    if (number == null || preview && active.state === 'standby') return;
    close();
    if (!preview || number !== tuned || !active.current) api.command('tune', number);
  }
  function markSelected(row, active) {
    if (!row) return;
    row.button.setAttribute('aria-pressed', active);
    row.button.tabIndex = row.favorite.tabIndex = active ? 0 : -1;
    row.host.classList.toggle('is-selected', active);
  }
  function select(number, focus) {
    if (selected !== number) markSelected(rowRefs[selected], false);
    selected = number;
    markSelected(rowRefs[number], true);
    details();
    if (focus && rowRefs[number]) {
      rowRefs[number].button.focus({ preventScroll: true });
      rowRefs[number].host.scrollIntoView({ block: 'nearest' });
    }
  }
  function details(currentSnapshot) {
    var entry = entries.find(function (item) { return item.number === selected; });
    refs.rsV6GuideWatch.disabled = !entry || preview && active.state === 'standby';
    put(refs.rsV6GuideChannelName, entry ? entry.name : 'Choose a channel');
    put(refs.rsV6GuideNumber, entry ? 'CH ' + entry.number : 'PROGRAM DETAILS');
    put(refs.rsV6GuideDescription, entry ? entry.description || entry.categoryLabel : 'Search or choose a category to browse.');
    var s = entry ? currentSnapshot || (preview && entry.number === tuned ? active : snapshot(entry.number)) : {}, p = programs(s);
    put(refs.rsV6GuideProgram, p.first ? p.first.title : preview && entry ? entry.name : 'Program information pending');
    if (preview) refs.rsV6GuideProgram.classList.toggle("rsg-long", refs.rsV6GuideProgram.textContent.length > 38);
    put(refs.rsV6GuideRuntime, [preview && !p.first ? (s.state === 'standby' ? 'Standby' : 'Program details pending') : p.label, preview && p.first && p.first.year, runtime(p.first), p.first && p.first.provider].filter(Boolean).join(' · '));
    refs.rsV6GuideFollowing.hidden = preview && !p.second;
    put(refs.rsV6GuideFollowing, p.second ? [s.available ? 'Also available' : 'Next', airTime(p.second), p.second.title, runtime(p.second), p.second.preparing ? 'Preparing' : ''].filter(Boolean).join(' · ') : s.live ? 'Program information unavailable' : 'Next program pending');
    var remaining = s.remainingSeconds;
    put(refs.rsV6GuideRemaining, remaining != null && Number.isFinite(Number(remaining)) ?
      preview ? remaining === 0 ? 'Ending now' : runtime({ durationSeconds: remaining }) + ' remaining' :
      Math.ceil(remaining / 60) + ' min remaining' : '');
    put(refs.rsV6GuideWatch, preview && active.state === 'standby' ? 'Press Power to watch' :
      preview && entry && entry.number === tuned && active.current ? 'Watch' :
      entry ? 'Watch channel ' + entry.number + ' →' : 'Watch channel');
    if (preview) {
      movieRail(tuned);
      refs.rsGuideTransport.hidden = !entry || entry.number !== tuned || !active.current;
      refs.rsV6GuideWatch.setAttribute('aria-label', entry && entry.number === tuned && active.current ? 'Return to watching' : refs.rsV6GuideWatch.textContent);
      var progress = refs.rsGuidePreviewProgress, duration = s.current && s.current.durationSeconds;
      progress.hidden = !(duration > 0 && s.position != null);
      if (!progress.hidden) { progress.max = duration; progress.value = s.position; }
    }
  }
  function favorite(number) {
    var focus = document.activeElement, oldScroll = list.scrollTop;
    api.command('favorite', number); render(); list.scrollTop = oldScroll; refresh();
    var row = rowRefs[number];
    if (row && focus && focus.id === 'rsV6GuideRow-' + number) row.button.focus({ preventScroll: true });
    else if (row && focus && focus.id === 'rsV6GuideFav-' + number) row.favorite.focus({ preventScroll: true });
    else if (focus && !panel.contains(focus)) refs.rsV6GuideFavorites.focus();
  }
  // A shortcut to neighboring movie stations, using only the directory already on the device.
  var railChannel;
  function movieRail(number) {
    if (railChannel === number || typeof byNum !== 'function' || !window.RealSignalViewer) return;
    railChannel = number;
    var rail = refs.rsMovieRail;
    rail.textContent = '';
    if (!window.RealSignalViewer.movie(byNum(number))) return;
    var movies = api.directory().filter(entry => window.RealSignalViewer.movie(byNum(entry.number)));
    var index = movies.findIndex(entry => entry.number === number);
    if (index < 0 || movies.length < 5) return;
    for (let offset = -2; offset <= 2; offset++) {
      const movie = movies[(index + offset + movies.length) % movies.length];
      const tile = button('', '', rail, () => watch(movie.number));
      tile.title = movie.name;
      if (offset === 0) tile.setAttribute('aria-current', 'true');
      el('small', '', 'CH ' + movie.number, tile);
      el('span', '', movie.name, tile);
    }
  }
  function render() {
    var needle = search.toLowerCase().trim();
    entries = api.directory().filter(function (entry) {
      if (category !== 'all' && entry.categoryId !== category) return false;
      if (view === 'favorites' && !entry.favorite || view === 'recent' && entry.recentIndex < 0) return false;
      if (!needle) return true;
      var s = snapshot(entry.number);
      return [entry.number, entry.name, entry.categoryLabel, entry.description,
        s.available && s.available.title, s.available && s.available.alternative && s.available.alternative.title, s.current && s.current.title, s.next && s.next.title, s.later && s.later.title].join(' ').toLowerCase().includes(needle);
    });
    if (view === 'recent') entries.sort(function (a, b) { return a.recentIndex - b.recentIndex; });
    if (!entries.some(function (entry) { return entry.number === selected; })) selected = entries.length ? entries[0].number : null;
    var key = JSON.stringify([category, view, search, entries]);
    if (key === renderedKey) { select(selected, false); return; }
    renderedKey = key;
    var hosts = []; rowRefs = {};
    entries.forEach(function (entry) {
      var host = el('div', '', '', null, 'rsg-row'); host.dataset.channelNum = entry.number; hosts.push(host);
      var choose = button('rsV6GuideRow-' + entry.number, '', host, function () {
        select(entry.number, false);
        if (preview && active.state !== 'standby') watch(entry.number);
      }, 'rsg-select');
      var identity = el('span', '', '', choose, 'rsg-channel');
      el('strong', '', String(entry.number), identity, 'rsg-digits');
      var name = el('span', '', entry.name, identity, 'rsg-channel-name');
      var marker = preview ? el('span', '', 'Tuned', name, 'rsg-tuned') : null;
      var playing = el('span', '', '', choose, 'rsg-program');
      var now = el('span', 'rsV6GuideNow-' + entry.number, '', playing, 'rsg-program-title');
      var following = el('span', '', '', choose, 'rsg-next');
      var next = el('span', 'rsV6GuideNext-' + entry.number, '', following, 'rsg-program-title');
      var fav = button('rsV6GuideFav-' + entry.number, entry.favorite ? '★' : '☆', host, function () { favorite(entry.number); }, 'rsg-favorite');
      fav.setAttribute('aria-label', (entry.favorite ? 'Remove ' : 'Save ') + entry.name + (entry.favorite ? ' from favorites' : ' to favorites'));
      fav.setAttribute('aria-pressed', entry.favorite);
      rowRefs[entry.number] = { host: host, button: choose, favorite: fav, now: now, playing: playing, next: next, following: following, tuned: marker, about: entry.description || entry.categoryLabel };
      markSelected(rowRefs[entry.number], entry.number === selected);
      if (preview) markTuned(rowRefs[entry.number], entry.number === tuned);
      if (!preview) updateRow(rowRefs[entry.number], {});
    });
    list.replaceChildren.apply(list, hosts);
    refs.rsV6GuideEmpty.hidden = entries.length > 0;
    put(refs.rsV6GuideCount, entries.length + (entries.length === 1 ? ' channel' : ' channels'));
    ['All', 'Favorites', 'Recent'].forEach(function (name) {
      refs['rsV6Guide' + name].setAttribute('aria-pressed', view === name.toLowerCase());
    });
    refs.rsV6GuideCategory.value = category;
    api.categories().forEach(function (group) { var node = refs['rsV6GuideCat-' + group.id]; if (node) node.setAttribute('aria-pressed', category === group.id); });
    select(selected, false);
  }
  function filter() { render(); list.scrollTop = 0; refresh(); }
  // The two layouts share the same rows, scroll container, player and snapshots.
  function toggleLayout() {
    var top = list.getBoundingClientRect().top;
    var first = entries[firstVisibleRow(top)];
    var selectedBox = rowRefs[selected] && rowRefs[selected].host.getBoundingClientRect();
    var keepSelection = selectedBox && selectedBox.top >= top && selectedBox.bottom <= list.getBoundingClientRect().bottom;
    expanded = !expanded;
    document.documentElement.classList.toggle('rs-guide-expanded', expanded);
    refs.rsGuideLayout.setAttribute('aria-pressed', expanded);
    put(refs.rsGuideLayout, expanded ? 'Compact' : 'Expand');
    if (first) list.scrollTop += rowRefs[first.number].host.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (keepSelection) revealSelection();
    refresh();
  }
  function keydown(event) {
    if (!opened) return;
    event.stopPropagation(); // Keep existing page shortcuts out of this dialog.
    if (event.key === 'Escape' || event.key === 'BrowserBack') { event.preventDefault(); close(); return; }
    if (event.key === 'Tab') {
      var controls = Array.from(panel.querySelectorAll('button,input,select')).filter(function (node) { return !node.disabled && !node.hidden && node.tabIndex >= 0 && node.getClientRects().length; });
      var first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      return;
    }
    var row = entries.findIndex(function (entry) { return event.target === rowRefs[entry.number].button; });
    var input = refs.rsV6GuideSearch;
    if (preview && event.target !== input && event.target !== refs.rsV6GuideCategory && !event.altKey && !event.ctrlKey && !event.metaKey) {
      if (/^e$/i.test(event.key)) { event.preventDefault(); toggleLayout(); return; }
      if (/^g$/i.test(event.key)) { event.preventDefault(); close(); return; }
      if (/^f$/i.test(event.key) && row >= 0) { event.preventDefault(); favorite(selected); return; }
    }
    if (preview && event.key === 'Enter' && row >= 0) {
      event.preventDefault(); watch(entries[row].number);
    } else if (preview && event.target === input && event.key === 'Enter' && /^\d{1,3}$/.test(search.trim())) {
      event.preventDefault();
      var number = Number(search.trim());
      if (api.directory().some(function (entry) { return entry.number === number; })) watch(number);
    } else if (preview && event.target === input && event.key === 'ArrowDown' && selected != null) {
      event.preventDefault(); select(selected, true);
    } else if (preview && row >= 0 && /^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault(); input.value = search = event.key; input.focus(); filter();
    } else if (row >= 0 && ['ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
      event.preventDefault();
      var index = event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 : Math.max(0, Math.min(entries.length - 1, row + (event.key === 'ArrowDown' ? 1 : -1)));
      select(entries[index].number, true);
    } else if (row >= 0 && event.key === 'ArrowRight') {
      event.preventDefault();
      if (expanded || refs.rsV6GuideWatch.disabled) rowRefs[selected].favorite.focus();
      else refs.rsV6GuideWatch.focus();
    }
    else if (rowRefs[selected] && event.target === rowRefs[selected].favorite && event.key === 'ArrowLeft') {
      event.preventDefault(); rowRefs[selected].button.focus();
    }
    else if (event.target === refs.rsV6GuideWatch && event.key === 'ArrowLeft' && selected != null) { event.preventDefault(); rowRefs[selected].button.focus(); }
  }
  function mount() {
    panel = el('section', 'rsV6GuidePanel', '', document.body); panel.hidden = true;
    if (preview) panel.classList.add('rsg-preview');
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'rsV6GuideHeading');
    var header = el('header', '', '', panel, 'rsg-header');
    var heading = el('h1', 'rsV6GuideHeading', preview ? 'RealSignal' : 'Program guide', header);
    if (preview) {
      heading.setAttribute('aria-label', 'RealSignal program guide');
      el('time', 'rsGuideClock', '', header);
      var layout = button('rsGuideLayout', 'Expand', header, toggleLayout);
      layout.setAttribute('aria-label', 'Expanded guide');
      layout.setAttribute('aria-pressed', 'false');
      layout.title = 'Switch between compact and expanded guide (E)';
    } else el('span', 'rsV6GuideCount', '', header, 'rsg-count');
    button('rsV6GuideClose', preview ? '×' : 'Close ✕', header, close).setAttribute('aria-label', 'Close guide');
    var toolbar = el('div', '', '', panel, 'rsg-toolbar');
    var label = el('label', '', preview ? '' : 'Search the lineup', toolbar, 'rsg-search-label');
    var input = el('input', 'rsV6GuideSearch', '', label); input.type = 'search'; input.placeholder = preview ? 'Channel or show' : 'Channel, genre or program'; input.autocomplete = 'off';
    if (preview) input.setAttribute('aria-label', 'Search channels or enter a channel number');
    input.addEventListener('input', function () { search = input.value; filter(); });
    var modes = el('nav', '', '', toolbar, 'rsg-views'); modes.setAttribute('aria-label', 'Channel views');
    ['All','Favorites','Recent'].forEach(function (name) { button('rsV6Guide' + name, preview && name === 'All' ? 'All channels' : name, modes, function () { view = name.toLowerCase(); filter(); }); });
    var body = el('div', '', '', panel, 'rsg-body');
    var categories = el('nav', '', '', preview ? toolbar : body, 'rsg-categories'); categories.setAttribute('aria-label', 'Guide categories');
    var categoryLabel = el('label', '', preview ? '' : 'Category', categories, 'rsg-mobile-category');
    var selectCategory = el('select', 'rsV6GuideCategory', '', categoryLabel);
    if (preview) selectCategory.setAttribute('aria-label', 'Guide category');
    api.categories().forEach(function (group) {
      var option = el('option', '', preview && group.id === 'all' ? 'All genres' : group.label, selectCategory); option.value = group.id;
      if (!preview) button('rsV6GuideCat-' + group.id, group.label, categories, function () { category = group.id; filter(); });
    });
    selectCategory.addEventListener('change', function () { category = selectCategory.value; filter(); });
    var main = el('div', '', '', body, 'rsg-main');
    var columns = el('div', '', '', main, 'rsg-columns'); columns.setAttribute('aria-hidden', 'true');
    ['Channel', preview ? 'Playing / ready' : 'Playing / coming up', preview ? 'Up next / More' : 'Next'].forEach(function (title) { el('span', '', title, columns); });
    list = el('div', 'rsV6GuideList', '', main); list.setAttribute('aria-label', 'Channels');
    list.addEventListener('scroll', schedulePaint, { passive: true });
    el('p', 'rsV6GuideEmpty', 'No channels match. Try All or clear the search.', main);
    var detail = el('aside', '', '', body, 'rsg-detail'); detail.setAttribute('aria-label', 'Selected channel');
    if (preview) {
      var footer = el('footer', '', '', panel, 'rsg-footer');
      el('span', 'rsV6GuideCount', '', footer, 'rsg-count');
      button('rsGuideReturn', 'Return to TV', footer, close);
    }
    var copy = el('div', '', '', detail, 'rsg-detail-copy');
    el('small', 'rsV6GuideNumber', '', copy); el('h2', 'rsV6GuideChannelName', '', copy);
    el('p', 'rsV6GuideDescription', '', copy);
    el('h3', 'rsV6GuideProgram', '', copy); el('p', 'rsV6GuideRuntime', '', copy);
    var timing = preview ? el('div', '', '', copy, 'rsg-timing') : copy;
    if (preview) el('progress', 'rsGuidePreviewProgress', '', timing).setAttribute('aria-label', 'Selected program progress');
    el('p', 'rsV6GuideRemaining', '', timing); el('p', 'rsV6GuideFollowing', '', copy);
    button('rsV6GuideWatch', 'Watch channel →', detail, function () { watch(selected); }, 'rsg-watch');
    if (preview) {
      var transport = el('nav', 'rsGuideTransport', '', detail);
      transport.setAttribute('aria-label', 'Playback');
      function control(id, text, label, cmd, value) {
        button('rsGuide' + id, text, transport, function () {
          close(); api.command(cmd, value);
        }).setAttribute('aria-label', label);
      }
      control('Down', '−', 'Previous channel', 'channel-step', -1);
      control('Up', '+', 'Next channel', 'channel-step', 1);
      control('Skip', 'Next', 'Next program', 'next');
      el('nav', 'rsMovieRail', '', detail).setAttribute('aria-label', 'Other movie channels');
    }
    panel.addEventListener('keydown', keydown);
  }
  function firstVisibleRow(top) {
    var start = 0, end = entries.length;
    while (start < end) {
      var middle = (start + end) >> 1;
      if (rowRefs[entries[middle].number].host.getBoundingClientRect().bottom <= top) start = middle + 1;
      else end = middle;
    }
    return start;
  }
  function refresh(currentSnapshot) {
    if (!opened) return;
    if (!api.enabled) { close(); return; }
    if (preview) updateActive(currentSnapshot || snapshot());
    // Read geometry in one pass. Interleaving text updates with the next row's
    // bounds forces a fresh layout repeatedly on real, long channel directories.
    var bounds = list.getBoundingClientRect(), selectedSnapshot;
    // Rows are ordered vertically. Measure only two boundaries and the rows
    // between them, while retaining every keyboard and favorite target.
    var start = firstVisibleRow(bounds.top), end = start, pending = [];
    while (end < entries.length && rowRefs[entries[end].number].host.getBoundingClientRect().top < bounds.bottom) end++;
    var visible = entries.slice(start, end);
    visible.forEach(function (entry) {
      var s = snapshot(entry.number);
      if (entry.number === selected) selectedSnapshot = s;
      if (entry.number !== tuned && s.state === 'pending' && !s.current && !s.starting && !s.next) pending.push(entry.number);
      updateRow(rowRefs[entry.number], s);
      if (s.current && api.published) api.published(s);
    });
    details(selectedSnapshot);
    if (listings) listings.show(pending, schedulePaint);
  }
  function schedulePaint() {
    if (!opened || scrollFrame !== null) return;
    scrollFrame = requestAnimationFrame(function () { scrollFrame = null; refresh(); });
  }
  function revealSelection(center) {
    if (!opened || !preview || !rowRefs[selected]) return;
    var box = list.getBoundingClientRect(), row = rowRefs[selected].host.getBoundingClientRect();
    if (!center && row.top >= box.top && row.bottom <= box.bottom) return;
    // Center in whole rows so opening the guide never slices the first channel.
    if (row.height > 0 && box.height > 0) {
      const above = Math.max(0, Math.floor((box.height / row.height - 1) / 2));
      list.scrollTop += Math.round(row.top - box.top - above * row.height);
    }
  }
  if (window.addEventListener) window.addEventListener('resize', function () {
    if (opened) requestAnimationFrame(function () { revealSelection(); schedulePaint(); });
  });
  function legacyOpen() { var guide = document.getElementById('gwrap'); return !!(guide && guide.classList.contains('show')); }
  function open() {
    if (!api.enabled) return false;
    if (opened) return true;
    var started = now();
    if (legacyOpen()) oldClose.call(window);
    if (!panel) mount();
    opener = document.activeElement; opened = true; panel.hidden = false;
    if (preview) {
      document.documentElement.classList.add('rs-guide-browsing');
      document.documentElement.classList.toggle('rs-guide-expanded', expanded);
      updateActive(snapshot());
      if (tuned !== lastTuned && tuned != null) { markSelected(rowRefs[selected], false); selected = tuned; focusId = ''; }
      lastTuned = tuned;
    }
    if (selected == null) { var current = preview ? active : api.snapshot(); selected = current.channel && current.channel.number; }
    render(); list.scrollTop = scroll;
    revealSelection(!focusId);
    refresh(preview ? active : null);
    var restore = refs[focusId];
    var initial = preview && rowRefs[selected] ? rowRefs[selected].button : refs.rsV6GuideSearch;
    (restore && panel.contains(restore) && !restore.disabled ? restore : initial).focus({ preventScroll: true });
    timer = setInterval(refresh, 1000); syncDock(); measured('open', started); return true;
  }
  function close() {
    if (!opened) return;
    var started = now();
    focusId = panel.contains(document.activeElement) ? document.activeElement.id || '' : '';
    if (listings) listings.show([], null);
    scroll = list.scrollTop; opened = false; clearInterval(timer); panel.hidden = true;
    if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
    scrollFrame = null;
    if (preview) {
      document.documentElement.classList.remove('rs-guide-browsing');
      document.documentElement.classList.remove('rs-guide-picture');
      document.documentElement.classList.remove('rs-guide-expanded');
    }
    if (api.enabled && opener && opener.isConnected) opener.focus({ preventScroll: true });
    else if (panel.contains(document.activeElement)) document.activeElement.blur();
    syncDock(); measured('close', started);
  }
  function syncDock() { if (window.RealSignalWatchingShell) window.RealSignalWatchingShell.refresh(); }
  window.RealSignalGuide = { open: open, close: close, refresh: refresh, isOpen: function () { return opened; } };
  window.openGuide = function () { if (api.enabled) return open(); return oldOpen.apply(this, arguments); };
  window.closeGuide = function () { if (api.enabled && (opened || !legacyOpen())) return close(); return oldClose.apply(this, arguments); };
})();
