const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const sourcePolicy = require("../assets/source-program-policy.js");
const { DatabaseSync } = require("node:sqlite");

(async () => {
  const { default: worker } = await import("../realsignal_api_v2_worker.js");
  const { qualifySourceItem, sourceProfile } = await import("../realsignal_source_catalog.js");
  const { reviewedWarFilms } = await import("../war_film_catalog.js");
  const sql = new DatabaseSync(":memory:");
  try {
    for (const file of ["0001_realsignal_catalog.sql", "0002_realsignal_v3_observability.sql", "0003_realsignal_v4_adaptive_catalog.sql"]) {
      sql.exec(fs.readFileSync(path.resolve(__dirname, "../migrations", file), "utf8"));
    }
    const db = {
      prepare(query) {
        return { bind(...args) {
          return { query, args, async all() { return { results: sql.prepare(query).all(...args) }; } };
        } };
      },
      async batch(statements) {
        return statements.map(statement => sql.prepare(statement.query).all(...statement.args));
      }
    };
    const background = [];
    const ctx = { waitUntil(promise) { background.push(promise); } };
    const env = { realsignal_catalog: db };
    const endpoint = "https://example.test/api/v3/source/";
    const listings = [
      ["ok-war-movies", "OK.ru", 622],
      ["youtube-war-movies", "YouTube", 623],
      ["ia-war-movies", "Internet Archive", 624]
    ];
    const unavailableEdition = { id: "ok:war:4557434915362", title: "Devotion (2022)", language: "en", provider: "OK.ru",
      url: "https://ok.ru/videoembed/4557434915362", embedAllowed: true, duration: 7395, aspectRatio: 2, genreVerified: true, recoveryVerified: true };
    assert.equal(sourcePolicy.allow("ok-war-movies", unavailableEdition), false, "a stored clean title must not resurrect the confirmed Turkish dub");
    assert.equal(qualifySourceItem(sourceProfile({profileKey:"ok-war-movies"}), unavailableEdition), null);
    for (const editionId of ["4557434915362", "6305084476145", "6100553960177"]) {
      const edition = { ...unavailableEdition, id: "ok:war:"+editionId, url: "https://ok.ru/videoembed/"+editionId };
      assert.equal(sourcePolicy.allow("ok-war-movies", edition), false, "localized editions must stay out of saved queues");
      assert.ok(!reviewedWarFilms("ok-war-movies").some(item => item.id === edition.id));
    }
    const archiveProfile = sourceProfile({profileKey:"ia-war-movies"});
    const archiveRepairs = [
      ["ia-war:what-price-glory-1926", ["https://archive.org/download/what-price-glory-1926/What%20Price%20Glory%20(1926).mp4"]],
      ["ia-war:the-last-hunter", [
        "https://archive.org/download/the-last-hunter/The%20Last%20Hunter.mp4",
      ]],
    ].map(([id, routes]) => {
      const film = reviewedWarFilms("ia-war-movies").find(item => item.id === id);
      assert.ok(film, "retain the film identity across Archive routes");
      const stale = routes.map(url => ({...film,url}));
      for (const old of stale) {
        assert.equal(sourcePolicy.allow("ia-war-movies", old), false, id + " saved playback must drop the slow file");
        assert.equal(qualifySourceItem(archiveProfile, old), null, id + " server must drop the old route");
        assert.notEqual(film.url, old.url);
      }
      assert.equal(sourcePolicy.allow("ia-war-movies", film), true, "a new copy retains the program's identity");
      sql.prepare("INSERT INTO programs (id,provider,source_identifier,title,duration_seconds,aspect_ratio,media_url,first_seen_at,last_seen_at) VALUES (?,?,?,?,?,?,?,1,1)")
        .run(id, film.provider, "legacy-archive-source-id", "Stale catalog title", film.duration, film.aspectRatio, routes[0]);
      sql.prepare("INSERT INTO channel_programs (channel_key,program_id,last_seen_at) VALUES (?,?,1)")
        .run("ia-war-movies", id);
      return {film,stale};
    });
    const collection = reviewedWarFilms('ia-war-movies').filter(f => f.sourceUrl === 'https://archive.org/details/AlansCC1');
    assert.equal(collection.length, 7);
    for (const film of collection) {
      const alternate = sourcePolicy.archiveWarMirror(film);
      assert.equal(new URL(alternate.url).hostname, 'ia800106.us.archive.org');
      assert.notEqual(new URL(film.url).hostname, new URL(alternate.url).hostname);
      assert.equal(new URL(alternate.url).pathname, new URL(film.url).pathname);
      assert.equal(alternate.identifier, 'AlansCC1::' + decodeURIComponent(film.url.split('/').pop()));
      assert.equal(sourcePolicy.archiveWarMirror({...film,sourceUrl:film.sourceUrl+'-other'}),null);
    }
    const lastHunter = archiveRepairs[1].film;
    assert.equal(lastHunter.duration,5788,"retain the original marked Archive cut");
    const mirror = sourcePolicy.archiveWarMirror(lastHunter);
    assert.deepEqual(mirror,{
      identifier:"the-last-hunter::The Last Hunter.mp4",
      url:"https://ia803202.us.archive.org/8/items/the-last-hunter/The%20Last%20Hunter.mp4",
    },"same exact Archive file on a second host");
    for(const item of [
      {...lastHunter,id:"ia-war:another-movie"},
      {...lastHunter,url:lastHunter.url.replace("The%20Last%20Hunter.mp4","John%20Steiner.mp4")},
      {...lastHunter,url:"https://archive.org/download/the-last-hunter/The%20Last%20Hunter.mp4"},
      {...lastHunter,provider:"another provider"},
    ]) assert.equal(sourcePolicy.archiveWarMirror(item),null,"only the exact reviewed film enables the mirror");

    assert.match(lastHunter.url,/^https:\/\/ia903202\.us\.archive\.org\/8\/items\/the-last-hunter\/The%20Last%20Hunter\.mp4$/);
    const firstFilms = [];
    for (const [profileKey, provider, channel] of listings) {
      for (const surface of ["desktop", "mobile"]) {
        const body = fs.readFileSync(path.resolve(__dirname, "../the_dial_" + surface + ".html"), "utf8");
        assert.match(body, new RegExp('num:' + channel + '[^\\n]+previewKey:"' + profileKey + '"'));
        const saved = new Map();
        const browser = {
          window: { RealSignalSourcePrograms: sourcePolicy },
          V2_SOURCE_READY_BUFFER: 5,
          store: { get: key => saved.get(key), set: (key, value) => saved.set(key, value) },
        };
        vm.createContext(browser);
        for (const name of ["v2Shuffle", "v2Recent", "v2Rejected", "v2Shelf", "v2CatalogOrder"]) {
          vm.runInContext(body.match(new RegExp("^function " + name + "\\(.*$", "m"))[0], browser);
        }
        vm.runInContext(body.match(/^function v2WarFilmOrder\([\s\S]*?^}/m)[0], browser);
        if (profileKey === "ia-war-movies") {
          vm.runInContext(body.match(/^function v2RightsOkay\(.*$/m)[0], browser);
          browser.v2Text = value => String(value || "");
          assert.ok(browser.v2RightsOkay(lastHunter.rights, lastHunter.provider, lastHunter),
            "the published replacement must also pass the browser's rights gate");
          for (const name of ["v2SourceProgramAllowed", "v2PruneSourcePrograms"]) {
            vm.runInContext(body.match(new RegExp("^function " + name + ".*$", "m"))[0], browser);
          }
          const reset=body.match(/^function resetArchiveWarRouteRejection\([\s\S]*?^}/m);
          assert.ok(reset,"old route failures need a one-time migration");
          vm.runInContext(reset[0],browser);
          const watchedKey="v2recent:Archive War Movies",failureKey="v2rejected:Archive War Movies";
          const watchHistory=["unchanged-watch-history"],otherFailure={id:"other-failure",at:Date.now()};
          saved.set(watchedKey,watchHistory);
          saved.set(failureKey,[{id:lastHunter.id,at:Date.now()},otherFailure]);
          browser.resetArchiveWarRouteRejection({profileKey,name:"Archive War Movies"});
          assert.equal(saved.get(watchedKey),watchHistory);
          assert.deepEqual(Array.from(saved.get(failureKey)),[otherFailure],"a retired URL cannot suppress the same film");
          saved.set(failureKey,[{id:lastHunter.id,at:Date.now()}]);
          browser.resetArchiveWarRouteRejection({profileKey,name:"Archive War Movies"});
          assert.equal(saved.get(failureKey).length,1,"new route failures still have a cooldown");
          const sharedPlayer = fs.readFileSync(path.resolve(__dirname, "../assets/ia-playback-shelf.js"), "utf8");
          assert.ok(body.includes('src="assets/ia-playback-shelf.js') && body.includes('profile.profileKey==="ia-war-movies"?playArchiveWarFilm:playFile') && body.includes('warmArchiveWarNext('));
          assert.ok(!body.includes('function warmArchiveWarNext(') && !body.includes('function playArchiveWarFilm('));
          const warm = sharedPlayer.match(/^function warmArchiveWarNext\([\s\S]*?^}/m);
          assert.ok(warm, "prepare only the next reviewed Archive war film");
          const pending = [], staged = [], released = [], ch = {num:624};
          const active = {id:"ia-war:MissionXfeatureFilm"};
          Object.assign(browser, {
            token:1,powered:true,curNum:624,document:{hidden:false,body:{classList:{contains:()=>false}}},
            v2NextFreshIndex:()=>1,
            iaQueueKey:()=> "624",
            iaMediaWarmKey:(_ch,item)=> "624:"+item.id,
            iaMediaWarmByChannel:{"624":"624:stale"},iaWarmWanted:{},
            releaseIAMediaWarmer:id=>released.push(id),
            stageIAMediaWarmer:(_ch,item,media)=>staged.push({id:item.id,url:media.url}),
            setTimeout:(fn,delay)=>{assert.equal(delay,0,"give Next the full interval after playback begins");pending.push(fn);},
          });
          vm.runInContext(warm[0], browser);
          const shelf = {items:[active,lastHunter],pendingId:active.id};
          browser.warmArchiveWarNext(ch,{profileKey},shelf,active.id,1);
          assert.deepEqual(staged,[],"foreground playback starts before background preparation");
          pending.shift()();
          assert.deepEqual(staged,[{id:lastHunter.id,url:mirror.url}],"give the alternate route a head start under the same program ID");
          assert.deepEqual(released,["624:stale"]);
          browser.warmArchiveWarNext(ch,{profileKey},shelf,active.id,1);
          browser.token=2;
          pending.shift()();
          assert.deepEqual(staged,[{id:lastHunter.id,url:mirror.url}],"obsolete tunes do not stage a second asset");
          const warmKey="624:"+lastHunter.id;
          const video={error:{code:4}},releases=[];
          browser.iaMediaWarmers={[warmKey]:{el:video}};
          browser.releaseIAMediaWarmer=(key,retain)=>{releases.push([key,retain]);return video;};
          vm.runInContext(body.match(/^function takeIAMediaWarmer\([\s\S]*?^}/m)[0],browser);
          assert.equal(browser.takeIAMediaWarmer(ch,lastHunter),null,"Next must retry a failed preload from a fresh video");
          assert.deepEqual(releases,[[warmKey,false]]);
          video.error=null;
          assert.equal(browser.takeIAMediaWarmer(ch,lastHunter),video,"reuse a usable preload");
          assert.deepEqual(releases.at(-1),[warmKey,true]);
          const race = sharedPlayer.match(/^async function playArchiveWarFilm\([\s\S]*?^}/m);
          assert.ok(race,"reuse one shared native handoff for the same-film mirror");
          vm.runInContext(race[0],browser);
          const handoffs=[], abandoned=[];
          const prepared={src:mirror.url,removeAttribute:key=>abandoned.push(key),load:()=>abandoned.push("load")};
          browser.token=3;
          browser.playFile=async (item,_ch,_slot,_token,_fallback,handoff)=>{
            handoffs.push({item,handoff});
            if(handoffs.length!==1)return true;
            handoff.prepared=prepared;
            return false;
          };
          assert.equal(await browser.playArchiveWarFilm(lastHunter,ch,null,3),true);
          assert.equal(handoffs[0].item.url,lastHunter.url);
          assert.equal(handoffs[0].handoff.sameFileMirror.url,mirror.url);
          assert.equal(handoffs[1].item.url,mirror.url);
          assert.equal(handoffs[1].item.id,lastHunter.id);
          assert.equal(handoffs[1].handoff,handoffs[0].handoff,"both routes share the startup deadline");

          browser.playFile=async (_item,_ch,_slot,_token,_fallback,handoff)=>{
            handoff.prepared=prepared;
            browser.token=4;
            return false;
          };
          assert.equal(await browser.playArchiveWarFilm(lastHunter,ch,null,3),false);
          assert.deepEqual(abandoned,["src","load"],"release a winning mirror if a newer tune owns the screen");


          for (const {film,stale} of archiveRepairs) {
            const state = { items: [...stale, film], cursor: 0 };
            browser.v2PruneSourcePrograms({profileKey}, state);
            assert.equal(state.items.length, 1);
            assert.equal(state.items[0].url, film.url, "an already loaded shelf must drop the slow file");
          }
        }
        const movies = reviewedWarFilms(profileKey);
        const watched = movies.find(item => item.year >= 2000);
        saved.set("v2recent:" + profileKey, [watched.id]);
        const ordered = browser.v2CatalogOrder(profileKey, movies, profileKey);
        assert.ok(ordered.slice(0, 5).some(item => item.year < 1980), "viewer shelf keeps the classics");
        if (profileKey !== "ia-war-movies") {
          assert.ok(ordered.slice(0, 5).filter(item => item.year >= 2000).length >= 2, "client shuffle keeps a modern mix");
        }
        assert.equal(ordered.at(-1).id, watched.id, "viewer history wins over era balancing");
      }
      const profile = sourceProfile({ profileKey });
      assert.equal(sourceProfile({ channel })?.profileKey, profileKey, "API must use the shared channel-to-source mapping");
      assert.equal(profile.minRuntimeSeconds, 3600);
      const status = await worker.fetch(new Request(endpoint + "status?profileKey=" + profileKey), env, ctx);
      assert.equal(status.status, 200);
      const { items } = await status.json();
      assert.ok(items.length >= 5, profileKey + " must have a usable catalog");
      assert.equal(items.length, reviewedWarFilms(profileKey).length, "persisted copies must not inflate catalog depth");
      assert.equal(new Set(items.map(item => item.id)).size, items.length);
      assert.ok(!items.some(item => item.title === "Stale catalog title"));
      assert.equal(new Set(items.map(item => item.title)).size, items.length);
      for (const item of items) {
        assert.equal(item.provider, provider);
        assert.ok(item.duration >= 3600 && item.aspectRatio >= 1.2);
        assert.ok(item.genreVerified && item.recoveryVerified, "the client must receive reviewed film evidence");
      }
      const request = history => new Request(endpoint + "catalog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ profileKey, count: 5, recentIds: history })
      });
      // Playback from another viewer must not drain the modern shelf for this one.
      for (const film of items.filter(item => item.year >= 2000)) {
        sql.prepare("INSERT OR IGNORE INTO programs (id,provider,source_identifier,title,first_seen_at,last_seen_at) VALUES (?,?,?,?,1,1)")
          .run(film.id,provider,film.id,film.title);
        sql.prepare("INSERT INTO channel_freshness (channel_key,program_id,last_served_at) VALUES (?,?,?)")
          .run(profileKey,film.id,Date.now());
      }
      const initial = await (await worker.fetch(request([]), env, ctx)).json();
      assert.equal(initial.items.length, 5);
      assert.ok(items.every(item => Number.isInteger(item.year)), "each reviewed release must have a film year");
      if (profileKey === "ok-war-movies" || profileKey === "youtube-war-movies") {
        const countModern = rows => rows.filter(item => item.year >= 2000).length;
        assert.ok(countModern(initial.items) >= 2, "opening shelf should include at least two modern films");
        assert.ok(initial.items.some(item => item.year < 1980), "opening shelf should keep a classic film");
        if (profileKey === "ok-war-movies") {
          assert.ok(initial.items.some(item => item.year >= 1980 && item.year < 2000), "include the middle era when available");
        } else {
          assert.ok(items.length >= 12, "add licensed feature-length uploads to the YouTube catalog");
        }
        const unseen = items.filter(item => item.year >= 2000).slice(0, 3);
        const watched = items.filter(item => !unseen.includes(item)).map(item => item.id);
        const freshTail = await (await worker.fetch(request(watched), env, ctx)).json();
        assert.deepEqual(new Set(freshTail.items.map(item => item.id)), new Set(unseen.map(item => item.id)),
          "a classic era slot cannot replay a watched movie before the remaining films have aired");
      }
      const next = await (await worker.fetch(request([initial.items[0].id]), env, ctx)).json();
      assert.equal(next.items.length, 5);
      assert.ok(!next.items.some(item => item.id === initial.items[0].id), "history must exclude the first film");
      if (profileKey === "ia-war-movies") {
        assert.ok(initial.items.filter(item => item.year >= 2000).length >= 2, "start with a mix of distinct modern Archive features");
        assert.ok(initial.items.some(item => item.year >= 1980 && item.year < 2000), "keep the middle era in rotation");
        assert.ok(initial.items.some(item => item.year < 1939), "keep the early classics in rotation");
        for (const {film} of archiveRepairs) {
          assert.equal(items.find(item => item.id === film.id)?.url, film.url, "status must return the verified replacement");
          const played = items.filter(item => item.id !== film.id).map(item => item.id);
          const remaining = await (await worker.fetch(request(played), env, ctx)).json();
          assert.equal(remaining.items[0]?.id, film.id, "retain the same title in late rotation");
          assert.equal(remaining.items[0]?.url, film.url, "late rotation must use the verified replacement");
        }
      }
      firstFilms.push([profile, initial.items[0]]);
    }
    for (const [profile, film] of firstFilms) {
      for (const [other, otherFilm] of firstFilms) {
        if (profile !== other) assert.equal(qualifySourceItem(profile, otherFilm), null);
      }
      assert.equal(qualifySourceItem(profile, { ...film, id: "unreviewed-trailer" }), null);
    }
    await Promise.all(background);
    console.log("Three war film stations pass provider isolation, runtime, catalog depth and Next.");
  } finally {
    sql.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
