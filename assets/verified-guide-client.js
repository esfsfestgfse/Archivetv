/* Verified guide bridge.
 *
 * The guide paints from local state immediately. This small background bridge
 * then replaces active and currently visible Source Suite rows with the
 * server's verified queue, so opening the guide never waits on a network call
 * and the listing never invents a clock-based program schedule.
 */
(function () {
  var cache = Object.create(null);
  var inflight = Object.create(null);
  var ttl = 20000;

  function channel() {
    try {
      if (typeof byNum !== "function" || typeof curNum === "undefined") return null;
      return byNum(Number(curNum));
    } catch (_) { return null; }
  }

  function eligible(ch) {
    return !!ch && (ch.source === "v2preview" || !ch.source) && ch.cat !== "LDATA" && ch.cat !== "MUS";
  }

  function keyFor(ch) {
    if (!ch) return "";
    return String(ch.source === "v2preview" ? (ch.previewKey || ch.num) : ch.num);
  }

  function refreshGuide() {
    try {
      if (typeof guideUpdatePreview === "function") guideUpdatePreview();
      if (typeof refreshGuideRows === "function") refreshGuideRows();
    } catch (_) { /* guide paint remains local-first */ }
  }

  function fetchKey(key, preview) {
    if (!key || typeof fetch !== "function" || typeof IA_API_BASE === "undefined") return;
    var now = Date.now();
    if (cache[key] && now - cache[key].at < ttl) return;
    if (inflight[key] || failedUntil[key] > now) return;
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, 5000);
    var request = inflight[key] = { controller: controller, timer: timer, preview: preview };
    fetch(IA_API_BASE + "/guide?channel=" + encodeURIComponent(key) + "&limit=8", {
      method: "GET",
      mode: "cors",
      priority: "low",
      headers: { "x-realsignal-client": "verified-guide" },
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      if (!response.ok) throw new Error("verified guide " + response.status);
      return response.json();
    }).then(function (value) {
      if (request !== inflight[key]) return;
      if (!value || value.verified !== true || preview && !(value.items && value.items.length)) throw new Error('No listings');
      value.at = Date.now();
      cache[key] = value;
      window.__rsVerifiedGuide = cache;
      if (!preview) refreshGuide();
      if (notify && visible.has(key)) notify();
    }).catch(function () {
      if (request === inflight[key]) failedUntil[key] = Date.now() + 10000;
    }).finally(function () {
      clearTimeout(timer);
      if (request === inflight[key]) {
        delete inflight[key];
        pump();
      }
    });
  }

  // Only the visible, idle stations own these requests. A listing never
  // reserves a program, creates an embed or writes to viewing history.
  var visible = new Set(), notify, failedUntil = Object.create(null);
  function previewKey(number) {
    if (typeof byNum !== 'function' || typeof curNum === 'undefined' || number === Number(curNum)) return '';
    var ch = byNum(number);
    return eligible(ch) ? keyFor(ch) : '';
  }
  function pump() {
    for (var key of visible) {
      if (Object.keys(inflight).length >= 3) break;
      if (!inflight[key] && !(failedUntil[key] > Date.now())) fetchKey(key, true);
    }
  }
  window.RealSignalGuidePreviews = {
    show: function (numbers, paint) {
      visible = new Set(numbers.map(previewKey).filter(Boolean));
      notify = paint;
      Object.keys(inflight).forEach(function (key) {
        var request = inflight[key];
        if (request.preview && !visible.has(key)) {
          delete inflight[key];
          clearTimeout(request.timer);
          if (request.controller) request.controller.abort();
        }
      });
      pump();
    },
    read: function (number) {
      var entry = cache[previewKey(number)];
      if (!entry || Date.now() - entry.at >= ttl) return null;
      var item = entry.items && entry.items[0];
      if (!item || !item.title) return null;
      function program(row) {
        return { id: row.id, title: row.title, provider: row.provider,
          year: row.year, durationSeconds: row.duration || row.runtime || row.duration_seconds };
      }
      // The second catalog entry is an alternative, never a Next reservation.
      var offer = program(item);
      var another = entry.items.find(function (other) {
        return other && other.title && (!item.id || other.id !== item.id) &&
          String(other.title).trim().toLowerCase() !== String(item.title).trim().toLowerCase();
      });
      if (another) offer.alternative = program(another);
      return offer;
    }
  };

  function fetchVerified() {
    var ch = channel();
    if (eligible(ch)) fetchKey(keyFor(ch));
  }

  function prefetchVisibleRows() {
    var wrap = document.getElementById("gwrap");
    if (!wrap || !wrap.classList.contains("show") || typeof byNum !== "function") return;
    var rows = Array.prototype.slice.call(document.querySelectorAll("button.chcell[data-channel-num]"));
    var remaining = 4;
    rows.some(function (row) {
      if (remaining <= 0) return true;
      var rect = row.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > (window.innerHeight || document.documentElement.clientHeight || 900)) return false;
      var ch;
      try { ch = byNum(Number(row.dataset.channelNum)); } catch (_) { ch = null; }
      if (!eligible(ch)) return false;
      var key = keyFor(ch);
      if (!key || inflight[key] || (cache[key] && Date.now() - cache[key].at < ttl)) return false;
      remaining -= 1;
      fetchKey(key);
      return false;
    });
  }

  window.__rsRefreshVerifiedGuide = fetchVerified;
  window.__rsVerifiedGuide = cache;
  // The current guide already manages preview requests on scroll. Only the
  // legacy / Cast grid needs a timer and only while actually open.
  var wrap = typeof document !== "undefined" && document.getElementById("gwrap");
  if (wrap && typeof MutationObserver !== "undefined") {
    var refreshTimer = null;
    function refreshVisible() {
      if (document.hidden || !wrap.classList.contains("show")) return;
      fetchVerified(); prefetchVisibleRows();
    }
    function trackVisibility() {
      if (refreshTimer !== null) clearInterval(refreshTimer);
      refreshTimer = null;
      if (document.hidden || !wrap.classList.contains("show")) return;
      refreshVisible();
      refreshTimer = setInterval(refreshVisible, 700);
    }
    new MutationObserver(trackVisibility).observe(wrap, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", trackVisibility);
    trackVisibility();
  }
})();
