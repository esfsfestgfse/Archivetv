"use strict";

(() => {
  const control = window.realSignalControl;
  const protocol = "REALSIGNAL_HUB_V1";
  const params = new URLSearchParams(location.hash.slice(1));
  const nonce = params.get("nonce") || "";
  const origin = params.get("origin");
  const opener = window.opener;
  const allowedOrigin = origin === "https://esfsfestgfse.github.io" || origin === location.origin;
  if (!opener || !allowedOrigin || !/^[a-f0-9]{32,128}$/i.test(nonce)) {
    document.getElementById("intro-copy").textContent = "Open the Cast menu in RealSignal to connect this window to your display.";
    setInterval(() => control.refresh().catch(() => {}), 3000);
    return;
  }

  let lease;
  let stream;
  let opening;
  let stopping;
  let stopped = false;
  let lastState = {};
  let latestTune;
  let outgoing = Promise.resolve();

  function send(type, fields = {}) {
    if (!opener.closed) opener.postMessage({ protocol, nonce, type, ...fields }, origin);
  }

  function publishState(state) {
    lastState = state || {};
    control.update(lastState);
    send("STATE", { state: lastState });
  }

  function releaseOnExit(token) {
    if (!token) return;
    fetch("/api/signal/disconnect", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lease: token }), keepalive: true
    }).catch(() => {});
  }

  function terminate(message) {
    stopped = true;
    const previous = lease;
    lease = undefined;
    stream?.close();
    releaseOnExit(previous);
    control.setBusy(false);
    control.feedback(message, true);
    publishState({ ...lastState, connected: false, controllerConnected: false, screenConnected: false });
    send("ERROR", { message });
  }

  function connect() {
    if (opening || stopped) return;
    control.setBusy(true);
    opening = (async () => {
      try {
        await control.ready;
        const result = await control.api("/api/signal/connect", { clientId: nonce });
        if (typeof result.lease !== "string" || !result.lease) throw Error("The companion did not return a connection.");
        lease = result.lease;
        if (stopped) return;
        control.setBusy(false);
        publishState(result.state);
        stream = new EventSource("/api/signal/events?role=controller&lease=" + encodeURIComponent(lease));
        stream.addEventListener("state", event => { if (!stopped) publishState(JSON.parse(event.data)); });
        stream.addEventListener("packet", event => { if (!stopped) send("PACKET", { packet: JSON.parse(event.data) }); });
        stream.addEventListener("error", () => {
          if (!stopped && stream.readyState === EventSource.CLOSED) terminate("The RealSignal connection ended. Open Cast in RealSignal to reconnect.");
        });
      } catch (error) { if (!stopped) terminate(error.message); }
    })();
  }

  function disconnect(notifyOpener = true) {
    if (stopping) return stopping;
    stopped = true;
    stream?.close();
    stopping = (async () => {
      try {
        if (opening) await opening;
        if (lease) await control.api("/api/signal/disconnect", { lease });
        if (notifyOpener) send("DISCONNECT", { message: "Casting ended." });
      } catch (error) {
        if (notifyOpener) send("ERROR", { message: error.message });
        throw error;
      } finally {
        lease = undefined;
        control.setBusy(false);
        control.update({ connected: false, screenConnected: false, controllerConnected: false, deviceHost: lastState.deviceHost });
      }
    })();
    return stopping;
  }

  window.realSignalBridge = { disconnect };
  function queuePacket(packet) {
    if (packet.type === "REALSIGNAL_TUNE") latestTune = packet;
    if (packet.type === "REALSIGNAL_STATE" && (packet.powered === false || packet.channel !== latestTune?.channel)) latestTune = undefined;
    const token = lease;
    outgoing = outgoing.then(async () => {
      if (stopped || lease !== token) return;
      const result = await control.api("/api/signal/packet", { lease: token, packet });
      if (stopped || lease !== token || latestTune !== packet) return;
      if (result.delivered === 0) terminate("The Nest Hub did not receive the program. Reopen Cast in RealSignal to reconnect.");
      else control.feedback();
    }).catch(error => {
      if (stopped || lease !== token) return;
      const { channel, media } = packet;
      if ([400, 403].includes(error.status) && packet.type === "REALSIGNAL_TUNE") {
        if (latestTune !== packet) return;
        control.feedback(error.message, true);
        if (typeof media?.programId === "string" && typeof media.sessionId === "string") {
          send("PACKET", { packet: {
            type: "REALSIGNAL_CAST_ERROR", channel, programId: media.programId, sessionId: media.sessionId,
            reason: "tune-rejected", message: error.message
          } });
        }
      } else if (error.status === 400) control.feedback(error.message, true);
      else terminate(error.message);
    });
  }

  window.addEventListener("message", event => {
    if (event.source !== opener || event.origin !== origin) return;
    const data = event.data;
    if (!data || data.protocol !== protocol || data.nonce !== nonce) return;
    if (data.type === "HELLO") connect();
    if (data.type === "DISCONNECT") disconnect(false).catch(error => control.feedback(error.message, true));
    if (data.type === "PACKET" && data.packet && lease && !stopped) queuePacket(data.packet);
  });

  setInterval(async () => {
    if (!lease || stopped) return;
    if (opener.closed) { disconnect(false).catch(() => {}); return; }
    const active = lease;
    try {
      const state = await control.api("/api/state?lease=" + encodeURIComponent(active));
      if (!stopped && lease === active) publishState(state);
    } catch (error) {
      if (stopped || lease !== active) return;
      if ([401, 403, 409].includes(error.status)) terminate(error.message);
      else control.feedback("The companion stopped responding. Keep this window open while reconnecting.", true);
    }
  }, 3000);

  window.addEventListener("pagehide", () => {
    if (!stopped && lease) {
      stopped = true;
      stream?.close();
      releaseOnExit(lease);
      send("DISCONNECT", { message: "Casting ended." });
    }
  });
  send("READY");
})();
