/* Shared settings and picture panels. Mount before the players bind their controls.
   Only static markup lives here. Program, device and profile data use textContent. */
(function mountSettings() {
  const dialog = document.getElementById('settingsOv');
  const tabs = [
    ['Playback', 'M5 4l15 8-15 8z'],
    ['Appearance', 'M3 5h18v13H3z M8 21h8 M12 18v3 M6 8h4'],
    ['Channels', 'M3 5h3v3H3z M10 6.5h11 M3 11h3v3H3z M10 12.5h11 M3 17h3v3H3z M10 18.5h11'],
    ['Devices', 'M3 16a5 5 0 0 1 5 5 M3 11a10 10 0 0 1 10 10 M3 7V4h18v15h-4 M3 20v1h1']
  ];
  dialog.innerHTML = `
    <header class="rs-panel-head">Settings<button type="button" data-close="settingsOv" aria-label="Close settings">×</button></header>
    <div class="rs-preferences">
      <div role="tablist" aria-label="Settings sections">
        ${tabs.map(([name,icon]) => `<button type="button" role="tab" id="pref${name}" aria-controls="panel${name}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg>${name}</button>`).join('')}
      </div>
      <div class="settings-body">
        <section id="panelPlayback" role="tabpanel" aria-labelledby="prefPlayback">
          <div class="settings-row">
            <div><b id="setAdsLabel">Commercials</b><small>Play RealSignal ad breaks.</small></div>
            <button id="setAds" role="switch" aria-labelledby="setAdsLabel" aria-checked="true">On</button>
          </div>
          <div class="settings-row">
            <div><b id="setBumpersLabel">Station bumpers</b><small>Play short station IDs between shows.</small></div>
            <button id="setBumpers" role="switch" aria-labelledby="setBumpersLabel" aria-checked="true">On</button>
          </div>
          <div class="settings-row">
            <div><b id="setSleepLabel">Sleep timer</b><small>Stop playback after a set time.</small></div>
            <button id="setSleep" aria-labelledby="setSleepLabel setSleep">Off</button>
          </div>
        </section>
        <section id="panelAppearance" role="tabpanel" aria-labelledby="prefAppearance" hidden>
          <div class="settings-row">
            <div><b>Night dim</b><small>Auto dims the screen from 10 PM to 6 AM.</small></div>
            <button id="setNight">Auto</button>
          </div>
          <div class="settings-row">
            <div><b id="setClockLabel">Clock format</b><small>Use a 12-hour or 24-hour clock.</small></div>
            <button id="setClock" aria-labelledby="setClockLabel setClock">12H</button>
          </div>
          <div class="settings-row">
            <div><b>Picture controls</b><small>Brightness, color and CRT effects.</small></div>
            <button id="setPicLink" aria-label="Open picture controls">Adjust</button>
          </div>
        </section>
        <section id="panelChannels" role="tabpanel" aria-labelledby="prefChannels" hidden>
          <div class="settings-row">
            <div><b id="setDeadLabel">Failed streams</b><small>Show or hide offline Live TV stations.</small></div>
            <button id="setTVDead" aria-labelledby="setDeadLabel setTVDead">Hidden</button>
          </div>
          <div class="settings-row">
            <div><b>Blocked programs</b><small>Review shows you’ve hidden.</small></div>
            <button id="setBanMgr" aria-label="Manage blocked programs">Manage</button>
          </div>
          <details><summary>Weather location</summary>
            <div class="settings-row"><b id="locModeLabel">Location mode</b><button id="setLocMode" aria-labelledby="locModeLabel setLocMode">Home ZIP</button></div>
            <div class="settings-row"><input id="homeZipInput" type="text" aria-label="Home ZIP" placeholder="5-digit ZIP" inputmode="numeric" maxlength="5" autocomplete="postal-code"><button id="btnZipSave">Set ZIP</button></div>
          </details>
        </section>
        <section id="panelDevices" role="tabpanel" aria-labelledby="prefDevices" hidden>
          <div class="settings-row">
            <div><b>Cast connection</b><small id="castReceiverStatus" aria-live="polite">Receiver not connected</small></div>
            <button id="nestCastSettings" aria-label="Open Cast settings">Open</button>
          </div>
          <div class="settings-row">
            <div><b>Diagnostics</b><small>Playback health and connections.</small></div>
            <button id="setDiagLink" aria-label="Open diagnostics">Check</button>
          </div>
          <details><summary>Advanced Cast settings</summary>
            <label for="castReceiverIdInput">Receiver app ID</label>
            <div class="settings-row"><input id="castReceiverIdInput" type="text" autocomplete="off"><button id="btnCastReceiverSave">Save ID</button></div>
            <label for="castBridgeUrlInput">Local Cast Bridge URL</label>
            <div class="settings-row"><input id="castBridgeUrlInput" type="url" autocomplete="off"><button id="btnCastBridgeSave">Save URL</button></div>
          </details>
          <details><summary>Backup &amp; reset</summary>
            <div class="settings-row"><button id="setExport">Export settings</button><button id="setImport">Import settings</button><input id="setImportFile" type="file" accept="application/json" hidden></div>
            <div class="settings-row"><button id="setReset">Reset app data</button></div>
          </details>
        </section>
      </div>
    </div>`;
  const buttons = Array.from(dialog.querySelectorAll('[role=tab]'));
  function select(tab) {
    for (const button of buttons) {
      const active = tab === button;
      button.setAttribute('aria-selected', active);
      button.tabIndex = active ? 0 : -1;
      document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
    }
    dialog.querySelector('.settings-body').scrollTop = 0;
  }
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(button));
    button.addEventListener('keydown', event => {
      const n = buttons.length;
      const to = {ArrowLeft:index-1, ArrowRight:index+1, ArrowUp:index-1, ArrowDown:index+1, Home:0, End:n-1}[event.key];
      if (to === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      const target = buttons[(to+n)%n];
      select(target);
      target.focus({preventScroll:true});
    });
  });
  // Scroll long sections into reach without obscuring the section tabs.
  dialog.querySelectorAll('details').forEach(group => group.addEventListener('toggle', () => {
    if (group.open) group.scrollIntoView({block:'nearest'});
  }));
  select(buttons[0]);
})();

function renderSettings() {
  const setSwitch = (id, on) => {
    const control = $(id);
    control.textContent = on ? 'On' : 'Off';
    control.setAttribute('aria-checked', on);
  };
  setSwitch('setAds', adsOn);
  setSwitch('setBumpers', bumperOn);
  $('setSleep').textContent = sleepMin ? sleepMin + ' min' : 'Off';
  $('setTVDead').textContent = tvHideDead() ? 'Hidden' : 'Shown';
  $('setClock').textContent = clk24 ? '24H' : '12H';
  const night = $('setNight');
  night.textContent = nightMode[0].toUpperCase() + nightMode.slice(1);
  night.setAttribute('aria-label', 'Night dim: ' + night.textContent);

  const castId = $('castReceiverIdInput');
  const bridge = $('castBridgeUrlInput');
  if (document.activeElement !== castId) castId.value = window.__rsCastReceiverId?.() || '';
  if (document.activeElement !== bridge) bridge.value = store.get('castBridgeUrl','') || '';
  $('castReceiverStatus').textContent = window.__rsCastStatus?.() ||
    (castId.value ? 'Receiver ready' : 'Receiver ID required for full-screen casting');
  $('setLocMode').textContent = locMode === 'zip' ? 'Home ' + (homeLoc.zip || 'ZIP') : 'GPS';
  if (!$('homeZipInput').value) $('homeZipInput').value = homeLoc.zip || '';
}
var settingsOpener=null,settingsInertDock=null;
function closeSettings(){
  var dialog=$("settingsOv");
  if(!dialog?.classList.contains("show"))return false;
  dialog.classList.remove("show");
  dialog.querySelectorAll?.("details[open]").forEach(group=>{group.open=false;});
  if(settingsInertDock)settingsInertDock.inert=false;
  settingsInertDock=null;
  if(settingsOpener?.isConnected)settingsOpener.focus({preventScroll:true});
  settingsOpener=null;
  return true;
}
function showSettings(focus){
  var dialog=$("settingsOv");
  renderSettings();
  dialog.classList.add("show");
  (focus||dialog.querySelector("button")).focus({preventScroll:true});
}
function toggleSettings(){
  if(picPop?.classList.contains("show")||closeSettings())return;
  settingsOpener=document.activeElement;
  var dock=$("rsV6Dock");
  if(dock&&!dock.inert){
    dock.inert=true;
    settingsInertDock=dock;
  }
  showSettings();
}
function closeSettingsPicture(){
  picPop.classList.remove("show");
  showSettings($("setPicLink"));
}
function settingsKey(event){
  var pictureOpen=picPop?.classList.contains("show");
  var dialog=pictureOpen?picPop:$("settingsOv");
  if(!dialog?.classList.contains("show"))return;
  // Native Cast dialogs own their keyboard and Escape until dismissed.
  if(event.target?.closest?.("dialog[open]"))return;
  if(event.key==="Escape"){
    event.preventDefault();
    event.stopPropagation();
    if(pictureOpen)closeSettingsPicture();else closeSettings();
  }else if(event.key==="Tab"){
    var controls=Array.from(dialog.querySelectorAll("button:not(:disabled),input:not(:disabled),summary")).filter(function(el){
      if(el.tabIndex<0)return false;
      var collapsed=el.closest("details:not([open])");
      return (!collapsed||el===collapsed.firstElementChild)&&el.getClientRects().length;
    });
    var first=controls[0],last=controls[controls.length-1],active=document.activeElement;
    if(!controls.includes(active)||(event.shiftKey?active===first:active===last)){
      event.preventDefault();
      (event.shiftKey?last:first)?.focus();
    }
  }else if(!dialog.contains(event.target)){
    event.preventDefault();
    event.stopPropagation();
  }
}
function bindViewerSettings(){
  document.addEventListener("keydown",settingsKey,true);
  wire("setSleep",function(){cycleSleep();renderSettings();});

  wire("setNight",function(){ cycleNight(); renderSettings(); });

  (function(){
    var s=document.getElementById("picCRT"); if(!s) return;
    try{ s.value=String(window.__crtLevel||0); }catch(_){}
    s.addEventListener("input",function(){
      var v=Math.max(0,Math.min(3,parseInt(s.value,10)||0));
      window.__crtLevel=v;
      try{ store.set("crtLevel",v); }catch(_){}
      if(typeof applyCRT==="function") applyCRT();
      var names=["OFF","SUBTLE","MEDIUM","FULL"];
      try{ quickBanner("CRT: "+names[v]); }catch(_){}
    });
  })();
  wire("setBumpers",function(){ bumperOn=!bumperOn; store.set("bumpers",bumperOn); renderSettings(); quickBanner("STATION BUMPERS "+(bumperOn?"ON":"OFF")); });
  wire("setAds",function(){adsOn=!adsOn;store.set("ads",adsOn);renderSettings();});
  wire("setClock",function(){ toggleClockFmt(); renderSettings(); });
  wire("setImport",function(){$("setImportFile").click();});
  wire("setTVDead",function(){store.set("tvHideDead",!tvHideDead());renderSettings();if(byNum(curNum)?.source==="livetv")window.__tvReload?.();});

  wire("btnCastReceiverSave", function() {
    const id = $('castReceiverIdInput').value.trim();
    if (!id) return quickBanner('ENTER A CAST RECEIVER ID');
    store.set('castReceiverId', id);
    window.__rsCastInit?.(true);
    renderSettings();
    quickBanner('CHROMECAST RECEIVER SAVED');
  });
  wire("btnCastBridgeSave", function() {
    const raw = $('castBridgeUrlInput').value.trim().replace(/\/$/, '');
    if (raw && !/^https?:\/\//i.test(raw)) return quickBanner('BRIDGE URL MUST START HTTP:// OR HTTPS://');
    store.set('castBridgeUrl', raw);
    renderSettings();
    quickBanner(raw ? 'CAST BRIDGE SAVED' : 'CAST BRIDGE DISABLED');
  });

  wire("setPicLink",function(){
    $("settingsOv").classList.remove("show");
    picPop.classList.add("show");
    $("picClose").focus({preventScroll:true});
  });
  wire("picClose",closeSettingsPicture);
  wire("setDiagLink",function(){ toggleSettings(); toggleDiag(); });
}
