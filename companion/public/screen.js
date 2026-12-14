"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const parameters = new URLSearchParams(location.search);
  const launch = parameters.get("launch");
  const platformParent = parameters.get("castPlatform") === "1" && window.parent !== window ? window.parent : null;
  const tv = byId("tv");
  const guide = byId("tv-guide");
  const embedLayer = byId("embed-layer");
  const toggle = byId("tv-toggle");
  const standby = byId("standby");
  const message = byId("tv-message");
  const startupGrace = 60000;
  const startupProgressGrace = 30000;
  const startupLimit = 90000;
  const finite = value => typeof value === "number" && Number.isFinite(value);
  const clamp = value => Math.min(1, Math.max(0, value));
  let video = byId("video");
  let events;
  let current;
  let channel = 0;
  let channelName = "";
  let power = true;
  let volume = 0.5;
  let muted = false;
  let connection = false;
  let entries = [];
  let hideTimer;
  let reportQueue = Promise.resolve();

  function identity(load = current) {
    return load ? { channel: load.channel, programId: load.media.programId, sessionId: load.media.sessionId } : { channel };
  }

  function decodedFrames() {
    const quality = video.getVideoPlaybackQuality?.();
    return Math.max(current?.presentedFrames || 0, quality ? quality.totalVideoFrames - quality.droppedVideoFrames : (video.webkitDecodedFrameCount || 0));
  }

  function snapshot() {
    const load = current;
    const provider = load?.provider;
    const direct = load && !provider && Boolean(video.src);
    return {
      ...(load ? identity(load) : {}),
      paused: !load || Boolean(load.error) || (provider ? provider.paused : !direct || video.paused),
      currentTime: provider?.currentTime || (direct && finite(video.currentTime) ? (load.autoplayBlocked && !load.confirmed ? Math.max(video.currentTime, load.resume || 0) : video.currentTime) : 0),
      duration: provider?.duration || (direct && finite(video.duration) ? video.duration : load?.media.duration || 0),
      volume, muted,
      autoplayBlocked: Boolean(load?.autoplayBlocked),
      videoWidth: direct ? video.videoWidth : 0,
      videoHeight: direct ? video.videoHeight : 0,
      decodedFrames: direct ? decodedFrames() : 0,
      ...(load?.error || load?.notice ? { error: load.error || load.notice } : {})
    };
  }

  function report(event, packet, load = current) {
    if (!launch || !connection) return;
    const body = { launch, event, playback: snapshot(), ...(packet ? { packet } : {}) };
    reportQueue = reportQueue.then(() => {
      if (!connection || (load && current !== load)) return;
      if (platformParent) return platformParent.postMessage({ type: "REALSIGNAL_SCREEN_REPORT", ...body }, location.origin);
      return fetch("/api/signal/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    }).catch(() => {});
  }

  function emit(kind, load, fields) {
    if (current !== load) return;
    report("packet", { type: `REALSIGNAL_CAST_${kind}`, ...identity(load), title: load.media.title, ...fields }, load);
  }

  function receiverCommand(action, fields = {}) {
    report("packet", { type: "REALSIGNAL_COMMAND", action, ...identity(), ...fields });
  }

  function setStatus(label, state = "normal") {
    const badge = byId("tv-status");
    if (badge.lastElementChild.textContent !== label) badge.lastElementChild.textContent = label;
    badge.dataset.status = state;
  }

  function showOsd() {
    tv.dataset.controls = "visible";
    clearTimeout(hideTimer);
    if (current?.confirmed && message.hidden && !guide.open) {
      hideTimer = setTimeout(() => { tv.dataset.controls = "hidden"; }, 4600);
    }
  }

  function setMessage(value = "", kind = "normal") {
    message.hidden = !value;
    message.textContent = value;
    message.dataset.kind = kind;
    if (value) showOsd();
  }

  function render() {
    byId("tv-channel").textContent = channel ? `CH ${channel}` : "—";
    byId("tv-station").textContent = channelName || "RealSignal";
    byId("tv-title").textContent = current?.media.title || (power && channel ? "Waiting for a program" : "Ready to cast");
    standby.hidden = Boolean(current?.provider || (current && current.media.type !== "audio"));
    byId("standby-copy").textContent = !connection ? (launch ? "Connecting to RealSignal…" : "Open Cast in RealSignal to start watching.")
      : !power ? "RealSignal is on standby."
      : current?.media.type === "audio" ? (current.confirmed ? current.media.title : "Connecting to the audio stream…")
      : channel ? "Waiting for the selected program…" : "Choose a channel in RealSignal.";
    const paused = snapshot().paused;
    toggle.disabled = !current || Boolean(current.provider?.kind === "ok");
    toggle.dataset.action = paused ? "PLAY" : "PAUSE";
    toggle.querySelector("span").textContent = paused ? "Play" : "Pause";
    toggle.querySelector("use").setAttribute("href", paused ? "#play-icon" : "#pause-icon");
  }

  function mediaUrl(source) {
    try {
      const url = new URL(source);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }

  function providerFor(source) {
    let url;
    try { url = new URL(source); } catch { return null; }
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const host = url.hostname;
    const youTube = ["youtube.com", "www.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"].includes(host);
    let target;
    let kind;
    if (youTube || host === "youtu.be") {
      const id = host === "youtu.be" ? url.pathname.slice(1) : /^\/embed\/([\w-]{11})\/?$/.exec(url.pathname)?.[1] || (url.pathname === "/watch" ? url.searchParams.get("v") : null);
      const live = /^\/(?:embed\/)?live_stream\/?$/.test(url.pathname) && /^UC[\w-]{22}$/.test(url.searchParams.get("channel") || "");
      const list = url.pathname === "/embed/videoseries" && /^[\w-]{10,64}$/.test(url.searchParams.get("list") || "");
      if (!live && !list && !/^[\w-]{11}$/.test(id || "")) return null;
      target = new URL(live ? "/embed/live_stream" : list ? "/embed/videoseries" : `/embed/${id}`, host.endsWith("youtube-nocookie.com") ? "https://www.youtube-nocookie.com" : "https://www.youtube.com");
      for (const key of ["rel", "list", "channel"]) {
        const value = url.searchParams.get(key);
        if (value && /^[\w-]{1,64}$/.test(value)) target.searchParams.set(key, value);
      }
      target.searchParams.set("enablejsapi", "1");
      target.searchParams.set("playsinline", "1");
      target.searchParams.set("origin", location.origin);
      kind = "youtube";
    } else if (["player.vimeo.com", "vimeo.com", "www.vimeo.com"].includes(host)) {
      const match = /^\/(?:video\/)?(\d+)(?:\/([a-zA-Z0-9]+))?\/?$/.exec(url.pathname);
      if (!match) return null;
      target = new URL(`https://player.vimeo.com/video/${match[1]}`);
      const hash = url.searchParams.get("h") || match[2];
      if (hash && /^[a-zA-Z0-9]{1,32}$/.test(hash)) target.searchParams.set("h", hash);
      kind = "vimeo";
    } else if (["ok.ru", "www.ok.ru", "odnoklassniki.ru", "www.odnoklassniki.ru"].includes(host)) {
      const id = /^\/video(?:embed)?\/(\d+)\/?$/.exec(url.pathname)?.[1];
      if (!id) return null;
      target = new URL(`https://ok.ru/videoembed/${id}`);
      kind = "ok";
    } else return null;
    target.searchParams.set("autoplay", "1");
    return { kind, url: target, paused: true, currentTime: 0, duration: 0 };
  }

  function clearSource(load) {
    clearTimeout(load?.timer);
    clearInterval(load?.provider?.poll);
    const hls = load?.hls;
    if (load) {
      load.hls = null;
      load.provider = null;
      load.startupWatchUntil = 0;
    }
    hls?.destroy();
    embedLayer.replaceChildren();
    embedLayer.hidden = true;
    const retired = video;
    video = retired.cloneNode(false);
    video.removeAttribute("src");
    retired.replaceWith(video);
    retired.pause();
    retired.removeAttribute("src");
    retired.load();
    video.volume = volume;
    video.muted = muted;
  }

  function stop() {
    const retiring = current;
    current = null;
    if (retiring) clearSource(retiring);
    setMessage();
    render();
    report("playback");
  }

  function fail(load, reason) {
    if (load !== current || load.error || load.ended) return;
    clearTimeout(load.timer);
    load.error = reason;
    setStatus("Source unavailable", "error");
    setMessage(`${reason} Try Next or choose another channel.`, "error");
    render();
    emit("ERROR", load, { reason, message: reason });
  }

  function confirm(load) {
    if (load !== current || load.confirmed || load.error) return;
    load.confirmed = true;
    clearTimeout(load.timer);
    setStatus("On air", "live");
    setMessage();
    render();
    showOsd();
    const { currentTime, duration, videoWidth, videoHeight, decodedFrames } = snapshot();
    emit("OK", load, { currentTime, duration, videoWidth, videoHeight, decodedFrames });
  }

  function ended(load, reason) {
    if (load !== current || !load.confirmed || load.ended || load.error) return;
    load.ended = true;
    setStatus("Program ended");
    render();
    showOsd();
    emit("ENDED", load, { reason });
  }

  function sendProvider(provider, data) {
    provider.frame?.contentWindow?.postMessage(provider.kind === "youtube" ? JSON.stringify(data) : data, provider.url.origin);
  }

  function providerAction(action, value) {
    const provider = current?.provider;
    if (!provider || provider.kind === "ok") return;
    if (provider.kind === "youtube") {
      const funcs = { PLAY: "playVideo", PAUSE: "pauseVideo", SEEK: "seekTo", VOLUME: "setVolume", MUTE: value ? "mute" : "unMute" };
      const args = action === "VOLUME" ? [value * 100] : action === "SEEK" ? [value, true] : [];
      if (funcs[action]) sendProvider(provider, { event: "command", func: funcs[action], args });
    } else {
      const methods = { PLAY: "play", PAUSE: "pause", SEEK: "setCurrentTime", VOLUME: "setVolume", MUTE: "setMuted" };
      if (methods[action]) sendProvider(provider, { method: methods[action], value });
    }
  }

  function listenToProvider(load) {
    const provider = load.provider;
    if (provider.kind === "youtube") {
      const id = load.media.sessionId;
      sendProvider(provider, { event: "listening", id });
      for (const event of ["onReady", "onStateChange", "onError", "onAutoplayBlocked"]) {
        sendProvider(provider, { event: "command", func: "addEventListener", args: [event], id });
      }
    } else if (provider.kind === "vimeo") sendProvider(provider, { method: "ping" });
  }

  function openProvider(load, provider) {
    const frame = document.createElement("iframe");
    frame.title = load.media.title || "RealSignal program";
    frame.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    provider.frame = frame;
    if (muted) provider.url.searchParams.set(provider.kind === "youtube" ? "mute" : "muted", "1");
    const seconds = load.media.live ? 0 : Math.floor(load.media.currentTime || 0);
    provider.resumeAt = seconds;
    if (seconds > 0) {
      if (provider.kind === "youtube") provider.url.searchParams.set("start", seconds);
      if (provider.kind === "vimeo") provider.url.hash = `t=${seconds}s`;
      if (provider.kind === "ok") provider.url.searchParams.set("fromTime", seconds);
    }
    load.provider = provider;
    if (provider.kind !== "ok") {
      frame.addEventListener("load", () => {
        if (load !== current || load.provider !== provider) return;
        listenToProvider(load);
        provider.poll = setInterval(() => { if (!provider.ready) listenToProvider(load); }, 900);
      });
    }
    frame.src = provider.url.href;
    embedLayer.replaceChildren(frame);
    embedLayer.hidden = false;
    load.timer = setTimeout(() => fail(load, "The provider did not confirm playback."), 45000);
    setStatus("Opening provider");
    setMessage();
    render();
  }

  function receiveProvider(event) {
    const load = current;
    const provider = load?.provider;
    if (!provider || event.source !== provider.frame.contentWindow || event.origin !== provider.url.origin) return;
    let data = event.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } }
    if (!data || typeof data !== "object") return;
    if (provider.kind === "youtube") {
      if (["initialDelivery", "onReady", "infoDelivery"].includes(data.event)) {
        if (!provider.ready) {
          provider.ready = true;
          clearInterval(provider.poll);
          providerAction("VOLUME", volume);
          providerAction("MUTE", muted);
        }
        if (finite(data.info?.currentTime)) provider.currentTime = data.info.currentTime;
        if (finite(data.info?.duration)) provider.duration = data.info.duration;
      }
      if (data.event === "onError") { fail(load, "YouTube could not play this program."); return; }
      if (data.event === "onAutoplayBlocked") setMessage("Select Play on this display to start the program.");
      const state = data.event === "onStateChange" ? data.info : data.info?.playerState;
      if (state === 1) providerPlaying(load);
      if (state === 2) providerPaused(load);
      if (state === 0) { provider.paused = true; ended(load, "provider-ended"); }
    } else if (provider.kind === "vimeo") {
      if (!provider.ready && (data.method === "ping" || data.event === "ready")) {
        provider.ready = true;
        clearInterval(provider.poll);
        for (const name of ["playing", "pause", "ended", "timeupdate", "error"]) sendProvider(provider, { method: "addEventListener", value: name });
        providerAction("VOLUME", volume);
        providerAction("MUTE", muted);
      }
      if (finite(data.data?.seconds)) provider.currentTime = data.data.seconds;
      if (finite(data.data?.duration)) provider.duration = data.data.duration;
      if (data.event === "playing") providerPlaying(load);
      if (data.event === "pause") providerPaused(load);
      if (data.event === "ended") { provider.paused = true; ended(load, "provider-ended"); }
      if (data.event === "error") fail(load, "Vimeo could not play this program.");
    } else if (provider.kind === "ok") receiveOk(load, data);
  }

  function receiveOk(load, data) {
    if (load.ended || load.error) return;
    const provider = load.provider;
    if (data.event === "error") { fail(load, "OK could not play this program."); return; }
    if (data.event === "adShown" || data.event === "adStarted") {
      provider.inAd = true;
      provider.previousTime = undefined;
      if (!load.confirmed) setStatus("Provider ad", "pending");
      return;
    }
    if (data.event === "adCompleted") {
      provider.inAd = false;
      if (!load.confirmed) setStatus("Opening provider", "pending");
      return;
    }
    if (provider.inAd) return;
    switch (data.event) {
      case "started":
        if (!provider.resumeAt) providerPlaying(load);
        break;
      case "timeupdate": {
        const seconds = Number(data.time);
        if (!finite(seconds) || seconds < 0 || seconds > 604800) break;
        const advanced = finite(provider.previousTime) && seconds - provider.previousTime > .04;
        provider.previousTime = seconds;
        provider.currentTime = seconds;
        if (advanced && seconds > 0 && seconds >= provider.resumeAt - 2) providerPlaying(load);
        break;
      }
      case "paused": provider.previousTime = undefined; providerPaused(load); break;
      case "resumed": if (load.confirmed) providerPlaying(load); break;
      case "autoplaySoundProhibited":
        load.notice = "Use the OK player controls on the Nest Hub to start playback.";
        setStatus("Ready to play");
        setMessage(load.notice);
        report("playback");
        break;
      case "ended": provider.paused = true; ended(load, "provider-ended"); break;
    }
  }

  function providerPlaying(load) {
    const wasPaused = load.provider.paused;
    load.provider.paused = false;
    if (load.notice) { delete load.notice; setMessage(); }
    if (load.confirmed && !wasPaused) return;
    confirm(load);
    render();
    report("playback");
  }

  function providerPaused(load) {
    if (load.provider.paused) return;
    load.provider.paused = true;
    render();
    showOsd();
    report("playback");
  }

  function requireGesture(load) {
    clearTimeout(load.timer);
    load.startupWatchUntil = 0;
    load.autoplayBlocked = true;
    load.notice = "Tap Play on the Nest Hub to allow playback.";
    setStatus("Ready to play");
    setMessage(load.notice);
    render();
    report("playback");
  }

  function directPlay(load, element = video) {
    const handleError = error => {
      if (load !== current || element !== video || error.name === "AbortError") return;
      if (error.name === "NotAllowedError") requireGesture(load);
      else tryAlternate(load, element, "The selected media could not play.");
    };
    try { element.play()?.catch(handleError); }
    catch (error) { handleError(error); }
  }

  function tryAlternate(load, element, message) {
    if (load !== current || element !== video || load.error || load.ended) return;
    if (!load.confirmed && load.nextSource < load.sources.length && performance.now() < load.startupDeadline) {
      clearSource(load);
      openDirect(load);
    } else fail(load, message);
  }

  function watchStartup(load, element, grace) {
    if (load !== current || element !== video || load.confirmed || load.error || load.pauseRequested || load.autoplayBlocked) return;
    const now = performance.now();
    load.startupDeadline ??= now + startupLimit;
    const deadline = Math.min(load.startupDeadline, now + grace);
    if (deadline <= (load.startupWatchUntil || 0)) return;
    clearTimeout(load.timer);
    load.startupWatchUntil = deadline;
    load.timer = setTimeout(() => {
      load.startupWatchUntil = 0;
      if (!load.pauseRequested && !load.autoplayBlocked && !load.confirmed) tryAlternate(load, element, "Playback did not start on this display.");
    }, Math.max(0, deadline - now));
  }

  function seek(load, seconds) {
    if (!load || load.media.live || !finite(seconds) || seconds < 0) return;
    if (load.provider) { providerAction("SEEK", seconds); return; }
    if (video.readyState === 0) { load.resume = seconds; return; }
    video.currentTime = finite(video.duration) ? Math.min(video.duration, seconds) : seconds;
    load.baseline = video.currentTime;
  }

  function directOnAir(load, element) {
    if (load !== current || element !== video || load.confirmed || load.error || element.seeking || element.paused || element.readyState < 2) return;
    if (element.currentTime - load.baseline < 0.12) return;
    if (load.media.type !== "audio" && !(element.videoWidth && element.videoHeight && decodedFrames())) return;
    confirm(load);
  }

  function openDirect(load) {
    const source = load.sources[load.nextSource++];
    if (!source) { fail(load, "RealSignal did not provide a playable media link."); return; }
    const element = video;
    const resume = load.resume;
    load.baseline = resume || 0;
    load.presentedFrames = 0;
    let resumeApplied = false;
    let resumePending = false;
    let bufferedEnd = 0;
    const startupProgress = () => watchStartup(load, element, startupProgressGrace);
    function resumeAfterSeek() {
      if (!resumePending) return;
      resumePending = false;
      if (element.paused && !load.pauseRequested && !load.notice) directPlay(load, element);
    }
    const handle = (event, fn) => element.addEventListener(event, () => { if (load === current && video === element) fn(); });
    handle("loadedmetadata", () => {
      startupProgress();
      if (load.resume && !resumeApplied) {
        resumeApplied = true;
        resumePending = true;
        seek(load, load.resume);
        if (!element.seeking) resumeAfterSeek();
      }
      report("playback");
    });
    handle("loadeddata", startupProgress);
    handle("progress", () => {
      const ranges = element.buffered;
      if (!ranges?.length) return;
      const end = ranges.end(ranges.length - 1);
      if (end <= bufferedEnd) return;
      bufferedEnd = end;
      startupProgress();
    });
    handle("playing", () => {
      if (load.notice) { delete load.notice; setMessage(); }
      startupProgress();
      render();
      directOnAir(load, element);
      report("playback");
    });
    handle("pause", () => { render(); report("playback"); showOsd(); });
    handle("seeked", () => {
      if (!load.confirmed) load.baseline = element.currentTime;
      startupProgress();
      resumeAfterSeek();
      report("playback");
    });
    handle("timeupdate", () => directOnAir(load, element));
    handle("ended", () => ended(load, "media-ended"));
    handle("error", () => tryAlternate(load, element, "The selected media is unavailable on this display."));
    if (typeof element.requestVideoFrameCallback === "function" && load.media.type !== "audio") {
      const observeFrame = (_now, frame) => {
        if (load !== current || video !== element || load.confirmed || load.error) return;
        load.presentedFrames = frame.presentedFrames || 1;
        directOnAir(load, element);
        if (!load.confirmed) element.requestVideoFrameCallback(observeFrame);
      };
      element.requestVideoFrameCallback(observeFrame);
    }

    setStatus(load.nextSource === 1 ? "Tuning" : "Trying another source", "pending");
    setMessage();
    const playbackUrl = platformParent ? source : "/api/media?url=" + encodeURIComponent(source);
    const originalUrl = platformParent ? new URL(source).searchParams.get("url") || source : source;
    const hlsSource = /\.m3u8?(?:[?#]|$)/i.test(originalUrl) || (load.nextSource === 1 && /mpegurl/i.test(load.media.contentType || ""));
    watchStartup(load, element, startupGrace);
    if (hlsSource && !element.canPlayType("application/vnd.apple.mpegurl") && window.Hls?.isSupported()) {
      const hls = new window.Hls({ enableWorker: false, maxBufferLength: 24, backBufferLength: 15 });
      load.hls = hls;
      hls.on(window.Hls.Events.ERROR, (_, data) => {
        if (data.fatal && load.hls === hls) tryAlternate(load, element, "The stream could not be loaded on this display.");
      });
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (load !== current || video !== element || load.hls !== hls) return;
        startupProgress();
        if (!load.pauseRequested) directPlay(load, element);
      });
      hls.on(window.Hls.Events.FRAG_BUFFERED, startupProgress);
      hls.loadSource(playbackUrl);
      hls.attachMedia(element);
    } else {
      element.src = playbackUrl;
      if (!load.pauseRequested) directPlay(load, element);
    }
    render();
  }

  function tune(packet) {
    const incoming = Number(packet.channel);
    const media = packet.media;
    if (!incoming || !media?.sessionId || !media.programId || packet.state?.powered === false) return;
    if (packet.state) syncState({ ...packet.state, channel: incoming });
    else if (incoming !== channel) { stop(); channelName = ""; channel = incoming; }
    if (!power) return;
    if (current?.channel === incoming && current.media.sessionId === media.sessionId && current.media.programId === media.programId) {
      current.media = { ...current.media, ...media };
      render();
      return;
    }
    const previous = current;
    current = null;
    clearSource(previous);
    channel = incoming;
    channelName = media.channelName || packet.channelName || packet.state?.channelName || channelName || "";
    const sources = Array.from(new Set([media.url, ...(media.alts || [])].map(mediaUrl).filter(Boolean)));
    const load = { channel, media, sources, nextSource: 0, resume: !media.live && finite(media.currentTime) ? media.currentTime : 0 };
    current = load;
    setStatus("Tuning", "pending");
    showOsd();
    if (media.playback === "embed") {
      const provider = providerFor(media.embedUrl || media.url);
      if (provider) openProvider(load, provider);
      else fail(load, "This source is unavailable as a supported TV embed.");
    } else openDirect(load);
    render();
    report("playback");
  }

  function setAudio() {
    video.volume = volume;
    video.muted = muted;
    providerAction("VOLUME", volume);
    providerAction("MUTE", muted);
  }

  function syncState(packet) {
    const nextChannel = Number(packet.channel) || channel;
    const nextPower = packet.powered !== false;
    const newChannel = nextChannel !== channel;
    channel = nextChannel;
    if (typeof packet.channelName === "string") channelName = packet.channelName;
    else if (newChannel) channelName = "";
    power = nextPower;
    if (newChannel || !power) stop();
    if (finite(packet.volume)) volume = clamp(packet.volume);
    if (typeof packet.muted === "boolean") muted = packet.muted;
    setAudio();
    if (!current) setStatus(power ? "Ready" : "Standby");
    render();
  }

  function setGuide(open) {
    if (open && !guide.open) guide.showModal();
    if (!open && guide.open) guide.close();
    showOsd();
  }

  function updateGuide(packet) {
    entries = Array.isArray(packet.items) ? packet.items.slice() : [];
    const fragment = document.createDocumentFragment();
    for (const item of entries) {
      if (!Number(item.num)) continue;
      const row = document.createElement("button");
      row.type = "button";
      row.className = "guide-row";
      if (Number(item.num) === channel) row.setAttribute("aria-current", "true");
      for (const [name, value] of [["guide-num", item.num], ["guide-name", item.name || "Channel"], ["guide-show", item.now || item.category || ""]]) {
        const detail = document.createElement("span");
        detail.className = name;
        detail.textContent = value;
        row.append(detail);
      }
      row.addEventListener("click", () => { receiverCommand("TUNE", { channel: Number(item.num) }); setGuide(false); });
      fragment.append(row);
    }
    byId("guide-list").replaceChildren(fragment);
    byId("guide-empty").hidden = Boolean(entries.length);
    setGuide(packet.open !== false);
  }

  function applyCommand(packet) {
    const load = current;
    if (packet.sessionId && packet.sessionId !== load?.media.sessionId) return;
    if (packet.programId && packet.programId !== load?.media.programId) return;
    switch (packet.action) {
      case "PAUSE":
        if (load) {
          load.pauseRequested = true;
          if (!load.provider && !load.confirmed) {
            clearTimeout(load.timer);
            load.startupWatchUntil = 0;
          }
        }
        if (load?.provider) providerAction("PAUSE"); else video.pause();
        break;
      case "PLAY":
        if (!load) break;
        if (!load.provider && !load.confirmed && (load.pauseRequested || load.autoplayBlocked)) {
          load.startupDeadline = undefined;
          load.autoplayBlocked = false;
        }
        load.pauseRequested = false;
        if (load.provider) providerAction("PLAY");
        else {
          if (!load.startupWatchUntil) watchStartup(load, video, startupGrace);
          directPlay(load);
        }
        break;
      case "SEEK": seek(load, packet.currentTime); break;
      case "VOLUME":
        if (finite(packet.level)) volume = clamp(packet.level);
        if (typeof packet.muted === "boolean") muted = packet.muted;
        setAudio();
        break;
      case "MUTE": muted = Boolean(packet.muted); setAudio(); break;
      case "STOP": stop(); setStatus("Ready"); break;
      case "POWER": if (typeof packet.powered === "boolean") syncState(packet); break;
      case "GUIDE": setGuide(true); break;
      case "BACK": setGuide(false); break;
    }
    render();
    report("playback");
  }

  function applyPacket(packet) {
    if (packet.type === "REALSIGNAL_STATE") syncState(packet);
    else if (packet.type === "REALSIGNAL_TUNE") tune(packet);
    else if (packet.type === "REALSIGNAL_GUIDE") updateGuide(packet);
    else if (packet.type === "REALSIGNAL_COMMAND") applyCommand(packet);
  }

  function screenAction(action) {
    if (action === "PLAY" || action === "PAUSE") applyCommand({ action });
    else {
      if (action === "GUIDE") setGuide(true);
      if (action === "BACK") setGuide(false);
      receiverCommand(action);
    }
    showOsd();
  }

  for (const button of tv.querySelectorAll("[data-action]")) button.addEventListener("click", () => screenAction(button.dataset.action));
  byId("guide-close").addEventListener("click", () => screenAction("BACK"));
  byId("tv-reveal").addEventListener("click", () => { showOsd(); toggle.focus(); });
  guide.addEventListener("cancel", event => { event.preventDefault(); screenAction("BACK"); });
  tv.addEventListener("pointerdown", showOsd);
  tv.addEventListener("pointermove", showOsd);
  document.addEventListener("keydown", event => {
    showOsd();
    if (event.key === "Backspace" || (!guide.open && event.key === "Escape")) { event.preventDefault(); screenAction("BACK"); }
  });
  window.addEventListener("message", receiveProvider);

  if (launch && platformParent) {
    window.addEventListener("message", event => {
      if (event.source !== platformParent || event.origin !== location.origin) return;
      try { applyPacket(event.data); } catch { setStatus("Channel update unavailable", "error"); }
    });
    connection = true;
    setStatus("Ready");
    report("ready");
    setInterval(() => report("heartbeat"), 2800);
  } else if (launch) {
    events = new EventSource("/api/signal/events?role=screen&launch=" + encodeURIComponent(launch));
    events.addEventListener("open", () => {
      connection = true;
      setStatus("Ready");
      render();
      report("ready");
    });
    events.addEventListener("packet", event => {
      try { applyPacket(JSON.parse(event.data)); } catch { setStatus("Channel update unavailable", "error"); }
    });
    events.addEventListener("error", () => {
      connection = false;
      setStatus("Connection interrupted", "error");
      showOsd();
      if (events.readyState === EventSource.CLOSED) {
        stop();
        setMessage("Reopen Cast in RealSignal to reconnect.", "error");
      }
      render();
    });
    setInterval(() => report("heartbeat"), 2800);
  } else setStatus("Ready to cast");
  render();
})();
