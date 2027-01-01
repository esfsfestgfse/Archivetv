/* Shared by the Live TV directory and Sports Center. No background stream probes. */
(function(root, build) {
  const api = build();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RealSignalLive = api;
})(typeof window === 'undefined' ? null : window, function() {
  'use strict';
  const picks = ['ABC News Live','CBS News 24/7','FOX Weather','Bloomberg TV+','CBS Sports HQ','NFL Channel','PBR RidePass','PGA TOUR','NBC Sports NOW','FIFA+','CBS Sports Golazo Network','Red Bull TV'];
  const label = row => String(row.name || '').replace(/\s*\((?:\d{3,4}p|4K|HD|SD)\)$/i, '').trim();
  const key = row => label(row).toLowerCase();
  const priority = new Map(picks.map((name, i) => [name.toLowerCase(),i]));
  const blockedUntil = new Map();
  function sports(row) {
    const name = label(row);
    // Several general entertainment and nature stations are tagged Sports by a distributor.
    if (/^(?:Baywatch|Joel Osteen Network|DOCUMENTARY\+?|PBS Nature|Love Nature|Maverick Black Cinema|Cirque du Soleil|Highway Thru Hell|ANIMAL KINGDOM|AKC TV|Cindie TV|Dungeon TV|Ace TV|Danger TV|Choppertown|Pluto TV Adventure|El Rey Rebel|Discovery Turbo TV|POWERnation|BBC Radio|Pluto TV Competition)(?:\s|$)/i.test(name)) return false;
    return /\b(?:sports?|motorsports?|fight(?:ing|box)?|racing|golf|tennis|boxing|wrestling|cricket|rugby|nfl|nba|mlb|nhl|soccer|football|billiards?|snooker|mma|ufc|pbr|fifa|pga|espn\d*|hockey|volleyball|skating|surfing|laliga|red bull tv|motorvision|bellator|nascar|nhra|lacrosse|pickleball|baseball|basketball|fishing|hunting|rodeo|motocross|pac-12)\b/i.test(name)
      || /(?:^|[;,|/])\s*(?:live )?(?:sports?|motorsports?|sports networks?|soccer|golf|tennis|auto racing|boxing|outdoor sports|football|wrestling|rugby|cricket)\s*(?:$|[;,|/])/i.test(row.cat || '');
  }
  const iptvSource = /^IPTV-org$/i;
  function hasIPTV(row) {
    return iptvSource.test(row.src) || (row.alternates||[]).some(x=>iptvSource.test(x.src));
  }
  // The small cross-provider startup snapshot is not an English directory backup.
  // Keep each public playlist independently so a missed refresh cannot erase the rest.
  async function englishPlaylist(url, fetchRows, now=Date.now(), storage=globalThis.caches) {
    let rows;
    try { rows=await fetchRows(); } catch (_) {}
    if (rows?.length) {
      try {
        const copy=new Response(JSON.stringify({at:now,rows}),{headers:{'Content-Type':'application/json'}});
        storage?.open('rs-english-iptv-v1').then(cache=>cache.put(url,copy)).catch(()=>{});
      } catch (_) {}
      return rows;
    }
    try {
      const cache=await storage.open('rs-english-iptv-v1');
      const saved=await (await cache.match(url))?.json();
      if(Array.isArray(saved?.rows)&&now-saved.at<3*86400000)return saved.rows;
    } catch (_) {}
    return [];
  }
  function eligible(row) {
    return !/\b(?:espa[n\u00f1]ol|spanish|en espa[n\u00f1]ol|deportes|portuguese|french|fran[c\u00e7]ais|italiano|deutsch|en latino|latino|hindi|arabic|russian|mandarin|punjabi|urdu|tamil|dubbed in|telenovelas|noticias|archivos forenses|astro ciencia|azteca internacional|tyc sports|futbol en vivo|televisa|cine latino|cine mexicano|telemundo|univision|t\u00fcrk\u00e7e)\b|[\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u4e00-\u9fff]/i.test([row.name,row.cat].join(' '))
      && (row.englishTagged || !/\((?:BR|MX|TR|RU|ES|FR|DE|IT|PL|LATAM|France|Spain|Sweden|Mexico|Brazil|Poland)\)(?:\s|$)/i.test(row.name || ''));
  }
  // Explicit aliases only. Never merge regional affiliates or separate sports networks.
  function station(row) {
    const name=String(row.name||'').replace(row.src==='LG Channels'?/^\d{2,4}\s+(?=[a-z])/i:/^$/,'')
      .replace(/^PBR Ride Pass$/i,'PBR RidePass');
    return name===row.name ? row : {...row,name};
  }
  // Prefer the seed with direct HTTPS streams. Don't block discovery on a single slow playlist.
  function quickStart(feeds, fetchRows) {
    return new Promise(resolve=>{
      let pending=0, next=0, finished=false, timer;
      const complete=rows=>{clearTimeout(timer);finished=true;resolve(rows);};
      function fill(){
        while(!finished && pending<3 && next<feeds.length){
          const feed=feeds[next++];
          pending++;
          Promise.resolve().then(()=>fetchRows(feed)).catch(()=>[]).then(rows=>{
            pending--;
            if(finished)return;
            if(rows?.length){
              if(rows.some(direct))return complete(rows);
              if(!timer)timer=setTimeout(()=>complete(rows),350);
            }else if(!timer)fill();
            if(!pending&&!timer&&next===feeds.length)complete([]);
          });
        }
        if(!feeds.length)complete([]);
      }
      fill();
    });
  }
  function direct(row) {
    if (row.ref || row.ua || !/^https:\/\//i.test(row.url)) return false;
    try {return !/(^|\.)(?:jmp2\.uk|plex\.tv|bit\.ly|tinyurl\.com|t\.co)$/i.test(new URL(row.url).hostname);}
    catch (_) {return false;}
  }
  function routes(rows, proxies, stats, preferred, now=Date.now()) {
    const seen = new Set(), plan = [];
    rows.forEach(row => {
      const canDirect = direct(row);
      const bases = proxies(row);
      const history = stats(row) || {};
      const known = history.lastOk && !history.f;
      const failed = history.f && now - (history.lastFail || history.t) < 600000;
      const bias = (failed ? 40 : 0) + (preferred && preferred !== row.src ? 12 : 0);
      const add = (base, weight) => {
        const url = JSON.stringify([base,row.url,row.ua,row.ref]);
        if (seen.has(url) || (blockedUntil.get(base)||0) > now) return;
        seen.add(url);
        plan.push({row, base, score:weight+bias-(known && history.route===base ? 9 : 0)});
      };
      if (canDirect || !bases.length) add('', row.src === 'Xumo' ? 0 : 1);
      bases.forEach((base,i) => add(base, 4 + i));
    });
    return plan.sort((a,b) => a.score-b.score);
  }
  function cool(base, now=Date.now()) {if (base) blockedUntil.set(base, now+60000);}
  function available(base) {return !base || (blockedUntil.get(base)||0)<=Date.now();}
  function rank(rows) {
    // Stable within each group. A failing pick must give way to working stations.
    function order(c) {return c._strikes ? 200 : c._lastPlayed ? -1 : (priority.get(key(c)) ?? 100);}
    const ranked = rows.map(c => [order(c), c]);
    ranked.sort((a,b)=>a[0]-b[0]);
    return ranked.map(pair=>pair[1]);
  }
  function programme(coverage, row, now) {
    if (!coverage) return null;
    for (const feed of [row].concat(row.alternates||[])) {
      const slot=coverage.channels[feed.tvgId];
      const current=slot?.programmes.find(p=>p.start<=now && now<p.stop);
      if (current) return current;
    }
    return null;
  }
  function mark() {
    return '<span class="ld-signal" aria-hidden="true"><i></i><i></i><i></i></span>';
  }
  function badge(row, esc) {
    const name=label(row), words=name.split(/\s+/);
    const initials = (words[0].length<=4 ? words[0] : words[0][0]+(words[1]?.[0]||words[0][1]||'')).toUpperCase();
    const tone=(name.charCodeAt(0)+name.length)%6;
    return '<span aria-hidden="true" class="ld-badge ld-b'+tone+'">'+esc(initials)+'</span>';
  }
  function shell(){
    return '<div class="dc-screen tv3-screen" id="dcScreen">'+
      '<div class="tv3-video" id="tvPane"></div>'+
      '<div class="ld-hud"><button id="tvGuideBtn" type="button" aria-controls="tvGuide">'+mark()+' Stations</button><span id="tvNowName"></span></div>'+
      '<div id="tvGuide" class="ld-guide">'+
      '<header class="ld-bar"><div class="ld-logo">'+mark()+'Live TV</div><span class="ld-counter" id="tvTitle" role="status"></span>'+
      '<button type="button" id="tvProxyBtn" aria-label="Stream settings" aria-expanded="false" title="Stream settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" aria-hidden="true"><path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg></button>'+
      '<button type="button" id="tvGuideClose" hidden>Back to TV</button></header>'+
      '<div id="tvProxyBar"></div>'+
      '<div class="ld-filters"><label class="ld-search"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input type="search" id="tvSearch" placeholder="Find a station or program" aria-label="Search live TV"></label>'+
      '<select id="tvGenSel" aria-label="Genre"></select><select id="tvSrcSel" aria-label="Provider"></select></div>'+
      '<nav class="ld-tabs" aria-label="Station lists">'+['All','Favorites','Recent','English IPTV'].map((name,i)=>'<button type="button" data-ld-tab="'+i+'" aria-pressed="'+(!i)+'">'+name+'</button>').join('')+'</nav>'+
      '<div id="dcList" class="ld-list" aria-label="Stations"><div class="ld-empty" role="status">Finding stations&hellip;</div></div></div></div>';
  }
  const favKey='liveFavorites1', recKey='liveRecent1';
  function remember(row, store) {
    const id=key(row);
    const history=store.get(recKey,[]);
    store.set(recKey,[id].concat(Array.isArray(history)?history.filter(x=>x!==id):[]).slice(0,30));
  }
  function mount({root, store, esc, choose, reload, fetchRows, current, epg, fetchGuide, health, source, apply, genres, radio, blocked, isLoading}) {
    const find = id => root.querySelector('#'+id);
    const guide=find('tvGuide'), list=find('dcList'), close=find('tvGuideClose'), search=find('tvSearch'), title=find('tvTitle');
    const browse=find('tvGuideBtn'), favs=new Set(store.get(favKey,[]));
    let tab=0, rows=[], shown=0, selected='', catalog, delay, sequence=0, guideTimer;
    const step=48;
    function open(value) {
      if (!current()) return;
      guide.hidden=!value; browse.setAttribute('aria-expanded',String(value));
      if (value) {
        render(true);
        (list.querySelector('.ld-current .ld-tune') || close).focus({preventScroll:true});
      } else {browse.focus({preventScroll:true});browse.blur();}
    }
    window.__tvGuideOpen=open;
    browse.onclick=()=>open(true);
    close.onclick=()=>open(false);
    function refreshGuide() {
      if (!current()) return;
      const request=sequence;
      fetchGuide().then(()=>{
        if(!current()||request!==sequence)return;
        if(!guide.hidden)render(true);
        clearTimeout(guideTimer);
        guideTimer=setTimeout(refreshGuide,20*60*1000);
      });
    }
    function render(keep=false) {
      if (!current() || !catalog) return;
      const y=keep?list.scrollTop:0;
      const active=document.activeElement?.closest('.ld-row');
      const focusId=active?.dataset.key, focusStar=document.activeElement?.classList.contains('ld-star');
      const q=search.value.trim().toLowerCase(), recent=store.get(recKey,[]);
      const filters=source();
      const src=tab===3?iptvSource:filters.src, re=filters.re;
      const pool=src?catalog.filter(c=>tab!==3||hasIPTV(c)).map(c=>apply(c,src)).filter(Boolean):catalog;
      rows=rank(pool.filter(c=>{
        if (blocked(c)) return false;
        if (tab===1 && !favs.has(key(c)) || tab===2 && !recent.includes(key(c))) return false;
        if (re && !(re.source==='sport'? sports(c) : re.test([c.cat,c.name].join(' ')))) return false;
        if (q && ![c.name,c.src,c.cat].join(' ').toLowerCase().includes(q) && !epg(c)?.title.toLowerCase().includes(q)) return false;
        return true;
      }));
      if(tab===2) rows.sort((a,b)=>recent.indexOf(key(a))-recent.indexOf(key(b)));
      window.__tvChans=rows;
      title.textContent=rows.length.toLocaleString('en-US')+(rows.length===1?' station':' stations');
      list.replaceChildren();
      if (!rows.length) {
        if(tab===3&&!pool.length&&isLoading()){
          list.innerHTML='<div class="ld-empty" role="status">Loading English IPTV&hellip;</div>';return;
        }
        const reason = !catalog.length?'No stations responded.':q||re||src?'No stations match these filters.':tab===1?'Select a star to save a station.':'Stations appear here after playback starts.';
        list.innerHTML='<div class="ld-empty">'+reason+' <button type="button" data-reset>'+(!catalog.length?'Try again':'Show all stations')+'</button></div>';
      }
      const count=keep?Math.max(step,shown):step;
      shown=0; append(count); list.scrollTop=y;
      if(focusId) Array.from(list.children).find(el=>el.dataset.key===focusId)?.querySelector(focusStar?'.ld-star':'.ld-tune')?.focus({preventScroll:true});
    }
    function append(amount) {
      list.querySelector('[data-more]')?.remove();
      const until=Math.min(rows.length,shown+amount);
      let html='';
      for(;shown<until;shown++){
        const row=rows[shown], id=key(row), saved=favs.has(id), now=epg(row);
        const sub=now?.title || (radio(row)?'Audio':String(row.cat||'Live TV').replace(/[;|]/g,' / '));
        html+='<div class="ld-row'+(id===selected?' ld-current':'')+'" data-key="'+esc(id)+'">'+
          '<button class="ld-tune" data-ci="'+shown+'">'+badge(row,esc)+'<span class="ld-copy"><strong>'+esc(label(row))+'</strong>'+
          '<small>'+esc(sub)+' <span>&middot; '+esc(now?'On now':row.src||'IPTV')+'</span></small></span></button>'+
          '<button class="ld-star" aria-pressed="'+saved+'" aria-label="Favorite '+esc(label(row))+'">'+(saved?'&#9733;':'&#9734;')+'</button></div>';
      }
      if(shown<rows.length)html+='<button type="button" data-more>More stations</button>';
      list.insertAdjacentHTML('beforeend',html);
    }
    list.addEventListener('scroll',()=>{if(shown<rows.length&&list.scrollTop+list.clientHeight>=list.scrollHeight-200)append(step);},{passive:true});
    list.onclick=e=>{
      const b=e.target.closest('button'); if(!b)return;
      if(b.hasAttribute('data-more')){const next=shown;append(step);list.querySelector('[data-ci="'+next+'"]')?.focus();return;}
      if(b.hasAttribute('data-reset')){tab=0; search.value=''; genres();syncTabs(); if(!catalog.length)load();else render();return;}
      const card=b.closest('.ld-row'), id=card.dataset.key;
      if(b.classList.contains('ld-star')){
        if(favs.has(id))favs.delete(id);else favs.add(id);
        store.set(favKey,[...favs]);render(true);return;
      }
      const i=Number(b.dataset.ci), c=rows[i];if(!c)return;
      selected=id;
      list.querySelector('.ld-current')?.classList.remove('ld-current'); card.classList.add('ld-current');
      find('tvNowName').textContent=label(c);close.hidden=false;open(false);
      choose(c,rows,i);
    };
    function syncTabs(){guide.querySelectorAll('[data-ld-tab]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.ldTab)===tab)));}
    guide.querySelectorAll('[data-ld-tab]').forEach(b=>b.onclick=()=>{
      const target=Number(b.dataset.ldTab);
      if(target===0||target===3||tab===3){genres(target===3);search.value='';}
      tab=target;syncTabs();render();
    });
    search.addEventListener('input',()=>{clearTimeout(delay);delay=setTimeout(()=>render(),95);});
    guide.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape' && selected && !search.value) open(false);
      if(e.key==='Enter' && e.target===search){clearTimeout(delay);render();list.querySelector('[data-ci]')?.click();}
    });
    function update(all) {
      if(!current() || !Array.isArray(all))return;
      const keep=!!catalog;
      catalog=health(all.filter(eligible));render(keep);
    }
    async function load() {
      const id=++sequence;
      title.textContent='Tuning in';
      const all=await fetchRows().catch(()=>[]);
      if(id!==sequence || !current())return;
      if(all.length)reload(all);else update([]);
      refreshGuide();
    }
    window.__paintEPG=()=>render(true);
    window.__tvReload=(providerChanged=false)=>{
      if(providerChanged){
        tab=source().english?3:0;
        syncTabs();
      }
      render();
    };
    update.dispose=()=>{
      ++sequence;
      clearTimeout(delay);clearTimeout(guideTimer);
      if(window.__tvGuideOpen!==open)return;
      window.__tvGuideOpen=window.__paintEPG=window.__tvReload=window.__tvRefreshSources=null;
      window.__tvChans=[];
    };
    load();
    return update;
  }
  function failure(pane, name, reason, retry, browse) {
    pane.innerHTML='<div class="ld-error" role="status"><b></b><span></span><div><button type="button">Retry</button><button type="button">Browse stations</button></div></div>';
    pane.querySelector('b').textContent=name;
    pane.querySelector('span').textContent=reason;
    const buttons=pane.querySelectorAll('button');
    buttons[0].onclick=retry;buttons[1].onclick=browse;
  }
  return {shell,mark,mount,rank,programme,remember,eligible,englishPlaylist,hasIPTV,iptvSource,sports,station,quickStart,direct,routes,cool,available,failure};
});
