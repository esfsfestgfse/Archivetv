/* IA-only guarded rollout. Metadata preparation is not viewing; only the decoded start
   commits a reservation. One owner supplies guide, preload, Next and EOF. */
(function () {
  function create(options) {
    var channels = Object.create(null);
    function state(key) {
      if (!channels[key]) {
        var outbox = (options.journal?.load(key) || []).map(function (packet) { return { packet: packet, revision: 0, restored: true }; });
        channels[key] = { items: [], removed: Object.create(null), outbox: outbox, flushing: null, inflight: null, playing: '', revision: 0, generation: 0 };
      }
      return channels[key];
    }
    function id(item) { return String(item && (item.identifier || item.id) || ''); }
    function rows(key) { var value = state(key); return value.items.filter(function (item) { return id(item) !== value.playing && !value.removed[id(item)]; }); }
    function flush(value) {
      if (value.flushing) return value.flushing;
      value.flushing = (async function () {
        let rejectedStart;
        while (value.outbox.length) {
          var entry = value.outbox[0], packet = entry.packet, acknowledgement;
          try { acknowledgement = await options.report(packet); }
          catch (error) {
            // A rejected end has no reservation left to release. An evicted
            // journal entry gets one replay before newer reports can drain.
            const obsoleteEnd = error?.status === 400 && error.unreserved &&
              (packet.event === 'skipped' || packet.event === 'completed');
            if (!obsoleteEnd && !(entry.restored && packet.event === 'started' && error?.status === 400)) {
              try { acknowledgement = await options.report(packet); }
              catch (retry) {
                // Two definitive rejections cannot be fixed by retrying ahead
                // of every subsequent episode. Retain the saved start for the
                // next visit. Never acknowledge it or retire a network failure.
                if (packet.event === 'started' && error?.status === 400 && error.unreserved &&
                    retry?.status === 400 && retry.unreserved && options.journal) {
                  value.outbox.shift();
                  rejectedStart = retry;
                  continue;
                }
                throw retry;
              }
            }
          }
          if (packet.event === 'started') options.journal?.remove(packet.channel, packet);
          var generation = acknowledgement && acknowledgement.cycleGeneration;
          if (Number.isSafeInteger(generation) && generation >= 0) {
            value.generation = Math.max(value.generation, generation);
            var removed = value.removed[packet.id];
            if (removed && removed.revision === entry.revision) removed.generation = generation;
          }
          value.outbox.shift();
        }
        if (rejectedStart) throw rejectedStart;
      })().finally(function () { value.flushing = null; });
      return value.flushing;
    }
    function event(key, item, type) {
      var value = state(key), identity = id(item);
      if (!identity) return Promise.resolve();
      value.revision++;
      value.removed[identity] = { revision: value.revision, generation: value.generation };
      if (type === 'started') value.playing = identity;
      else if (value.playing === identity) value.playing = '';
      var metadata = item.meta || item;
      var packet = { channel: String(key), id: identity, event: type, title: metadata.title || item.title || '', subject: metadata.subject || '', year: metadata.year || '', collection: metadata.collection || '' };
      if (type === 'started' && options.journal) { packet.recordedAt = Date.now(); options.journal.add(key, packet); }
      value.outbox.push({ packet: packet, revision: value.revision });
      return flush(value);
    }
    function pendingPlaybackIds(value) {
      return Array.from(new Set(value.outbox.map(function (entry) { return entry.packet.id; }))).slice(0, 32);
    }
    function waitForReports(value, overlap) {
      var reports = flush(value);
      if (!overlap || !value.outbox.length) return reports;
      // Give normal acknowledgements a head start. A delayed network send
      // cannot hold the next reservation behind the entire reporting outbox.
      return new Promise(function (resolve) {
        var timer = setTimeout(resolve, 250);
        function finish() { clearTimeout(timer); resolve(); }
        reports.then(finish, finish);
      });
    }
    function reserve(key, body) {
      var value = state(key);
      if (value.inflight) return value.inflight;
      var sustainedRefill = wholeLineup && ['119', '122', '127', '129', '134', '202', '205', '208'].includes(String(key));
      var reviewed = (String(key) === '10' || movieChannel(key)) && typeof iaReviewedFileAllowed === 'function';
      var sessionRefill = value.items.length > 0 || sustainedRefill && value.established === true || reviewed && !!value.excluded?.size;
      var overlap = wholeLineup && sessionRefill && (['2', '3', '10', '502'].includes(String(key)) || reviewedBroadcastChannel(key));
      var revision;
      value.inflight = waitForReports(value, overlap).then(function () {
        revision = value.revision;
        var count = String(key) === '53' || sustainedRefill || sessionRefill && (readyBackup(key) || rerunRefill(key)) ? 5 : 3;
        var request = { channel: String(key), count: count, iaRepair: true, sessionRefill: sessionRefill };
        if (overlap) request.pendingPlaybackIds = pendingPlaybackIds(value);
        if (tracksFallbackHistory(key) && (reviewedBroadcastChannel(key) || ['10','11'].includes(String(key)))) request.viewerRecentIds = options.viewerRecentIds?.(key) || [];
        if (!reviewed) return options.queue(Object.assign({}, body, request));
        // A stale queue may keep sending the same non-programs in every
        // reservation. Defer those IDs on refill without recording a view.
        const excluded = value.excluded || (value.excluded = new Set());
        async function fetchReviewed(retry) {
          const packet = Object.assign({}, body, request);
          if (excluded.size) {
            packet.sessionRefill = true;
            packet.count = 5;
            packet.warmDeferredIds = [...new Set([...excluded, ...(body?.warmDeferredIds || [])])].slice(0,32);
          }
          const payload = await options.queue(packet);
          const accepted = (payload.items || []).filter(item => {
            if (iaReviewedFileAllowed(item, key)) return true;
            if (id(item)) excluded.add(id(item));
            if (excluded.size > 16) excluded.delete(excluded.values().next().value);
            return false;
          });
          if (!retry && payload.items?.length && !accepted.length && excluded.size) return fetchReviewed(true);
          return { ...payload, items: accepted };
        }
        return fetchReviewed(false);
      }).then(async function (payload) {
        if (overlap) flush(value).catch(function () {});
        else await flush(value);
        var unacknowledged = new Set(overlap ? value.outbox.map(function (entry) { return entry.packet.id; }) : []);
        var previousHead = id(rows(key)[0]);
        var generation = payload.v2 && payload.v2.cycleGeneration;
        var newCycle = payload.v2 && payload.v2.cycleReset || Number.isSafeInteger(generation) && generation > value.generation;
        if (Number.isSafeInteger(generation) && generation >= 0) {
          value.generation = Math.max(value.generation, generation);
          Object.keys(value.removed).forEach(function (id) {
            if (!unacknowledged.has(id) && value.removed[id].generation < value.generation) delete value.removed[id];
          });
        } else if (payload.v2 && payload.v2.cycleReset && !unacknowledged.size && revision === value.revision) value.removed = Object.create(null);
        var ready = (payload.items || []).filter(function (item) { return item && item.media && item.media.url; });
        if (sustainedRefill && ready.length) value.established = true;
        // Keep the program already listed while its reservation remains valid.
        var listed = !newCycle && previousHead ? ready.findIndex(function (item) { return id(item) === previousHead; }) : -1;
        if (listed > 0) ready.unshift(ready.splice(listed, 1)[0]);
        // A pending refill can keep an existing reservation in the same cycle.
        if (ready.length || !payload.hydrating || newCycle) {
          value.items = ready;
          value.preparedStart = payload.preparedStart === true;
        }
        return rows(key);
      }).finally(function () { value.inflight = null; });
      return value.inflight;
    }
    return { reserve: reserve, event: event, rows: rows, hasPreparedStart: function (key) { return state(key).preparedStart === true; }, peek: function (key) { return rows(key)[0] || null; } };
  }
  function archiveUrlParts(url) {
    try {
      var parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return null;
      var path = parsed.hostname === 'archive.org' ? parsed.pathname.match(/^\/download\/([^/]+)\/(.+)$/)
        : parsed.hostname.endsWith('.archive.org') && parsed.pathname.match(/^\/\d+\/items\/([^/]+)\/(.+)$/);
      if (path) return { host: parsed.hostname, source: decodeURIComponent(path[1]), file: decodeURIComponent(path[2]) };
    } catch (_) {}
    return null;
  }
  function archiveRoute(item, url, channel) {
    var identifier = String(item.identifier || item.id || ''), separator = identifier.indexOf('::');
    if (!identifier || !url) return null;
    var route = archiveUrlParts(url);
    // Some Classic Rerun reservations name the parent, with the exact file
    // stored separately. Keep the original reservation ID for acknowledgements.
    if (separator < 0 && (String(channel) === '10' || movieChannel(channel))) {
      var media = item.media || item;
      return route && media.sourceIdentifier === identifier && route.source === identifier &&
        media.fileName === route.file ? route : null;
    }
    if (separator <= 0) return null;
    return route && route.source === identifier.slice(0, separator).replace(/^ia:/i, '') &&
      route.file === identifier.slice(separator + 2) ? route : null;
  }
  function resolvedFileIdentity(id, url) {
    if (typeof id !== 'string' || id.includes('::') || !url) return id;
    var route = archiveUrlParts(url);
    return route && route.source === id.replace(/^ia:/i, '') ? route.source + '::' + route.file : id;
  }
  function nativeMediaURL(channel,item,url) {
    if (!['927','624','11'].includes(String(channel)) || !url || url.includes('#') || query.get('castReceiver') === '1') return url;
    var identity = item.identifier || item.id;
    if (String(channel) === '624') {
      if (!String(identity).startsWith('ia-war:')) return url;
      identity = identity.slice(7);
    }
    var id = resolvedFileIdentity(identity,url);
    if (!archiveRoute({identifier:id},url)) return url;
    var start = window.RealSignalSourcePrograms?.archiveProgramOpening?.(channel,id)?.start;
    return start > 0 ? url + '#t=' + start : url;
  }
  function sameFileAlternate(item, channel) {
    var route = archiveRoute(item, (item.media || item).url, channel);
    if (!route || route.host === 'archive.org') return '';
    return 'https://archive.org/download/' + encodeURIComponent(route.source) + '/' + route.file.split('/').map(encodeURIComponent).join('/');
  }

  // Connection quality is viewer-specific. Keep a bounded local history of
  // requested routes, including the delay of Archive's download redirect.
  var routeStorageKey = 'realsignal:archive-route-history:v1', routeHistory;
  function tracksRoutes(channel) { return wholeLineup || [10, 11, 12, 22, 53, 150].includes(Number(channel)); }
  function routeStats() {
    if (!routeHistory) {
      routeHistory = Object.create(null);
      try { Object.assign(routeHistory, JSON.parse(localStorage.getItem(routeStorageKey)) || {}); } catch (_) {}
    }
    return routeHistory;
  }
  function routeKey(route) {
    // The download entry point can send unrelated files to different servers.
    return route.host === 'archive.org' ? route.host + ':' + route.source + '::' + route.file : route.host;
  }
  function routeSample(key, now) {
    var row = routeStats()[key];
    return row && Number.isFinite(row.ms) && now >= row.at && now - row.at < (row.timedOut ? 30 * 60_000 : 86400_000) ? row : null;
  }
  function recordRoute(channel, item, url, firstFrameMs) {
    if (!tracksRoutes(channel)) return '';
    var route = archiveRoute(item, url, channel);
    if (!route || (firstFrameMs !== null && !Number.isFinite(firstFrameMs))) return '';
    var stats = routeStats(), key = routeKey(route), now = Date.now(), old = routeSample(key, now);
    var measured = firstFrameMs === null ? 5000 : Math.max(600, Math.min(4000, firstFrameMs));
    stats[key] = {
      at: now, timedOut: firstFrameMs === null,
      ms: old && !old.timedOut && firstFrameMs !== null ? Math.round(old.ms * 0.4 + measured * 0.6) : measured
    };
    Object.keys(stats).sort(function (a, b) { return stats[b].at - stats[a].at; }).slice(32)
      .forEach(function (host) { delete stats[host]; });
    try { localStorage.setItem(routeStorageKey, JSON.stringify(stats)); } catch (_) {}
    return route.host;
  }
  function rankedMedia(channel, item) {
    var media = item.media || item;
    if (!tracksRoutes(channel) || !archiveRoute(item, media.url, channel)) return media;
    var now = Date.now(), used = new Set();
    var choices = [media.url].concat(media.alts || (media.alt ? [media.alt] : []), sameFileAlternate(item, channel))
      .flatMap(function (url) {
        var route = archiveRoute(item, url, channel);
        if (!route || used.has(route.host)) return [];
        used.add(route.host);
        var sample = routeSample(routeKey(route), now);
        return [{ url: url, score: sample ? sample.ms : 4000 }];
      }).sort(function (a, b) { return a.score - b.score; });
    return Object.assign({}, media, { url: choices[0].url, alts: choices.slice(1).map(function (choice) { return choice.url; }) });
  }
  function warmMirror(item, url, onReady, channel) {
    if (!archiveRoute(item, url, channel)) return null;
    var video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    function loaded() { if (video.readyState >= 2 && video.videoWidth > 0) onReady(); }
    video.addEventListener('loadeddata', loaded);
    var startedAt = performance.now();
    video.src = url;
    video.load();
    return {
      video: video, startedAt: startedAt,
      release: function (keep) {
        video.removeEventListener('loadeddata', loaded);
        if (!keep) {
          video.removeAttribute('src');
          video.load();
        }
        return video;
      }
    };
  }
  function lifecycle(active, recover) {
    var started = false, failed = false;
    return {
      start: function () { if (!active() || failed) return false; started = true; return true; },
      fail: function () { if (!active() || !started || failed) return false; failed = true; recover(); return true; },
      started: function () { return started; }
    };
  }
  var query = new URLSearchParams(location.search), optIn = query.get('iaRepair');
  var promotion = typeof document !== 'undefined' && document.querySelector('meta[name="realsignal-ia-repair-channels"]');
  var promoted = promotion ? String(promotion.content || '').split(',').map(function (id) { return id.trim(); }).filter(Boolean) : [];
  var wholeLineup = promoted.includes('*'), fallbackUntil = Object.create(null);
  var enabled = optIn !== '0' && (optIn === '1' || promoted.length > 0), client = null;
  function beginTune(channel) {
    if (fallbackUntil[channel] <= Date.now()) delete fallbackUntil[channel];
  }
  function fallbackForChannel(channel) {
    if (!wholeLineup || !enabledForChannel(channel)) return false;
    fallbackUntil[channel] = Date.now() + 60_000;
    return true;
  }
  function identityPilot(channel) {
    return enabled && query.get('iaProgramIdentity') === '1' && query.get('castReceiver') !== '1' &&
      ['150', '502', '929'].includes(String(channel));
  }
  function reviewedBroadcastChannel(channel) { return ['14', '15', '17', '18', '19', '20', '57', '60', '61', '62', '63', '65', '68', '69', '70', '71', '72', '73', '74', '75', '76', '79', '81', '82', '119', '122', '127', '129', '134', '202', '205', '208', '227', '234', '241', '251'].includes(String(channel)); }
  // Keep membership in sync with archiveMovieChannel in ia_movie_programs.js.
  function movieChannel(channel) {
    return /^(?:10[0-9]|11[0-7]|119|120|124|125|13[1-6]|575|70[01])$/.test(String(channel));
  }
  // Reserve in the background only after playback starts. Respect reduced data.
  function rerunRefill(channel) {
    return (['10','11'].includes(String(channel)) || movieChannel(channel)) && enabledForChannel(channel) &&
      !(typeof navigator !== 'undefined' && navigator.connection?.saveData);
  }
  // Guide and Next consult the same live transfer. A URL alone never qualifies.
  function preparingRerun(item, warm, offeredId, channel) {
    var media = item.media, el = warm?.el;
    if (!warm?.onDecoded || !el || el.error) return false;
    // The browser can update readyState before dispatching loadeddata. Bridge
    // that interval without promoting the file to the decoded shelf early.
    if (el.readyState >= 2) {
      if (warm.readyOrder || !(el.videoWidth > el.videoHeight && el.videoHeight > 0 &&
          Number.isFinite(el.duration) && el.duration > 0)) return false;
    } else if (el.readyState !== 1) {
      // A ranked mirror can have a different hostname. archiveRoute below
      // still requires the exact Archive identifier and file on that mirror.
      // A stalled event can precede the first byte. Retain only the already
      // displayed episode while its one bounded request is still in flight.
      var held = offeredId === item.identifier && warm.listedUntil > Date.now();
      if (el.networkState !== 2 || !(warm.receiving || (warm.requested || held) && el.currentSrc)) return false;
    }
    // D1 catalog responses carry both fields together on the record.
    // Use only one proof, and still require a live request for the exact file.
    var proof = !media?.verification && !media?.verifiedAt ? item : media;
    var age = Date.now() - Number(proof?.verifiedAt);
    // Saved file records can keep all dimensions at the top level. Never
    // combine two incomplete pairs or override explicit file measurements.
    var size = proof === item && media?.width == null && media?.height == null ? item : media;
    var seconds = media?.runtime ?? (proof === item ? item.runtimeSeconds ?? item.duration : 0);
    return proof?.verification === 'transport' && age >= -60000 && age < 86400_000 &&
      media?.type === 'video' && Number(size.width) > Number(size.height) && Number(size.height) > 0 &&
      Number(seconds) > 0 && !!archiveRoute(item, el.currentSrc || el.src, channel);
  }
  function extendListedRerun(channel, item, warm, offer, tuneToken, current) {
    if (!offer || offer.channel !== channel || offer.token !== tuneToken || offer.current !== current ||
        offer.id !== item.identifier || !(offer.until > Date.now()) || !rerunRefill(channel)) return false;
    // Refill can verify a previously staged file or withdraw it altogether.
    // Use the live reservation, never the proof captured when staging began.
    var live = rerunReservation(channel, offer.id, window.RealSignalIAShelf.client().rows(String(channel)));
    return !!live && preparingRerun(live, warm, offer.id, channel);
  }
  function loadingRerun(rows, warmer, allowed, offeredId, channel) {
    var loading = null, best = 0;
    for (var row of rows) {
      var warm = warmer(row);
      if (!preparingRerun(row, warm, offeredId, channel) || !allowed(row)) continue;
      var score = warm.el.readyState >= 1 ? 3 : warm.receiving ? 2 : 1;
      if (score === 1 && !offeredId) {
        // A standby can have a substantial head start without receiving a
        // single byte. Prefer a healthy peer, retaining the slow file if alone.
        var now = Date.now(), route = archiveRoute(row, row.media.url, channel);
        var recent = route && routeSample(routeKey(route), now);
        if (recent?.timedOut) score -= 0.5;
        if (warm.requestedAt && now - warm.requestedAt >= 1200) score -= 0.25;
      }
      if (score > best) { loading = row; best = score; }
    }
    return loading;
  }
  // Capture this at the click. Retuning can clear the prior player before
  // it gets to select the file, or another download may finish in between.
  function rerunReservation(channel, id, rows) {
    if (!id || (!['10','11'].includes(String(channel)) && !movieChannel(channel))) return null;
    return rows.find(row => row.identifier === id && row.media?.type === 'video') || null;
  }
  function readyBackup(channel) {
    if (['2', '3', '10', '502'].includes(String(channel)) || movieChannel(channel) || reviewedBroadcastChannel(channel)) {
      return enabled && (wholeLineup || optIn === '1' || promoted.includes(String(channel))) && query.get('castReceiver') !== '1';
    }
    return false;
  }
  function tracksFallbackHistory(channel) {
    return identityPilot(channel) || (enabled && wholeLineup && (reviewedBroadcastChannel(channel) || ['10','11'].includes(String(channel))) && query.get('castReceiver') !== '1');
  }
  function repeatInIdentityFallback(channel, id, url) {
    if (!tracksFallbackHistory(channel) || !(fallbackUntil[channel] > Date.now()) || typeof id !== 'string') return false;
    var recentlyPlayed = iaViewerRecentIds('identity:' + channel);
    return recentlyPlayed.includes(id) || recentlyPlayed.includes(resolvedFileIdentity(id, url));
  }
  function enabledForChannel(channel) {
    // Receiver acknowledgements need their own physical-device certification.
    if (!enabled || fallbackUntil[channel] || query.get('castReceiver') === '1') return false;
    try { if (typeof window.__rsCastIsConnected === 'function' && window.__rsCastIsConnected()) return false; }
    catch (_) { return false; }
    return wholeLineup || optIn === '1' || promoted.indexOf(String(channel)) >= 0;
  }
  function apiBase() {
    var override = new URLSearchParams(location.search).get('iaRepairApi') || '';
    if (/^https:\/\/realsignal-ia-audit-api\.tdy1990\.workers\.dev\/api\/v3$/.test(override) || /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/api\/v3$/.test(override)) return override;
    return IA_API_BASE;
  }
  // A decoded start is recorded synchronously so a reload or tab close cannot
  // lose it while a previous command is still waiting for its acknowledgement.
  var startJournal = {
    load: function (channel) {
      try {
        var rows = JSON.parse(localStorage.getItem('realsignal:ia-start:' + iaSessionId() + ':' + channel) || '[]');
        var now = Date.now();
        return Array.isArray(rows) ? rows.filter(function (row) {
          return row?.channel === String(channel) && row.event === 'started' && typeof row.id === 'string' &&
            row.id.length > 0 && row.id.length <= 500 && now - row.recordedAt >= 0 && now - row.recordedAt < 86400_000;
        }).slice(-12) : [];
      } catch (_) { return []; }
    },
    save: function (channel, rows) {
      try {
        var key = 'realsignal:ia-start:' + iaSessionId() + ':' + channel;
        if (rows.length) localStorage.setItem(key, JSON.stringify(rows.slice(-12)));
        else localStorage.removeItem(key);
      } catch (_) {}
    },
    add: function (channel, packet) { this.save(channel, this.load(channel).concat(packet)); },
    remove: function (channel, packet) {
      this.save(channel, this.load(channel).filter(function (row) { return row.id !== packet.id || row.recordedAt !== packet.recordedAt; }));
    }
  };
  async function request(path, body) {
    var sessionBody = Object.assign({}, body, { sessionId: iaSessionId() });
    if (identityPilot(body.channel)) sessionBody.archiveProgramIdentity = true;
    var timeout = wholeLineup && path === '/ia/queue' ? 5500 : 12000;
    var controller = new AbortController(), timer = setTimeout(function () { controller.abort(); }, timeout);
    var preferred = ['2', '3', '10', '129'].includes(String(body.channel));
    try {
      var response = await fetch(apiBase() + path, { method: 'POST', mode: 'cors', headers: { 'content-type': 'application/json', 'x-realsignal-session': iaSessionId() }, body: JSON.stringify(sessionBody), signal: controller.signal, priority: preferred ? 'high' : 'auto', keepalive: path === '/ia/playback' });
      if (!response.ok) {
        var error = Error('IA repair ' + response.status);
        error.status = response.status;
        if (response.status === 400 && path === '/ia/playback') {
          try { error.unreserved = (await response.json()).error === 'playback identity not reserved'; }
          catch (_) { /* Unknown errors retain the normal retry path. */ }
        }
        throw error;
      }
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  window.RealSignalIAShelf = {
    enabled: enabled, fullRollout: wholeLineup, enabledForChannel: enabledForChannel, beginTune: beginTune, fallbackForChannel: fallbackForChannel, create: create, lifecycle: lifecycle, sameFileAlternate: sameFileAlternate,
    nativeMediaURL: nativeMediaURL, identityPilot: identityPilot, tracksFallbackHistory: tracksFallbackHistory, repeatInIdentityFallback: repeatInIdentityFallback, resolvedFileIdentity: resolvedFileIdentity, readyBackup: readyBackup, rerunRefill: rerunRefill, extendListedRerun: extendListedRerun, loadingRerun: loadingRerun, rerunReservation: rerunReservation,
    movieChannel: movieChannel, tracksRoutes: tracksRoutes, rankedMedia: rankedMedia, recordRoute: recordRoute, warmMirror: warmMirror,
    queue: function (body) {
      var prepared = query.get('iaPrepared');
      var preparedStart = prepared !== '0' && (wholeLineup || (prepared === '1' && ['10', '53', '150'].includes(String(body.channel))));
      return request('/ia/queue', Object.assign({}, body, { iaRepair: true, serverCatalog: true }, preparedStart ? { preparedStart: true } : {}));
    },
    client: function () { return client || (client = create({ journal: startJournal, viewerRecentIds: function (key) { return iaViewerRecentIds("identity:" + key); }, queue: function (body) { return window.RealSignalIAShelf.queue(body); }, report: function (body) { return request('/ia/playback', body); } })); }
  };
})();

// Shared desktop and mobile handoff. Only prepare an exact copy of the listed file.
function warmArchiveWarNext(ch,profile,state,currentId,my){
  // Stage one listed film after the foreground program has started.
  setTimeout(function(){
    if(my!==token||!powered||curNum!==ch.num||document.hidden||
        document.body.classList.contains("cast-receiver")||window.__rsCastIsConnected?.()||
        String(state.pendingId||state.currentId||"")!==String(currentId))return;
    var next=state.items[v2NextFreshIndex(profile,state,currentId)];
    if(!next||next.type!=="video"||next.provider!=="Internet Archive"||!v2SourceProgramAllowed(profile,next))return;
    var channel=iaQueueKey(ch),previous=iaMediaWarmByChannel[channel],key=iaMediaWarmKey(ch,next);
    if(previous&&previous!==key)releaseIAMediaWarmer(previous,false);
    iaWarmWanted[channel]=Date.now()+90000;
    var mirror=window.RealSignalSourcePrograms?.archiveWarMirror?.(next);
    stageIAMediaWarmer(ch,next,mirror&&!mirror.preferPrimary?{...next,url:mirror.url}:next);
  },0);
}
// Only on a first, unrequested tune. Never change an explicit request, a
// listed Next, a return visit or a receiver handoff to win a timing metric.
function archiveColdChoice(item,profile,state){
  if(state.currentId||state.pendingId!==item.id)return null;
  const candidate=state.items[v2NextFreshIndex(profile,state,item.id)];
  if(!candidate||candidate.id===item.id||candidate.provider!=="Internet Archive"||candidate.type!=="video"||
     v2Recent(profile.name).includes(candidate.id)||v2Rejected(profile.name).includes(candidate.id)||
     !v2SourceProgramAllowed(profile,candidate))return null;
  const route=window.RealSignalSourcePrograms?.archiveWarMirror?.(candidate);
  return route?{candidate,route}:null;
}
// The spare media slot starts on the same film. Only repurpose it when
// neither route has metadata. The original can still win until the swap.
function armArchiveColdBackup(handoff, primary, active, allowSlot, ready){
  let spare, cancelled=false;
  const valid=()=>!cancelled&&active()&&!document.hidden&&Date.now()<handoff.startDeadline;
  const timer=setTimeout(function(){
    if(!valid()||primary.readyState)return;
    const choice=handoff.chooseBackup();
    if(!choice||!allowSlot())return;
    spare=window.RealSignalIAShelf.warmMirror(choice.route,choice.candidate.url,function(){
      if(!spare||!valid()||primary.readyState>=2||spare.video.error||
         !(spare.video.videoWidth>spare.video.videoHeight&&spare.video.videoHeight>0)||
         handoff.chooseBackup()?.candidate.id!==choice.candidate.id)return;
      handoff.backup=choice;
      handoff.prepared=spare.release(true);
      spare=null;
      ready(choice.candidate.id);
    });
  },4200);
  return function cancel(){
    cancelled=true;
    clearTimeout(timer);
    if(spare){spare.release(false);spare=null;}
  };
}
async function playArchiveWarFilm(item,ch,sl,my,cold){
  var mirror=window.RealSignalSourcePrograms?.archiveWarMirror?.(item);
  if(!mirror||document.body.classList.contains("cast-receiver")||window.__rsCastIsConnected?.())return playFile(item,ch,sl,my,false);
  var handoff={sameFileMirror:mirror,startDeadline:Date.now()+16000};
  if(cold&&ch.num===624&&new URLSearchParams(location.search).get("iaColdBackup")==="1"){
    handoff.chooseBackup=()=>archiveColdChoice(item,cold.profile,cold.state);
  }
  var started=await playFile(item,ch,sl,my,false,handoff);
  var prepared=handoff.prepared, active=my===token&&powered&&curNum===ch.num;
  if(!active||window.__rsCastIsConnected?.()){
    if(prepared){prepared.removeAttribute("src");prepared.load();}
    return active?playFile(item,ch,sl,my,false):false;
  }
  if(prepared&&handoff.backup){
    const {candidate,route}=handoff.backup;
    const index=cold.state.items.findIndex(row=>row.id===candidate.id);
    if(index<0||cold.state.pendingId!==item.id){
      prepared.removeAttribute("src");prepared.load();return null;
    }
    // Commit the winning choice to the same cursor used by guide, Next and EOF.
    cold.choose(candidate,index);
    item=candidate;
    handoff.sameFileMirror=route;
    handoff.startDeadline=Date.now()+3000;
  }
  return prepared?playFile({...item,url:prepared.src},ch,sl,my,false,handoff):started;
}
