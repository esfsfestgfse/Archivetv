/* OK's official embed emits started/timeupdate/ended/error events.
 * Keep HTML players out of <video>, and never use elapsed wall time as EOF. */
(function (root) {
  "use strict";
  var active = null, prepared = null;
  function musicFamily(profile) {
    var match = /^ok-(soul-flow|country-video|video-hits)-channel(?:-(?:1980-1999|2000-2019))?$/.exec(String(profile?.profileKey || ""));
    return match ? ({ "soul-flow": "soul", "country-video": "country", "video-hits": "video-hits" })[match[1]] : "";
  }
  function musicProfile(profile) { return !!musicFamily(profile); }
  function normalize(item) {
    if (!item || item.provider !== "OK.ru") return item;
    var url = String(item.embedUrl || item.url || "");
    return /^https:\/\/ok\.ru\/videoembed\/\d+(?:[?#]|$)/i.test(url)
      ? Object.assign({}, item, { type: "embed", url: url, embedUrl: url, embedAllowed: true }) : item;
  }
  function qualify(profile, item) {
    if (!profile || String(profile.profileKey || "").indexOf("ok-") !== 0) return true;
    if (!item || root.RealSignalSourcePrograms?.allow(profile.profileKey, item) === false) return false;
    if (profile.profileKey === "ok-war-movies") {
      return item.genreVerified === true && item.recoveryVerified === true && item.provider === "OK.ru"
        && item.embedAllowed === true && Number(item.duration) >= 3600 && Number(item.aspectRatio) >= 1.2
        && /^https:\/\/ok\.ru\/videoembed\/\d+$/.test(String(item.embedUrl || item.url || ""));
    }
    var title = String(item.title || ""), lower = title.toLowerCase();
    if (musicProfile(profile)) {
      var clean = function (value) { return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""); };
      var artist = String(item.musicArtist || ""), input = title.trim();
      var song = artist && clean(input.slice(0,artist.length)) === clean(artist) && /^[\s\-–—_:,.]+/.test(input.slice(artist.length))
        ? input.slice(artist.length).replace(/^[\s\-–—_:,.]+/, "")
          .replace(/\([^)]*(?:official|music video|remaster|\b(?:19|20)\d{2}\b|\b(?:hd|hq|4k|1080p|720p)\b)[^)]*\)/gi, "")
          .replace(/\[[^\]]*\]/g, "")
          .replace(/\b(?:official(?: music)? video|music video|official|remastered|hd|hq|4k|1080p|720p)\b.*$/i, "")
          .replace(/\b(?:feat\.?|ft\.?)\s+.*$/i, "")
          .replace(/["“”]/g, "").replace(/\s*\((?:\d+)\)\s*$/, "").replace(/[\s\-_:,]+$/, "").trim() : "";
      var mbid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
      var key = String(profile.profileKey), year = Number(item.musicReleaseYear);
      return item.musicVerified === true && item.musicVerificationVersion === 2
        && (item.musicFamily || "soul") === musicFamily(profile)
        && Number.isInteger(year) && year >= (key.endsWith("-2000-2019") ? 2000 : 1980)
        && year <= (key.endsWith("-1980-1999") ? 1999 : 2019)
        && mbid.test(String(item.musicArtistId || "")) && mbid.test(String(item.musicRecordingId || ""))
        && item.identityReference === "https://musicbrainz.org/recording/" + item.musicRecordingId
        && !!item.id && !!song && song.length <= 160 && clean(artist) + ":" + clean(song) === item.musicTrackKey
        && item.embedAllowed === true && /^https:\/\/ok\.ru\/videoembed\/\d+(?:[?#]|$)/.test(String(item.embedUrl || item.url || ""))
        && Number(item.duration) >= 120 && Number(item.duration) <= 900 && Number(item.aspectRatio) >= 1.2
        && !/[\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u3040-\u30ff\u3400-\u9fff]|\b(?:vostfr|subesp|dublado|latino|espa[nñ]ol|fran[cç]ais)\b/i.test(title)
        && !/\b(?:lyrics?|live|concert|reaction|review|podcast|interview|tutorial|trailer|teaser|cover|karaoke|remix|bootleg|dj[ -]?edit|tribute|slideshow|mashup|parody|fan[ -]?(?:made|edit|video|film)|unofficial|official[ -]?audio|audio[ -]?(?:only|version)|visualizer|shorts?|vertical|dance practice|behind the scenes|making of|music city tonight|nashville now|austin city limits|grand ole opry|cmt crossroads|farm aid|tnn)\b/i.test(title);
    }
    var family = /^ok-(kids|adult|anime)-channel$/.exec(String(profile.profileKey || ""));
    if (family) {
      return item.animationVerified === true && item.animationVerificationVersion === 2 && item.animationFamily === family[1] && item.language === "en"
        && (!(Number(item.animationEpisodeRuntime)>0) || Number(item.duration)<=Number(item.animationEpisodeRuntime)*1.35 || /\b(?:compilation|marathon|complete series|complete season|all episodes|full series|full season|mega comp)\b/i.test(title))
        && /^tvmaze:\d+$/.test(String(item.seriesId || ""))
        && /^https:\/\/www\.tvmaze\.com\/shows\/\d+(?:\/|$)/.test(String(item.identityReference || ""))
        && /^https:\/\/ok\.ru\/videoembed\/\d+(?:[?#]|$)/.test(String(item.embedUrl || item.url || ""))
        && item.embedAllowed === true && Number(item.duration || item.runtime) >= 900 && Number(item.aspectRatio) >= 1.2
        && !/[\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u3040-\u30ff\u3400-\u9fff]/.test(title)
        && !/\b(?:vostfr|truefrench|subbed|subesp|rus|russian|french|spanish|german|hindi|tamil|telugu|italian|hungarian|dublado|dual|multi|donghua|latino|espa[nñ]ol|fran[cç]ais|episodul|portugu[eê]s|subtitulado)\b/i.test(title)
        && !/\b(?:shorts?|clip|trailer|teaser|recap|reaction|review|podcast|how[ -]to|tutorial|fan[ -]?(?:made|film|edit|animation)|parody|amv|gacha|gameplay|porn|hentai|nsfw|audio only)\b/i.test(title)
        && (family[1] !== "anime" || /\b(?:english[ ._-]+dub(?:bed)?|dub(?:bed)?[ ._-]+english)\b/i.test(title));
    }
    var curated = /^ok-(britannia|history-vault|factory-floor|black-tv|cookhouse|science-lab|gearhead|wildlife|casefiles|homestead|treasures|travel|rail|air|rescue|craft|seas|mysteries)-channel$/.exec(String(profile.profileKey || ""));
    if (curated) {
      var expectedFamily = curated[1] === "history-vault" ? "history" : curated[1] === "factory-floor" ? "factory" : curated[1];
      if (expectedFamily === "cookhouse" && /\bessential[\s._-]+p[ée]pin\b/i.test(title)) return false;
      return item.curatedVerified === true && item.curatedVerificationVersion === 1 && item.curatedFamily === expectedFamily
        && item.language === "en" && String(item.seriesId || "").indexOf("realsignal-ok:" + expectedFamily + ":") === 0
        && /^https:\/\/ok\.ru\/videoembed\/\d+(?:[?#]|$)/.test(String(item.embedUrl || item.url || ""))
        && item.embedAllowed === true && Number(item.duration || item.runtime) >= 900 && Number(item.aspectRatio) >= 1.2
        && !/[\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u3040-\u30ff\u3400-\u9fff]/.test(title)
        && !/\b(?:shorts?|clip|trailer|teaser|recap|reaction|review|podcast|how[ -]?to|tutorial|fan[ -]?(?:made|film|edit)|parody|gameplay|audio only)\b/i.test(title);
    }
    var tv = profile.intent === "television", reference = String(item.identityReference || "");
    if (item.language !== "en" || (tv
      ? !/^https:\/\/www\.tvmaze\.com\/shows\/\d+(?:\/|$)/.test(reference) || !/^tvmaze:\d+$/.test(String(item.seriesId || ""))
      : !/^https:\/\/www\.wikidata\.org\/wiki\/Q\d+$/.test(reference))) return false;
    var url = String(item.embedUrl || item.url || "");
    if (!/^https:\/\/ok\.ru\/videoembed\/\d+(?:[?#]|$)/i.test(url)) return false;
    if (Number(item.duration || item.runtime) < (profile.intent === "film" ? 3600 : 900)) return false;
    if (!(Number(item.aspectRatio) >= 1)) return false;
    if (!(profile.titleRequiredTerms || []).some(function (term) { return lower.indexOf(String(term).toLowerCase()) >= 0; })) return false;
    if ((profile.deny || []).some(function (term) {
      return new RegExp("(?:^|[^a-z0-9])" + String(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:$|[^a-z0-9])", "i").test(title);
    })) return false;
    if (/[\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u3040-\u30ff\u3400-\u9fff]/.test(title)) return false;
    if (/\b(?:TRUEFRENCH|VOSTFR|SUBESP|FRENCH|GERMAN|HUN|RUS|DUBLADO|DUBBED|DUAL|MULTI|BTTH|donghua|Apotheosis|concert|full set|dj set|fan[ -]?made|parody|podcast)\b/i.test(title)) return false;
    if (/(?:[._ -](?:TR|FR|ES|RU|HU|DE)[._ -]|\((?:spanish|french|german|italian|portuguese)\b|\bteljes\s+film\b|\bmagyar\b)/i.test(title)) return false;
    if (/\b(?:UKR|DVO|UKRAINIAN|DUBLAJ|COMMENTARY\s+ONLY|AUDIO\s+ONLY|HDCAM|CAMRIP)\b/i.test(title)) return false;
    return !item.language || /^en(?:[-_]|$)/i.test(item.language);
  }
  function stop(keepFrame) {
    if (active) active();
    active = null;
    if (prepared && prepared.frame !== keepFrame) prepared.release(false);
  }
  function embedURL(item, autoplay) {
    try {
      var url = new URL(item.embedUrl || item.url);
      if (url.origin !== "https://ok.ru" || !/^\/videoembed\/\d+$/.test(url.pathname)) return null;
      url.searchParams.set("autoplay", autoplay ? "1" : "0");
      return url;
    } catch (_) { return null; }
  }
  function newFrame(item, url) {
    var frame = document.createElement("iframe");
    frame.title = item.title || "OK.ru program";
    frame.src = url.href;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    return frame;
  }
  function preparedFrame(id) {
    return prepared && prepared.initialized && prepared.loaded && prepared.id === id ? prepared.frame : null;
  }
  function prepare(item, container) {
    if (prepared) prepared.release(false);
    var url = item?.id && embedURL(item, false);
    if (!url) return;
    url.searchParams.set("js_api", "1");
    var frame = newFrame(item, url), slot = { frame: frame, id: item.id, initialized: false, loaded: false, release: release };
    var timer = setTimeout(function () { release(false); }, 8000);
    function release(keep) {
      clearTimeout(timer);
      frame.onload = frame.onerror = null;
      root.removeEventListener("message", message);
      if (!keep) frame.remove();
      if (prepared === slot) prepared = null;
    }
    function message(event) {
      if (event.source !== frame.contentWindow || event.origin !== url.origin) return;
      var data = event.data;
      try { if (typeof data === "string") data = JSON.parse(data); } catch (_) { return; }
      if (data?.event === "inited") { slot.initialized = true; if (slot.loaded) clearTimeout(timer); }
      else if (data?.event === "started" || data?.event === "error") release(false);
    }
    frame.hidden = true;
    frame.style.display = "none";
    frame.dataset.playbackState = "preparing";
    frame.onload = function () { slot.loaded = true; if (slot.initialized) clearTimeout(timer); };
    frame.onerror = function () { release(false); };
    prepared = slot;
    root.addEventListener("message", message);
    container.appendChild(frame);
  }
  function programKey(item) {
    if (!item) return "";
    if (item.musicVerified) return item.musicTrackKey || item.identityReference || item.id;
    if (item.canonicalProgramKey) return item.canonicalProgramKey;
    var value = String(item.title || "").replace(/[_.:-]+/g, " ");
    var pair = value.match(/\bs\s*(\d{1,2})\s*e\s*(\d{1,3})\b/i)
      || value.match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/i)
      || value.match(/\bseason\s*(\d{1,2})\s*(?:episode|ep)\s*(\d{1,3})\b/i);
    var episode = pair ? "s" + String(Number(pair[1])).padStart(2, "0") + "e" + String(Number(pair[2])).padStart(2, "0")
      : (value.match(/\b(?:episode|ep)\s*(\d{1,3})\b/i) || [])[1];
    if (!pair && episode) episode = "episode" + Number(episode);
    episode = item.episodeIdentity || episode;
    return item.seriesId && episode ? item.seriesId + ":" + episode
      : !item.seriesId && item.identityReference ? item.identityReference : item.id;
  }
  function seriesKey(item) {
    if (!item) return "";
    return String(item.seriesId || item.seriesTitle || "").trim();
  }
  function decade(item) {
    var year = Number(item && (item.seriesStartYear || item.year));
    return Number.isInteger(year) && year >= 1900 && year <= new Date().getFullYear() ? Math.floor(year / 10) * 10 : 0;
  }
  function nextEpisode(state, currentId, history) {
    var recent = new Set(history.ids), programs = new Set(history.programs), skipped = new Set(state.nextSkipped || []);
    var currentKey = programKey(state.items.find(function (item) { return String(item.id) === currentId; }));
    var eligible = state.items.map(function (item, index) { return { item: item, index: index, key: programKey(item) }; })
      .filter(function (row) {
        return row.key && row.key !== currentKey && String(row.item.id) !== currentId && !skipped.has(String(row.item.id));
      });
    var unseen = eligible.filter(function (row) { return !recent.has(String(row.item.id)) && !programs.has(row.key); });
    if (!unseen.length) {
      if (!state.catalogExhausted) return -1;
      eligible.sort(function (a, b) { return history.programs.indexOf(b.key) - history.programs.indexOf(a.key); });
      return eligible.length ? eligible[0].index : -1;
    }
    function age(values, value) {
      if (!value) return -1;
      var index = values.indexOf(value);
      return index < 0 ? values.length : index;
    }
    unseen.sort(function (a, b) {
      return age(history.series, seriesKey(b.item)) - age(history.series, seriesKey(a.item)) ||
        age(history.eras, decade(b.item)) - age(history.eras, decade(a.item));
    });
    return unseen[0].index;
  }
  function order(profile, items, recentArtists) {
    var groups = new Map(), seen = new Map(), result = [], tv = profile.intent === "television" || /^ok-(?:kids|adult|anime)-channel$/.test(String(profile.profileKey || ""));
    items.forEach(function (item) {
      var series = String(item.musicArtistId || item.seriesId || item.seriesTitle || item.id);
      var key = item.musicVerified ? programKey(item) : tv ? programKey(item) : item.identityReference || item.id;
      var prior = seen.get(key);
      if (prior) {
        if (Number(item.videoHeight || 0) > Number(prior.item.videoHeight || 0)) {
          prior.bucket[prior.index] = item;
          prior.item = item;
        }
        return;
      }
      if (!groups.has(series)) groups.set(series, []);
      var bucket = groups.get(series);
      seen.set(key, { item: item, bucket: bucket, index: bucket.length });
      bucket.push(item);
    });
    var artists = (Array.isArray(recentArtists) ? recentArtists : []).slice(0,8).reverse();
    while (Array.from(groups.values()).some(function (list) { return list.length; })) {
      var available = Array.from(groups.entries()).filter(function (entry) { return entry[1].length; });
      var music = available.some(function (entry) { return entry[1][0].musicVerified; });
      if (music) {
        var selected = available.find(function (entry) { return artists.indexOf(entry[0]) < 0; }) || available[0];
        result.push(selected[1].shift()); artists.push(selected[0]); artists = artists.slice(-8);
      } else groups.forEach(function (list) { if (list.length) result.push(list.shift()); });
    }
    return result;
  }
  // Background discovery must not replace the item a tune is awaiting.
  function reconcileShelf(state, items) {
    var selectedId = String(state.pendingId || state.currentId || "");
    var selected = (state.items || []).find(function (item) { return String(item.id) === selectedId; });
    var selectedKey = selected && programKey(selected);
    var next = items.filter(function (item) { return !selectedKey || programKey(item) !== selectedKey || String(item.id) === selectedId; });
    var index = next.findIndex(function (item) { return String(item.id) === selectedId; });
    if (selected && index < 0) { next.unshift(selected); index = 0; }
    return { items: next, cursor: index >= 0 ? index : 0 };
  }
  function play(options) {
    var url = embedURL(options.item, true);
    if (!url) { stop(); return Promise.resolve(false); }
    var offset = Math.max(0, Math.floor(Number(options.startSeconds?.()) || 0));
    var warm = !offset && preparedFrame(options.item.id);
    stop(warm);
    if (warm) prepared.release(true);
    return new Promise(function (resolve) {
      if (offset) url.searchParams.set("fromTime", String(offset));
      else if (options.startSeconds) url.searchParams.delete("fromTime");
      var frame = warm || newFrame(options.item, url), disposed = false, loaded = false, playing = false, providerResponded = false, startSuppressed = false, advanced = false, settled = false, timer;
      var openedAt = Date.now(), resumeBudget = false, activationTimer;
      function settle(value) { if (!settled) { settled = true; resolve(value); } }
      function cleanup() {
        disposed = true; clearTimeout(timer); clearTimeout(activationTimer); root.removeEventListener("message", message); frame.onload = frame.onerror = null;
        if (active === cleanup) active = null;
        settle(false);
      }
      function armStartTimer(delay = 15000) {
        clearTimeout(timer);
        if (startSuppressed) return;
        timer = setTimeout(function () { if (!playing) providerResponded ? fail("startup-timeout") : unavailable(); }, delay);
      }
      function unavailable() {
        if (disposed || !options.isCurrent()) return;
        if (warm && !providerResponded) {
          cleanup(); frame.remove();
          play(options);
          return;
        }
        settle(null);
        cleanup();
        frame.remove();
        if (options.onUnavailable) options.onUnavailable();
      }
      function fail(reason) {
        if (disposed || !options.isCurrent()) return;
        var wasLoaded = loaded || playing;
        cleanup(); frame.remove();
        if (wasLoaded) options.onError({ reason: reason || "provider-error" });
      }
      function message(event) {
        if (disposed || !options.isCurrent() || event.source !== frame.contentWindow || event.origin !== "https://ok.ru") return;
        var data = event.data;
        try { if (typeof data === "string") data = JSON.parse(data); } catch (_) { return; }
        if (!data || typeof data !== "object" || typeof data.event !== "string") return;
        providerResponded = true;
        clearTimeout(activationTimer);
        if (data.event === "error") { fail(); return; }
        // Explicit pauses, autoplay restrictions and ads are not failed media.
        if (/^(?:paused|autoplaySoundProhibited|adShown|adStarted)$/.test(data.event)) { startSuppressed = true; clearTimeout(timer); return; }
        if (/^(?:resumed|adCompleted)$/.test(data.event)) {
          startSuppressed = false;
          if (!playing) { resumeBudget = true; armStartTimer(); }
        }
        var time = Number(data.time);
        if (!offset && data.event === "started" || data.event === "timeupdate" && time > 0 && time >= offset - 2) {
          if (!playing) {
            playing = true;
            clearTimeout(timer);
            frame.dataset.playbackState = "playing";
            settle(true);
            options.onStarted();
          }
        }
        if (data.event === "ended" && playing && !advanced) { advanced = true; options.onEnded(); }
      }
      frame.dataset.playbackState = "loading";
      frame.onload = function () {
        if (disposed || !options.isCurrent()) { cleanup(); return; }
        if (loaded) return;
        loaded = true;
        if (playing) return;
        frame.dataset.playbackState = "ready";
        // The navigation and video startup share a budget, with time for a late-loading player.
        if (!resumeBudget) armStartTimer(Math.max(6000, 12000 - (Date.now() - openedAt)));
        options.onReady();
        settle(true);
      };
      frame.onerror = unavailable;
      root.addEventListener("message", message);
      active = cleanup;
      if (warm) {
        frame.hidden = false;
        frame.style.display = "";
        frame.onload();
        options.onPrepared?.();
        activationTimer = setTimeout(function () { if (!providerResponded) unavailable(); }, 1500);
        frame.contentWindow.postMessage({ action: "play" }, url.origin);
        return;
      }
      options.container.appendChild(frame);
      // Page load is not video start. A silent, unstarted player gets one
      // bounded recovery; actual EOF alone advances a playing program.
      if (!loaded) timer = setTimeout(unavailable, 9000);
    });
  }
  root.RealSignalOKEmbed = { play: play, stop: stop, prepare: prepare, preparedFrame: preparedFrame, qualify: qualify, order: order, normalize: normalize, programKey: programKey, seriesKey: seriesKey, reconcileShelf: reconcileShelf, musicProfile: musicProfile, nextEpisode: nextEpisode, decade: decade };
})(window);
