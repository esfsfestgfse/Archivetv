"use strict";

(() => {
  const root = document.getElementById("control");
  const popup = root.dataset.mode === "connect";
  root.innerHTML = `
    <header class="console-header">
      <div class="console-brand"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15h4l3-9 4 13 3-8h4"/></svg><span class="wordmark">Real<span>Signal</span></span></div>
      <div id="connection" class="connection" data-status="pending" role="status"><i></i><span>Connecting</span></div>
    </header>
    <section class="console-intro" aria-labelledby="main-title">
      <h1 id="main-title">${popup ? "RealSignal on your TV" : "RealSignal Cast"}</h1>
      <p id="intro-copy">${popup ? "Keep this window open while casting. You can minimize it and keep using RealSignal." : "Choose a display, then open RealSignal to cast a channel."}</p>
    </section>
    <div class="console-panels">
      <section class="panel" aria-labelledby="device-heading">
        <div class="panel-heading"><h2 id="device-heading">Display</h2><button id="discover" class="quiet" type="button">Find displays</button></div>
        <label class="sr-only" for="devices">Cast display</label><select id="devices"></select>
        <details id="manual"><summary>Enter an IP address</summary><form id="device-form">
          <label class="sr-only" for="device-address">Display IPv4 address</label><input id="device-address" required maxlength="15" placeholder="192.168.1.99" inputmode="decimal" autocomplete="off" spellcheck="false">
          <button type="submit" class="quiet">Use display</button>
        </form></details>
      </section>
      <section class="panel now-panel" aria-labelledby="now-heading">
        <div class="now-heading"><h2 id="now-heading">Now on TV</h2><span class="channel-number" id="channel-number" hidden></span></div>
        <p class="now-title" id="program-title">Waiting to cast</p>
        <p class="now-station" id="station" hidden></p>
        <div class="remote-controls" aria-label="TV remote">
          <button type="button" data-action="CHANNEL_DOWN" aria-label="Channel down" title="Channel down">CH −</button>
          <button type="button" data-action="PLAY" id="pause">Play</button>
          <button type="button" data-action="CHANNEL_UP" aria-label="Channel up" title="Channel up">CH +</button>
          <button type="button" data-action="NEXT">Next</button>
          <button type="button" data-action="GUIDE">Guide</button>
        </div>
        <div class="range-row" id="position-row" hidden><label for="position">Position</label><input id="position" type="range" min="0" max="1" step="0.5"><output id="time" for="position">0:00</output></div>
        <div class="range-row"><label for="volume">Volume</label><input id="volume" type="range" min="0" max="1" step="0.05" value="0.5"><button type="button" id="mute" data-action="MUTE" aria-pressed="false">Mute</button></div>
      </section>
    </div>
    <p class="form-feedback" id="feedback" role="status" hidden></p>
    <footer class="console-actions">
      <a class="button primary" id="open-signal" target="_blank" rel="noopener">Open RealSignal <span aria-hidden="true">↗</span></a>
      <button type="button" id="end-cast">End casting</button>
    </footer>`;

  const byId = id => document.getElementById(id);
  const displaySelect = byId("devices");
  const discover = byId("discover");
  const manual = byId("device-address");
  const end = byId("end-cast");
  const volume = byId("volume");
  const position = byId("position");
  const remoteButtons = root.querySelectorAll("[data-action]");
  let settings = {};
  let state = {};
  let devices = [];
  let busy = false;
  let discovering = false;
  let selecting = false;
  syncEndButton();

  async function api(path, body) {
    const response = await fetch(path, body === undefined ? { cache: "no-store" } : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) throw Object.assign(new Error(data.error || data.message || "The companion could not complete the request."), { status: response.status });
    return data;
  }

  function feedback(message = "", isError = false) {
    const target = byId("feedback");
    target.textContent = message;
    target.dataset.error = String(isError);
    target.hidden = !message;
  }

  function syncEndButton() {
    end.disabled = !(state.connected || state.controllerConnected || state.screenConnected || busy);
  }

  function formatTime(seconds) {
    const value = Math.max(0, Math.floor(seconds || 0));
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor(value / 60) % 60;
    const rest = String(value % 60).padStart(2, "0");
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
  }

  function renderDevices() {
    const selected = state.deviceHost || settings.deviceHost || "";
    const known = new Map(devices.map(device => [device.address, device.name || device.model || device.address]));
    if (selected && !known.has(selected)) known.set(selected, state.deviceName || settings.deviceName || "Selected display");
    displaySelect.replaceChildren();
    for (const [address, name] of known) {
      displaySelect.add(new Option(name === address ? name : `${name} (${address})`, address, false, address === selected));
    }
    if (known.size === 0) displaySelect.add(new Option("No display selected", ""));
    if (!selected && known.size) displaySelect.prepend(new Option("Choose a display", "", true, true));
  }

  function update(next, unreachable = false) {
    const previousDevice = state.deviceHost;
    state = next || {};
    const connected = Boolean(state.connected);
    const pending = !connected && (busy || (state.controllerConnected && !state.lastError));
    const connection = byId("connection");
    connection.dataset.status = connected ? "live" : pending ? "pending" : "off";
    connection.lastElementChild.textContent = connected ? "Connected" : pending ? "Connecting" : unreachable ? "Companion offline" : "Ready to connect";
    if (state.deviceHost !== previousDevice) renderDevices();
    displaySelect.disabled = Boolean(connected || pending || state.screenConnected || selecting);
    discover.disabled = discovering;
    manual.disabled = displaySelect.disabled;
    byId("device-form").querySelector("button").disabled = displaySelect.disabled;
    syncEndButton();

    const playback = state.playback || {};
    const program = state.program;
    const station = byId("station");
    station.textContent = playback.error || state.lastError || state.channelName || "";
    station.dataset.error = String(Boolean(playback.error || state.lastError));
    station.hidden = !station.textContent;
    const channel = byId("channel-number");
    channel.hidden = !state.channel;
    channel.textContent = `CH ${state.channel || ""}`;
    byId("program-title").textContent = program?.title || (connected ? "Waiting for a channel" : "Waiting to cast");
    for (const button of remoteButtons) button.disabled = !connected;
    const pause = byId("pause");
    pause.dataset.action = playback.paused === false ? "PAUSE" : "PLAY";
    pause.textContent = playback.paused === false ? "Pause" : "Play";
    pause.disabled ||= !program;
    const mute = byId("mute");
    mute.textContent = playback.muted ? "Unmute" : "Mute";
    mute.setAttribute("aria-pressed", String(Boolean(playback.muted)));
    volume.disabled = !connected;
    if (volume.dataset.dragging !== "true" && Number.isFinite(playback.volume)) volume.value = playback.volume;
    const duration = playback.duration || program?.duration;
    const seekable = connected && !program?.live && Number.isFinite(duration) && duration > 0;
    byId("position-row").hidden = !seekable;
    if (seekable && position.dataset.dragging !== "true") {
      position.max = duration;
      position.value = playback.currentTime || 0;
      byId("time").textContent = formatTime(position.valueAsNumber);
    }
  }

  function setBusy(value) {
    busy = value;
    update(state);
  }

  let refreshPending;
  function refresh() {
    if (refreshPending) return refreshPending;
    refreshPending = api("/api/state").then(next => { update(next); return next; }).catch(error => {
      update({}, true);
      throw error;
    }).finally(() => { refreshPending = undefined; });
    return refreshPending;
  }

  async function requestDevices() {
    discovering = true;
    update(state);
    feedback("Looking for displays on this network…");
    try {
      const result = await api("/api/devices");
      devices = result.devices || [];
      renderDevices();
      feedback(devices.length ? "" : "No displays responded. You can enter your Nest Hub’s IP address.");
    } catch (error) { feedback(error.message, true); }
    finally { discovering = false; update(state); }
  }

  async function selectDevice(host) {
    if (!host) return;
    selecting = true;
    update(state);
    feedback();
    try {
      const name = devices.find(device => device.address === host)?.name;
      const result = await api("/api/device", { host, name });
      if (result.state) update(result.state);
      else await refresh();
      byId("manual").open = false;
    } catch (error) { feedback(error.message, true); }
    finally { selecting = false; renderDevices(); update(state); }
  }

  async function command(action, fields) {
    feedback();
    try {
      const result = await api("/api/remote", { action, ...fields });
      if (result.delivered === 0 || result.delivered === false) feedback("The display did not receive the command. Check the connection.", true);
      await refresh();
    } catch (error) { feedback(error.message, true); }
  }

  async function endSession() {
    end.disabled = true;
    feedback();
    try {
      if (window.realSignalBridge?.disconnect) await window.realSignalBridge.disconnect();
      else { await api("/api/signal/disconnect", {}); await refresh(); }
      feedback("Casting ended.");
    } catch (error) { feedback(error.message, true); }
    finally { syncEndButton(); }
  }

  discover.addEventListener("click", requestDevices);
  displaySelect.addEventListener("change", () => selectDevice(displaySelect.value));
  byId("device-form").addEventListener("submit", event => { event.preventDefault(); selectDevice(manual.value.trim()); });
  end.addEventListener("click", endSession);
  for (const button of remoteButtons) button.addEventListener("click", () => command(button.dataset.action, button.id === "mute" ? { muted: !state.playback?.muted } : {}));
  volume.addEventListener("input", () => { volume.dataset.dragging = "true"; });
  volume.addEventListener("change", () => { volume.dataset.dragging = "false"; command("VOLUME", { level: volume.valueAsNumber }); });
  position.addEventListener("input", () => { position.dataset.dragging = "true"; byId("time").textContent = formatTime(position.valueAsNumber); });
  position.addEventListener("change", () => { position.dataset.dragging = "false"; command("SEEK", { currentTime: position.valueAsNumber }); });

  async function bootstrap() {
    const initial = await api("/api/bootstrap");
    settings = initial.settings || {};
    const link = byId("open-signal");
    if (settings.signalUrl) {
      const signalUrl = new URL(settings.signalUrl, location.origin);
      if (["http:", "https:"].includes(signalUrl.protocol)) {
        signalUrl.searchParams.set("castCompanion", location.origin);
        link.href = signalUrl.href;
      }
    }
    renderDevices();
    update(initial.state);
    return initial;
  }

  window.realSignalControl = { api, feedback, update, refresh, setBusy, ready: bootstrap() };
  window.realSignalControl.ready.catch(error => { update({}, true); feedback(error.message, true); });
  if (!popup) setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, 2200);
})();
