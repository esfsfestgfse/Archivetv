/* Local viewer preferences. The playback owner decides when a station is usable. */
(function (root) {
  'use strict';
  function create(query) {
    const local = query.get('castReceiver') !== '1' && query.get('v6') !== '0';
    const automatic = local && query.get('autostart') !== '0' && query.get('silentCheck') !== '1';
    const key = 'lastPlayingChannel';
    let started = false;
    function choose(store, resolve, resolveName, requested) {
      // Older installations have a saved choice but no verified-start key yet.
      const previous = store.get(key, null);
      let saved = resolve(previous);
      if (!saved && previous == null) {
        saved = resolve(resolveName(store.get('lastName', ''))) || resolve(store.get('last', 2));
      }
      return resolve(requested) || saved || 2;
    }
    function start(isOn, connected, wake) {
      if (started || !automatic) return;
      started = true;
      if (!isOn && !connected) wake();
    }
    function confirm(store, channel, current, connected) {
      if (!local || connected || !channel || current !== channel || store.get(key, null) === channel) return;
      store.set(key, channel);
      store.set('last', channel);
      if (typeof canonicalChannelLabel === 'function') store.set('lastName', canonicalChannelLabel(byNum(channel)));
    }
    function remember(number) {
      if (!local || typeof powered === 'undefined' || !powered || typeof curNum === 'undefined') return;
      confirm(store, Number(number), curNum, root.__rsCastIsConnected?.() === true);
    }
    // Native decode can finish before playback advances. Cancel observers when
    // the viewer leaves, even if this source never produces a frame.
    let stop;
    function observe(media, number, valid) {
      stop?.();
      if (!local || !media?.addEventListener) return;
      const initial = media.currentTime;
      const progress = () => {
        if (!valid() || media.error) return cancel();
        if (media.paused || media.readyState < 2 || !(media.currentTime > initial)) return;
        if (media.tagName === 'VIDEO' && !media.videoWidth) return;
        cancel();
        remember(number);
      };
      function cancel() {
        media.removeEventListener('timeupdate', progress);
        media.removeEventListener('emptied', cancel);
        if (stop === cancel) stop = null;
      }
      stop = cancel;
      media.addEventListener('timeupdate', progress);
      media.addEventListener('emptied', cancel);
    }
    function movie(ch) {
      return !!ch && (ch.cat === 'MOV' || ch.ns === 'movie' && ['SOURCE', 'BRIT', 'HOL'].includes(ch.cat));
    }
    return { automatic, choose, start, confirm, remember, observe, movie };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = create;
  else root.RealSignalViewer = create(new URLSearchParams(root.location.search));
})(globalThis);
