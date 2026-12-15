(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RealSignalNestCast = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const protocol = "REALSIGNAL_HUB_V1";
  const signalOrigin = "https://esfsfestgfse.github.io";
  const defaultOrigin = "http://127.0.0.1:8787";
  const initialWaitMs = 45000;
  const staleAfterMs = 18000;

  function companionOrigin(value) {
    try {
      const url = new URL(String(value || "").trim());
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password
        || url.pathname !== "/" || url.search || url.hash) return "";
      if (url.hostname === "localhost" || url.hostname === "[::1]") return url.origin;
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) return "";
      const [first, second] = url.hostname.split(".").map(Number);
      const local = first === 127 || first === 10 || (first === 192 && second === 168)
        || (first === 172 && second >= 16 && second <= 31);
      return local ? url.origin : "";
    } catch (_) {
      return "";
    }
  }

  function initialCompanionAddress(search, saved) {
    return companionOrigin(new URLSearchParams(search).get("castCompanion")) || companionOrigin(saved) || defaultOrigin;
  }

  function create(host, callbacks = {}) {
    const now = callbacks.now || Date.now;
    let session = null;
    let timer = null;

    function status(connected, message, bridgeState, normal = false) {
      callbacks.onState?.({ connected, active: Boolean(session), message, bridgeState, normal });
    }

    function post(current, type, extra) {
      try {
        if (current.popup.closed) return false;
        current.popup.postMessage({ protocol, nonce: current.nonce, type, ...extra }, current.origin);
        return true;
      } catch (_) {
        return false;
      }
    }

    function finish(message, disconnect = false, normal = false) {
      if (session?.ready && disconnect) post(session, "DISCONNECT");
      session = null;
      if (timer !== null) host.clearInterval(timer);
      timer = null;
      status(false, message, undefined, normal);
    }

    function tick() {
      if (!session) return;
      if (session.popup.closed) finish("Nest Hub controls closed.");
      else if (!session.everConnected && now() - session.openedAt > initialWaitMs) {
        finish("Nest Hub did not connect. Check that the companion is running and the display is online.", true);
      } else if (session.everConnected && now() - session.lastState > staleAfterMs) {
        finish("Nest Hub companion stopped responding.", true);
      }
    }

    function receive(event) {
      const current = session;
      if (!current || event.source !== current.popup || event.origin !== current.origin) return;
      const data = event.data;
      if (!data || data.protocol !== protocol || data.nonce !== current.nonce) return;
      if (data.type === "READY" && !current.ready) {
        current.ready = true;
        if (!post(current, "HELLO")) finish("Could not reach the Nest Hub companion.");
        return;
      }
      if (!current.ready) return;
      if (data.type === "STATE" && typeof data.state?.connected === "boolean") {
        current.connected = data.state.connected;
        current.lastState = now();
        current.everConnected ||= current.connected;
        status(current.connected, current.connected ? "Nest Hub connected."
          : data.state.lastError || (current.everConnected ? "Nest Hub connection lost." : "Waiting for the Nest Hub display…"), data.state);
      } else if (data.type === "PACKET" && current.connected && typeof data.packet?.type === "string") {
        callbacks.onPacket?.(data.packet);
      } else if (data.type === "DISCONNECT") {
        finish("Nest Hub casting ended.", false, true);
      } else if (data.type === "ERROR") {
        finish(typeof data.message === "string" ? data.message : "Nest Hub companion is unavailable.", true);
      }
    }

    function open(value) {
      if (session && !session.popup.closed) {
        session.popup.focus();
        return true;
      }
      if (session) finish("Nest Hub controls closed.");
      const origin = companionOrigin(value);
      if (!origin) {
        status(false, "Enter a local companion address, such as " + defaultOrigin + ".");
        return false;
      }
      if (host.location.origin !== signalOrigin && host.location.origin !== origin) {
        status(false, "Open the published RealSignal app to connect to the Nest Hub.");
        return false;
      }
      let popup;
      let nonce;
      try {
        const bytes = new Uint8Array(32);
        host.crypto.getRandomValues(bytes);
        const random = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
        nonce = random.slice(0, 48);
        const url = new URL("/connect", origin);
        // A fragment-only change would reuse the old popup's ended controller.
        url.searchParams.set("request", random.slice(48));
        url.hash = new URLSearchParams({ nonce, origin: host.location.origin }).toString();
        popup = host.open(url.href, "RealSignalNestCast", "popup,width=560,height=700");
      } catch (_) {}
      if (!popup) {
        status(false, "Allow popups for RealSignal, then choose Connect to Nest Hub again.");
        return false;
      }
      const openedAt = now();
      session = { popup, origin, nonce, openedAt, lastState: openedAt, ready: false, connected: false, everConnected: false };
      timer = host.setInterval(tick, 1000);
      status(false, "Opening the Nest Hub companion…");
      return true;
    }

    function send(packet) {
      if (!session?.connected) return false;
      if (post(session, "PACKET", { packet })) return true;
      finish("Nest Hub controls closed.");
      return false;
    }

    host.addEventListener("message", receive);
    host.addEventListener("pagehide", () => {
      if (session) finish("Nest Hub connection closed.", true);
    });
    return {
      open,
      send,
      disconnect(message = "Nest Hub casting ended.") { if (session) finish(message, true, true); },
      get active() { return Boolean(session); },
      get connected() { return Boolean(session?.connected); }
    };
  }

  function createBrowser(host, callbacks = {}) {
    const namespace = "urn:x-cast:com.realsignal.dial";
    const reportEvents = new Set(["ready", "heartbeat", "playback", "packet"]);
    let session = null;

    function status(connected, message, bridgeState, normal = false) {
      callbacks.onState?.({ connected, active: Boolean(session), message, bridgeState, normal });
    }

    function release(current) {
      if (current.timer !== null) host.clearTimeout(current.timer);
      current.timer = null;
      try { current.castSession.removeMessageListener(namespace, current.listener); } catch (_) {}
    }

    function finish(current, message, stop = false, normal = false) {
      if (current !== session) return;
      session = null;
      release(current);
      if (stop) {
        try {
          const ended = current.castSession.endSession(true);
          if (ended?.catch) ended.catch(() => {});
        } catch (_) {}
      }
      status(false, message, undefined, normal);
    }

    function post(current, packet, message) {
      try {
        const sent = current.castSession.sendMessage(namespace, packet);
        Promise.resolve(sent).catch(() => finish(current, message, true));
        return true;
      } catch (_) {
        finish(current, message, true);
        return false;
      }
    }

    function receive(current, receivedNamespace, value) {
      if (current !== session || receivedNamespace !== namespace) return;
      let data = value;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch (_) { return; }
      }
      if (data?.type !== "REALSIGNAL_SCREEN_REPORT" || data.launch !== current.launch || !reportEvents.has(data.event)) return;
      if (data.event === "ready") {
        if (current.ready) return;
        current.ready = true;
        host.clearTimeout(current.timer);
        current.timer = null;
      } else if (!current.ready) return;
      if (data.playback && typeof data.playback === "object" && !Array.isArray(data.playback)) current.playback = data.playback;
      const playback = current.playback;
      status(true, "Nest Hub connected.", {
        channel: playback.channel,
        program: { id: playback.programId, sessionId: playback.sessionId },
        playback,
        nativePlayer: false
      });
      if (current === session && data.event === "packet" && typeof data.packet?.type === "string") callbacks.onPacket?.(data.packet);
    }

    function connect(castSession) {
      let id, launch;
      try {
        for (const method of ["getSessionId", "addMessageListener", "removeMessageListener", "sendMessage", "endSession"]) {
          if (typeof castSession?.[method] !== "function") throw new Error("Invalid Cast session");
        }
        id = castSession.getSessionId();
        if (typeof id !== "string" || !id) throw new Error("Invalid Cast session identity");
        if (session?.id === id) return true;
        const bytes = new Uint8Array(32);
        host.crypto.getRandomValues(bytes);
        launch = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
      } catch (_) {
        status(Boolean(session?.ready), "Could not open a secure Cast session. Try Cast again.");
        return false;
      }
      if (session) release(session);
      const current = { castSession, id, launch, listener: null, timer: null, ready: false, playback: {} };
      session = current;
      current.listener = (receivedNamespace, value) => receive(current, receivedNamespace, value);
      try {
        castSession.addMessageListener(namespace, current.listener);
        // A ready screen has no heartbeat deadline: background browser tabs can
        // delay receiver messages while the display continues playing normally.
        current.timer = host.setTimeout(() => {
          if (!current.ready) finish(current, "The Nest Hub screen did not become ready. Try Cast again.", true);
        }, initialWaitMs);
      } catch (_) {
        finish(current, "Could not connect to the Nest Hub screen. Try Cast again.", true);
        return false;
      }
      status(false, "Opening the Nest Hub screen…");
      return post(current, { type: "REALSIGNAL_COMPANION_HELLO", launch }, "Could not open the Nest Hub screen. Try Cast again.");
    }

    return {
      connect,
      send(packet) {
        if (!session?.ready) return false;
        return post(session, packet, "The Nest Hub connection was lost. Try Cast again.");
      },
      disconnect(message = "Nest Hub casting ended.") { if (session) finish(session, message, true, true); },
      ended(message = "Nest Hub casting ended.") { if (session) finish(session, message, false, true); },
      get active() { return Boolean(session); },
      get connected() { return Boolean(session?.ready); }
    };
  }

  function finiteSeconds(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.min(number, 604800) : 0;
  }

  function keepMedia(item) {
    return {
      id: item.id, url: item.url, type: item.type, isAudio: item.isAudio,
      alts: item.alts || (item.alt ? [item.alt] : []), embedUrl: item.embedUrl,
      embedded: item.embedded, castEmbed: item.castEmbed, provider: item.provider,
      contentType: item.contentType, title: item.title, live: item.live,
      year: item.year, meta: item.meta, captions: item.captions, source: item.source,
      width: item.width, height: item.height, runtime: item.runtime,
      isAd: item.isAd, isSignoff: item.isSignoff,
      duration: finiteSeconds(item.duration || item.runtime || item.meta?.media?.runtime)
    };
  }

  function captureProgram(item, channel, generation, video) {
    if (Number(item?.ch) !== Number(channel) || item.castTuneToken !== generation || !item.castMedia?.url) return null;
    const media = { ...item.castMedia };
    if (video && !media.embedded && !media.castEmbed && media.type !== "embed") {
      if (video.duration === Infinity) media.live = true;
      media.currentTime = finiteSeconds(video.currentTime);
      media.duration = finiteSeconds(video.duration) || media.duration;
      media.paused = video.paused === true;
    }
    return media;
  }

  function programId(item) {
    if (item.id) return String(item.id).slice(0, 200);
    let hash = 2166136261;
    for (const char of String(item.url || "")) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return "source-" + (hash >>> 0).toString(36);
  }

  function mediaFor(item, channel, sessionId) {
    const num = Number(channel?.num) || 0;
    const audio = item.isAudio || item.type === "audio" || channel?.audio;
    const embed = item.embedded || item.castEmbed || item.type === "embed";
    const embedUrl = embed ? item.embedUrl || item.url : "";
    const live = Boolean(item.live || ["livetv", "liveradio"].includes(channel?.source));
    const duration = live ? 0 : finiteSeconds(item.duration || item.runtime || item.meta?.media?.runtime);
    return {
      url: embedUrl || item.url,
      alts: (item.alts || (item.alt ? [item.alt] : [])).slice(0, 6),
      type: audio ? "audio" : "video",
      playback: embed ? "embed" : "direct",
      embedUrl,
      title: item.title || channel?.nm || "RealSignal",
      subtitle: "CH " + num,
      channelName: channel?.nm || "",
      programId: programId(item),
      sessionId,
      currentTime: live ? 0 : Math.min(finiteSeconds(item.currentTime), duration || 604800),
      duration,
      live,
      provider: item.provider || channel?.source || "Archive",
      ...(item.contentType ? { contentType: item.contentType } : {})
    };
  }

  function matchesProgram(reply, current) {
    return !!(current && Number(reply?.channel) === Number(current.channel)
      && reply.programId === current.programId && reply.sessionId === current.sessionId);
  }

  return { create, createBrowser, companionOrigin, defaultOrigin, initialCompanionAddress, keepMedia, captureProgram, mediaFor, matchesProgram };
});
